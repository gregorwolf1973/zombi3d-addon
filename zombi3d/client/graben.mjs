// 12.12. Übungsgraben am Schießstand (gemeinsam/graben.mjs) zeichnen: Gelände im Graben verworfen (Shader, dasselbe Abstandsfeld wie die Physik),
// darin ein eigenes Netz für Sohle und Wände (Lattenrost, Bohlen, Pfosten), außen Brustwehr/Rückenwall, Abschnitt 3 mit Rundhölzern und Tarnnetz,
// Nischen mit Holzdecke und Erde, Sandsäcke vor den Kampfständen. Die Kante des Netzes liegt genau auf dem Geländenetz (gleiche Dreiecke wie client/bodenkacheln.mjs).
import * as THREE from 'three';
import { GRABEN, GRABEN_KASTEN, KAMPFSTAENDE, NISCHEN, DECKE, GRABEN_TAFEL, GRABEN_LINIEN, grabenAbstand } from '../gemeinsam/graben.mjs';
import { sandNetz } from './raender.mjs';
import { ewLochU, EW_DEKL } from './erdwerke.mjs';   // 19.12. Erdwerke LVL2 (Lochfeld)
import { schlammU, SM_DEKL, SM_FARBE, SM_RAUH, SM_NORMAL } from './schlammbild.mjs';   // 19.12. Schlamm LVL2
import { feldU, feldAn, FELD_DEKL, feldFarbe } from './feldboden.mjs';   // 24.12. Felder LVL3
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

// ---- Loch im Gelände: Uniforms für alle Geländematerialien (client/bodenkacheln.mjs, client/gezeichnetboden.mjs); uGrN = 0: kein Graben
const MAX_S = 12, MAX_T = 8;
export const grabenU = { uGrN: { value: 0 }, uGrS: { value: Array.from({ length: MAX_S }, () => new THREE.Vector4()) }, uGrTN: { value: 0 }, uGrT: { value: Array.from({ length: MAX_T }, () => new THREE.Vector4()) }, uGrBox: { value: new THREE.Vector4() } };
const DEKL = `uniform int uGrN; uniform vec4 uGrS[${MAX_S}]; uniform int uGrTN; uniform vec4 uGrT[${MAX_T}]; uniform vec4 uGrBox; varying vec2 vGrW;
float grabenPhi(vec2 p) { float m = 9.0; for (int i = 0; i < ${MAX_S}; i++) { if (i >= uGrN) break; vec2 a = uGrS[i].xy, ab = uGrS[i].zw - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); m = min(m, length(p - a - ab * t)); }
  for (int i = 0; i < ${MAX_T}; i++) { if (i >= uGrTN) break; m = min(m, length(p - uGrT[i].xy) + uGrT[i].z); } return m; }`;
// 13.12. Tiefgarage (gemeinsam/tiefgarage.mjs): über Rampen und Treppen kein Gelände (gedrehte Rechtecke: A = Anfang + Richtung, B = Länge, halbe Breite)
const MAX_TG = 8;
export const tgLochU = { uTgN: { value: 0 }, uTgA: { value: Array.from({ length: MAX_TG }, () => new THREE.Vector4()) }, uTgB: { value: Array.from({ length: MAX_TG }, () => new THREE.Vector4()) } };
const TG_DEKL = `uniform int uTgN; uniform vec4 uTgA[${MAX_TG}]; uniform vec4 uTgB[${MAX_TG}];
bool imTg(vec2 p) { for (int i = 0; i < ${MAX_TG}; i++) { if (i >= uTgN) break; vec2 d = p - uTgA[i].xy; float l = dot(d, uTgA[i].zw), q = dot(d, vec2(-uTgA[i].w, uTgA[i].z));
  if (l > -0.02 && l < uTgB[i].x && abs(q) < uTgB[i].y) return true; } return false; }`;
