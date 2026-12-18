// Planenanhänger aus der Nähe (Gregor 16.12.: Bild vom Anhänger): Plane mit Spriegeln, Falten, Saum, Ösen und Gummiseil, Bordwände mit Sicken und Verschlüssen,
// runde Räder mit Profil, gewölbte Kotflügel, Deichsel mit Stützrad und Kupplung, Leuchtenträger, Kennzeichen. Maße wie das alte Modell (tools/anhaenger_modell.mjs, weiterhin Fernstufe):
// Längsachse z, Deichsel +z, 3,5 × 1,95 m. Ein Netz mit Eckenfarben, damit es sich wie bisher als Instanz zeichnen lässt.
import * as THREE from 'three';
import { Teile, lageM, reifenBauen } from './panzerteile.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PLANEN = { grau: 0x7c8083, blau: 0x2d4f86, gruen: 0x3f5f43, rot: 0x8a2a24 }, ZINK = 0x9da2a3, ZINK2 = 0x868b8c, DUNKEL = 0x2a2b2d, GUMMI = 0x1a1a1a;
const ZH = -1.75, ZV = 0.75, X = 0.8, Y0 = 0.86, Y1 = 1.82, bogen = [ZH + 0.04, -1.14, -0.5, 0.14, ZV - 0.04];
const h1 = n => { const s = Math.sin(n * 91.7 + 17.1) * 43758.5453; return s - Math.floor(s); };
function rausch(x, z) { const i = Math.floor(x), j = Math.floor(z), s = v => v * v * (3 - 2 * v), f = s(x - i), g = s(z - j), q = (a, b) => h1(a * 7.3 + b * 41.9); return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }
function feld(t, nu, nv, punkt, farbe, ton) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, T = []; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5; p.setXYZ(i, ...punkt(u, v)); T.push(ton(u, v)); }
  g.computeVertexNormals(); const C = new THREE.Color(farbe), ab = t.c.length, ix = g.index.array; t.dazu(g, farbe); for (let i = 0; i < ix.length; i++) { const f = T[ix[i]]; t.c[ab + i * 3] = C.r * f; t.c[ab + i * 3 + 1] = C.g * f; t.c[ab + i * 3 + 2] = C.b * f; }
}
export function anhaengerGeometrie(farbe = 'blau', fein = true) {
  const t = new Teile(), P = PLANEN[farbe] ?? PLANEN.grau, F = fein ? 1 : 0.4, n = k => Math.max(2, Math.round(k * F)), xp = X + 0.022, zv = ZV + 0.02, zh = ZH - 0.02, rand = u => Math.min(1, Math.min(u, 1 - u) * 14);   // Plane außen über den Bordwänden; rand: Falten laufen an den Ecken aus
  // wie weit die Plane zwischen den Spriegeln einfällt (0 am Bügel)
  const ein = z => { for (let i = 1; i < bogen.length; i++) if (z <= bogen[i]) { const f = (z - bogen[i - 1]) / (bogen[i] - bogen[i - 1]); return Math.sin(Math.max(0, f) * Math.PI); } return 0; };
  for (const s of [-1, 1]) feld(t, n(40), n(10), (u, v) => { const z = s > 0 ? zv + (zh - zv) * u : zh + (zv - zh) * u, e = ein(z), falte = (0.008 * Math.sin(z * 21 + v * 3) * (1 - v) + 0.014 * rausch(z * 5, v * 4 + s)) * rand(u); return [s * (xp - 0.05 * e * Math.sin(Math.max(0, v * 1.25 - 0.25) * Math.PI) + falte), Y0 - 0.1 + (Y1 - Y0 + 0.1) * v, z]; }, P, (u, v) => { const z = s > 0 ? zv + (zh - zv) * u : zh + (zv - zh) * u; return (0.82 + 0.16 * rausch(z * 4, v * 3) + 0.12 * (1 - ein(z))) * (v < 0.16 ? 0.72 + 1.4 * v : 1) * (v < 0.1 ? 0.9 : 1); });
  // Dach: gewölbt, zwischen den Bügeln leicht eingesunken (Wasserflecken)
  feld(t, n(14), n(40), (u, v) => { const x = (u - 0.5) * 2 * xp, z = zv + (zh - zv) * v, r = 1 - (x / xp) ** 4; return [x, Y1 + 0.128 * r * (1 - 0.28 * ein(z) * rand(v)), z]; }, P, (u, v) => 0.92 + 0.2 * rausch(u * 5, v * 9) - 0.14 * ein(ZV + (ZH - ZV) * v) * rausch(u * 9, v * 14));
  for (const s of [-1, 1]) feld(t, n(16), n(10), (u, v) => { const x = s * (u - 0.5) * 2 * xp, r = 1 - (x / xp) ** 4; return [x, Y0 - 0.1 + (Y1 + 0.128 * r - Y0 + 0.1) * v, (s > 0 ? zv : zh) + s * (0.008 * Math.sin(x * 17 + v * 2) * (1 - v) + 0.012 * rausch(x * 5, v * 5)) * rand(u) * Math.min(1, (1 - v) * 8)]; }, P, (u, v) => (s > 0 ? 0.94 : 0.9) + 0.12 * rausch(u * 6, v * 5) - 0.2 * (v < 0.1 ? 1 : 0));
  if (fein) {   // Nähte über den Bügeln, Ösen mit Gummiseil, Heckplane mit Riemen
    for (const z of bogen) { t.rohr([V(-xp - 0.004, Y0 - 0.07, z), V(-xp - 0.003, Y0 + 0.4, z), V(-xp, Y1 - 0.03, z), V(-xp * 0.96, Y1 + 0.022, z), V(-xp * 0.75, Y1 + 0.088, z), V(0, Y1 + 0.128, z), V(xp * 0.75, Y1 + 0.088, z), V(xp * 0.96, Y1 + 0.022, z), V(xp, Y1 - 0.03, z), V(xp + 0.003, Y0 + 0.4, z), V(xp + 0.004, Y0 - 0.07, z)], 0.0065, new THREE.Color(P).multiplyScalar(0.8).getHex(), 36); }
    for (const s of [-1, 1]) { const pkt = []; for (let i = 0; i <= 10; i++) { const z = ZH + 0.12 + (ZV - ZH - 0.24) * i / 10; t.dazu(new THREE.TorusGeometry(0.014, 0.004, 4, 8).rotateY(Math.PI / 2), 0xc2c5c4, lageM(s * (xp + 0.018), Y0 - 0.06, z)); pkt.push(V(s * (xp + 0.024), Y0 - 0.06, z)); if (i < 10) { const zm = z + (ZV - ZH - 0.24) / 20; pkt.push(V(s * (X + 0.034), Y0 - 0.17, zm)); t.kasten(0.022, 0.03, 0.02, ZINK2, lageM(s * (X + 0.018), Y0 - 0.15, zm)); } } t.rohr(pkt, 0.0045, 0x222222, 70); }
    for (const x of [-0.5, 0, 0.5]) { t.kasten(0.035, 0.5, 0.006, 0x2b2b29, lageM(x, Y0 + 0.12, zh - 0.014)); t.kasten(0.05, 0.035, 0.014, 0xb0b3b2, lageM(x, Y0 + 0.0, zh - 0.02)); }
  }
  // Bordwände: verzinktes Blech mit Sicken, Eckrungen, Verschlüsse
  t.kasten(2 * X, 0.03, ZV - ZH, ZINK2, lageM(0, 0.435, (ZH + ZV) / 2)); for (const s of [-1, 1]) { t.kasten(0.025, 0.38, ZV - ZH - 0.06, ZINK, lageM(s * (X - 0.0125), 0.63, (ZH + ZV) / 2)); for (const y of [0.52, 0.63, 0.74]) t.kasten(0.014, 0.026, ZV - ZH - 0.14, ZINK2, lageM(s * (X + 0.006), y, (ZH + ZV) / 2)); t.kasten(0.034, 0.02, ZV - ZH - 0.04, ZINK, lageM(s * (X - 0.008), 0.825, (ZH + ZV) / 2)); }
  for (const z of [ZH, ZV]) { const s = z < 0 ? -1 : 1; t.kasten(2 * X - 0.06, 0.38, 0.025, ZINK, lageM(0, 0.63, z - s * 0.0125)); for (const y of [0.55, 0.72]) t.kasten(2 * X - 0.18, 0.026, 0.014, ZINK2, lageM(0, y, z + s * 0.004)); for (const x of [-1, 1]) { t.kasten(0.05, 0.46, 0.05, ZINK2, lageM(x * (X - 0.02), 0.62, z - s * 0.02)); if (fein) { t.kasten(0.03, 0.1, 0.03, DUNKEL, lageM(x * (X + 0.012), 0.72, z - s * 0.09)); t.walze(0.007, 0.09, 0xc2c5c4, lageM(x * (X + 0.03), 0.71, z - s * 0.09), 6); } } }
  // Rahmen, Achse, Räder, Kotflügel
  for (const s of [-1, 1]) t.kasten(0.06, 0.1, 2.2, ZINK2, lageM(s * 0.5, 0.37, -0.5)); for (const z of [-1.5, -0.2, 0.55]) t.kasten(1.1, 0.07, 0.05, ZINK2, lageM(0, 0.37, z)); t.walze(0.032, 1.66, DUNKEL, lageM(0, 0.3, -0.55, 0, 0, Math.PI / 2), 8);
  for (const s of [-1, 1]) {
    t.dazu(reifenBauen({ r: 0.3, b: 0.17, s, felge: 0xa7abac, fein: false }), 0xffffff, lageM(s * 0.885, 0.3, -0.55)); const ab = t.c.length; const alt = reifenBauen({ r: 0.3, b: 0.17, s, felge: 0xa7abac, fein: false }).attributes.color.array; for (let i = 0; i < alt.length; i++) t.c[ab - alt.length + i] = alt[i];
    if (fein) { for (let i = 0; i < 5; i++) { const w = i / 5 * Math.PI * 2; t.walze(0.011, 0.016, 0x6a6e70, lageM(s * 0.955, 0.3 + Math.cos(w) * 0.07, -0.55 + Math.sin(w) * 0.07, 0, 0, Math.PI / 2), 6); } for (const x of [-0.045, -0.015, 0.015, 0.045]) t.dazu(new THREE.TorusGeometry(0.2955, 0.0055, 4, 30).rotateY(Math.PI / 2), 0x0e0e0e, lageM(s * 0.885 + x, 0.3, -0.55)); }
    const N = fein ? 12 : 6; feld(t, N, 1, (u, v) => { const w = Math.PI * (0.06 + 0.88 * u); return [s * (0.79 + 0.2 * v), 0.3 + Math.sin(w) * 0.375, -0.55 + s * Math.cos(w) * 0.42]; }, DUNKEL, () => 1); feld(t, N, 1, (u, v) => { const w = Math.PI * (0.06 + 0.88 * u); return [s * 0.99, 0.3 + Math.sin(w) * (0.375 - 0.035 * v), -0.55 + s * Math.cos(w) * (0.42 - 0.03 * v)]; }, DUNKEL, () => 1.2); feld(t, N, 1, (u, v) => { const w = Math.PI * (0.06 + 0.88 * u); return [s * (0.99 - 0.2 * v), 0.3 + Math.sin(w) * 0.365, -0.55 + s * Math.cos(w) * 0.41]; }, 0x151515, () => 1);
    // Deichsel (A), Leuchte, Rückstrahler, Unterlegkeil
    const a = V(s * 0.5, 0.37, ZV - 0.15), c = V(s * 0.04, 0.4, 1.45), m = new THREE.Matrix4().lookAt(a, c, V(0, 1, 0)).setPosition(a.clone().add(c).multiplyScalar(0.5)); t.kasten(0.06, 0.08, a.distanceTo(c), ZINK2, m);
    t.kasten(0.2, 0.1, 0.05, GUMMI, lageM(s * 0.62, 0.36, ZH - 0.0)); t.kasten(0.08, 0.075, 0.012, 0x7a120e, lageM(s * 0.665, 0.36, ZH - 0.026)); t.kasten(0.045, 0.075, 0.012, 0xa8560f, lageM(s * 0.6, 0.36, ZH - 0.026)); t.kasten(0.035, 0.075, 0.012, 0xc9c9c2, lageM(s * 0.555, 0.36, ZH - 0.026));
    t.dazu(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 3).rotateX(Math.PI / 2), 0x8e1410, lageM(s * 0.42, 0.37, ZH - 0.028)); if (fein) { t.kasten(0.05, 0.035, 0.01, 0xb0640f, lageM(s * (X + 0.012), 0.47, 0.3, 0, Math.PI / 2)); t.kasten(0.09, 0.09, 0.16, 0xb59a17, lageM(s * 0.3, 0.44, 0.83)); }
  }
  t.kasten(1.5, 0.035, 0.035, DUNKEL, lageM(0, 0.36, ZH + 0.035)); t.kasten(0.52, 0.11, 0.008, 0xe6e6e0, lageM(0, 0.5, ZH - 0.012)); t.kasten(0.04, 0.11, 0.01, 0x1f3f9a, lageM(0.24, 0.5, ZH - 0.013));
  if (fein) for (let i = 0; i < 7; i++) if (i !== 3) t.kasten(0.026, 0.06, 0.01, 0x16161a, lageM(0.185 - i * 0.058, 0.5, ZH - 0.0135)); 
  // Kupplung, Handgriff, Stützrad mit Kurbel, Kabel
  t.kasten(0.09, 0.08, 0.24, ZINK2, lageM(0, 0.4, 1.52)); t.kasten(0.075, 0.09, 0.14, DUNKEL, lageM(0, 0.4, 1.68)); t.kasten(0.03, 0.03, 0.16, GUMMI, lageM(0, 0.475, 1.6, -0.35));
  t.walze(0.026, 0.62, ZINK, lageM(0.1, 0.5, 1.3), 10); t.walze(0.02, 0.2, ZINK2, lageM(0.1, 0.15, 1.3), 8); t.walze(0.085, 0.05, GUMMI, lageM(0.1, 0.085, 1.28, 0, 0, Math.PI / 2), 16); t.walze(0.045, 0.056, 0x8b8f90, lageM(0.1, 0.085, 1.28, 0, 0, Math.PI / 2), 12); t.kasten(0.03, 0.02, 0.12, DUNKEL, lageM(0.1, 0.82, 1.35)); t.walze(0.012, 0.07, GUMMI, lageM(0.1, 0.86, 1.4), 8);
  if (fein) t.rohr([V(-0.06, 0.44, 0.8), V(-0.05, 0.43, 1.2), V(-0.04, 0.46, 1.5), V(-0.05, 0.3, 1.62), V(-0.04, 0.42, 1.7)], 0.008, 0x141414, 24);
  return t.geometrie();
}
export function anhaengerBauen(farbe, fein) {
  const g = new THREE.Group(), n = new THREE.Mesh(anhaengerGeometrie(farbe, fein), new THREE.MeshStandardMaterial({ name: 'anhaenger', vertexColors: true, roughness: 0.82, metalness: 0.05 })); n.name = 'anhaenger_1'; g.add(n); return g;
}
