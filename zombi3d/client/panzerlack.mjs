// Militärfahrzeuge aus der Nähe (Gregor 17.12.: „Grafik der Panzer ist auch nicht fertig“): Schlamm und Staub, Regenschlieren, abgeplatzter Lack an den Kanten,
// Schweißnähte in den Kehlen. Die Kanten kommen aus der Geometrie selbst: Beim Laden wird je Dreieck der Abstand zu seinen drei Kanten (in Metern) und deren Art
// (vorspringend, Kehle, glatt) als Ecken-Attribut abgelegt; der Werkstoff zeichnet daraus Abplatzer und Nähte. Kosten nur nahe am Fahrzeug (Ausblendung ab 30 m).
// Räder und Anbauteile: client/panzerteile.mjs. Fernmodell: nur Schmutz, keine Kanten. Auf dem Tablet bleibt der Werkstoff einfach.
import * as THREE from 'three';
import { raederErsetzen, anbauen } from './panzerteile.mjs';

const OHNE = /netz|abzeichen|optik|glas|bulb|warn|licht|loch/i, GLATT = /^(rolle_|rad_|kette_)/;
// je Art: ohne = Werkstoffe ohne Alterung (Lampen, Scheiben), farbe = Grundfarbe ersetzen, ton = Textur umfärben
export const LACKDATEN = {
  boxer: { ohne: ['Material.005', 'Material.008', 'Material.010'], farbe: { 'Material.003': 0x24271f, 'Material.011': 0x24271f } },
  skyranger: { ohne: ['Material.005', 'Material.008', 'Material.010'], farbe: { 'Material.003': 0x24271f, 'Material.011': 0x24271f } },
  t80: { ohne: ['Materiale.007', 'L_bulb_2__0'], farbe: { 'Materiale.001': 0x34312c, 'Materiale.002': 0x191a18 } },
  btr82: { ton: { material_0: [1.0, 0.9, 0.6], material_1: [1.0, 0.92, 0.68], material_2: [1.0, 0.92, 0.62], material_3: [1.0, 0.92, 0.62] } },
  leopard: {}, puma: {}, marder: {}, pzh: {}, bueffel: {},
};
export const KANTE_AB = Math.cos(33 * Math.PI / 180);   // ab diesem Knick gilt eine Kante als scharf

