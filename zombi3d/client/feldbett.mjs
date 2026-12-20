// Feldbetten (Gregor 16.12.: „Feldbetten … auch bei Ultra hässlich“): durchhängendes Tuch zwischen zwei Holmen, Scherenbeine mit Fußleisten, Kissen mit Delle,
// zerknüllte Decke, die über die Kante fällt, Schlafsack oder Tragetuch; im Sanitätsplatz dazu Infusionsständer und Sanitätstasche. Ein Netz je Bett, Eckenfarben.
import * as THREE from 'three';
import { Teile, lageM } from './panzerteile.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const V = (x, y, z) => new THREE.Vector3(x, y, z), h1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rausch(x, z) { const i = Math.floor(x), j = Math.floor(z), f = glatt(0, 1, x - i), g = glatt(0, 1, z - j), q = (a, b) => h1(a * 17.3 + b * 91.7); return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }
// Tuch als Gitter: punkt(u, v) → [x, y, z], farbe(u, v) → Faktor
function gitter(t, nu, nv, punkt, farbe, ton) {
  const g = new THREE.PlaneGeometry(1, 1, Math.max(2, Math.round(nu)), Math.max(1, Math.round(nv))), p = g.attributes.position, U = [], C = new THREE.Color(farbe); for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, q = punkt(u, v); p.setXYZ(i, ...q); U.push(u, v); }
  g.computeVertexNormals(); const n = g.toNonIndexed(), ab = t.c.length; t.dazu(n, farbe); const ix = g.index.array; for (let i = 0; i < ix.length; i++) { const f = ton(U[ix[i] * 2], U[ix[i] * 2 + 1]); t.c[ab + i * 3] = C.r * f; t.c[ab + i * 3 + 1] = C.g * f; t.c[ab + i * 3 + 2] = C.b * f; }
}
// art: 0 Decke zurückgeschlagen, 1 Schlafsack, 2 gemacht (Decke gefaltet am Fußende), 3 Tragetuch mit Laken (Sanitätsplatz). Kopf bei +z, Ursprung am Boden
export function feldbettGeometrie({ l = 1.95, b = 0.75, h = 0.45, art = 0, saat = 1, tropf = false, fein = true } = {}) {
  const t = new Teile(), B = b / 2, L = l / 2, alu = 0x8b8f88, holz = 0x8a6f4a, F = fein ? 1 : 0.34, s = saat * 13.7;
  const durch = (x, z) => -0.045 * (1 - (x / B) ** 2) * (1 - 0.25 * Math.cos(z * 6.4)) - 0.02 * Math.exp(-((z - 0.1) ** 2) * 3) * (1 - (x / B) ** 2);
  for (const e of [-1, 1]) { t.walze(0.017, l + 0.04, alu, lageM(e * B, h, 0, Math.PI / 2), fein ? 8 : 4); if (fein) for (const z of [-L - 0.02, L + 0.02]) t.walze(0.021, 0.03, 0x23241f, lageM(e * B, h, z, Math.PI / 2), 8); }
  for (const z of [-0.36 * l, 0, 0.36 * l]) {   // Scherenbeine
    for (const e of [-1, 1]) { const a = V(e * (B + 0.005), h - 0.01, z + e * 0.012), c = V(-e * (B + 0.02), 0.025, z + e * 0.012), m = new THREE.Matrix4().lookAt(a, c, V(0, 0, 1)).setPosition(a.clone().add(c).multiplyScalar(0.5)); t.kasten(0.022, 0.034, a.distanceTo(c), z ? alu : holz, m); if (fein) t.kasten(0.05, 0.02, 0.06, 0x23241f, lageM(-e * (B + 0.02), 0.01, z + e * 0.012)); }
    if (fein) t.walze(0.009, 0.05, 0x55564f, lageM(0, (h + 0.015) / 2, z, Math.PI / 2), 6);
  }
  const tuch = art === 3 ? 0x6a6f56 : 0x596043; gitter(t, 8 * F, 18 * F, (u, v) => { const x = (u - 0.5) * 2 * B, z = (v - 0.5) * l; return [x, h + 0.008 + durch(x, z), z]; }, tuch, (u, v) => 0.78 + 0.3 * rausch(u * 7 + s, v * 16) - 0.16 * (u < 0.07 || u > 0.93 ? 1 : 0));
  if (fein) gitter(t, 2, 18 * F, (u, v) => { const z = (v - 0.5) * l; return [(u - 0.5) * 2 * B * 0.96, h - 0.012 + durch((u - 0.5) * 1.4 * B, z) - 0.004, -z]; }, 0x3f452f, () => 0.8);
  // Kissen
  { const k = new THREE.SphereGeometry(0.5, fein ? 16 : 7, fein ? 12 : 5), p = k.attributes.position, zk = L - 0.22; for (let i = 0; i < p.count; i++) { const f = (v, e) => Math.sign(v) * Math.abs(v * 2) ** e / 2; let x = f(p.getX(i), 0.6) * b * 0.78, y = f(p.getY(i), 0.9) * 0.13, z = f(p.getZ(i), 0.62) * 0.34; if (y > 0) y *= 0.55 + 0.9 * Math.min(1, (x / (b * 0.26)) ** 2 + (z / 0.15) ** 2) * 0.6 + 0.12 * rausch(x * 22 + s, z * 22); p.setXYZ(i, x, y + h + 0.03, z + zk); } k.computeVertexNormals(); t.dazu(k, art === 3 ? 0xd8d8cf : 0xa9a78d); }
  if (art === 2) { for (let i = 0; i < 3; i++) t.kasten(b * 0.72 - i * 0.02, 0.035, 0.34 - i * 0.015, i % 2 ? 0x4c5238 : 0x565c40, lageM(0.01 * i, h + 0.02 + i * 0.036, -L + 0.24, 0, 0.03 * i)); t.kasten(0.03, 0.12, 0.36, 0x2b2a22, lageM(0.12, h + 0.056, -L + 0.24)); }
  else if (art === 1) {   // Schlafsack: gewölbt, gesteppt, Reißverschluss an der Seite
    const z0 = -L + 0.05, z1 = L - 0.4; gitter(t, 16 * F, 34 * F, (u, v) => { const w = (u - 0.5) * Math.PI, z = z0 + (z1 - z0) * v, r = (0.25 + 0.06 * glatt(0, 0.7, v)) * (v > 0.97 ? 0.94 : 1), st = 0.012 * Math.abs(Math.sin(v * 26)), end = glatt(0, 0.07, v); return [Math.sin(w) * r * (0.75 + 0.25 * end), h + 0.0 + Math.cos(w) * (0.13 * end + st + 0.03 * rausch(u * 5 + s, v * 9)) + durch(0.1, z) * 0.6, z]; }, 0x4b5338, (u, v) => (0.72 + 0.34 * Math.abs(Math.sin(v * 26))) * (Math.abs(u - 0.83) < 0.02 ? 0.45 : 1)); }
  else {   // Decke bzw. Laken: liegt auf, fällt auf einer Seite über den Holm, am Kopfende umgeschlagen
    const z0 = -L + 0.03, z1 = art === 3 ? L - 0.45 : 0.25 + 0.2 * h1(s), seite = h1(s + 3) < 0.5 ? -1 : 1, hang = art === 3 ? 0.16 : 0.2 + 0.12 * h1(s + 5), breit = b * 0.94 + hang;
    const lage = (u, v, hoch) => { const z = z0 + (z1 - z0) * v + 0.05 * (rausch(u * 4 + s, 3) - 0.5) * glatt(0.6, 1, v), q = u * breit - b * 0.47, kn = 0.045 * rausch(u * 6 + s, v * 11) + 0.02 * Math.abs(Math.sin(u * 9 + v * 13 + s)) + hoch; if (q < B * 0.97) return [seite * q, h + 0.022 + durch(Math.min(q, B), z) * 0.6 + kn, z]; const f = q - B * 0.97; return [seite * (B + 0.018 + 0.03 * Math.sin(v * 24 + s) * glatt(0, 0.15, f) + kn * 0.3), h + 0.02 - f + kn * 0.4 * (1 - glatt(0, 0.1, f)), z + 0.02 * Math.sin(v * 17)]; };
    const farbe = art === 3 ? 0xc9cac0 : 0x6b6a4e; gitter(t, 16 * F, 26 * F, (u, v) => lage(u, v, 0), farbe, (u, v) => 0.7 + 0.42 * rausch(u * 6 + s, v * 11) * (art === 3 ? 0.7 : 1)); gitter(t, 14 * F, fein ? 4 : 1, (u, v) => { const q = lage(u, 1 - 0.14 * v, 0.018 + 0.03 * Math.sin(v * Math.PI)); return q; }, art === 3 ? 0xe2e2da : 0x8b8a6c, (u, v) => 0.85 + 0.2 * v);
  }
  if (tropf) {   // Infusionsständer am Kopfende, Beutel, Schlauch
    const x = B + 0.2, z = L - 0.2; t.walze(0.011, 1.55, 0xa9ada8, lageM(x, 0.8, z), 8); for (let i = 0; i < 4; i++) { const w = i * Math.PI / 2 + 0.4; t.kasten(0.24, 0.018, 0.022, 0x5d615b, lageM(x + Math.cos(w) * 0.12, 0.04, z - Math.sin(w) * 0.12, 0, w)); }
    t.rohr([V(x - 0.13, 1.54, z), V(x - 0.11, 1.6, z), V(x, 1.57, z), V(x + 0.11, 1.6, z), V(x + 0.13, 1.54, z)], 0.006, 0xa9ada8, 12); t.kasten(0.1, 0.2, 0.032, 0xdfe6e6, lageM(x - 0.12, 1.42, z)); t.kasten(0.085, 0.09, 0.036, 0xb9cfd6, lageM(x - 0.12, 1.37, z)); t.kasten(0.07, 0.05, 0.038, 0x3f6f9c, lageM(x - 0.12, 1.47, z));
    t.rohr([V(x - 0.12, 1.32, z), V(x - 0.13, 1.0, z - 0.02), V(x - 0.16, 0.7, z - 0.12), V(B - 0.06, h + 0.12, z - 0.3)], 0.004, 0xd4dcdc, 16);
    t.kasten(0.34, 0.2, 0.2, 0x4a5236, lageM(-B - 0.26, 0.1, L - 0.4, 0, 0.3)); t.kasten(0.1, 0.1, 0.006, 0xe6e4dc, lageM(-B - 0.26, 0.1, L - 0.4, 0, 0.3).multiply(lageM(0, 0.01, 0.103))); for (const [p, q] of [[0.07, 0.022], [0.022, 0.07]]) t.kasten(p, q, 0.008, 0xb3141c, lageM(-B - 0.26, 0.1, L - 0.4, 0, 0.3).multiply(lageM(0, 0.01, 0.104)));
  }
  return t.geometrie();
}
let STOFF = null; export const feldbettStoff = () => STOFF ??= texturieren(new THREE.MeshStandardMaterial({ name: 'feldbett', vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide }), SP.sack, 0.4, 0.7);