export function tgLochSetzen(liste) { liste.slice(0, MAX_TG).forEach(([ax, az, ux, uz, L, hw], i) => { tgLochU.uTgA.value[i].set(ax, az, ux, uz); tgLochU.uTgB.value[i].set(L, hw, 0, 0); }); tgLochU.uTgN.value = Math.min(MAX_TG, liste.length); }
export function grabenLochAnwenden(mat) {
  const alt = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r);
    const feld = feldAn(), wege = sh.fragmentShader.includes('uniform sampler2D bWege'); Object.assign(sh.uniforms, grabenU, tgLochU, ewLochU, schlammU, feld ? feldU : null);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGrW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DEKL + '\n' + TG_DEKL + '\n' + EW_DEKL + '\n' + SM_DEKL + (feld ? '\n' + FELD_DEKL : '')).replace('#include <color_fragment>', '#include <color_fragment>' + SM_FARBE + (feld ? feldFarbe(wege) : '')).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + SM_RAUH).replace('float roughnessFactor = clamp(bRau, 0.03, 1.0);', 'float roughnessFactor = clamp(bRau, 0.03, 1.0);' + SM_RAUH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + SM_NORMAL)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (uTgN > 0 && imTg(vGrW)) discard;\n if (uEwAn > 0 && imErdwerk(vGrW)) discard;\n if (uGrN > 0 && vGrW.x > uGrBox.x && vGrW.x < uGrBox.z && vGrW.y > uGrBox.y && vGrW.y < uGrBox.w && grabenPhi(vGrW) < ${(GRABEN.oben - 0.003).toFixed(3)}) discard;`);
  };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|graben' + (feldAn() ? '|feld' : '');
  return mat;
}

// Höhe des Geländenetzes (Dreiecke wie client/bodenkacheln.mjs: Zelle (r, c), Diagonale von (r, c+1) nach (r+1, c))
export function netzHoehe(gel) {
  const { hoehe: h, nh, raster: R } = gel, ox = gel.r.ox, oz = gel.r.oz;
  return (x, z) => {
    const fc = (x + ox) / R, fr = (z + oz) / R, c = Math.floor(fc), r = Math.floor(fr), u = fc - c, v = fr - r, i = r * nh + c;
    const h00 = h[i], h10 = h[i + 1], h01 = h[i + nh], h11 = h[i + nh + 1];
    return u + v <= 1 ? h00 + u * (h10 - h00) + v * (h01 - h00) : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  };
}

const ZELLE = 0.05;   // m: Gitter des Grabennetzes (Wände 0,15 m breit → 3 Zellen)
function innenNetz(G, nh) {
  const K = GRABEN_KASTEN, NE = Math.ceil((K.e1 - K.e0) / ZELLE), NQ = Math.ceil((K.q1 - K.q0) / ZELLE), O = GRABEN.oben;
  const phi = new Float32Array((NE + 1) * (NQ + 1)), id = new Int32Array((NE + 1) * (NQ + 1)).fill(-1);
  for (let i = 0; i <= NE; i++) for (let j = 0; j <= NQ; j++) phi[i * (NQ + 1) + j] = grabenAbstand(K.e0 + i * ZELLE, K.q0 + j * ZELLE);
  const pos = [], tt = [], idx = [], kante = new Map();
  const knoten = (i, j) => {
    const k = i * (NQ + 1) + j; if (id[k] >= 0) return id[k];
    const e = K.e0 + i * ZELLE, q = K.q0 + j * ZELLE, [x, z] = G.welt(e, q), f = G.flaeche(e, q, nh(x, z));
    id[k] = pos.length / 3; pos.push(x, phi[k] < O ? f.h : nh(x, z), z); tt.push(f.f.t); return id[k];
  };
  const schnitt = (ka, kb, pa, pb, ia, ib) => {   // Punkt auf der Kante a–b mit phi = oben: Höhe des Geländenetzes (die Kante schließt dicht an)
    const s = ka < kb ? ka + '|' + kb : kb + '|' + ka; if (kante.has(s)) return kante.get(s);
    const f = (O - pa.phi) / (pb.phi - pa.phi), e = pa.e + (pb.e - pa.e) * f, q = pa.q + (pb.q - pa.q) * f, [x, z] = G.welt(e, q), n = pos.length / 3;
    pos.push(x, nh(x, z), z); tt.push(tt[ia] + (tt[ib] - tt[ia]) * f); kante.set(s, n); return n;
  };
  for (let i = 0; i < NE; i++) for (let j = 0; j < NQ; j++) {
    const ks = [i * (NQ + 1) + j, (i + 1) * (NQ + 1) + j, (i + 1) * (NQ + 1) + j + 1, i * (NQ + 1) + j + 1];
    if (ks.every(k => phi[k] >= O)) continue;
    const P = ks.map((k, n) => ({ k, phi: phi[k], e: K.e0 + (i + (n === 1 || n === 2)) * ZELLE, q: K.q0 + (j + (n >= 2)) * ZELLE, id: knoten(i + (n === 1 || n === 2), j + (n >= 2)) }));
    for (const tri of [[P[0], P[1], P[2]], [P[0], P[2], P[3]]]) {   // Dreieck auf phi < oben beschneiden (Sutherland–Hodgman, eine Ebene)
      const aus = [];
      for (let n = 0; n < 3; n++) {
        const a = tri[n], b = tri[(n + 1) % 3], ain = a.phi < O, bin = b.phi < O;
        if (ain) aus.push(a.id);
        if (ain !== bin) aus.push(schnitt(a.k, b.k, a, b, a.id, b.id));
      }
      for (let n = 1; n + 1 < aus.length; n++) idx.push(aus[0], aus[n], aus[n + 1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1)); geo.setIndex(idx); geo.computeVertexNormals();
  let oben = 0; for (let n = 0; n < geo.attributes.normal.count; n++) oben += geo.attributes.normal.getY(n);
  if (oben < 0) { idx.reverse(); geo.setIndex(idx); geo.computeVertexNormals(); }   // Drehsinn hängt an der Bahnrichtung
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; varying float vT; varying vec3 vGW; varying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vGW; varying vec3 vGN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  float wand = 1.0 - smoothstep(0.5, 0.75, abs(vGN.y));
  float bo = fract(vGW.y / 0.21), fuge = smoothstep(0.0, 0.07, bo) * smoothstep(1.0, 0.93, bo);
  float maser = 0.85 + 0.15 * sin(vGW.y * 41.0 + vT * 2.3) * sin(vT * 7.1 + floor(vGW.y / 0.21) * 1.7);
  vec3 holz = mix(vec3(0.08, 0.05, 0.03), vec3(0.30, 0.20, 0.11) * maser, fuge);
  float pf = 1.0 - smoothstep(0.035, 0.05, abs(fract(vT / 1.25) - 0.5));
  holz = mix(holz, vec3(0.17, 0.11, 0.06), pf);
  float la = fract(vT / 0.17), latte = smoothstep(0.18, 0.24, la) * smoothstep(1.0, 0.95, la);
  vec3 rost = mix(vec3(0.07, 0.05, 0.035), vec3(0.33, 0.24, 0.15) * (0.9 + 0.1 * sin(vT * 13.0)), latte);
  diffuseColor.rgb = mix(rost, holz, wand);`);
  };
  mat.customProgramCacheKey = () => 'graben-innen';
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.name = 'graben'; return m;
}