const GLSL_V = `
attribute vec3 aPz; attribute vec3 aKd; attribute vec3 aKa;
varying vec3 vPz; varying vec3 vKd; flat varying vec3 vKa;
`;
const GLSL_F = `
varying vec3 vPz; varying vec3 vKd; flat varying vec3 vKa;
float plBlank = 0.0, plSchmutz = 0.0, plHoch = 0.0;
float plH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float plN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(plH(i), plH(i + vec3(1,0,0)), f.x), mix(plH(i + vec3(0,1,0)), plH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(plH(i + vec3(0,0,1)), plH(i + vec3(1,0,1)), f.x), mix(plH(i + vec3(0,1,1)), plH(i + vec3(1,1,1)), f.x), f.y), f.z); }
const mat3 plR = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float plF(vec3 p) { float a = plN(p); p = plR * p * 2.03; a = a * 0.5 + plN(p) * 0.28; p = plR * p * 2.11; return a + plN(p) * 0.22; }
void panzerAlter(inout vec3 c, float weit) {
  float nah = 1.0 - smoothstep(14.0, 30.0, weit), sehrNah = 1.0 - smoothstep(5.0, 12.0, weit);
  vec3 p = vPz + 40.0, n = cross(dFdx(vPz), dFdy(vPz)); n /= max(length(n), 1e-9);
  float oben = smoothstep(0.45, 0.9, n.y), seite = 1.0 - smoothstep(0.3, 0.75, abs(n.y));
  p = plR * p; float g = plN(p * 1.3), m = plF(p * 3.1), f = plF(p * 13.0); p = vPz + 40.0;
  // ausgeblichener Lack, wolkig
  c *= 0.86 + 0.34 * g; c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.05, 1.0, 0.86), 0.12 + 0.12 * m);
  c *= 1.0 + (plN(p * 190.0) - 0.5) * 0.22 * sehrNah;   // Körnung aus nächster Nähe
  // Kanten: vorspringend → Lack ab, Kehle → Naht und Schmutz
  vec3 vor = step(0.5, vKa), kehle = step(0.25, -vKa), lang = step(0.75, -vKa);
  vec3 dv = mix(vec3(9.0), vKd, vor), dk = mix(vec3(9.0), vKd, kehle), dl = mix(vec3(9.0), vKd, lang);
  float kv = min(dv.x, min(dv.y, dv.z)), kk = min(dk.x, min(dk.y, dk.z)), kl = min(dl.x, min(dl.y, dl.z));
  float abrieb = 0.004 + 0.03 * smoothstep(0.42, 0.72, m * 0.6 + f * 0.4) * (0.35 + g);
  float ab = (1.0 - smoothstep(abrieb * 0.7, abrieb, kv)) * smoothstep(0.3, 0.5, f * 0.5 + m * 0.5);
  float hof = (1.0 - smoothstep(abrieb, abrieb + 0.018, kv)) * (1.0 - ab);
  // Kratzer und Steinschläge in der Fläche
  float k = plN(p * vec3(14.0, 47.0, 14.0)), st = plN(plR * p * 61.0) * smoothstep(0.5, 0.68, m);
  ab = max(ab, smoothstep(0.80, 0.84, k * 0.55 + f * 0.5) * 0.7); ab = max(ab, smoothstep(0.66, 0.72, st) * sehrNah * 0.8);
  c = mix(c, c * 1.5 + 0.015, hof * 0.55 * nah);
  float rost = smoothstep(0.52, 0.72, m) * 0.75;
  c = mix(c, mix(vec3(0.135, 0.13, 0.12), vec3(0.075, 0.042, 0.025), rost), ab * nah); plBlank = ab * nah * (1.0 - rost);
  // Rost- und Regenschlieren an den Seiten
  float lauf = plN(vec3(p.x * 13.0, p.y * 0.8, p.z * 13.0)); c = mix(c, vec3(0.10, 0.075, 0.05), seite * smoothstep(0.62, 0.9, lauf) * 0.4);
  // Schweißraupe in langen Kehlen, sonst nur Dreck in der Ecke
  float raupe = (1.0 - smoothstep(0.009, 0.014, kl)) * sehrNah; plHoch = raupe * (0.5 + 0.5 * sin((p.x + p.y * 0.9 + p.z) * 330.0)) * 0.004 * step(0.0005, kl);
  c = mix(c, c * 0.72 + 0.012, raupe * 0.8);
  float ecke = 1.0 - smoothstep(0.0, 0.05 + 0.07 * m, kk);
  // Staub von oben, Schlamm von unten
  float staub = oben * (0.22 + 0.4 * smoothstep(0.35, 0.75, g * 0.6 + m * 0.4)), hoch = vPz.y + (g - 0.5) * 0.9 + (m - 0.5) * 0.35;
  float schlamm = (1.0 - smoothstep(0.25, 1.35, hoch)); schlamm = smoothstep(0.0, 0.55, schlamm - 0.75 * smoothstep(0.62, 0.36, m * 0.55 + f * 0.45)) * 0.88 + schlamm * 0.1;
  float spritzer = smoothstep(0.68, 0.74, plN(plR * p * 31.0) * 0.6 + f * 0.4) * (1.0 - smoothstep(0.8, 1.8, hoch)) * 0.75 * nah;
  schlamm = max(schlamm, spritzer);
  c = mix(c, vec3(0.185, 0.155, 0.112) * (0.8 + 0.4 * f), max(staub, ecke * 0.6 * nah));
  c = mix(c, mix(vec3(0.085, 0.060, 0.038), vec3(0.19, 0.145, 0.095), smoothstep(0.3, 0.7, g * 0.5 + f * 0.5)), schlamm);
  plHoch += (schlamm * f * 0.006 + f * oben * 0.0012) * sehrNah; plBlank *= 1.0 - schlamm; plSchmutz = max(schlamm, staub);
}
vec3 plBeule(vec3 pos, vec3 N, float h, float fd) {
  vec3 sx = dFdx(pos), sy = dFdy(pos), a = cross(sy, N), b = cross(N, sx); float det = dot(sx, a) * fd;
  vec3 gr = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * N - gr);
}
`;
export function lackWerkstoff(m) {
  if (m.userData.panzerlack) return m; m.userData.panzerlack = true;
  const vorher = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = function (sh, r) {
    vorher?.call(this, sh, r);
    sh.vertexShader = GLSL_V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPz = aPz; vKd = aKd; vKa = aKa;');
    sh.fragmentShader = GLSL_F + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat plWeit = length(vViewPosition); panzerAlter(diffuseColor.rgb, plWeit);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(max(roughnessFactor, 0.62), 0.4, plBlank), 0.97, plSchmutz);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(min(metalnessFactor, 0.35) * (1.0 - plSchmutz), 0.75, plBlank);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (plWeit < 12.0) normal = plBeule(-vViewPosition, normal, plHoch, faceDirection);');
  };
  m.customProgramCacheKey = () => 'panzerlack1' + (key?.() ?? ''); m.needsUpdate = true; return m;
}

