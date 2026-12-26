// 24.12. Weizen, Raps, Klatschmohn und Schlammseen (gemeinsam/felder.mjs). Nah stehen Halme: Kacheln von 8 × 8 m mit gekreuzten, durchbrochenen Bildern, im Wind bewegt, mit dem Abstand weniger und
// breiter; dahinter ein Kronendach je Feld (Netz in Halmhöhe, zum Feldrand hin abfallend), das vor der Kamera punktweise ausblendet. Panzerspuren und Trichter drücken den Bestand nieder.
import * as THREE from 'three';
import { FRUCHT, FELD_ZELLE, rausch } from '../gemeinsam/felder.mjs';
import { SPAREN } from './sparen.mjs';

const TEIL = 8, WEITE = SPAREN ? 24 : 46, MENGE = SPAREN ? 190 : 470, VOLL = 11, JE_BILD = 5, BLUETEN_BIS = 260, STUFEN = [[0, 1], [16, 0.66], [28, 0.42]];
const ART = { weizen: { felder: [0, 1], breit: 0.62, hoch: FRUCHT.weizen.hoehe }, raps: { felder: [2, 3], breit: 0.66, hoch: FRUCHT.raps.hoehe }, mohn: { felder: [4, 5], breit: 0.5, hoch: 0.52 },
  halm: { felder: [0, 1], breit: 0.62, hoch: FRUCHT.halm.hoehe }, gras: { felder: [6, 6], breit: 0.62, hoch: FRUCHT.gras.hoehe }, stroh: { felder: [7, 7], breit: 0.62, hoch: FRUCHT.stroh.hoehe } };   // 26.12. Streifen am Straßenrand (gemeinsam/hochgras.mjs)
