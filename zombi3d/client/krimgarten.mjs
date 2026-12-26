// 25.12.2026 LVL3 Kertsch: Dinge in den Höfen der Privathäuser (Lage: gemeinsam/gartendinge.mjs GARTEN_KRIM) – Weinlaube über dem Weg, Sommerdusche mit Blechtank, Gemüsebeet mit Stangen,
// Wäscheleine zwischen zwei T-Rohren, Bude aus Brettern und Blechresten. Bauteile wie client/gartenbau.mjs (Farben je Eckpunkt, Holz mit Brettertextur).
import * as THREE from 'three';
import { teil, holz, zufall, schalung } from './gartenbau.mjs';
import { SCHNEE } from './winterfarbe.mjs';

const Q = (w, h, d) => new THREE.BoxGeometry(w, h, d), Z = (r, h, s = 7) => new THREE.CylinderGeometry(r, r, h, s);
const ROHR = 0x6d6a62, LAUB = SCHNEE ? [0x5a4128, 0x6b4f30, 0x4a3520, 0x735a3a] : [0x4f6b2a, 0x5d7a31, 0x6d8538, 0x476024];
// Blatthaufen: flache, unregelmäßige Fetzen
function laub(n, saat, ort, gr = 0.34) {
  if (SCHNEE) { n = Math.max(1, Math.round(n * 0.16)); gr *= 0.55; }   // Winter: ein paar braune, eingerollte Blätter
  const p = [], c = [], F = new THREE.Color(); for (let i = 0; i < n; i++) { const z = k => zufall(saat * 97 + i * 7.3 + k * 1.9), [x, y, t] = ort(z(1), z(2), z(3)), a = z(4) * 6.28, r = gr * (0.6 + 0.8 * z(5)), k1 = (z(6) - 0.5) * r * 1.1, k2 = (z(7) - 0.5) * r * 1.1, E = q => [x + Math.cos(a + q) * r, y + (q % 3.14 < 1 ? k1 : k2), t + Math.sin(a + q) * r], M = [x, y + r * 0.22, t]; F.set(LAUB[Math.floor(z(8) * 4) % 4]);
    const R = [0, 1.05, 2.1, 3.14, 4.2, 5.25].map(E); for (let j = 0; j < 6; j++) { p.push(...M, ...R[(j + 1) % 6], ...R[j]); const h = 0.75 + 0.45 * zufall(i * 3.1 + j); for (let q = 0; q < 3; q++) c.push(F.r * h, F.g * h, F.b * h); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); return g;
}
export function laube() {   // Rohrbögen 3 × 4,8 m, 2,3 m hoch, mit Wein bewachsen; darunter Tisch und Bank
  const g = [], L = 2.3, B = 1.35, H = 2.0; for (const z of [-L, -L / 3, L / 3, L]) { for (const s of [-1, 1]) g.push(teil(Z(0.028, H + 0.3), ROHR, s * B, H / 2 - 0.15, z)); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI, b = (i + 1) / 6 * Math.PI, x0 = -Math.cos(a) * B, y0 = H + Math.sin(a) * 0.42, x1 = -Math.cos(b) * B, y1 = H + Math.sin(b) * 0.42, l = Math.hypot(x1 - x0, y1 - y0); g.push(teil(Z(0.026, l + 0.02, 6), ROHR, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(x0 - x1, y1 - y0))); } }
  for (const [x, y] of [[-B, H], [0, H + 0.42], [B, H]]) g.push(teil(Z(0.02, L * 2, 6), ROHR, x, y, 0, 0, Math.PI / 2));
  g.push(laub(190, 3, (a, b) => { const w = a * Math.PI, x = -Math.cos(w) * (B + 0.06); return [x, H + Math.sin(w) * 0.46, (b - 0.5) * 2 * (L + 0.1)]; }, 0.2), laub(70, 8, (a, b, c) => [(c < 0.5 ? -1 : 1) * (B + 0.04), 0.7 + a * 1.35, (b - 0.5) * 2 * L], 0.15));
  for (const [x, z] of [[-B, -L], [B, -L / 3], [-B, L / 3]]) g.push(teil(Z(0.035, 2.1, 6), 0x5a4632, x + 0.05, 1.0, z + 0.06, 0, 0.05, 0.04));
  g.push(holz(Q(0.7, 0.05, 1.4), 0.1, 0.74, 0.3, 0, 0, 0, 0.75)); for (const [x, z] of [[-0.18, -0.3], [0.38, -0.3], [-0.18, 0.9], [0.38, 0.9]]) g.push(holz(Q(0.06, 0.72, 0.06), x, 0.36, z, 0, 0, 0, 0.6)); g.push(holz(Q(0.32, 0.05, 1.5), 0.85, 0.44, 0.3, 0, 0, 0, 0.7)); for (const z of [-0.3, 0.9]) g.push(holz(Q(0.28, 0.42, 0.06), 0.85, 0.21, z, 0, 0, 0, 0.6));
  return g;
}
export function dusche() {   // Sommerdusche: Rohrgestell, Wachstuchvorhang, oben ein dunkel gestrichenes Fass
  const g = []; for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) g.push(teil(Z(0.024, 2.3), 0x3d6078, x, 1.1, z)); for (const y of [2.22, 0.3]) for (const s of [-0.5, 0.5]) { g.push(teil(Z(0.02, 1.0, 6), 0x3d6078, 0, y, s, 0, 0, Math.PI / 2), teil(Z(0.02, 1.0, 6), 0x3d6078, s, y, 0, 0, Math.PI / 2)); }
  g.push(teil(Q(0.02, 1.55, 0.98), 0x5b8aa0, -0.5, 1.15, 0), teil(Q(0.02, 1.55, 0.98), 0x548298, 0.5, 1.15, 0), teil(Q(0.98, 1.55, 0.02), 0x4f7d94, 0, 1.15, -0.5), teil(Q(0.55, 1.5, 0.03), 0xc9b98a, -0.2, 1.12, 0.51, 0, 0.03), teil(Q(1.05, 0.06, 1.05), 0x8c8778, 0, 0.03, 0));
  g.push(teil(new THREE.CylinderGeometry(0.29, 0.29, 0.92, 14), 0x35383a, 0, 2.54, 0, 0, 0, Math.PI / 2)); for (const x of [-0.16, 0.16]) g.push(teil(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14), 0x46423a, x, 2.54, 0, 0, 0, Math.PI / 2)); g.push(teil(Z(0.012, 0.3, 6), 0x9a9a92, 0, 2.12, 0)); return g;
}
export function beet() {   // vier Reihen: Tomaten an Stangen, Zwiebeln, Kohl; ringsum alte Bretter
  const g = [teil(Q(2.9, 0.1, 4.3), 0x4a3a2a, 0, 0.0, 0)]; for (const [w, d, x, z] of [[0.05, 4.4, -1.47, 0], [0.05, 4.4, 1.47, 0], [3.0, 0.05, 0, -2.2], [3.0, 0.05, 0, 2.2]]) g.push(holz(Q(w, 0.2, d), x, 0.06, z, 0, 0, (zufall(x * 3 + z) - 0.5) * 0.05, 0.55));
  for (const x of [-1.05, -0.35, 0.35, 1.05]) g.push(teil(Q(0.42, 0.09, 4.0), 0x574430, x, 0.07, 0));
  for (let i = 0; i < 9; i++) { const z = -1.8 + i * 0.45, h = 0.9 + 0.3 * zufall(i + 4); g.push(holz(Q(0.03, h + 0.3, 0.03), -1.05, h / 2, z, 0, (zufall(i) - 0.5) * 0.1, (zufall(i + 9) - 0.5) * 0.12, 0.7), laub(4, 20 + i, (a, b, c) => [-1.05 + (a - 0.5) * 0.24, 0.25 + b * (h - 0.3), z + (c - 0.5) * 0.22], 0.17)); if (i % 2) g.push(teil(new THREE.IcosahedronGeometry(0.045, 0), 0xb23420, -0.95, 0.45, z), teil(new THREE.IcosahedronGeometry(0.04, 0), 0xc4602a, -1.13, 0.62, z + 0.05)); }
  for (let i = 0; i < 8; i++) g.push(laub(2, 60 + i, (a, b, c) => [0.35 + (a - 0.5) * 0.1, 0.17 + b * 0.08, -1.75 + i * 0.5 + (c - 0.5) * 0.1], 0.2)); for (let i = 0; i < 22; i++) for (const x of [-0.35, 1.05]) g.push(teil(new THREE.ConeGeometry(0.03, 0.28, 3), i % 5 ? 0x5f8138 : 0x9a9348, x + (zufall(i * 3 + x) - 0.5) * 0.12, 0.24, -1.9 + i * 0.18, 0, (zufall(i + 7) - 0.5) * 0.5, (zufall(i + 2) - 0.5) * 0.5));
  return g;
}
export function leine() {   // zwei T-Rohre, drei Leinen, Wäsche
  const g = []; for (const z of [-2.4, 2.4]) g.push(teil(Z(0.03, 2.1), ROHR, 0, 0.95, z), teil(Z(0.024, 0.8, 6), ROHR, 0, 1.95, z, 0, 0, Math.PI / 2)); for (const x of [-0.35, 0, 0.35]) g.push(teil(Q(0.008, 0.008, 4.8), 0xd8d8d0, x, 1.92, 0));
  const T = [[-0.35, -1.5, 1.4, 1.1, 0xe4e0d4], [-0.35, 0.4, 0.55, 0.75, 0x9a4a44], [-0.35, 1.3, 0.5, 0.7, 0x5a7c96], [0.35, -0.9, 0.5, 0.8, 0x6b6f58], [0.35, 0.1, 0.9, 0.85, 0xc7b27e], [0.35, 1.4, 1.1, 1.05, 0xdcd9d0], [0, 0.9, 0.35, 0.9, 0x4a5560]]; for (const [x, z, b, h, f] of T) g.push(teil(Q(0.015, h, b), f, x, 1.92 - h / 2, z, 0, 0, 0.03 * (x || 1))); return g;
}
export function bude() {   // Schuppen aus Brettern, Tür aus einem Autoblech, Dach aus Wellasbest mit Steinen beschwert
  const g = [], W = 1.0, T = 1.3, H = 2.0; for (const [b, x, z, w] of [[W * 2, 0, T, 0], [W * 2, 0, -T, Math.PI], [T * 2, W, 0, Math.PI / 2], [T * 2, -W, 0, -Math.PI / 2]]) { const s = schalung(b, H, x * 3 + z * 5 + 2, 0.19); s.rotateY(w).translate(x, 0, z); g.push(s); }
  g.push(teil(Q(0.75, 1.75, 0.05), 0x5c7f8c, -0.3, 0.9, T + 0.05), teil(Q(0.05, 0.16, 0.05), 0x2c2a28, -0.02, 0.95, T + 0.09), teil(Q(0.5, 0.42, 0.04), 0x23282b, 0.55, 1.3, T + 0.04)); for (const y of [1.08, 1.52]) g.push(holz(Q(0.6, 0.05, 0.04), 0.55, y, T + 0.06, 0, 0, 0, 0.8));
  for (let i = 0; i < 16; i++) { const x = -1.2 + (i + 0.5) * 0.15; g.push(teil(Q(0.08, 0.05, T * 2 + 0.5), i % 2 ? 0x8d8a82 : 0x7a776f, x, H + 0.13 + 0.04 * (i % 2) + x * 0.09, 0, 0, 0, 0.09), teil(Q(0.08, 0.03, T * 2 + 0.5), 0x817e76, x, H + 0.12 + x * 0.09, 0, 0, 0, 0.09)); }
  for (const [x, z] of [[-0.7, -0.8], [0.5, 0.6], [0.8, -0.9]]) g.push(teil(new THREE.IcosahedronGeometry(0.13, 0), 0x8f7d68, x, H + 0.27 + x * 0.09, z)); g.push(teil(new THREE.TorusGeometry(0.24, 0.09, 6, 12), 0x1e1d1c, 0.1, H + 0.27, -0.2, 0, Math.PI / 2)); return g;
}