// Brustwehr und Rückenwall: Gitter 0,2 m, nur wo ein Wall ist; außen knapp unter dem Gelände (kein Spalt, kein Flimmern)
function wallNetz(G, nh) {
  const K = GRABEN_KASTEN, S = 0.2, NE = Math.ceil((K.e1 - K.e0) / S), NQ = Math.ceil((K.q1 - K.q0) / S);
  const pos = [], farbe = [], idx = [], w = new Float32Array((NE + 1) * (NQ + 1)), gras = new THREE.Color(0x5b6e33), erde = new THREE.Color(0x6b553a), c = new THREE.Color();
  for (let i = 0; i <= NE; i++) for (let j = 0; j <= NQ; j++) {
    const e = K.e0 + i * S, q = K.q0 + j * S, [x, z] = G.welt(e, q), f = grabenAbstand(e, q) < GRABEN.oben + 0.1 ? { w: 0 } : G.feld(e, q), h = f.w;
    w[i * (NQ + 1) + j] = h;
    pos.push(x, nh(x, z) + h + (h > 0.004 ? 0.025 : -0.07), z);
    c.copy(gras).lerp(erde, Math.min(1, h * 1.6)).offsetHSL(0, 0, (Math.sin(e * 2.7 + q * 1.3) + Math.sin(e * 0.8 - q * 3.1)) * 0.02); farbe.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < NE; i++) for (let j = 0; j < NQ; j++) {
    const a = i * (NQ + 1) + j, d = a + NQ + 1; if (Math.max(w[a], w[a + 1], w[d], w[d + 1]) <= 0.004) continue;
    idx.push(a, a + 1, d, a + 1, d + 1, d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  let oben = 0; for (let n = 0; n < geo.attributes.normal.count; n++) oben += geo.attributes.normal.getY(n);
  if (oben < 0) { idx.reverse(); geo.setIndex(idx); geo.computeVertexNormals(); }
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 })); m.receiveShadow = m.castShadow = true; m.name = 'graben_wall'; return m;
}

