// 24.12. Felder (gemeinsam/felder.mjs) im Geländeshader: Ackerfurchen mit quer gepflügtem Vorgewende, dunkler Boden unter Weizen und Raps, graue, rissige Schlammkruste der Schlammvulkane.
// Eingehängt in client/graben.mjs grabenLochAnwenden, gleich nach der Schlammfarbe (nutzt deren Lage uSmO, das Rauschen smW und das Relief smNt). Orte ohne Felder: kein Code im Shader.
import * as THREE from 'three';
const MAX = 8;
export const feldU = { uFeN: { value: 0 }, uFeA: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uFeB: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uFeT: { value: null }, uFeK: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 0)) } };
export const feldAn = () => feldU.uFeN.value > 0;
// fe: Felder, sm: Schlammkarte (gleiches Raster)
export function feldBodenSetzen(fe, sm) {
  if (!fe || !sm) return; const { N, R, ox, oz } = sm, d = new Uint8Array(N * N * 4);   // r Acker, g Frucht, b Schlammvulkan
  for (const F of fe.felder) {
    const c = F.art === 'acker' ? 0 : F.art === 'vulkan' ? 2 : 1;
    for (let j = Math.max(0, Math.floor((F.kasten[1] - oz) / R)); j <= Math.min(N - 1, (F.kasten[3] - oz) / R); j++) for (let i = Math.max(0, Math.floor((F.kasten[0] - ox) / R)); i <= Math.min(N - 1, (F.kasten[2] - ox) / R); i++) {
      const x = ox + i * R, z = oz + j * R, [u, v] = fe.lage(F, x, z), a = c === 2 ? Math.max(0, Math.min(1, (0.5 - fe.abstand(F, u, v)) / 3.5)) : fe.dichteAn(F, x, z), o = (j * N + i) * 4 + c; d[o] = Math.max(d[o], Math.round(a * 255));
    }
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; feldU.uFeT.value = t;
  fe.felder.slice(0, MAX).forEach((F, i) => { feldU.uFeA.value[i].set(F.x, F.z, F.a, F.b); feldU.uFeB.value[i].set(F.c, F.s, 0, 0); }); feldU.uFeN.value = Math.min(MAX, fe.felder.length); fe.kegel.slice(0, 4).forEach((k, i) => feldU.uFeK.value[i].set(k.x, k.z, k.r));
}
export const FELD_DEKL = `uniform int uFeN; uniform vec4 uFeA[${MAX}]; uniform vec4 uFeB[${MAX}]; uniform sampler2D uFeT; uniform vec3 uFeK[4];
float feF(vec2 p) { p = mat2(0.8, 0.6, -0.6, 0.8) * p + 7.0 * vec2(smW(p * 0.31), smW(p * 0.31 + 9.0)); return 0.6 * smW(p) + 0.4 * smW(mat2(0.6, -0.8, 0.8, 0.6) * p * 2.3); }
vec2 feV(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(smH(i + g), smH(i + g + 41.7)), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(sqrt(a), sqrt(b)); }`;
// wege: der Bodenshader kennt die Wegekarte bWege (client/gezeichnetboden.mjs) – Feldwege bleiben Feldwege
export const feldFarbe = wege => `
 {
  float fPx = max(fwidth(vGrW.x), fwidth(vGrW.y)); vec4 fT = texture2D(uFeT, (vGrW - uSmO.xy) * uSmO.z + uSmO.w);
  if (max(fT.r, max(fT.g, fT.b)) > 0.02) {
   vec2 fl = vec2(0.0), fd = vec2(1.0, 0.0), fh = vec2(99.0);
   for (int i = 0; i < ${MAX}; i++) { if (i >= uFeN) break; vec2 d = vGrW - uFeA[i].xy, r = uFeB[i].xy, l = vec2(dot(d, r), d.y * r.x - d.x * r.y); if (abs(l.x) < uFeA[i].z + 8.0 && abs(l.y) < uFeA[i].w + 8.0) { fl = l; fd = r; fh = uFeA[i].zw; break; } }
   float n1 = smW(vGrW * 0.55 + 31.0), n2 = smW(vGrW * 2.3 + 7.0), n3 = smW(vGrW * 9.0), frei = 1.0;
   ${wege ? `{ vec3 dW = (texture2D(bWege, (vGrW - bOrtW.xy) * bOrtW.z).rgb - 0.5) * 8.0; frei = smoothstep(-0.1, 0.5, min(dW.x, min(dW.y, dW.z)) + (n2 - 0.5) * 0.4); }` : ''}
   if (fT.g > 0.02) { float k = smoothstep(0.15, 0.5, fT.g + (n2 - 0.5) * 0.3) * frei; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.052, 0.043, 0.026), vec3(0.05, 0.066, 0.022), smoothstep(0.35, 0.65, n1)) * (0.7 + 0.6 * n3), k); }
   if (fT.r > 0.02) {   // Acker: Furchen alle 0,45 m, am Ende quer gepflügt
    bool quer = abs(fl.x) > fh.x - 7.0; float q = quer ? fl.x : fl.y; vec2 dir = quer ? fd : vec2(-fd.y, fd.x);
    float ph = 6.2832 * q / 0.45 + (n1 - 0.5) * 2.4 + (n2 - 0.5) * 1.2, fein = 1.0 - smoothstep(0.1, 0.3, fPx), hh = mix(0.5, 0.5 + 0.5 * sin(ph), fein) * 0.7 + 0.3 * mix(0.5, n3, fein);
    vec3 erde = mix(vec3(0.112, 0.084, 0.058), vec3(0.058, 0.043, 0.03), clamp(0.8 * smoothstep(0.35, 0.68, feF(vGrW * 0.09)) + 0.5 * (0.5 - hh), 0.0, 1.0));
    erde *= (0.55 + 0.9 * hh) * (0.93 + 0.14 * smoothstep(-0.3, 0.3, sin(6.2832 * q / 7.2)));   // Bahnen des Pflugs auch aus der Ferne
    float k = smoothstep(0.2, 0.55, fT.r + (n2 - 0.5) * 0.35) * frei; diffuseColor.rgb = mix(diffuseColor.rgb, erde, k); smNt = mix(smNt, vec2(-dir.x, dir.y) * cos(ph) * 0.6 * fein, k); smNass *= 1.0 - k; smPf *= 1.0 - k;
   }
   if (fT.b > 0.02) {   // Schlammvulkan: hellgraue, in Schollen gerissene Kruste, nass dunkel und glänzend
    float nah = 1.0 - smoothstep(0.03, 0.14, fPx), nass = smNass, k = smoothstep(0.2, 0.6, fT.b + (n1 - 0.5) * 0.5) * frei; vec2 v1 = nah > 0.01 ? feV(vGrW * 2.6 + (n2 - 0.5) * 0.5) : vec2(0.0, 1.0);
    float riss = (1.0 - smoothstep(0.02, 0.13, v1.y - v1.x)) * nah * (1.0 - smoothstep(0.1, 0.4, nass));
    vec3 grau = vec3(0.27, 0.255, 0.222) * (0.72 + 0.36 * n1 + 0.2 * (n3 - 0.5)) * (1.0 - 0.62 * riss) * mix(1.0, 0.8 + 0.4 * v1.x, nah); grau = mix(grau, vec3(0.088, 0.086, 0.077) * (0.85 + 0.3 * n2), smoothstep(0.08, 0.5, nass));
    for (int i = 0; i < 4; i++) { if (uFeK[i].z <= 0.0) break; vec2 d = vGrW - uFeK[i].xy; float l = length(d) / uFeK[i].z; if (l < 2.2) { vec2 r = d / max(length(d), 0.01); float st = 0.65 * smW(r * 5.0 + uFeK[i].x) + 0.35 * smW(r * 13.0 + 3.0); grau *= 1.0 - 0.62 * smoothstep(0.5, 0.66, st) * (1.0 - smoothstep(0.7, 1.2 + st, l)); } }   // frische Schlammströme an den Kegeln
    diffuseColor.rgb = mix(diffuseColor.rgb, grau, k); smNt *= 1.0 - 0.7 * k;
   }
  }
 }`;
