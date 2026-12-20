// 19.12. LVL2 Königsdorf (Gregors Frontbilder): Schrott und Schutt – Reifen, Bretter, Wellblech und Ziegelbrocken um die Häuser des Feindorts,
// Bretter und Bleche an den eigenen Stützpunkten. Nur Kulisse (flach, keine Kollision). Daten: verteidigung.json (feindort, stuetzpunkte), haeuser_grund.json.
import * as THREE from 'three';
import { netzHoehe } from './graben.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';

// 20.12. P4 (Gregor: „es braucht alles mehr Textur und Realität“): Bretter mit der Maserung aus client/grafik/bretter_atlas.jpg (rechte Hälfte: verwitterte Bretter,
// Poly Haven CC0) – je Brett ein anderer Streifen (gl_InstanceID), Maserung längs, 2 m Textur je Wiederholung; Oberseite/Unterseite über die Box-UV, Kanten dunkel
function brettMaterial() {
  const t = new THREE.TextureLoader().load('grafik/bretter_atlas.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, map: t });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined(USE_MAP) && defined(USE_INSTANCING)
 { float sl = length(instanceMatrix[2].xyz), st = float(gl_InstanceID % 8);
   vMapUv = vec2(0.5 + (st + clamp(uv.x, 0.04, 0.96)) * 0.0625, fract(float(gl_InstanceID) * 0.618) + uv.y * sl * 0.5); }
#endif`); };
  m.customProgramCacheKey = () => 'schrottbrett';
  return m;
}

const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function imRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

// Punkt vor einer Hauswand (ringe: [{ g: Grundriss }]), abst m nach außen (meist nah an der Wand); null = kein freier Platz
export function randPunkt(ringe, r, frei, abst) {
  for (let v = 0; v < 12 && ringe.length; v++) { const h = ringe[Math.floor(r() * ringe.length)], i = Math.floor(r() * h.g.length), a = h.g[i], b = h.g[(i + 1) % h.g.length], t = r();
    const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1; let nx = ez / L, nz = -ex / L; const px = a[0] + ex * t, pz = a[1] + ez * t;
    if (imRing(h.g, px + nx * 0.3, pz + nz * 0.3)) { nx = -nx; nz = -nz; } const d = 0.4 + abst * Math.pow(r(), 1.5), x = px + nx * d, z = pz + nz * d; if (frei(x, z)) return [x, z]; }
  return null;
}
function instanzen(geo, mat, liste, setzen, farbe, name) {
  if (!liste.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, liste.length), O = new THREE.Object3D(), c = new THREE.Color();
  liste.forEach((e, i) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); setzen(O, e); O.updateMatrix(); im.setMatrixAt(i, O.matrix); if (farbe) { farbe(c, e); im.setColorAt(i, c); } });
  im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.name = name; return im;
}