// Tarnnetz: Blätterbüschel auf Netz (Leinwand, durchbrochen: alphaTest)
let netzTex = null;
export function tarnTextur() {
  if (netzTex) return netzTex;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(40,45,30,1)'; g.lineWidth = 2;
  for (let k = -N; k < 2 * N; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + N, N); g.stroke(); g.beginPath(); g.moveTo(k, N); g.lineTo(k + N, 0); g.stroke(); }
  const farben = ['#4b5a2e', '#3d4a26', '#5c6236', '#6b5a3a', '#2f3a20', '#566b32'];
  for (let n = 0; n < 420; n++) { g.fillStyle = farben[Math.floor(r() * farben.length)]; g.beginPath(); g.ellipse(r() * N, r() * N, 4 + r() * 9, 2 + r() * 5, r() * Math.PI, 0, Math.PI * 2); g.fill(); }
  netzTex = new THREE.CanvasTexture(c); netzTex.wrapS = netzTex.wrapT = THREE.RepeatWrapping; netzTex.colorSpace = THREE.SRGBColorSpace; netzTex.anisotropy = 4;
  return netzTex;
}

function deckeBauen(G, nh, gruppe) {
  const s = G.abschnitte.find(a => a.linie === DECKE.linie && a.nr === DECKE.abschnitt), HALB = 0.85, R = 0.075, staemme = [];
  const boden = (e, q) => { const [x, z] = G.welt(e, q); return G.flaeche(e, q, nh(x, z)).h; };
  for (let t = 0.5, n = 0; t <= s.L - 0.5; t += 0.19, n++) {
    const e = s.a[0] + s.u[0] * t, q = s.a[1] + s.u[1] * t, l = HALB + 0.08 * Math.sin(n * 2.1), e1 = e - s.n[0] * l, q1 = q - s.n[1] * l, e2 = e + s.n[0] * l, q2 = q + s.n[1] * l;
    const [x1, z1] = G.welt(e1, q1), [x2, z2] = G.welt(e2, q2), y1 = boden(e1, q1) + R, y2 = boden(e2, q2) + R;
    staemme.push({ a: new THREE.Vector3(x1, y1, z1), b: new THREE.Vector3(x2, y2, z2), r: R * (0.85 + 0.3 * ((n * 0.618) % 1)) });
  }
  const zyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1); zyl.rotateX(Math.PI / 2);   // Länge entlang +z
  const im = new THREE.InstancedMesh(zyl, texturieren(new THREE.MeshStandardMaterial({ color: 0x6a4e32, roughness: 0.9 }), SP.rinde, 1.2, 0.9), staemme.length), M = new THREE.Matrix4(), O = new THREE.Object3D();
  staemme.forEach((st, i) => { O.position.copy(st.a).add(st.b).multiplyScalar(0.5); O.lookAt(st.b); O.scale.set(st.r, st.r, st.a.distanceTo(st.b)); O.updateMatrix(); im.setMatrixAt(i, O.matrix); });
  im.castShadow = im.receiveShadow = true; gruppe.add(im);
  // Tarnnetz über den Hölzern, an den Rändern bis auf den Boden hängend
  const NL = 24, NB = 10, BREIT = 1.25, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NL; i++) for (let j = 0; j <= NB; j++) {
    const t = 0.25 + (s.L - 0.5) * i / NL, b = -BREIT + 2 * BREIT * j / NB, e = s.a[0] + s.u[0] * t + s.n[0] * b, q = s.a[1] + s.u[1] * t + s.n[1] * b, [x, z] = G.welt(e, q);
    const ueber = Math.abs(b) < HALB + 0.05 && i > 0 && i < NL ? 2 * R + 0.04 : 0.02 + 0.12 * Math.max(0, 1 - (Math.abs(b) - HALB) / 0.4) * (i > 0 && i < NL ? 1 : 0);
    const bo = Math.abs(b) < GRABEN.oben + 0.02 ? Math.max(boden(e - s.n[0] * HALB, q - s.n[1] * HALB), boden(e + s.n[0] * HALB, q + s.n[1] * HALB)) : boden(e, q);
    pos.push(x, bo + ueber + 0.03 * Math.sin(i * 1.7 + j * 2.3), z); uv.push(t / 1.6, (b + BREIT) / 1.6);
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NB; j++) { const a = i * (NB + 1) + j, d = a + NB + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const netz = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tarnTextur(), alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 1 }));
  netz.castShadow = netz.receiveShadow = true; gruppe.add(netz);
}