// Geometrie mit aPz (Ruhelage in Metern, y = 0 am Boden, vorn +z) und, wenn kanten, aKd/aKa je Dreieck (dann ohne Index)
export function kantenGeometrie(geo, lage, kanten = true) {
  const g = kanten && geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, n = p.count, P = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) v.fromBufferAttribute(p, i).applyMatrix4(lage).toArray(P, i * 3);
  g.setAttribute('aPz', new THREE.BufferAttribute(P, 3)); if (!kanten) return g;
  const T = n / 3 | 0, ids = new Int32Array(n), merk = new Map(), D = new Float32Array(n * 3), A = new Int8Array(n * 3), N = new Float32Array(T * 3), R = w => Math.round(w * 1000) + 32768;
  for (let i = 0; i < n; i++) { const k = (R(P[i * 3]) * 65536 + R(P[i * 3 + 1])) * 65536 + R(P[i * 3 + 2]); let d = merk.get(k); if (d === undefined) merk.set(k, d = merk.size); ids[i] = d; }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), E = new Map(), W = merk.size, flach = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    const o = t * 3; a.fromArray(P, o * 3); b.fromArray(P, o * 3 + 3); c.fromArray(P, o * 3 + 6);
    e.subVectors(b, a).cross(v.subVectors(c, a)); const F = e.length(); flach[t] = F; if (F > 1e-12) e.divideScalar(F); e.toArray(N, t * 3);
    for (let q = 0; q < 3; q++) {   // Kante q liegt der Ecke q gegenüber
      const i = o + (q + 1) % 3, j = o + (q + 2) % 3, l = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
      D[(o + q) * 3 + q] = l > 1e-9 ? F / l : 0;
      const x = Math.min(ids[i], ids[j]), y = Math.max(ids[i], ids[j]); if (x === y) continue; const k = x * W + y, z = E.get(k); if (z) z.push(o + q, l); else E.set(k, [o + q, l]);
    }
  }
  for (const z of E.values()) {
    let art = 0; const l = z[1];
    if (z.length === 2) art = 60;   // freier Blechrand: nur halb so oft blank
    else if (z.length === 4) {
      const s = z[0], r = z[2], t = s / 3 | 0, u = r / 3 | 0, cos = N[t * 3] * N[u * 3] + N[t * 3 + 1] * N[u * 3 + 1] + N[t * 3 + 2] * N[u * 3 + 2];
      const i = t * 3 + (s % 3 + 1) % 3, h = (P[r * 3] - P[i * 3]) * N[t * 3] + (P[r * 3 + 1] - P[i * 3 + 1]) * N[t * 3 + 1] + (P[r * 3 + 2] - P[i * 3 + 2]) * N[t * 3 + 2];
      if (cos < KANTE_AB && cos > -0.985) art = h > 0 ? (l > 0.15 ? -127 : -64) : 127;
    }
    if (art) for (let q = 0; q < z.length; q += 2) { const t = z[q] / 3 | 0, s = z[q] % 3; for (let w = 0; w < 3; w++) A[(t * 3 + w) * 3 + s] = art; }
  }
  g.setAttribute('aKd', new THREE.BufferAttribute(D, 3)); g.setAttribute('aKa', new THREE.BufferAttribute(A, 3, true)); return g;
}

// Ein geladenes Militärmodell altern lassen. lage = { f, x, y, z } wie modellLage (client/weltobjekte.mjs)
export function panzerLack(szene, art, lage, { voll = true, fern = false } = {}) {
  const d = LACKDATEN[art]; if (!d) return szene;
  szene.updateMatrixWorld(true); const M = new THREE.Matrix4().makeScale(lage.f, lage.f, lage.f).setPosition(lage.x, lage.y, lage.z).multiply(new THREE.Matrix4().copy(szene.matrixWorld).invert()), L = new THREE.Matrix4();
  szene.userData.grundmass = new THREE.Box3().setFromObject(szene);   // ohne Anbauteile: die zählen nicht zur Länge (modellLage)
  raederErsetzen(szene, art, M, voll); anbauen(szene, art, M, fern); szene.updateMatrixWorld(true);
  const fertig = new Set();
  szene.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material)) return; const m = o.material;
    if (!fertig.has(m)) { fertig.add(m); const F = d.farbe?.[m.name], T = d.ton?.[m.name]; if (F !== undefined) m.color.setHex(F); if (T) m.color.setRGB(...T); if (voll && !OHNE.test(m.name) && !d.ohne?.includes(m.name)) lackWerkstoff(m); }
    if (!m.userData.panzerlack || o.name === 'kettenglieder') return;   // die Kettenglieder bringen aPz selbst mit
    let glatt = false; for (let q = o; q && q !== szene; q = q.parent) if (GLATT.test(q.name)) glatt = true;
    o.geometry = kantenGeometrie(o.geometry, L.multiplyMatrices(M, o.matrixWorld), !glatt && !fern);
  });
  return szene;
}
