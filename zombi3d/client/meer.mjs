// LVL3 Kertsch (24.12.): Wasserspiegel des Meeres (gemeinsam/meer.mjs) als ein Netz aus ZELLE-m-Zellen, nur wo Wasser steht. Tiefe je Ecke → am Ufer durchsichtig, draußen dunkel.
// 26.12. Gregor („Das Schiff hat keinen Schatten, das Meer keine Tiefe, Gischt usw.“), alles im Shader dieses einen Materials:
// - Dünung hebt die Fläche wirklich (GROSS, bis ±0,25 m), darüber Kräuselung aus einem gerechneten Wellenbild (wellenBild) in drei Größen, Böenfelder, in der Ferne rauer statt flimmernd
// - trübes Küstenwasser streut Licht zurück: erst dadurch sieht man Schatten von Schiff und Kränen darauf (vorher fast schwarz)
// - Spiegelung: Himmel (scene.environment, sonst Dunstfarbe → Blau), Rumpf und Aufbau des Frachters (Strahl gegen Umriss) und Kaimauern (wandBild)
// - Schaum: Brandungssäume am flachen Ufer, an Kaimauern und Molen, am Rumpf, Schaumkronen draußen. Spritzer dazu: client/gischt.mjs
import * as THREE from 'three';
import { RAND_U, RAND_KOPF } from './randdunst.mjs';
import { FEGEN } from './schnee.mjs';
import { KAI_H, SCHIFF, kaiStuecke } from '../gemeinsam/hafen.mjs';

const ZELLE = 4, WEIT = 1400, ZEIT = { value: 0 };   // WEIT: das offene Meer reicht so weit über den Kartenrand hinaus
const WAND_M = 2, WAND_WEIT = 12, WAND_INNEN = 4;    // m je Bildpunkt des Wandbilds; Abstände von −WAND_INNEN (unter dem Kai) bis WAND_WEIT m
// Dünung: Richtung x, z, Wellenlänge (m), Höhe (m); Tempo nach der Tiefwasserformel. Auch in client/gischt.mjs (duenung)
export const GROSS = [[0.88, 0.47, 37, 0.10], [0.55, 0.84, 24, 0.07], [0.98, -0.2, 15.5, 0.045]].map(([x, z, l, a]) => { const k = 2 * Math.PI / l; return { x, z, k, w: Math.sqrt(9.81 * k), a }; });
export const duenung = (x, z, t) => GROSS.reduce((s, g) => s + g.a * Math.sin((x * g.x + z * g.z) * g.k + t * g.w), 0);
const gl = v => v.toFixed(4);