// Nischen: Bohlendecke 1,3 m über der Sohle, darauf Erde bis knapp über das Gelände
function nischenBauen(G, nh, gruppe) {
  const holz = texturieren(new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 0.9 }), SP.brett, 1.2, 0.9);
  for (const k of NISCHEN) {
    const [x, z] = G.welt(k.e, k.q), [nx, nz] = G.welt(k.e + k.n[0], k.q + k.n[1]), dir = Math.atan2(nx - x, nz - z);   // Richtung in die Hangwand
    // 13.12. Nische näher an der Grabenmitte (gemeinsam/graben.mjs NISCHEN): Decke um vor in die Hangwand gerückt (hängt nicht über den Gang), 1,55 m hoch
    const F = G.feld(k.e, k.q).F, tief = 0.75, breit = 1.15, vor = 0.195;
    const unten = F + 1.55, dick = 0.14, [bx, bz] = G.welt(k.e + k.n[0] * vor, k.q + k.n[1] * vor);
    const brett = new THREE.Mesh(new THREE.BoxGeometry(breit, dick, tief), holz); brett.position.set(bx, unten + dick / 2, bz); brett.rotation.y = dir;
    // Erde auf der Decke: oben dem Gelände nach (knapp darüber), seitlich bis auf die Bohlen
    const N = 6, pos = [], idx = [], P = (a, c) => { const e = k.e + k.n[0] * (a + vor) - k.n[1] * c, q = k.q + k.n[1] * (a + vor) + k.n[0] * c; return G.welt(e, q); };
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const [xx, zz] = P(-tief / 2 + tief * i / N, -breit / 2 + breit * j / N); pos.push(xx, Math.max(nh(xx, zz) + 0.05, unten + dick + 0.02), zz); }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, d = a + N + 1; idx.push(a, a + 1, d, a + 1, d + 1, d); }
    const rand = [...Array.from({ length: N + 1 }, (_, j) => j), ...Array.from({ length: N }, (_, i) => (i + 1) * (N + 1) + N), ...Array.from({ length: N }, (_, j) => N * (N + 1) + N - 1 - j), ...Array.from({ length: N - 1 }, (_, i) => (N - 1 - i) * (N + 1))];
    const b0 = pos.length / 3; for (const r of rand) pos.push(pos[r * 3], unten + dick, pos[r * 3 + 2]);
    for (let n = 0; n < rand.length; n++) { const a = rand[n], c = rand[(n + 1) % rand.length], au = b0 + n, cu = b0 + (n + 1) % rand.length; idx.push(a, au, c, c, au, cu); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const haufen = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5e4b33, roughness: 1, side: THREE.DoubleSide }));
    for (const m of [brett, haufen]) { m.castShadow = m.receiveShadow = true; gruppe.add(m); }
    for (const s of [-1, 1]) { const vp = vor - tief / 2 + 0.06, st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 0.12), holz), e = k.e + k.n[0] * vp - k.n[1] * s * (breit / 2 - 0.08), q = k.q + k.n[1] * vp + k.n[0] * s * (breit / 2 - 0.08), [xx, zz] = G.welt(e, q); st.position.set(xx, F + 0.775, zz); st.rotation.y = dir; st.castShadow = true; gruppe.add(st); }   // Stützen vorn
  }
}

