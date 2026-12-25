// LVL3 Kertsch (24.12.): Wasserspiegel des Meeres (gemeinsam/meer.mjs) als ein Netz aus ZELLE-m-Zellen, nur wo Wasser steht. Tiefe je Ecke → am Ufer durchsichtig, draußen dunkel.
// Farbe und Spiegelung wie beim Trichterwasser (client/erdwerke.mjs): Nebelfarbe nach Fresnel; Wellen nur als Normale, in der Ferne geglättet, damit nichts flimmert.
import * as THREE from 'three';
import { RAND_U, RAND_KOPF } from './randdunst.mjs';
const ZELLE = 4, WEIT = 1400, ZEIT = { value: 0 };   // WEIT: das offene Meer reicht so weit über den Kartenrand hinaus
export function meerZeichnen(scene, gelaende) {
  if (gelaende.meer == null) return null;
  const { r: rf, meer } = gelaende, nx = Math.round((rf.xe - rf.xw) / ZELLE), nz = Math.round((rf.zs - rf.zn) / ZELLE), nr = new Map(), p = [], tief = [], ix = [];
  const ecke = (i, j) => { const k = j * (nx + 1) + i; let n = nr.get(k); if (n === undefined) { const x = rf.xw + i * ZELLE, z = rf.zn + j * ZELLE; nr.set(k, n = tief.length); p.push(x, meer, z); tief.push(meer - gelaende.grundAn(x, z)); } return n; };
  const nass = (i, j) => gelaende.grundAn(rf.xw + i * ZELLE, rf.zn + j * ZELLE) < meer;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (nass(i, j) || nass(i + 1, j) || nass(i, j + 1) || nass(i + 1, j + 1)) { const a = ecke(i, j), b = ecke(i + 1, j), c = ecke(i, j + 1), d = ecke(i + 1, j + 1); ix.push(a, c, b, b, c, d); }
  const innen = ix.length;
  // über den Kartenrand hinaus: je zusammenhängendem Stück Wasser am Rand ein Rechteck nach draußen
  const raus = (n, an, punkt) => { for (let i = 0; i < n; i++) { if (!an(i) || !an(i + 1)) continue; const s = i; while (i < n && an(i + 1)) i++; const k = tief.length; for (const [u, w] of [[s, 0], [i, 0], [s, WEIT], [i, WEIT]]) { const [x, z] = punkt(u, w); p.push(x, meer, z); tief.push(4); } ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } };
  raus(nz, j => nass(nx, j), (j, w) => [rf.xe + w, rf.zn + j * ZELLE]); raus(nz, j => nass(0, j), (j, w) => [rf.xw - w, rf.zn + j * ZELLE]);
  raus(nx, i => nass(i, nz), (i, w) => [rf.xw + i * ZELLE, rf.zs + w]); raus(nx, i => nass(i, 0), (i, w) => [rf.xw + i * ZELLE, rf.zn - w]);
  if (!ix.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTief', new THREE.Float32BufferAttribute(tief, 1)); g.setIndex(ix);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(tief.flatMap(() => [0, 1, 0]), 3)); g.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWZeit = ZEIT; sh.uniforms.uWeltRand = RAND_U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTief; varying float vTief; varying vec3 vWw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vTief = aTief; vWw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vTief; varying vec3 vWw; uniform float uWZeit;
${RAND_KOPF}
// Steigung der Welle (dx, dz): Richtung, Wellenzahl, Tempo, Höhe·Wellenzahl; Wellen kürzer als zwei Bildpunkte fallen weg
vec2 mWel(vec2 q, vec2 d, float k, float w, float s, float px) { return d * cos(dot(q, d) * k + uWZeit * w) * s * (1.0 - smoothstep(0.7, 2.2, px * k)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { diffuseColor.rgb = mix(vec3(0.060, 0.082, 0.062), vec3(0.010, 0.030, 0.036), smoothstep(0.1, 2.6, vTief));
   diffuseColor.a = mix(0.0, 0.96, smoothstep(0.0, 1.5, vTief)); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
 { vec2 q = vWw.xz; float px = max(length(dFdx(q)), length(dFdy(q)));
   float boe = 0.55 + 0.45 * sin(q.x * 0.031 + 0.8 * sin(q.y * 0.017)) * sin(q.y * 0.027 - 0.6 * sin(q.x * 0.013) + uWZeit * 0.05);   // ruhigere und bewegtere Felder
   q += vec2(sin(q.y * 0.19 + 1.3 * sin(q.x * 0.07)), sin(q.x * 0.16 + 1.1 * sin(q.y * 0.09))) * 1.9;   // Wellenkämme krumm statt schnurgerade
   vec2 st = mWel(q, vec2(0.83, 0.56), 0.55, 1.5, 0.016, px) + mWel(q, vec2(0.36, 0.93), 0.83, 2.1, 0.018, px) + mWel(q, vec2(0.98, -0.2), 1.45, 2.9, 0.02, px)
     + mWel(q, vec2(-0.55, 0.83), 3.1, 3.7, 0.028, px) + mWel(q, vec2(0.7, -0.71), 5.9, 5.1, 0.024, px) + mWel(q, vec2(0.2, 0.98), 11.0, 7.2, 0.018, px); st *= boe;
   normal = normalize((viewMatrix * vec4(normalize(vec3(-st.x, 1.0, -st.y)), 0.0)).xyz);
   float auf = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), fr = 0.03 + 0.97 * pow(1.0 - auf, 5.0);
   #ifdef USE_FOG
     vec3 himmel = fogColor;
   #else
     vec3 himmel = vec3(0.6, 0.65, 0.7);
   #endif
   totalEmissiveRadiance += himmel * (0.05 + 0.75 * fr) * diffuseColor.a; }`)
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n #ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, randFern(vWw.xz));\n #endif');
  };
  mat.customProgramCacheKey = () => 'meer';
  const netz = new THREE.Mesh(g, mat); netz.name = 'meer'; netz.receiveShadow = true; netz.renderOrder = 1; netz.onBeforeRender = () => { ZEIT.value = performance.now() / 1000; };
  netz.userData.innen = innen; scene.add(netz); for (const s of gelaende.seen ?? []) seeZeichnen(scene, gelaende, s, mat); return netz;
}
// 25.12. kleiner See (meta.seen): eigener Spiegel, 2-m-Zellen im Kasten, gleiches Wasser wie das Meer
function seeZeichnen(scene, gelaende, { y, kasten: [x0, z0, x1, z1] }, mat) {
  const Z = 2, nx = Math.ceil((x1 - x0) / Z), nz = Math.ceil((z1 - z0) / Z), p = [], tief = [], ix = [], nr = new Map(), an = (i, j) => y - gelaende.grundAn(x0 + i * Z, z0 + j * Z);
  const ecke = (i, j) => { const k = j * (nx + 1) + i; let n = nr.get(k); if (n === undefined) { nr.set(k, n = tief.length); p.push(x0 + i * Z, y, z0 + j * Z); tief.push(an(i, j) * 1.6); } return n; };   // · 1,6: das flache Wasser soll nicht glasklar sein
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (Math.max(an(i, j), an(i + 1, j), an(i, j + 1), an(i + 1, j + 1)) > 0) { const a = ecke(i, j), b = ecke(i + 1, j), c = ecke(i, j + 1), d = ecke(i + 1, j + 1); ix.push(a, c, b, b, c, d); }
  if (!ix.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTief', new THREE.Float32BufferAttribute(tief, 1)); g.setIndex(ix); g.setAttribute('normal', new THREE.Float32BufferAttribute(tief.flatMap(() => [0, 1, 0]), 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.name = 'see'; m.receiveShadow = true; m.renderOrder = 1; m.onBeforeRender = () => { ZEIT.value = performance.now() / 1000; }; scene.add(m);
}
// 24.12. Mit Kulisse (client/kulisse.mjs): statt der Rechtecke bis WEIT ein Netz im Raster der Kulissenhöhen, nur wo dort Wasser steht – so hat auch das ferne Ufer eine Küste
export function meerAussen(scene, netz, d, R) {
  const G = d.hoehe, y = netz.geometry.attributes.position.getY(0), p = [], tief = [], ix = [], nr = new Map(), h = (a, b) => G.h[b * G.n + a], X = a => d.xw + a * G.zelle, Z = b => d.zn + b * G.zelle;
  const ecke = (a, b) => { const k = b * G.n + a; let n = nr.get(k); if (n === undefined) { nr.set(k, n = tief.length); p.push(X(a), y, Z(b)); tief.push(y - h(a, b)); } return n; };
  for (let b = 0; b < G.n - 1; b++) for (let a = 0; a < G.n - 1; a++) {
    const mx = X(a) + G.zelle / 2, mz = Z(b) + G.zelle / 2; if (mx > R.xw && mx < R.xe && mz > R.zn && mz < R.zs) continue;
    if (Math.min(h(a, b), h(a + 1, b), h(a, b + 1), h(a + 1, b + 1)) >= y) continue;
    const e = ecke(a, b), f = ecke(a + 1, b), g = ecke(a, b + 1), i = ecke(a + 1, b + 1); ix.push(e, g, f, f, g, i);
  }
  if (!ix.length) return null;
  netz.geometry.setDrawRange(0, netz.userData.innen);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTief', new THREE.Float32BufferAttribute(tief, 1)); g.setIndex(ix);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(tief.flatMap(() => [0, 1, 0]), 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, netz.material); m.name = 'meerAussen'; m.renderOrder = 1; scene.add(m); return m;
}