// kachelbares Wellenbild: Summe aus WELLEN Sinuswellen mit ganzen Schwingungen je Kachel, bevorzugt in Windrichtung. R, G = Steigung, B = Höhe, A = Schaumnetz (feines Rauschen)
function wellenBild(n = 256, wellen = 70) {
  let saat = 20261; const r = () => (saat = (saat * 16807) % 2147483647) / 2147483647, sin = Float32Array.from({ length: n }, (_, i) => Math.sin(i / n * 2 * Math.PI)), H = new Float32Array(n * n), X = new Float32Array(n * n), Z = new Float32Array(n * n), S = new Float32Array(n * n);
  const summe = (feld, dx, dz, kx, kz, a, p) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const w = kx * i + kz * j + p, k = j * n + i; feld[k] += a * sin[w & (n - 1)]; if (dx) { const c = a * sin[(w + (n >> 2)) & (n - 1)]; dx[k] += c * kx; dz[k] += c * kz; } } };
  for (let i = 0; i < wellen; i++) { const k = 2 + 26 * r() ** 1.7, w = 0.5 + (r() + r() + r() - 1.5) * 1.5, kx = Math.round(k * Math.cos(w)), kz = Math.round(k * Math.sin(w)); if (kx || kz) summe(H, X, Z, kx, kz, 1 / Math.hypot(kx, kz) ** 1.35, Math.floor(r() * n)); }
  for (let i = 0; i < 46; i++) { const k = 3 + 22 * r(), w = r() * 2 * Math.PI; summe(S, null, null, Math.round(k * Math.cos(w)), Math.round(k * Math.sin(w)), 1 / Math.sqrt(k), Math.floor(r() * n)); }
  const max = f => f.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6), mh = max(H), ms = Math.max(max(X), max(Z)), mf = max(S), d = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) { d[k * 4] = 127.5 + 127.5 * X[k] / ms; d[k * 4 + 1] = 127.5 + 127.5 * Z[k] / ms; d[k * 4 + 2] = 127.5 + 127.5 * H[k] / mh; d[k * 4 + 3] = 255 * (1 - Math.min(1, Math.abs(S[k] / mf) * 3.2)); }   // A: helle Fäden dort, wo das Rauschen durch null geht
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// Abstand zur nächsten Kaimauer oder Mole als Bild: R = Abstand (unter dem Kai negativ), G, B = Richtung zur Wand. Ohne Hafen: überall weit weg
export function wandFeld(hafen) {
  const st = kaiStuecke(hafen?.kai).map(k => ({ ...k, seite: (x, z) => -((x - k.a[0]) * k.nx + (z - k.a[1]) * k.nz) }));
  for (const ring of hafen?.molen ?? []) {
    const innen = (x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if (zi > z !== zj > z && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 0.3) st.push({ a, b, L, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, seite: (x, z) => (innen(x, z) ? -1 : 1) }); });
  }
  if (!st.length) return null;
  const R = WAND_WEIT + WAND_M, xs = st.flatMap(s => [s.a[0], s.b[0]]), zs = st.flatMap(s => [s.a[1], s.b[1]]), x0 = Math.floor(Math.min(...xs) - R), z0 = Math.floor(Math.min(...zs) - R), nx = Math.ceil((Math.max(...xs) + R - x0) / WAND_M) + 1, nz = Math.ceil((Math.max(...zs) + R - z0) / WAND_M) + 1;
  const ab = new Float32Array(nx * nz).fill(1e9), d = new Uint8Array(nx * nz * 4); for (let k = 0; k < nx * nz; k++) d.set([255, 128, 128, 255], k * 4);
  for (const s of st) {
    const i0 = Math.max(0, Math.floor((Math.min(s.a[0], s.b[0]) - R - x0) / WAND_M)), i1 = Math.min(nx - 1, Math.ceil((Math.max(s.a[0], s.b[0]) + R - x0) / WAND_M)), j0 = Math.max(0, Math.floor((Math.min(s.a[1], s.b[1]) - R - z0) / WAND_M)), j1 = Math.min(nz - 1, Math.ceil((Math.max(s.a[1], s.b[1]) + R - z0) / WAND_M));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * WAND_M, z = z0 + j * WAND_M, t = Math.max(0, Math.min(s.L, (x - s.a[0]) * s.ux + (z - s.a[1]) * s.uz)), dx = s.a[0] + s.ux * t - x, dz = s.a[1] + s.uz * t - z, q = Math.hypot(dx, dz), k = j * nx + i; if (q >= ab[k] - 1e-6) continue; ab[k] = q;
      const v = s.seite(x, z) < 0 ? -1 : 1, l = q || 1; d[k * 4] = 255 * Math.max(0, Math.min(1, (q * v + WAND_INNEN) / (WAND_WEIT + WAND_INNEN))); d[k * 4 + 1] = 127.5 + 127.5 * v * dx / l; d[k * 4 + 2] = 127.5 + 127.5 * v * dz / l;
    }
  }
  return { d, nx, nz, x0, z0, stuecke: st, an: (x, z) => { const i = Math.round((x - x0) / WAND_M), j = Math.round((z - z0) / WAND_M); return i < 0 || j < 0 || i >= nx || j >= nz ? WAND_WEIT : d[(j * nx + i) * 4] / 255 * (WAND_WEIT + WAND_INNEN) - WAND_INNEN; } };
}

const KOPF = `
varying float vTief; varying vec3 vWw; uniform float uWZeit, uMeerY;
${RAND_KOPF}
// Dünung an einer Stelle: x = Höhe, yz = Steigung
vec3 mGross(vec2 q) { vec3 s = vec3(0.0); float a;
${GROSS.map(g => ` a = dot(q, vec2(${gl(g.x)}, ${gl(g.z)})) * ${gl(g.k)} + uWZeit * ${gl(g.w)}; s += vec3(sin(a), vec2(${gl(g.x)}, ${gl(g.z)}) * (cos(a) * ${gl(g.k)})) * ${gl(g.a)};`).join('\n')}
 return s; }`;