const zuf = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---- Bildtafel 4 × 2 (je 256 px): durchsichtige Punkte behalten die mittlere Farbe, sonst bekämen die Halme in der Ferne dunkle Säume
function tafel() {
  const G = 256, c = document.createElement('canvas'); c.width = G * 4; c.height = G * 2; const g = c.getContext('2d', { willReadFrequently: true }), r = zuf(77);
  const strich = (x0, y0, x1, y1, bx, w0, w1, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(x0 - w0, y0); g.quadraticCurveTo(x0 + bx - w0, (y0 + y1) / 2, x1 - w1, y1); g.lineTo(x1 + w1, y1); g.quadraticCurveTo(x0 + bx + w0, (y0 + y1) / 2, x0 + w0, y0); g.fill(); };
  const oval = (x, y, a, b, w, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, w, 0, 7); g.fill(); }, ton = (h, s, l, d = 0) => `hsl(${h + (r() - 0.5) * 10},${s}%,${l + (r() - 0.5) * 12 + d}%)`;
  for (let k = 0; k < 8; k++) {
    g.save(); g.beginPath(); g.rect(k % 4 * G, Math.floor(k / 4) * G, G, G); g.clip(); g.translate(k % 4 * G, Math.floor(k / 4) * G);
    if (k < 2) {   // Weizen im Mai: grüne Halme, blaugrüne Blätter, gelbgrüne Ähren mit Grannen
      for (let i = 0; i < 26; i++) { const x = 14 + r() * 228, h = 120 + r() * 90, l = (r() - 0.5) * 60; strich(x, 256, x + l, 256 - h, l * 0.1, 5, 0.6, ton(98, 28, 27)); }
      for (let i = 0; i < 19; i++) { const x = 16 + (i + r()) * 12, y = 20 + r() * 46, l = (r() - 0.5) * 20; strich(x, 256, x + l, y + 18, 0, 2.6, 1.8, ton(86, 28, 36)); g.save(); g.translate(x + l, y + 20); g.rotate(l * 0.012 + (r() - 0.5) * 0.25); for (let q = 0; q < 6; q++) oval((q % 2 ? 2 : -2), -q * 6, 4.2, 5.4, q % 2 ? 0.4 : -0.4, ton(69, 30, 45)); g.strokeStyle = ton(64, 28, 55); g.lineWidth = 1.3; for (let q = 0; q < 5; q++) { g.beginPath(); g.moveTo(0, -26); g.lineTo((q - 2) * 5, -47 - r() * 8); g.stroke(); } g.restore(); }
    } else if (k < 4) {   // Raps: verzweigte Stängel, bläuliche Blätter, leuchtend gelbe Dolden
      for (let i = 0; i < 16; i++) { const x = 14 + r() * 228, y = 110 + r() * 120; oval(x, y, 7 + r() * 7, 18 + r() * 14, (r() - 0.5) * 2, ton(128, 24, 30)); }
      for (let i = 0; i < 9; i++) { const x = 18 + (i + r() * 0.8) * 26, y = 34 + r() * 34, l = (r() - 0.5) * 18; strich(x, 256, x + l, y, 0, 3.2, 2, ton(98, 34, 36)); for (let a = 0; a < 5; a++) { const ya = y + 8 + a * 17 * r() + a * 6, xa = x + l + (r() - 0.5) * 46; strich(x + l * 0.6, ya + 44, xa, ya, 0, 1.8, 1.2, ton(90, 36, 38)); for (let q = 0; q < 13; q++) oval(xa + (r() - 0.5) * 22, ya + (r() - 0.5) * 20, 3.6 + r() * 1.8, 3.2 + r() * 1.4, r() * 3, ton(52, 80, 46)); } for (let q = 0; q < 16; q++) oval(x + l + (r() - 0.5) * 24, y + (r() - 0.6) * 22, 4 + r() * 2, 3.6 + r() * 1.4, r() * 3, ton(53, 84, 49)); }
    } else if (k > 5) {   // hohes Gras: lange, überhängende Blätter, darüber lockere Rispen; 6 grün (Mai), 7 trocken (Winter)
      const d = k === 7, blatt = () => (d ? ton(42, 21, 47) : ton(84, 32, 34)), halm = () => (d ? ton(44, 23, 57) : ton(74, 28, 43)), rispe = () => (d ? ton(38, 21, 50) : ton(58, 26, 50));
      for (let i = 0; i < 46; i++) { const x = 8 + r() * 240, h = 90 + r() * 120, l = (r() - 0.5) * 90; strich(x, 256, x + l, 256 - h, -l * 0.35, 3.4, 0.4, blatt()); }
      for (let i = 0; i < 17; i++) { const x = 14 + (i + r()) * 13.4, y = 12 + r() * 60, l = (r() - 0.5) * 46; strich(x, 256, x + l, y + 22, -l * 0.3, 1.8, 1, halm()); for (let q = 0; q < 11; q++) { const h = q * 5.2, a = (q % 2 ? 1 : -1) * (2 + (11 - q) * 0.75) * (0.6 + r() * 0.8); oval(x + l + l * 0.012 * h + a, y + 34 - h + 8, 1.7, 4.4, a * 0.09, rispe()); } }
    } else {   // Klatschmohn zwischen Gras
      for (let i = 0; i < 34; i++) { const x = 8 + r() * 240, h = 70 + r() * 110, l = (r() - 0.5) * 50; strich(x, 256, x + l, 256 - h, l * 0.2, 2.6, 0.5, ton(88, 34, 36)); }
      for (let i = 0; i < 7; i++) { const x = 24 + r() * 208, y = 24 + r() * 100, l = (r() - 0.5) * 26; strich(x, 256, x + l, y, l * 0.6, 1.8, 1.4, ton(96, 30, 34)); for (let q = 0; q < 5; q++) oval(x + l + Math.cos(q * 1.26) * 7, y + Math.sin(q * 1.26) * 5, 10, 8, q, `hsl(${4 + r() * 8},86%,${42 + r() * 10}%)`); oval(x + l, y, 3.4, 3, 0, '#1c1418'); }
    }
    g.restore();
  }
  const B = g.getImageData(0, 0, c.width, c.height), d = B.data, W = c.width;
  // 25.12. nur die obere Hälfte (Ähren, Blüten): so sieht der Bestand von der Seite und aus der Ferne aus; mit den dunklen Halmen unten wurde das ferne Feld grün, das nahe gelb
  const oben = []; for (let k = 0; k < 8; k++) { let s = [0, 0, 0, 0]; for (let y = 0; y < G * 0.34; y++) for (let x = 0; x < G; x++) { const o = ((Math.floor(k / 4) * G + y) * W + k % 4 * G + x) * 4; if (d[o + 3] > 128) { s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; s[3]++; } } oben.push(s.slice(0, 3).map(v => (s[3] ? v / s[3] : 80))); }
  const mittel = []; for (let k = 0; k < 8; k++) { let s = [0, 0, 0, 0]; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const o = ((Math.floor(k / 4) * G + y) * W + k % 4 * G + x) * 4; if (d[o + 3] > 128) { s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; s[3]++; } } mittel.push(s.slice(0, 3).map(v => (s[3] ? v / s[3] : 80))); }
  const aus = new Uint8Array(d.length); for (let y = 0; y < c.height; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, z = ((c.height - 1 - y) * W + x) * 4, m = mittel[Math.floor(y / G) * 4 + Math.floor(x / G)]; const a = d[o + 3] / 255; for (let q = 0; q < 3; q++) aus[z + q] = a > 0.02 ? d[o + q] : m[q]; aus[z + 3] = d[o + 3]; }
  const t = new THREE.DataTexture(aus, W, c.height, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return { t, mittel: oben };
}
let TAFEL = null;
// 26.12. Streifen am Straßenrand laufen zum Rand und zu den Enden hin niedriger aus, sonst sehen sie aus wie eine geschnittene Hecke
const sanft = t => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); }, saum = (F, u, v, x, z) => { const n = rausch(x / 1.7, z / 1.7) * 0.9; return 0.46 + 0.58 * Math.min(sanft((F.a - Math.abs(u) + 0.3 - n * 1.6) / 2), sanft((F.b - Math.abs(v) + 0.55 - n * 0.7) / 0.7)) - 0.12 * (rausch(x / 3.1 + 9, z / 3.1) - 0.3); };
const IGN = 'float feIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';