// 19.12. Gregor: „verkohlte Balken und Baumstümpfe“ – Holzkohle: rissige Schollen (Krokodilhaut), dazwischen tiefschwarze Fugen; aHell = frisches Splitterholz (Bruchkante)
function kohleMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHell; varying float vHell; varying vec3 vKoW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHell = aHell; vec4 kw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n kw = instanceMatrix * kw;\n#endif\n vKoW = (modelMatrix * kw).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vHell; varying vec3 vKoW;
float koH(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 p = vKoW * vec3(13.0, 7.5, 13.0) + vec3(0.0, koH(floor(vKoW * 13.0)) * 0.5, 0.0); vec3 c = fract(p), i = floor(p);
   vec3 e = min(c, 1.0 - c); float kante = min(min(e.x, e.y), e.z);
   float fuge = smoothstep(0.02, 0.07, kante), r = koH(i);
   vec3 kohle = mix(vec3(0.004, 0.0035, 0.003), vec3(0.022, 0.02, 0.018) * (0.6 + 0.8 * r), fuge);
   vec3 holz = vec3(0.3, 0.21, 0.13) * (0.55 + 0.5 * koH(floor(vKoW * vec3(40.0, 4.0, 40.0)))) * mix(0.35, 1.0, smoothstep(0.3, 0.9, vHell));
   diffuseColor.rgb = mix(kohle, holz, vHell) * diffuseColor.rgb; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.62, 0.95, vHell);');
  };
  m.customProgramCacheKey = () => 'kohle';
  return m;
}
// Stumpf: Zylinder (Höhe 1, Radius 1), oberer Rand zu Splittern ausgefranst; zwei Formen
function stumpfGeo(saat) {
  const g = new THREE.CylinderGeometry(1, 1.15, 1, 11, 2, false), p = g.attributes.position, r = zufall(saat), hell = new Float32Array(p.count), spitz = new Map();
  g.translate(0, 0.5, 0);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(Math.atan2(z, x) * 100);
    if (y > 0.99) { const rad = Math.hypot(x, z); let s = spitz.get(k); if (s === undefined) spitz.set(k, s = r()); const ab = rad > 0.5 ? (s > 0.72 ? 0.02 * s : 0.3 + 0.45 * s) : 0.45 + 0.15 * r(); p.setY(i, 1 - ab); hell[i] = 1; }
    else if (y > 0.4) { hell[i] = 0; p.setX(i, x * (0.92 + 0.12 * r())); p.setZ(i, z * (0.92 + 0.12 * r())); }
  }
  g.setAttribute('aHell', new THREE.BufferAttribute(hell, 1)); g.computeVertexNormals(); return g;
}

// 20.12. Netze für Schrott und verkohlte Balken (Königsdorf hier unten, Geretsried client/kriegsschaden.mjs): Listen wie unten, H(x, z) Bodenhöhe, r Zufall
const MAT = {}, mat = (k, f) => (MAT[k] ??= f());
export function schrottNetze({ reifen = [], bretter = [], bleche = [], ziegel = [], balken = [] }, H, r) {
  const aus = [];
  const reifenGeo = new THREE.TorusGeometry(0.31, 0.12, 8, 18); reifenGeo.rotateX(Math.PI / 2);
  const ri = instanzen(reifenGeo, mat('reifen', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), SP.beton, 0.35, 0.45))   /* 20.12. Gummi mit Dreck */, reifen, (O, [x, z, w, steht, s]) => {
    if (steht) { O.position.set(x, H(x, z) + 0.36, z); O.rotation.set(Math.PI / 2 - 0.35, w, 0); } else { O.position.set(x, H(x, z) + 0.1 + s * 0.24, z); O.rotation.set((r() - 0.5) * 0.15, w, (r() - 0.5) * 0.15); } },
    (c, [, , , , s]) => c.setRGB(0.07 + 0.02 * s, 0.065, 0.06, THREE.SRGBColorSpace), 'reifen'); if (ri) aus.push(ri);
  const brett = new THREE.BoxGeometry(0.2, 0.025, 1);
  const bi = instanzen(brett, mat('brett', brettMaterial), bretter, (O, [x, z, w, l, f]) => {
    O.position.set(x, H(x, z) + 0.02 + f * 0.05, z); O.rotation.set((f - 0.5) * 0.3, w, (r() - 0.5) * 0.2); O.scale.set(1 + f, 1, l); },
    (c, [, , , , f]) => c.setRGB(0.95 + 0.25 * f, 0.88 + 0.2 * f, 0.78 + 0.15 * f, THREE.SRGBColorSpace).multiplyScalar(f < 0.3 ? 0.55 : 1), 'bretter')   /* 20.12. Farbe kommt aus der Textur, Instanzfarbe nur noch Abweichung (f < 0,3: nass/angekohlt) */; if (bi) aus.push(bi);
  const blech = new THREE.BoxGeometry(0.9, 0.012, 1.9, 6, 1, 1), bp = blech.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setY(i, bp.getY(i) + 0.025 * Math.sin(bp.getX(i) / 0.9 * Math.PI * 6)); blech.computeVertexNormals();   // Wellen
  const wi = instanzen(blech, mat('blech', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.4, side: THREE.DoubleSide }), SP.rost, 0.9, 0.55)), bleche, (O, [x, z, w, f]) => {
    O.position.set(x, H(x, z) + 0.06 + f * 0.25, z); O.rotation.set((f - 0.5) * 0.7, w, (r() - 0.5) * 0.4); },
    (c, [, , , f]) => (f < 0.55 ? c.setRGB(0.42, 0.24, 0.13, THREE.SRGBColorSpace) : c.setRGB(0.48, 0.5, 0.5, THREE.SRGBColorSpace)).multiplyScalar(0.75 + 0.3 * f), 'wellblech'); if (wi) aus.push(wi);
  const ziegelGeo = new THREE.BoxGeometry(0.24, 0.07, 0.115);
  const zi = instanzen(ziegelGeo, mat('ziegel', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), SP.beton, 0.25, 0.8))   /* 20.12. körniger gebrannter Ton (Betonstruktur, rot eingefärbt) */, ziegel, (O, [x, z, w, f]) => {
    O.position.set(x, H(x, z) + 0.02, z); O.rotation.set((f - 0.5) * 1.2, w, (r() - 0.5) * 1.2); O.scale.setScalar(0.6 + 0.6 * f); },
    (c, [, , , f]) => (f < 0.7 ? c.setRGB(0.5 + 0.1 * f, 0.24, 0.16, THREE.SRGBColorSpace) : c.setRGB(0.6, 0.58, 0.55, THREE.SRGBColorSpace)), 'ziegel'); if (zi) aus.push(zi);
  const balkenGeo = new THREE.BoxGeometry(0.17, 0.17, 1, 1, 1, 4); balkenGeo.setAttribute('aHell', new THREE.BufferAttribute(new Float32Array(balkenGeo.attributes.position.count), 1));
  { const bp = balkenGeo.attributes.position, hl = balkenGeo.attributes.aHell; for (let i = 0; i < bp.count; i++) { const zz = bp.getZ(i); if (Math.abs(zz) > 0.49) hl.setX(i, 0.6); } balkenGeo.computeVertexNormals(); }
  const ki = instanzen(balkenGeo, mat('kohle', kohleMaterial), balken, (O, [x, z, w, l, f]) => {
    const schraeg = f > 0.65 ? (f - 0.65) * 1.1 : 0; O.position.set(x, H(x, z) + 0.07 + Math.sin(schraeg) * l / 2, z); O.rotation.set(schraeg, w, (r() - 0.5) * 0.3, 'YXZ'); O.scale.set(0.8 + 0.5 * f, 0.8 + 0.5 * f, l); }, null, 'kohlebalken');
  if (ki) { ki.castShadow = true; aus.push(ki); }
  return aus;
}