const VERTEX = `#include <begin_vertex>
 vTief = aTief; vWw = (modelMatrix * vec4(position, 1.0)).xyz;
 { vec2 r = min(vWw.xz - uWeltRand.xy, uWeltRand.zw - vWw.xz);   // am Kartenrand (gröberes Netz der Kulisse) und auf kleinen Seen liegt die Fläche still
   float heb = smoothstep(2.0, 60.0, min(r.x, r.y)) * (1.0 - step(0.3, abs(position.y - uMeerY))), h = mGross(vWw.xz).x * heb; transformed.y += h; vTief += h; vWw.y += h; }`;
const FARBE = `#include <color_fragment>
 vec2 mQ = vWw.xz; float mPx = max(length(dFdx(mQ)), length(dFdy(mQ))), mSee = step(0.3, abs(vWw.y - uMeerY) - 0.35), mSturm = uFegen.z; vec3 mG = mGross(mQ) * (1.0 - 0.85 * mSee);
 vec4 w1 = texture2D(tWellen, mQ / 23.0 + uWZeit * vec2(0.024, 0.013)), w2 = texture2D(tWellen, vec2(0.8 * mQ.x + 0.6 * mQ.y, 0.8 * mQ.y - 0.6 * mQ.x) / 8.7 + uWZeit * vec2(0.052, -0.021)), w3 = texture2D(tWellen, vec2(0.6 * mQ.x - 0.8 * mQ.y, 0.6 * mQ.y + 0.8 * mQ.x) / 2.9 + uWZeit * vec2(-0.09, 0.07));
 float mBoe = smoothstep(0.3, 0.72, texture2D(tWellen, mQ / 310.0 + uWZeit * vec2(0.0021, 0.0012)).b), mWind = mix(0.55, 1.2, mBoe) * (1.0 + 0.9 * mSturm) * (1.0 - 0.55 * mSee);   // ruhigere und bewegtere Felder
 vec2 s2 = w2.rg * 2.0 - 1.0, s3 = w3.rg * 2.0 - 1.0;
 vec2 mSt = mG.yz * 1.5 + ((w1.rg * 2.0 - 1.0) * 0.17 + vec2(0.8 * s2.x - 0.6 * s2.y, 0.8 * s2.y + 0.6 * s2.x) * 0.19 + vec2(0.6 * s3.x + 0.8 * s3.y, 0.6 * s3.y - 0.8 * s3.x) * 0.15) * mWind;
 // Abstände: Kaimauer/Mole (Bild) und Rumpf des Frachters (Umriss auf der Wasserlinie)
 vec4 mWa = vec4(${gl(WAND_WEIT)}, 0.0, 0.0, 0.0); { vec2 wu = (mQ - uWandR.xy) * uWandR.zw; if (all(greaterThan(wu, vec2(0.0))) && all(lessThan(wu, vec2(1.0)))) { vec4 b = texture2D(tWand, wu); mWa = vec4(b.r * ${gl(WAND_WEIT + WAND_INNEN)} - ${gl(WAND_INNEN)}, b.gb * 2.0 - 1.0, 0.0); } }
 vec2 mD = mQ - uSchiff.xy, mL = vec2(dot(mD, uSchiff.zw), mD.x * uSchiff.w - mD.y * uSchiff.z);   // längs (Bug +), quer
 float mRumpf = 50.0; if (uSchiffH > -900.0) { float b = 9.6 - 0.215 * max(mL.x - 22.0, 0.0) - 0.33 * max(-30.0 - mL.x, 0.0); mRumpf = max(abs(mL.y) - max(b, 0.0), max(mL.x - 56.9, -58.8 - mL.x)); mRumpf += 60.0 * step(uSchiffH, -4.6); }
 float mT = max(vTief, 0.0), hoch = clamp(0.5 + mG.x * 2.2 + (w1.b - 0.5) * 0.7 * mWind, 0.0, 1.0);
 // Farbe des trüben Wassers: Sand am Ufer, grün, draußen dunkles Blaugrün; Wellenkämme heller
 vec3 mF = mix(mix(vec3(0.120, 0.118, 0.080), vec3(0.056, 0.080, 0.068), smoothstep(0.1, 1.3, mT)), vec3(0.021, 0.042, 0.049), smoothstep(1.0, 5.0, mT));
 mF *= mix(0.72, 1.32, hoch); mF += vec3(0.004, 0.014, 0.012) * smoothstep(0.62, 0.95, hoch);
 // Schaum
 float netz1 = texture2D(tWellen, mQ / 4.3 + s2 * 0.02 + uWZeit * vec2(0.011, 0.006)).a, netz2 = texture2D(tWellen, mQ.yx / 1.7 - s3 * 0.02 - uWZeit * vec2(0.017, -0.008)).a, fern = smoothstep(0.02, 0.35, mPx), netz = mix(max(netz1 * 0.85, netz2) * (0.45 + 0.55 * netz1), 0.42, fern), fleck = texture2D(tWellen, mQ / 11.0 + 0.37).b;
 float saum = sin(mT * 8.5 + uWZeit * 0.95 + fleck * 7.0), mS = max(smoothstep(0.35, 0.98, saum) * (1.0 - smoothstep(0.25, 0.95, mT)) * 0.75, 1.0 - smoothstep(0.015, 0.09 + 0.05 * fleck, mT)) * smoothstep(-0.02, 0.02, vTief) * mix(1.0, 0.35, mSee);
 float mR = min(mWa.x + 0.12, mRumpf + 0.1), schwapp = 0.75 + 1.4 * mG.x + 0.5 * (fleck - 0.5); mS = max(mS, max((1.0 - smoothstep(0.05, 0.42 * schwapp + 0.12, mR)) * (0.55 + 0.5 * netz1), 0.34 * (1.0 - smoothstep(0.4, 3.0 * schwapp + 0.5, mR)) * smoothstep(0.35, 0.8, netz1) * smoothstep(0.38, 0.62, fleck)) * step(-0.6, mR));
 mS = clamp(mS * smoothstep(0.05, 0.6, netz + mS * 0.55), 0.0, 1.0);
 // Schaumkronen: kurze Fetzen quer zum Wind auf den höchsten Kämmen, zerrissen vom Schaumnetz; im Hafenbecken weniger als draußen
 { vec2 kq = vec2(dot(mQ, vec2(0.88, 0.47)), dot(mQ, vec2(-0.47, 0.88))); float zug = texture2D(tWellen, vec2(kq.x / 9.0 + uWZeit * 0.12, kq.y / 34.0)).b, berg = w1.b * 0.5 + mG.x * 0.9 + mBoe * 0.14 + 0.12 * mSturm;
   float kr = smoothstep(0.62, 0.76, zug) * smoothstep(0.42, 0.58, berg) * smoothstep(0.36, 0.58, w2.b) * smoothstep(1.5, 4.0, mT) * smoothstep(4.0, 26.0, mR + 16.0 * step(${gl(WAND_WEIT)}, mR)) * (1.0 - mSee);
   mS = max(mS, kr * mix(smoothstep(0.30, 0.85, netz2 * 0.75 + netz1 * 0.35 + kr * 0.2), 0.5, fern) * 0.8); }
 diffuseColor.rgb = mix(mF, vec3(0.62, 0.66, 0.66), mS);
 diffuseColor.a = max(smoothstep(0.0, 1.35, vTief) * 0.97, mS * 0.92 * smoothstep(-0.03, 0.0, vTief));`;
