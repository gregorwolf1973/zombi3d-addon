// Zapfsäule (Gregor 16.12.: Tankstelle): Gehäuse mit Sockel und farbigem Kopf, je Seite Anzeige mit Ziffern, Tastenfeld, vier Zapfpistolen in ihren Schächten und Schläuche,
// die oben aus dem Kopf kommen und unten durchhängen. Bedienseiten ±z, Fuß y = 0, rund 0,62 × 0,5 × 1,9 m. Ein Netz mit Eckenfarben, wird mit der Tankstelle verschmolzen.
import * as THREE from 'three';
import { Teile, lageM } from './panzerteile.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ZIFFER = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
// Siebensegment-Zahl, mittig bei (x, y) auf der Fläche z
function zahlen(t, text, x, y, h, m, farbe) {
  const b = h * 0.5, d = h * 0.13, S = { a: [0, h / 2, b, d], g: [0, 0, b, d], d: [0, -h / 2, b, d], f: [-b / 2, h / 4, d, h / 2], b: [b / 2, h / 4, d, h / 2], e: [-b / 2, -h / 4, d, h / 2], c: [b / 2, -h / 4, d, h / 2] };
  let px = x - (text.length - 1) * h * 0.42; for (const c of text) { if (c === ',') t.dazu(new THREE.PlaneGeometry(d, d), farbe, m.clone().multiply(lageM(px, y - h / 2, 0))); else for (const s of ZIFFER[c] ?? '') { const q = S[s]; t.dazu(new THREE.PlaneGeometry(q[2], q[3]), farbe, m.clone().multiply(lageM(px + q[0], y + q[1], 0))); } px += h * 0.84; }
}
const merk = new Map();
export function zapfsaeule(kopf = 0x1d5fc4, saat = 1, fein = true) {
  const key = [kopf, saat % 3, fein].join(); if (merk.has(key)) return merk.get(key).clone();
  const t = new Teile(), B = 0.62, T = 0.44, hell = 0xdfe1de, grau = 0x8f9496, dunkel = 0x24272a;
  t.kasten(B + 0.06, 0.1, T + 0.06, 0x4a4d50, lageM(0, 0.05, 0)); t.kasten(B, 0.82, T, hell, lageM(0, 0.51, 0)); t.kasten(B - 0.04, 0.62, T - 0.03, 0xcfd2d0, lageM(0, 1.22, 0)); for (const x of [-1, 1]) { t.kasten(0.035, 1.5, T + 0.02, grau, lageM(x * (B / 2 - 0.005), 0.85, 0)); }
  t.kasten(B + 0.05, 0.28, T + 0.08, kopf, lageM(0, 1.72, 0)); t.kasten(B + 0.07, 0.025, T + 0.1, 0xf0f1ee, lageM(0, 1.585, 0)); t.kasten(B + 0.07, 0.03, T + 0.1, dunkel, lageM(0, 1.87, 0)); t.kasten(B + 0.02, 0.03, T + 0.02, kopf, lageM(0, 0.93, 0));
  const preis = [['52,84', '31,07'], ['70,10', '40,02'], ['18,66', '10,38']][saat % 3], duesen = [0x1f7a3a, 0x2b2b2b, 0x2d4fa0, 0xb88a14];
  for (const s of [1, -1]) {
    const m = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI), L = (x, y, z, a = 0, b = 0, c = 0) => m.clone().multiply(lageM(x, y, z, a, b, c)), zf = T / 2 - 0.015;
    const zahl = fein ? zahlen : () => {}; t.kasten(0.44, 0.3, 0.02, dunkel, L(0.0, 1.38, zf + 0.008)); for (const [i, y] of [1.455, 1.35].entries()) { t.kasten(0.36, 0.075, 0.006, 0x9fb59a, L(0, y, zf + 0.02)); zahl(t, preis[i], 0.02, y, 0.045, L(0, 0, zf + 0.0245), 0x101810); } t.kasten(0.36, 0.035, 0.006, 0x9fb59a, L(0, 1.275, zf + 0.02)); zahl(t, '1,698', 0.02, 1.275, 0.02, L(0, 0, zf + 0.0245), 0x101810);
    zahl(t, String(1 + (saat + (s > 0 ? 0 : 1)) % 8), 0, 1.72, 0.15, L(0, 0, T / 2 + 0.042), 0xf4f4f0);
    t.kasten(B - 0.1, 0.22, 0.02, 0x3a3d40, L(0, 1.06, zf + 0.008));
    for (let i = 0; i < 4; i++) {   // Zapfpistolen: Schacht, Griff, Bügel, Rohr, Farbring, Schlauch
      const x = -0.195 + i * 0.13, f = duesen[i], xs = (i < 2 ? -1 : 1) * (i === 0 || i === 3 ? 0.292 : 0.262); t.kasten(0.095, 0.2, 0.012, 0x17191b, L(x, 1.06, zf + 0.02)); t.kasten(0.05, 0.13, 0.05, f, L(x, 1.07, zf + 0.06, 0.25)); t.kasten(0.036, 0.1, 0.035, 0x1c1e20, L(x, 0.975, zf + 0.085, 0.5)); t.walze(0.011, 0.1, 0xb9bdbf, L(x, 1.13, zf + 0.035, -0.5), 8);
      if (fein) { t.rohr([V(x, 1.02, zf + 0.085), V(x, 0.99, zf + 0.125), V(x, 0.94, zf + 0.115)], 0.005, 0x9fa3a5, 6, m); t.rohr([V(x, 0.935, zf + 0.1), V(x * 1.03, 0.75, zf + 0.15), V((x + xs) / 2, 0.42 + 0.04 * (i % 2), zf + 0.14 + 0.012 * i), V(xs, 0.56, zf + 0.1), V(xs, 1.1, zf + 0.05), V(xs, 1.56, zf + 0.045)], 0.0125, 0x191a1b, 18, m); }
    }
    for (let i = 0; i < 4; i++) { t.kasten(0.1, 0.05, 0.004, duesen[i], L(-0.195 + i * 0.13, 1.195, zf + 0.004)); } t.kasten(0.2, 0.13, 0.004, 0xe9e3c4, L(-0.14, 0.72, T / 2 + 0.002)); t.kasten(0.09, 0.09, 0.004, 0xc02a1e, L(0.1, 0.74, T / 2 + 0.002)); t.kasten(0.06, 0.02, 0.005, 0xf2f2ee, L(0.1, 0.74, T / 2 + 0.003)); t.kasten(0.42, 0.012, 0.006, grau, L(0, 0.2, T / 2)); for (const x of [-0.25, 0.25]) t.walze(0.008, 0.006, 0x5c6062, L(x, 0.86, T / 2 + 0.002, Math.PI / 2), 8);
  }
  const g = t.geometrie(); merk.set(key, g); return g.clone();
}
// Papierspender mit Eimer und Wischer, neben der Säule
export function putzstation() {
  const t = new Teile(); t.walze(0.022, 1.05, 0x8f9496, lageM(0, 0.52, 0), 10); t.walze(0.13, 0.03, 0x4a4d50, lageM(0, 0.015, 0), 16); t.kasten(0.24, 0.3, 0.16, 0x2f65b0, lageM(0, 1.1, 0)); t.kasten(0.16, 0.05, 0.02, 0x14161a, lageM(0, 0.98, 0.075)); t.kasten(0.14, 0.09, 0.004, 0xeef0ea, lageM(0, 0.925, 0.08, 0.1)); t.walze(0.11, 0.24, 0x2c2f33, lageM(0, 0.6, 0.15), 16, 0.135, true); t.walze(0.105, 0.01, 0x55707a, lageM(0, 0.66, 0.15), 16); t.walze(0.01, 0.5, 0x1a1a1a, lageM(0.05, 0.85, 0.16, 0.12, 0, -0.15), 8); t.kasten(0.2, 0.035, 0.03, 0x222222, lageM(0.09, 1.1, 0.19)); return t.geometrie();
}