export function schrottZeichnen(scene, daten) {
  const V = daten.vtg, gel = daten.gelaende, grund = daten.grund ?? []; if (!V || !gel) return null;
  const t0 = performance.now(), r = zufall(2024), ew = gel.erdwerke, netz = netzHoehe(gel);
  const H = (x, z) => { const h = gel.hoeheAn(x, z); return Math.abs(h - gel.terrainAn(x, z)) > 0.02 ? h : netz(x, z); };
  const [mx, mz] = V.feindort?.mitte ?? [1e9, 1e9], ringe = grund.filter(g => g?.length > 2), mitteVon = g => [g.reduce((s, p) => s + p[0], 0) / g.length, g.reduce((s, p) => s + p[1], 0) / g.length];
  const nahe = ringe.map(g => ({ g, m: mitteVon(g) })), frei = (x, z) => !(ew?.drin?.(x, z)) && !nahe.some(h => Math.hypot(h.m[0] - x, h.m[1] - z) < 40 && imRing(h.g, x, z));
  const ort = nahe.filter(h => Math.hypot(h.m[0] - mx, h.m[1] - mz) < 140);
  const amHaus = abst => randPunkt(ort, r, frei, abst);
  const reifen = [], bretter = [], bleche = [], ziegel = [];
  if (ort.length) {
    for (let k = 0; k < 140; k++) { const p = amHaus(10); if (!p) continue; const stapel = r() < 0.2 ? 2 + Math.floor(r() * 3) : 1, steht = stapel === 1 && r() < 0.25;
      for (let s = 0; s < stapel; s++) reifen.push([p[0] + (r() - 0.5) * 0.06, p[1] + (r() - 0.5) * 0.06, r() * 6.28, steht, s]); }
    for (let k = 0; k < 320; k++) { const p = amHaus(9); if (p) bretter.push([p[0], p[1], r() * 6.28, 1.2 + r() * 2.2, r()]); }
    for (let k = 0; k < 90; k++) { const p = amHaus(7); if (p) bleche.push([p[0], p[1], r() * 6.28, r()]); }
    for (let k = 0; k < 700; k++) { const p = amHaus(4); if (p) ziegel.push([p[0], p[1], r() * 6.28, r()]); }
  }
  // eigene Stützpunkte: Bretter und Bleche neben Gräben und Unterständen
  for (const sp of V.stuetzpunkte ?? []) for (const gr of sp.graeben ?? []) for (let i = 0; i + 1 < gr.length; i++) {
    if (r() > 0.5) continue; const [ax, az] = gr[i], [bx, bz] = gr[i + 1], t = r(), L = Math.hypot(bx - ax, bz - az) || 1, s = r() < 0.5 ? -1 : 1, q = s * (1.6 + r() * 3);
    const x = ax + (bx - ax) * t - (bz - az) / L * q, z = az + (bz - az) * t + (bx - ax) / L * q; if (!frei(x, z)) continue;
    if (r() < 0.7) bretter.push([x, z, r() * 6.28, 1.2 + r() * 2, r()]); else bleche.push([x, z, r() * 6.28, r()]);
  }
  const gruppe = new THREE.Group(); gruppe.name = 'schrott';
  // Baumstümpfe (gemeinsam/schlamm.mjs schlammStuempfe: an Stelle zerschossener Bäume) und verkohlte Balken (Feindort, Niemandsland, Stützpunkte)
  const kohle = mat('kohle', kohleMaterial), st = daten.stuempfe ?? [];
  for (const [nr, geo] of [stumpfGeo(5), stumpfGeo(9)].entries()) {
    const liste = st.filter(e => (e[5] < 0.5) === (nr === 0));
    const im = instanzen(geo, kohle, liste, (O, [x, z, rad, h, w, f]) => { O.position.set(x, gel.hoeheAn(x, z) - 0.08, z); O.rotation.set((f - 0.5) * 0.12, w, (r() - 0.5) * 0.12, 'YXZ'); O.scale.set(rad, h + 0.08, rad * (0.9 + 0.2 * f)); }, null, 'baumstuempfe');
    if (im) { im.castShadow = true; gruppe.add(im); }
  }
  const balken = [], krater = V.erdwerke?.krater ?? [];
  if (ort.length) for (let k = 0; k < 150; k++) { const p = amHaus(8); if (p) balken.push([p[0], p[1], r() * 6.28, 2 + r() * 2.6, r()]); }
  for (let k = 0; k < 60 && krater.length; k++) { const [x, z, rad] = krater[Math.floor(r() * krater.length)], a = r() * 6.28, d = rad * (1.1 + r()); const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d; if (frei(bx, bz)) balken.push([bx, bz, r() * 6.28, 1.5 + r() * 2.5, r()]); }
  for (const sp of V.stuetzpunkte ?? []) for (const u of sp.unterstand ?? []) for (let k = 0; k < 3; k++) { const x = u.x + (r() - 0.5) * 7, z = u.z + (r() - 0.5) * 7; if (frei(x, z)) balken.push([x, z, r() * 6.28, 2 + r() * 2, r()]); }
  for (const n of schrottNetze({ reifen, bretter, bleche, ziegel, balken }, H, r)) gruppe.add(n);
  scene.add(gruppe);
  console.log(`[schrott] Stümpfe ${(daten.stuempfe ?? []).length}, Reifen ${reifen.length}, Bretter ${bretter.length}, Bleche ${bleche.length}, Ziegel ${ziegel.length}, ${Math.round(performance.now() - t0)} ms`);
  return { gruppe };
}