const NORMALE = `#include <normal_fragment_begin>
 { mSt *= 1.0 - 0.6 * mS; vec3 nW = normalize(vec3(-mSt.x, 1.0, -mSt.y)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
   vec3 blick = (vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz;   // vom Wasser zum Auge (Welt)
   float weite = smoothstep(0.015, 1.1, mPx), auf = clamp(dot(blick, nW), 0.0, 1.0), fr = 0.02 + 0.98 * pow(1.0 - auf, 5.0) * mix(1.0, 0.62, weite); roughnessFactor = mix(mix(0.11, 0.36, weite), 0.9, mS);
   vec3 R = reflect(-blick, nW); R.y = abs(R.y) + 0.015; R = normalize(R); vec3 himmel;
   #ifdef USE_FOG
     vec3 dunstF = fogColor;
   #else
     vec3 dunstF = vec3(0.6, 0.65, 0.7);
   #endif
   #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
     himmel = textureCubeUV(envMap, R, mix(0.08, 0.4, weite)).rgb;
   #else
     himmel = mix(dunstF, dunstF * vec3(0.36, 0.52, 0.8), 1.0 - exp(-R.y * 4.2));
   #endif
   vec3 sonneW = vec3(0.0, 1.0, 0.0), sonneF = vec3(0.0);
   #if NUM_DIR_LIGHTS > 0
     sonneW = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz; sonneF = directionalLights[0].color;
   #endif
   // Kaimauer: trifft der gespiegelte Strahl die Wand unterhalb ihrer Krone?
   float zu = dot(R.xz, mWa.yz); if (mWa.x > 0.0 && mWa.x < ${gl(WAND_WEIT - 1)} && zu > 0.02) { float h = mWa.x * R.y / zu; vec3 n = vec3(-mWa.y, 0.0, -mWa.z); himmel = mix(himmel, vec3(0.25, 0.24, 0.205) * smoothstep(-0.2, 0.7, h) * (dunstF * 0.55 + sonneF * 0.3 * max(dot(n, sonneW), 0.0)), 1.0 - smoothstep(${gl(KAI_H - 0.25)}, ${gl(KAI_H + 0.2)}, h)); }
   // Frachter: Strahl gegen den Umriss (Rumpf bis zur Reling, Aufbau achtern)
   if (uSchiffH > -900.0 && mRumpf < 75.0) {
     vec3 d = vec3(dot(R.xz, uSchiff.zw), R.x * uSchiff.w - R.z * uSchiff.z, R.y); vec2 o = mL; float t0 = 0.0, t1 = 160.0; vec2 nT = vec2(0.0);
${[[1, 0, 57], [-1, 0, 61.2], [0, 1, 9.6], [0, -1, 9.6], [0.19, 0.98, 14.75], [0.19, -0.98, 14.75], [0.42, 0.907, 25.9], [0.42, -0.907, 25.9]].map(([a, b, c]) => `     { float n = dot(d.xy, vec2(${gl(a)}, ${gl(b)})), e = ${gl(c)} - dot(o, vec2(${gl(a)}, ${gl(b)})); if (n < -1e-4) { float s = e / n; if (s > t0) { t0 = s; nT = vec2(${gl(a)}, ${gl(b)}); } } else if (n > 1e-4) t1 = min(t1, e / n); else if (e < 0.0) t1 = -1.0; }`).join('\n')}
     if (t0 < t1 && t0 > 0.0) { float h = t0 * d.z - uSchiffH, u = o.x + d.x * t0; vec3 n = vec3(nT.x * uSchiff.z + nT.y * uSchiff.w, 0.0, nT.x * uSchiff.w - nT.y * uSchiff.z); float s = max(dot(n, sonneW), 0.0), kante = mix(${gl(SCHIFF.deck + 1)}, ${gl(SCHIFF.heck + 1)}, 1.0 - step(${gl(SCHIFF.heckAb)}, u)) + 3.2 * smoothstep(34.0, 60.0, u);
       vec3 li = dunstF * 0.5 + sonneF * 0.3 * s, f = mix(vec3(0.16, 0.022, 0.024), vec3(0.30, 0.31, 0.30), step(kante, h)); float da = 1.0 - smoothstep(-0.15, 0.25, h - mix(kante, 19.0, step(-55.0, u) * step(u, -30.0))); himmel = mix(himmel, f * li, da); }
   }
   totalEmissiveRadiance += himmel * fr * (1.0 - 0.9 * mS) * diffuseColor.a; }`;