export class FelderBild {
  // gesperrt(x, z): ausgespart (Trichter, Stationen); wind: Uniform (Zeit, Stärke) aus client/pflanzen.mjs
  constructor({ scene, gelaende, felder, wind, gesperrt = () => false }) {
    Object.assign(this, { scene, gelaende, felder, gesperrt }); this.teile = new Map(); this.frei = []; this.wer = 0; this.neu = new Set(); this.zeit = 0; this.u = { uWind: wind ?? { value: new THREE.Vector2(0, 1) }, uAuge: { value: new THREE.Vector3() } };
    TAFEL ??= tafel(); const { t, mittel } = TAFEL; this.mittel = mittel; this.mat = this.halmStoff(t); this.geo = this.halmGeometrie(); this.dach = []; this.streifen = !!felder.gitter;   // streifen: hohes Gras am Straßenrand (gemeinsam/hochgras.mjs)
    if (this.streifen) { this.streifenDach(); return; }
    for (const F of felder.felder) if (FRUCHT[F.art]) this.dach.push(this.kronendach(F));
    this.seenBauen(); if (!SPAREN) this.bluetenBauen();
  }
  halmGeometrie() {
    const P = [], U = [], I = []; for (const quer of [0, 1]) { const n = P.length / 3; for (let j = 0; j <= 2; j++) for (const x of [-0.5, 0.5]) { P.push(quer ? 0 : x, j / 2, quer ? x : 0); U.push(x + 0.5, j / 2); } for (let j = 0; j < 2; j++) { const a = n + j * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
    return { position: new THREE.Float32BufferAttribute(P, 3), uv: new THREE.Float32BufferAttribute(U, 2), normal: new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3), index: new THREE.Uint16BufferAttribute(I, 1) };
  }
  halmStoff(map) {
    const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOrt; attribute vec4 aForm; uniform vec2 uWind; uniform vec3 uAuge; varying vec3 vTon;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((mod(aForm.z, 4.0) + 0.02 + uv.x * 0.96) / 4.0, 1.0 - (floor(aForm.z / 4.0) + 1.0 - uv.y * 0.985) / 2.0);')
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * normalize(vec3(sin(aForm.x) * 0.45, 1.0, cos(aForm.x) * 0.45));')
        .replace('#include <begin_vertex>', `
  vec2 wo = modelMatrix[3].xz + aOrt.xz; float weit = distance(wo, uAuge.xz), dicht = min(1.0, pow(${VOLL.toFixed(1)} / max(weit, 0.01), 0.75)), t = position.y;
  float da = (1.0 - smoothstep(dicht * 0.96, dicht, aOrt.w)) * (1.0 - smoothstep(${(WEITE - 8).toFixed(1)}, ${(WEITE - 1).toFixed(1)}, weit + aForm.w * 5.0));
  da *= smoothstep(0.35, 1.3, distance(vec3(wo.x, modelMatrix[3].y + aOrt.y + 0.5, wo.y), uAuge));   // direkt vor dem Auge niedrig: wer im Feld liegt, sieht noch etwas
  float hoch = abs(aForm.y) * da, breit = (aForm.z > 3.5 && aForm.z < 5.5 ? ${ART.mohn.breit} : ${ART.weizen.breit}) / sqrt(max(dicht, 0.3)) * smoothstep(0.02, 0.6, da), c = cos(aForm.x), s = sin(aForm.x);
  vec3 transformed = vec3((c * position.x + s * position.z) * breit, t * hoch, (c * position.z - s * position.x) * breit);
  float boe = sin(uWind.x * 1.25 - wo.x * 0.21 - wo.y * 0.12) * 0.55 + 0.3 * sin(uWind.x * 3.1 + wo.x * 0.8 + aForm.w * 6.0);   // Wellen laufen übers Feld
  transformed.xz += vec2(0.8, 0.45) * (0.2 + boe) * 0.24 * uWind.y * t * t * hoch; transformed += aOrt.xyz; if (hoch < 0.02) transformed = vec3(0.0, -50.0, 0.0);
  vTon = vec3(0.9 + 0.2 * aForm.w, 0.92 + 0.16 * fract(aForm.w * 7.3), 0.9 + 0.2 * fract(aForm.w * 3.7)) * mix(mix(0.9, 0.4, da), 0.94 + 0.12 * boe, t);   // unten dunkel, oben hell; Böen schimmern`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTon;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vTon;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    mat.customProgramCacheKey = () => 'feldhalme'; return mat;
  }
  // Kronendach: Netz im 2-m-Raster in Halmhöhe
  kronendach(F) {
    const S = 2, dt = new THREE.DataTexture(new Uint8Array(F.nu * F.nv), F.nu, F.nv, THREE.RedFormat); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.unpackAlignment = 1; const nu = Math.ceil(F.a * 2 / S) + 3, nv = Math.ceil(F.b * 2 / S) + 3, P = new Float32Array(nu * nv * 3), I = [], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) { const a = j * nu + i; I.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); } g.setIndex(I);
    const mf = this.mittel[ART[F.art].felder[0]], raps = F.art === 'raps', mat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...(raps ? [176, 156, 40] : mf.map(v => v * 0.86)).map(v => v / 255), THREE.SRGBColorSpace) }); if (!raps) { mat.color.r *= 1.28; mat.color.g *= 1.2; mat.color.b *= 1.15; }   // 25.12. am Bild abgeglichen: gleicher Farbton wie die nahen Ähren
   
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u, { uDicht: { value: dt } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFeld; varying vec2 vFeld; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vFeld = aFeld;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec2 vFeld; uniform sampler2D uDicht; uniform vec2 uWind; ${IGN}
float fH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float fW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  { float weit = distance(vW.xz, cameraPosition.xz); if (vFeld.x < 0.0 || vFeld.y < 0.0 || vFeld.x > 1.0 || vFeld.y > 1.0 || texture2D(uDicht, vFeld).r + 0.25 * (fW(vW.xz * 1.7) - 0.5) < 0.3) discard; if (smoothstep(${(WEITE - 16).toFixed(1)}, ${(WEITE - 3).toFixed(1)}, weit) <= feIgn(gl_FragCoord.xy)) discard;
    float px = max(fwidth(vW.x), fwidth(vW.z)), fein = 1.0 - smoothstep(0.08, 0.5, px), boe = sin(uWind.x * 1.25 - vW.x * 0.21 - vW.z * 0.12);
    diffuseColor.rgb *= 0.8 + 0.24 * fW(mat2(0.8, 0.6, -0.6, 0.8) * vW.xz * 0.07 + 3.0 * fW(vW.zx * 0.03)) + 0.16 * (fW(vW.xz * 0.6) - 0.5) + 0.55 * fein * (fW(vW.xz * vec2(7.0, 7.0)) - 0.5) + 0.05 * boe * uWind.y; }`);
    };
    mat.customProgramCacheKey = () => 'feldkrone'; const m = new THREE.Mesh(g, mat); m.name = 'feldkrone'; m.receiveShadow = true; this.scene.add(m); const o = (nu - 1) * S / 2, q = (nv - 1) * S / 2, A = new Float32Array(nu * nv * 2); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) A.set([(i * S - o + F.a + F.m) / (F.nu * FELD_ZELLE), (j * S - q + F.b + F.m) / (F.nv * FELD_ZELLE)], (j * nu + i) * 2); g.setAttribute('aFeld', new THREE.BufferAttribute(A, 2)); const D = { F, m, P, nu, nv, S, dt }; this.dachHoehe(D); return D;
  }
  // 26.12. Kronendächer aller Streifen in wenigen Netzen (je 375-m-Feld eines): die Dichte steht je Ecke im Netz statt in einer Textur
  streifenDach() {
    const S = 0.9, TEILE = 375, sammeln = new Map(); this.netze = []; const farbe = art => { const v = this.mittel[ART[art].felder[0]], c = new THREE.Color().setRGB(...v.map(q => Math.min(1, q * 0.9 / 255)), THREE.SRGBColorSpace); return [c.r * 1.2, c.g * 1.15, c.b * 1.1]; };
    for (const F of this.felder.felder) { const s = Math.floor(F.x / TEILE) + ':' + Math.floor(F.z / TEILE); (sammeln.get(s) ?? sammeln.set(s, []).get(s)).push(F); }
    this.streifMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.streifMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDicht; varying float vDicht; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vDicht = aDicht;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vDicht; uniform vec2 uWind; ${IGN}\nfloat fH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float fW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  { float weit = distance(vW.xz, cameraPosition.xz); if (vDicht + 0.35 * (fW(vW.xz * 2.3) - 0.5) < 0.3 || smoothstep(${(WEITE - 16).toFixed(1)}, ${(WEITE - 3).toFixed(1)}, weit) <= feIgn(gl_FragCoord.xy)) discard;
    float px = max(fwidth(vW.x), fwidth(vW.z)), fein = 1.0 - smoothstep(0.08, 0.5, px); diffuseColor.rgb *= 0.78 + 0.3 * fW(vW.xz * 0.6) + 0.55 * fein * (fW(vW.xz * 7.0) - 0.5) + 0.05 * sin(uWind.x * 1.25 - vW.x * 0.21 - vW.z * 0.12) * uWind.y; }`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    }; this.streifMat.customProgramCacheKey = () => 'streifenkrone';
    for (const l of sammeln.values()) {
      const I = [], C = []; let n = 0; const orte = l.map(F => { const nu = Math.ceil((F.a * 2 + 1) / S) + 1, nv = Math.ceil((F.b * 2 + 1) / S) + 1, D = { F, nu, nv, S, ab: n }; for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) { const a = n + j * nu + i; I.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); } const c = farbe(F.art); for (let i = 0; i < nu * nv; i++) C.push(...c); n += nu * nv; return D; });
      const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), A = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aDicht', new THREE.BufferAttribute(A, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
      const m = new THREE.Mesh(g, this.streifMat); m.name = 'streifenkrone'; m.receiveShadow = true; this.scene.add(m); this.netze.push(m); for (const D of orte) { Object.assign(D, { m, P, A, streifen: true }); this.dach.push(D); this.dachHoehe(D, false); } g.computeVertexNormals(); g.computeBoundingSphere();
    }
  }
  streifenHoehe({ F, m, P, A, nu, nv, S, ab }, fertig = true) {
    const o = (nu - 1) * S / 2, q = (nv - 1) * S / 2, H = FRUCHT[F.art].hoehe;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const [x, z] = this.felder.welt(F, i * S - o, j * S - q), k = this.felder.zelleAn(F, x, z), d = k < 0 || this.gesperrt(x, z) ? 0 : F.dichte[k] / 255 * (1 - 0.85 * F.platt[k] / 255), v = ab + j * nu + i;
      A[v] = d; P.set([x, this.gelaende.netzAn(x, z) - 0.05 + Math.min(1, d * 1.4) * (H * 0.88 * saum(F, i * S - o, j * S - q, x, z) + (rausch(x / 2, z / 2) - 0.5) * 0.12), z], v * 3);
    }
    if (fertig) { m.geometry.attributes.position.needsUpdate = m.geometry.attributes.aDicht.needsUpdate = true; m.geometry.computeVertexNormals(); }
  }
  // 26.12. neue Trichter: Halme und Kronendach darüber gleich wegnehmen, sonst bleiben sie in der Luft stehen (client/erdwerke.mjs trichterHoeren)
  trichterNeu(liste) {
    for (const k of liste) { const R = k.r * 1.6 + 1; for (let i = Math.floor((k.x - R) / TEIL); i <= Math.floor((k.x + R) / TEIL); i++) for (let j = Math.floor((k.z - R) / TEIL); j <= Math.floor((k.z + R) / TEIL); j++) if (this.teile.has(i + ':' + j)) this.neu.add(i + ':' + j);
      for (const D of this.dach) if (k.x + R > D.F.kasten[0] && k.x - R < D.F.kasten[2] && k.z + R > D.F.kasten[1] && k.z - R < D.F.kasten[3]) (this.dachNeu ??= new Set()).add(D); }
  }
  dachHoehe(D, fertig = true) {
    if (D.streifen) return this.streifenHoehe(D, fertig); const { F, m, P, nu, nv, S, dt } = D;
    for (let k = 0; k < F.dichte.length; k++) dt.image.data[k] = F.dichte[k] * (1 - 0.85 * F.platt[k] / 255); dt.needsUpdate = true;
    const dicht = (x, z) => { let s = 0; for (const [a, b] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) { const k = this.felder.zelleAn(F, x + a, z + b); if (k >= 0) s += F.dichte[k] * (1 - 0.85 * F.platt[k] / 255); } return s / 1275; };
    const H = FRUCHT[F.art].hoehe, o = (nu - 1) * S / 2, q = (nv - 1) * S / 2;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = i * S - o, v = j * S - q, [x, z] = this.felder.welt(F, u, v), d = this.gesperrt(x, z) ? 0 : Math.min(1, dicht(x, z) * 1.6), y = this.gelaende.netzAn(x, z);
      P.set([x, y - 0.05 + d * (H * 0.9 + (rausch(x / 3, z / 3) - 0.5) * 0.12), z], (j * nu + i) * 3);
    }
    m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere();
  }
  // eine Kachel füllen
  fuellen(e) {
    const { ti, tj } = e, A = e.ort.array, B = e.form.array, y0 = e.netz.position.y; let n = 0;
    this.jeHalm(ti, tj, (art, k, lx, lz, x, z, h, z2, z3, z4) => {
      const T = ART[art], y = this.gelaende.netzAn(x, z);
      A.set([lx, y - 0.03 - y0, lz, k / MENGE], n * 4); B.set([z2 * 6.283, T.hoch * (0.82 + 0.34 * z3) * h, T.felder[z4 * 97 % 1 < 0.5 ? 0 : 1], z3], n * 4); n++;
    });
    e.n = n; e.ort.needsUpdate = e.form.needsUpdate = true; return n;
  }
  // jede Pflanze einer Kachel (immer dieselben): f(art, k, lx, lz, x, z, h, z2, z3, z4)
  jeHalm(ti, tj, f) {
    const r = zuf(((ti * 7919 + tj * 104729) & 0x7ffffff) + 11), seite = Math.ceil(Math.sqrt(MENGE)), fe = this.felder, nahe = fe.felder.filter(F => FRUCHT[F.art] && ti * TEIL < F.kasten[2] && (ti + 1) * TEIL > F.kasten[0] && tj * TEIL < F.kasten[3] && (tj + 1) * TEIL > F.kasten[1]); if (!nahe.length) return;
    const plaetze = Array.from({ length: seite * seite }, (_, i) => i); for (let i = plaetze.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [plaetze[i], plaetze[j]] = [plaetze[j], plaetze[i]]; }
    for (let k = 0; k < MENGE; k++) {
      const p = plaetze[k], lx = (p % seite + r()) / seite * TEIL, lz = (Math.floor(p / seite) + r()) / seite * TEIL, x = ti * TEIL + lx, z = tj * TEIL + lz, z1 = r(), z2 = r(), z3 = r(), z4 = r(); let art = null, h = 1;
      for (const F of nahe) {
        const c = fe.zelleAn(F, x, z); if (c < 0) continue; const [u, v] = fe.lage(F, x, z), d = fe.abstand(F, u, v), dicht = F.dichte[c] / 255;
        if (dicht > z1) { art = F.art; h = (1 - 0.86 * F.platt[c] / 255) * (this.streifen ? saum(F, u, v, x, z) : 1); if (art === 'weizen' && z4 < (d > -5 ? 0.09 : 0.006)) art = 'mohn', h *= 1.5; } else if (F.rand && d > 0.2 && d < F.rand && F.weg[c] > 200 && z1 < 0.32 * (1 - d / F.rand) * Math.max(0, rausch(x / 5, z / 5) * 2.2 - 0.6)) art = 'mohn';
        if (art) break;
      }
      if (art && !this.gesperrt(x, z)) f(art, k, lx, lz, x, z, h, z2, z3, z4);
    }
  }
  // 25.12. Gregor: „die Blumen werden plötzlich eingeblendet, da sollten schon auf viel größere Entfernung die Blumenköpfe erkennbar sein“ – jeder Mohnbüschel, der bei WEITE noch steht, ist weiter
  // draußen ein Punkt mit drei Blütenflecken: ein Zeichenaufruf für alle Felder, blendet dort ein, wo die Halme enden, und verliert sich ab BLUETEN_BIS. Lagen in Häppchen (bluetenSchritt).
  bluetenBauen() {
    this.bluetenRest = []; const da = new Set(); for (const F of this.felder.felder) { if (!F.rand) continue; for (let tj = Math.floor(F.kasten[1] / TEIL); tj <= F.kasten[3] / TEIL; tj++) for (let ti = Math.floor(F.kasten[0] / TEIL); ti <= F.kasten[2] / TEIL; ti++) { const s = ti + ':' + tj; if (!da.has(s)) { da.add(s); this.bluetenRest.push([ti, tj]); } } }
    this.bluetenOrt = [];
  }
  bluetenSchritt() {
    if (!this.bluetenRest?.length) return; const bis = Math.pow(VOLL / WEITE, 0.75) * MENGE, t0 = performance.now();
    while (this.bluetenRest.length && performance.now() - t0 < 1.5) { const [ti, tj] = this.bluetenRest.pop(); this.jeHalm(ti, tj, (art, k, lx, lz, x, z, h, z2, z3) => { if (art === 'mohn' && k < bis) this.bluetenOrt.push(x, this.gelaende.netzAn(x, z) + ART.mohn.hoch * h * 0.82, z, z3); }); }
    if (this.bluetenRest.length || !this.bluetenOrt.length) return;
    const n = this.bluetenOrt.length / 4, P = new Float32Array(n * 3), N = new Float32Array(n * 3), W = new Float32Array(n), O = this.bluetenOrt; for (let i = 0; i < n; i++) { P.set([O[i * 4], O[i * 4 + 1], O[i * 4 + 2]], i * 3); N[i * 3 + 1] = 1; W[i] = O[i * 4 + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aWahl', new THREE.BufferAttribute(W, 1)); this.bluetenOrt = null;
    const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.7, 0.13, 0.07, THREE.SRGBColorSpace) });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWahl; uniform vec3 uAuge; varying float vWahl; varying float vDa; varying float vPx;')
        .replace('#include <project_vertex>', `#include <project_vertex>
  float weit = distance(position.xz, uAuge.xz); vWahl = aWahl; float px = ${(ART.mohn.breit * 0.7).toFixed(2)} * projectionMatrix[1][1] * 540.0 / max(-mvPosition.z, 1.0); vPx = px; gl_PointSize = px > 5.0 ? px : max(px * 0.46, 1.5);   // klein: ein voller Punkt gleicher Fläche; noch kleiner: weniger Punkte statt zu großer
  vDa = smoothstep(${(WEITE - 9).toFixed(1)}, ${(WEITE - 2).toFixed(1)}, weit) * (1.0 - smoothstep(${(BLUETEN_BIS * 0.6).toFixed(1)}, ${BLUETEN_BIS.toFixed(1)}, weit)); if (vDa <= 0.0 || fract(aWahl * 57.31) > px * px * 0.094) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vWahl; varying float vDa; varying float vPx; ${IGN}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  { if (vDa <= feIgn(gl_FragCoord.xy)) discard; vec2 q = gl_PointCoord; float w = vWahl * 6.283, d = min(min(length(q - 0.5 - 0.22 * vec2(cos(w), sin(w))), length(q - 0.5 - 0.27 * vec2(cos(w + 2.2), sin(w + 2.2)))), length(q - 0.5 - 0.25 * vec2(cos(w + 4.1), sin(w + 4.1)))); if (vPx > 5.0 && d > 0.15) discard; diffuseColor.rgb *= 0.8 + 0.5 * vWahl; }`);
    };
    mat.customProgramCacheKey = () => 'feldblueten'; const m = this.blueten = new THREE.Points(g, mat); m.name = 'feldblueten'; m.receiveShadow = false; this.scene.add(m); this.bluetenZahl = n;
  }
  kachelBauen(ti, tj) {
    let e = this.frei.pop(); if (!e) {
      const g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries(this.geo)) if (n === 'index') g.setIndex(a); else g.setAttribute(n, a);
      const ort = new THREE.InstancedBufferAttribute(new Float32Array(MENGE * 4), 4), form = new THREE.InstancedBufferAttribute(new Float32Array(MENGE * 4), 4); g.setAttribute('aOrt', ort); g.setAttribute('aForm', form); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(TEIL / 2, 0.5, TEIL / 2), TEIL * 0.8);
      const netz = new THREE.Mesh(g, this.mat); netz.name = 'feldhalme'; netz.receiveShadow = true; netz.castShadow = false; this.scene.add(netz); e = { netz, ort, form };
    }
    e.ti = ti; e.tj = tj; e.netz.position.set(ti * TEIL, this.gelaende.netzAn((ti + 0.5) * TEIL, (tj + 0.5) * TEIL), tj * TEIL); e.netz.updateMatrixWorld(); this.fuellen(e); return e;
  }
  // walzer: Fahrzeuge [{ x, z, r }], ich: { x, z } zu Fuß (drückt nur etwas nieder)
  aktualisieren(kamera, dt, walzer = [], ich = null) {
    const k = kamera.position, da = new Set(); this.u.uAuge.value.copy(k); this.zeit += dt; let neu = 0;
    const druck = (x, z, r, s) => { if (this.felder.walzen(x, z, r, s)) for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) this.neu.add(Math.floor((x + a) / TEIL) + ':' + Math.floor((z + b) / TEIL)); };
    for (const f of walzer) druck(f.x, f.z, f.r, 1); if (ich) druck(ich.x, ich.z, 0.45, 0.45);
    const nahFelder = this.felder.felder.filter(F => FRUCHT[F.art] && k.x > F.kasten[0] - WEITE && k.x < F.kasten[2] + WEITE && k.z > F.kasten[1] - WEITE && k.z < F.kasten[3] + WEITE);
    if (nahFelder.length) {
      const R = Math.ceil(WEITE / TEIL), ci = Math.floor(k.x / TEIL), cj = Math.floor(k.z / TEIL), liste = [];
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const ti = ci + i, tj = cj + j, x = (ti + 0.5) * TEIL, z = (tj + 0.5) * TEIL, d = Math.hypot(x - k.x, z - k.z); if (d < WEITE + TEIL * 0.7 && nahFelder.some(F => x > F.kasten[0] - 6 && x < F.kasten[2] + 6 && z > F.kasten[1] - 6 && z < F.kasten[3] + 6)) liste.push([d, ti, tj, ti + ':' + tj]); }
      liste.sort((a, b) => a[0] - b[0]);
      for (const [d, ti, tj, s] of liste) { da.add(s); let e = this.teile.get(s); if (!e) { if (neu++ >= (this.teile.size ? JE_BILD : 999)) continue; this.teile.set(s, e = this.kachelBauen(ti, tj)); } const nah = Math.max(0, d - TEIL * 0.71), st = STUFEN.findLast(([a]) => nah >= a)[1]; e.netz.geometry.instanceCount = Math.ceil(e.n * st); e.netz.visible = e.n > 0; }
      // niedergewalzte Kacheln gleich, die übrigen reihum auffrischen (neue Trichter)
      for (const s of [...this.neu].slice(0, 3)) { this.neu.delete(s); const e = this.teile.get(s); if (e) this.fuellen(e); }
      if ((this.wer += dt) > 0.25) { this.wer = 0; const alle = [...this.teile.values()]; if (alle.length) this.fuellen(alle[this.reihum = ((this.reihum ?? 0) + 1) % alle.length]); }
    }
    for (const [s, e] of this.teile) if (!da.has(s)) { e.netz.visible = false; this.frei.push(e); this.teile.delete(s); }
    if (this.dachNeu?.size) { const [D] = this.dachNeu; this.dachNeu.delete(D); this.dachHoehe(D); }
    if ((this.dachT = (this.dachT ?? 0) + dt) > (this.streifen ? 0.6 : 3) && this.dach.length) { this.dachT = 0; this.dachHoehe(this.dach[this.dachNr = ((this.dachNr ?? 0) + 1) % this.dach.length]); }   // Spuren und Trichter auch im Kronendach
    if (!this.streifen) { this.blasenSchritt(k); this.bluetenSchritt(); }
  }
  // ---- Schlammseen und Kraterschlote: matt glänzende graue Fläche, darin aufsteigende, platzende Blasen
  seenBauen() {
    const G = this.gruppe = new THREE.Group(); G.name = 'schlammseen'; this.blasen = []; const r = zuf(5), mat = new THREE.MeshStandardMaterial({ color: 0x5c594f, roughness: 0.5, metalness: 0 });
    const braun = new THREE.MeshStandardMaterial({ color: 0x4b3d2c, roughness: 0.16, metalness: 0 }), ufer = new THREE.MeshLambertMaterial({ vertexColors: true }), nass = new THREE.Color(0x57544b), trocken = new THREE.Color(0x9b9484), nassB = new THREE.Color(0x3a2d1f), trockenB = new THREE.Color(0x5e4b35);
    const teich = (x, z, R, y, n, erde = false) => {   // Fläche mit unruhigem Umriss, ringsum ein flacher Wulst (Netz, damit der Rand glatt bleibt)
      const N = Math.max(20, Math.round(R * 14)), um = w => R * (1 + 0.24 * (rausch(Math.cos(w) * 1.7 + x, Math.sin(w) * 1.7 + z) - 0.5) + 0.07 * (rausch(Math.cos(w) * 6 + x, Math.sin(w) * 6 - z) - 0.5)), P = [0, 0, 0], I = [], WP = [], WC = [], WI = [], breit = Math.min(1.3, 0.35 + R * 0.12), prof = [[-0.12, -0.03, 0], [0.18, 0.09, 0.25], [0.5, 0.11, 0.7], [1, -0.06, 1]];
      for (let i = 0; i < N; i++) {
        const w = i / N * 6.2832, q = um(w), c = Math.cos(w), t = Math.sin(w), h = 0.7 + 0.6 * rausch(c * 5 + z, t * 5 + x); P.push(c * q, 0, t * q); I.push(0, 1 + (i + 1) % N, 1 + i);
        for (const [d, hoch, hell] of prof) { const px = x + c * (q + d * breit), pz = z + t * (q + d * breit), boden = this.gelaende.netzAn(px, pz); WP.push(px, d === 1 ? boden - 0.04 : Math.max(boden + 0.01, y + hoch * h), pz); const C = (erde ? nassB : nass).clone().lerp(erde ? trockenB : trocken, hell * (0.8 + 0.3 * rausch(px * 2, pz * 2))); WC.push(C.r, C.g, C.b); }
        for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = (i + 1) % N * 4 + k; WI.push(a, b, a + 1, b, b + 1, a + 1); }
      }
      const netz = (p, ix, stoff, farben) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (farben) g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, stoff); m.receiveShadow = true; m.name = 'schlammsee'; G.add(m); return m; };
      netz(P, I, erde ? braun : mat).position.set(x, y, z); netz(WP, WI, ufer, WC);
      for (let i = 0; i < n; i++) { const w = r() * 6.283, d = Math.sqrt(r()) * R * 0.78; this.blasen.push({ x: x + Math.cos(w) * d, z: z + Math.sin(w) * d, y, r: R > 2 ? 0.2 + r() * 0.42 : 0.14 + r() * 0.24, t: r() * 6, T: 0.9 + r() * 2.6 }); }
    };
    for (const s of this.felder.seen) teich(s.x, s.z, s.r, this.gelaende.netzAn(s.x, s.z) + 0.03, Math.round(s.r * 3.4));
    for (const k of this.felder.kegel) teich(k.x, k.z, 0.95, this.gelaende.netzAn(k.x, k.z) + 0.1, 3);
    for (const l of this.felder.loecher) teich(l.x, l.z, l.r * 0.55, this.gelaende.netzAn(l.x, l.z) + 0.02, 0, true);
    const kuppel = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), ring = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), n = this.blasen.length;
    this.kuppeln = new THREE.InstancedMesh(kuppel, mat, n); this.ringe = new THREE.InstancedMesh(ring, new THREE.MeshLambertMaterial({ color: 0x4c4a43, transparent: true, opacity: 0.55, depthWrite: false }), n); for (const m of [this.kuppeln, this.ringe]) { m.frustumCulled = false; m.name = 'schlammblasen'; G.add(m); }
    if (n) this.scene.add(G); this.M = new THREE.Matrix4();
  }
  blasenSchritt(k) {
    const v = this.blasen; if (!v.length) return; const nah = Math.hypot(v[0].x - k.x, v[0].z - k.z) < 130; this.gruppe.visible = Math.hypot(v[0].x - k.x, v[0].z - k.z) < 500; this.kuppeln.visible = this.ringe.visible = nah; if (!nah) return;
    for (let i = 0; i < v.length; i++) {   // T s Pause, 1,1 s wachsen, platzen, Ring läuft 0,9 s aus
      const b = v[i], t = (this.zeit + b.t) % (b.T + 2), w = t - b.T, g = w > 0 && w < 1.1 ? b.r * Math.sqrt(w / 1.1) : 0, q = w >= 1.1 ? (w - 1.1) / 0.9 : 0, s = q > 0 ? b.r * (1 + 1.6 * q) : 0; if (w >= 1.1 && !b.auf) { b.auf = true; this.platzt?.(b.x, b.y, b.z, b.r); } if (w < 1) b.auf = false;
      this.kuppeln.setMatrixAt(i, this.M.makeScale(g || 1e-4, g * 0.75 || 1e-4, g || 1e-4).setPosition(b.x, b.y, b.z)); this.ringe.setMatrixAt(i, this.M.makeScale(s || 1e-4, 1, s || 1e-4).setPosition(b.x, b.y + 0.012 + 0.0001 * i, b.z));
    }
    this.kuppeln.instanceMatrix.needsUpdate = this.ringe.instanceMatrix.needsUpdate = true;
  }
}