export function grabenZeichnen(scene, G, gelaende) {
  const nh = netzHoehe(gelaende), gruppe = new THREE.Group(); gruppe.name = 'uebungsgraben';
  const f = G.form, K = GRABEN_KASTEN;
  f.abschnitte.forEach((s, i) => grabenU.uGrS.value[i].set(...s)); grabenU.uGrN.value = Math.min(MAX_S, f.abschnitte.length);
  f.taschen.forEach((t, i) => grabenU.uGrT.value[i].set(t[0], t[1], t[2], 0)); grabenU.uGrTN.value = Math.min(MAX_T, f.taschen.length);
  const ecken = [[K.e0, K.q0], [K.e1, K.q0], [K.e0, K.q1], [K.e1, K.q1]].map(([e, q]) => G.welt(e, q));
  grabenU.uGrBox.value.set(Math.min(...ecken.map(p => p[0])), Math.min(...ecken.map(p => p[1])), Math.max(...ecken.map(p => p[0])), Math.max(...ecken.map(p => p[1])));
  gruppe.add(innenNetz(G, nh), wallNetz(G, nh));
  deckeBauen(G, nh, gruppe); nischenBauen(G, nh, gruppe);
  const w = Math.atan2(G.ux, G.uz), saecke = KAMPFSTAENDE.map(k => { const [x, z] = G.welt(k.e, k.q - 0.95); return [x, z, w, 0.75, 0.3]; });   // kurze Sandsackreihe auf der Brustwehr vor jedem Kampfstand
  const sand = sandNetz(saecke, (x, z) => gelaende.hoeheAn(x, z) - 0.12, 0.45); if (sand) gruppe.add(sand);
  gruppe.add(tafelBauen(G, gelaende));
  scene.add(gruppe); return gruppe;
}

// 12.12. Grabentafel (Grabenkampf bei Brandl, client/grabenui.mjs): Brett auf zwei Pfosten, Vorderseite zur Schussbahn, mit Grabenskizze
function tafelBild() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 352; const g = c.getContext('2d');
  g.fillStyle = '#2f3a2a'; g.fillRect(0, 0, 512, 352); g.strokeStyle = '#c9b98a'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 336);
  g.fillStyle = '#f1e6c4'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('GRABENKAMPF', 256, 74);
  g.font = '23px sans-serif'; g.fillText('G1 Vorgehen · G2 Drohnen · G3 2 gegen 2', 256, 114);
  // Skizze: Hauptgraben im Zickzack, Verbindungsgraben, Decke (Abschnitt 3) dunkel; Feindseite (−q) unten
  const p = GRABEN_LINIEN[0].p, ast = GRABEN_LINIEN[1].p, e0 = p[0][0], e1 = p.at(-1)[0], q0 = Math.min(...p.map(x => x[1])), sk = 440 / (e1 - e0);
  const xy = ([e, q]) => [36 + (e - e0) * sk, 300 - (q - q0) * sk];
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const l of [p, ast]) { g.strokeStyle = '#8a6b45'; g.lineWidth = 20; g.beginPath(); l.forEach((pt, i) => g[i ? 'lineTo' : 'moveTo'](...xy(pt))); g.stroke(); }
  g.strokeStyle = '#1e2a16'; g.lineWidth = 26; g.beginPath(); g.moveTo(...xy(p[DECKE.abschnitt])); g.lineTo(...xy(p[DECKE.abschnitt + 1])); g.stroke();
  g.fillStyle = '#f1e6c4'; g.font = 'bold 26px sans-serif'; g.fillText('A', ...xy([p[0][0], p[0][1] - 3])); g.fillText('B', ...xy([p.at(-1)[0], p.at(-1)[1] - 3])); g.fillText('B', ...xy([ast[1][0] + 2.2, ast[1][1] - 0.5]));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function tafelBauen(G, gelaende) {
  const [x, z] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q), [fx, fz] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q - 1), t = new THREE.Group();
  t.position.set(x, gelaende.hoeheAn(x, z, 0), z); t.rotation.y = Math.atan2(fx - x, fz - z); t.name = 'grabentafel';
  const holz = texturieren(new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.9 }), SP.brett, 1.2, 0.9), bild = new THREE.MeshStandardMaterial({ map: tafelBild(), roughness: 0.85 });
  const brett = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.05), [holz, holz, holz, holz, bild, holz]); brett.position.y = 1.75; brett.castShadow = true; t.add(brett);
  for (const s of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.08), holz); p.position.set(s, 1.15, -0.06); p.castShadow = true; t.add(p); }
  return t;
}