function wasser(meerY, hafen) {
  const w = wandFeld(hafen), bild = w ? new THREE.DataTexture(w.d, w.nx, w.nz, THREE.RGBAFormat) : new THREE.DataTexture(new Uint8Array([255, 128, 128, 255]), 1, 1, THREE.RGBAFormat); bild.magFilter = bild.minFilter = THREE.LinearFilter; bild.needsUpdate = true;
  const u = { uWZeit: ZEIT, uWeltRand: RAND_U, uFegen: FEGEN, uMeerY: { value: meerY }, tWellen: { value: wellenBild() }, tWand: { value: bild }, uWandR: { value: w ? new THREE.Vector4(w.x0 - WAND_M / 2, w.z0 - WAND_M / 2, 1 / (w.nx * WAND_M), 1 / (w.nz * WAND_M)) : new THREE.Vector4(-1e6, -1e6, 1, 1) }, uSchiff: { value: new THREE.Vector4(0, 0, 0, 1) }, uSchiffH: { value: -999 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); mat.userData.u = u; mat.userData.wand = w;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTief;' + KOPF).replace('#include <begin_vertex>', VERTEX);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tWellen, tWand; uniform vec4 uWandR, uSchiff, uFegen; uniform float uSchiffH;' + KOPF).replace('#include <color_fragment>', FARBE).replace('#include <normal_fragment_begin>', NORMALE)
      .replace('#include <lights_fragment_maps>', '')   // der Himmel spiegelt sich schon in NORMALE (samt Schiff und Mauer davor)
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n #ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, randFern(vWw.xz));\n #endif');
  };
  mat.customProgramCacheKey = () => 'meer2'; return mat;
}
// Lage des Frachters aus der Szene (sinkt, läuft aus: client/schiffklient.mjs)
function schiffLage(scene, u, meer) {
  const d = u.dreh ??= scene.getObjectByName('schiffdreh') ?? null; if (!d || !d.visible) { u.uSchiffH.value = -999; return; }
  const w = d.children[0]?.rotation.y ?? 0; u.uSchiff.value.set(d.position.x, d.position.z, Math.sin(w), Math.cos(w)); u.uSchiffH.value = d.position.y - meer;
}
const geometrie = (p, tief, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTief', new THREE.Float32BufferAttribute(tief, 1)); g.setIndex(ix); g.setAttribute('normal', new THREE.Float32BufferAttribute(tief.flatMap(() => [0, 1, 0]), 3)); g.computeBoundingSphere(); return g; };

export function meerZeichnen(scene, gelaende, hafen = null) {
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
  const mat = wasser(meer, hafen), lage = mat.userData.u, netz = new THREE.Mesh(geometrie(p, tief, ix), mat); netz.name = 'meer'; netz.receiveShadow = true; netz.renderOrder = 1; netz.onBeforeRender = (_r, sz) => { ZEIT.value = performance.now() / 1000; schiffLage(sz, lage, meer); };   // sz: die echte Szene (scene ist beim Laden nur eine Hülle, client/spiel.mjs staffel)
  netz.userData.innen = innen; netz.userData.wand = mat.userData.wand; scene.add(netz); for (const s of gelaende.seen ?? []) seeZeichnen(scene, gelaende, s, mat); return netz;
}
// 25.12. kleiner See (meta.seen): eigener Spiegel, 2-m-Zellen im Kasten, gleiches Wasser wie das Meer
function seeZeichnen(scene, gelaende, { y, kasten: [x0, z0, x1, z1] }, mat) {
  const Z = 2, nx = Math.ceil((x1 - x0) / Z), nz = Math.ceil((z1 - z0) / Z), p = [], tief = [], ix = [], nr = new Map(), an = (i, j) => y - gelaende.grundAn(x0 + i * Z, z0 + j * Z);
  const ecke = (i, j) => { const k = j * (nx + 1) + i; let n = nr.get(k); if (n === undefined) { nr.set(k, n = tief.length); p.push(x0 + i * Z, y, z0 + j * Z); tief.push(an(i, j) * 1.6); } return n; };   // · 1,6: das flache Wasser soll nicht glasklar sein
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (Math.max(an(i, j), an(i + 1, j), an(i, j + 1), an(i + 1, j + 1)) > 0) { const a = ecke(i, j), b = ecke(i + 1, j), c = ecke(i, j + 1), d = ecke(i + 1, j + 1); ix.push(a, c, b, b, c, d); }
  if (!ix.length) return;
  const m = new THREE.Mesh(geometrie(p, tief, ix), mat); m.name = 'see'; m.receiveShadow = true; m.renderOrder = 1; m.onBeforeRender = () => { ZEIT.value = performance.now() / 1000; }; scene.add(m);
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
  const m = new THREE.Mesh(geometrie(p, tief, ix), netz.material); m.name = 'meerAussen'; m.renderOrder = 1; scene.add(m); return m;
}
