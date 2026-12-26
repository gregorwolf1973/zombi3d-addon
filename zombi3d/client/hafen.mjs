// LVL3 Kertsch, Stufe 2 (24.12.): Hafen zeichnen – Kaimauer mit Betonkante, Reifenfendern und Pollern, Stege und Molen auf Pfählen, Lagertanks (alles gerechnet),
// Portalkräne und Frachter als Modelle (client/modelle/hafen/*.glb, CC BY 4.0, tools/hafen_bauen.mjs, CREDITS.md) in Nah- und Fernfassung.
// Lage und Maße aus gemeinsam/hafen.mjs (dieselben Zahlen wie Kollision und Decks).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { plakateBauen, PlakatKipper } from './plakatwand.mjs';
import { containerZeichnen } from './container.mjs';
import { SILO_AB } from '../gemeinsam/krimstrasse.mjs';   // Silos: client/krim.mjs
import { KAI_H, SCHIFF, kaiStuecke, kaiRing, stegRing, schiffLage, tankNummern } from '../gemeinsam/hafen.mjs';
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// Sammler für Vielecke mit Eckenfarbe; Koordinaten durch eine Lage (lokal → Welt)
export class Bau {
  constructor(uv = false) { this.p = []; this.n = []; this.c = []; this.uv = uv ? [] : null; this.ort = (u, y, v) => [u, y, v]; }
  lage(x, z, w) { const s = Math.sin(w), c = Math.cos(w); this.ort = (u, y, v) => [x + u * s + v * c, y, z + u * c - v * s]; return this; }   // u längs, v quer (wie gemeinsam/hafen.mjs)
  frei() { this.ort = (x, y, z) => [x, y, z]; return this; }
  dreieck(a, b, c, f) { const [A, B, D] = [a, b, c].map(q => this.ort(...q)), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const q of [A, B, D]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...f); } }
  vier(a, b, c, d, f) { this.dreieck(a, b, c, f); this.dreieck(a, c, d, f); }
  // Quader: Mitte (u, v), Unterkante y, Maße lu × h × lv
  kasten(u, y, v, lu, h, lv, f, oben = f) {
    const a = u - lu / 2, b = u + lu / 2, c = v - lv / 2, d = v + lv / 2, t = y + h;
    this.vier([a, y, c], [b, y, c], [b, t, c], [a, t, c], f); this.vier([b, y, d], [a, y, d], [a, t, d], [b, t, d], f); this.vier([b, y, c], [b, y, d], [b, t, d], [b, t, c], f); this.vier([a, y, d], [a, y, c], [a, t, c], [a, t, d], f); this.vier([a, t, c], [b, t, c], [b, t, d], [a, t, d], oben); this.vier([a, y, d], [b, y, d], [b, y, c], [a, y, c], f);
  }
  // Balken von a nach b (lokal [u, y, v]) mit Dicke d
  balken(a, b, d, f) {
    const r = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...r) || 1, e = r.map(q => q / l), h = Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]], sl = Math.hypot(...s), S = s.map(q => q / sl * d / 2), T = [S[1] * e[2] - S[2] * e[1], S[2] * e[0] - S[0] * e[2], S[0] * e[1] - S[1] * e[0]];
    const E = (p, i, j) => [p[0] + S[0] * i + T[0] * j, p[1] + S[1] * i + T[1] * j, p[2] + S[2] * i + T[2] * j], K = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    K.forEach((k, i) => { const q = K[(i + 1) % 4]; this.vier(E(a, ...k), E(a, ...q), E(b, ...q), E(b, ...k), f); });
  }
  zylinder(u, y, v, r, h, f, n = 16, r2 = r, deckel = f) { for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, P = (w, q, t) => [u + Math.sin(w) * q, t, v + Math.cos(w) * q]; this.vier(P(a, r, y), P(b, r, y), P(b, r2, y + h), P(a, r2, y + h), f); if (deckel) this.dreieck(P(a, r2, y + h), P(b, r2, y + h), [u, y + h, v], deckel); } }
  netz(mat, name) { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; return m; }
}
const WEISS = C(0xffffff), GRAU = C(0x8d8f8c), DUNKEL = C(0x2b2d2e), ROST = C(0x6b3c26), GUMMI = C(0x17181a), GELB = C(0xc79a1c);

function kai(beton, stahl, H, meer) {
  const oben = meer + KAI_H + 0.03, unten = meer - 4.5, F = C(0xb5b1a6), F2 = C(0x9b978c), nass = C(0x5c5f55);
  for (const k of kaiStuecke(H.kai)) {
    const [a, b, c, d] = kaiRing(k), V = (p, y, w = 0) => [p[0] - k.nx * w, y, p[1] - k.nz * w];   // w: über die Kante hinaus zum Wasser
    beton.frei(); beton.vier(V(d, oben), V(c, oben), V(b, oben, 0.12), V(a, oben, 0.12), F);
    beton.vier(V(a, oben, 0.12), V(b, oben, 0.12), V(b, oben - 0.55, 0.12), V(a, oben - 0.55, 0.12), F2); beton.vier(V(a, oben - 0.55, 0.12), V(b, oben - 0.55, 0.12), V(b, oben - 0.55), V(a, oben - 0.55), F2);
    beton.vier(V(a, oben - 0.55), V(b, oben - 0.55), V(b, meer + 0.35), V(a, meer + 0.35), F2); beton.vier(V(a, meer + 0.35), V(b, meer + 0.35), V(b, unten), V(a, unten), nass);
    const w = Math.atan2(k.ux, k.uz), P = (t, q) => [k.a[0] + k.ux * t + k.nx * q, k.a[1] + k.uz * t + k.nz * q];
    for (let t = 4; t < k.L - 2; t += 7) { const [x, z] = P(t, -0.28); stahl.lage(x, z, w); for (let i = 0; i < 10; i++) { const u0 = i / 10 * 2 * Math.PI, u1 = (i + 1) / 10 * 2 * Math.PI, E = (u, r, v) => [Math.cos(u) * r, meer + 0.75 + Math.sin(u) * r, v]; for (const v of [-0.14, 0.14]) stahl.vier(E(u0, 0.5, v), E(u1, 0.5, v), E(u1, 0.24, v), E(u0, 0.24, v), GUMMI); stahl.vier(E(u0, 0.5, -0.14), E(u1, 0.5, -0.14), E(u1, 0.5, 0.14), E(u0, 0.5, 0.14), GUMMI); } }   // Reifenfender
    for (let t = 10; t < k.L - 5; t += 22) { const [x, z] = P(t, 0.7); stahl.lage(x, z, w); stahl.zylinder(0, oben - 0.02, 0, 0.2, 0.42, DUNKEL, 10); stahl.zylinder(0, oben + 0.38, 0, 0.3, 0.12, DUNKEL, 10); }   // Poller
  }
  const platte = (ring, dicke) => {
    beton.frei(); const y0 = oben - dicke; for (const [i, j, l] of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p[0], p[1])), [])) { const T = [ring[i], ring[j], ring[l]], links = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) > 0 ? [T[0], T[2], T[1]] : T; beton.dreieck(...links.map(p => [p[0], oben, p[1]]), F); }
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; beton.vier([p[0], oben, p[1]], [q[0], oben, q[1]], [q[0], y0, q[1]], [p[0], y0, p[1]], F2); const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 7)); for (let t = 0; t < n; t++) { const f = (t + 0.5) / n; stahl.lage(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, 0); stahl.zylinder(0, unten, 0, 0.22, y0 - unten, ROST, 8, 0.22, null); } });
  };
  for (const s of H.stege ?? []) platte(stegRing(s), 0.4);
  for (const m of H.molen ?? []) platte(m, 0.9);
}

// ---- Lagertanks: Mantel mit eigener Blechtextur (welt/texturen/tank_*.webp, tools: lvl3-kertsch/werkzeug/tank_textur.py), flaches Kegeldach, Wendeltreppe, Geländer, Stutzen, Beschriftung
const TAFEL = { ziffer: 128, breit: 1280, hoch: 256 };   // Bildchen für die Beschriftung: oben die Ziffern, unten „ОГНЕОПАСНО“ (feuergefährlich)
function beschriftung() {
  const l = document.createElement('canvas'); l.width = TAFEL.breit; l.height = TAFEL.hoch; const g = l.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1d3350'; g.font = 'bold 118px "DejaVu Sans Condensed", Arial, sans-serif'; for (let i = 0; i < 10; i++) g.fillText(String(i), i * TAFEL.ziffer + 64, 68);
  g.fillStyle = '#a32018'; g.font = 'bold 104px "DejaVu Sans Condensed", Arial, sans-serif'; g.fillText('ОГНЕОПАСНО', TAFEL.breit / 2, 196, TAFEL.breit - 20); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.globalAlpha = 0.5; g.fillRect(Math.random() * TAFEL.breit, Math.random() * TAFEL.hoch, 1 + Math.random() * 5, 1 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(l); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function tanks(mantel, stahl, sockel, schrift, H, info) {
  const nach = new Map(info.map((h, i) => [h.id, i])), P = (w, r, y) => [Math.sin(w) * r, y, Math.cos(w) * r];
  H.tanks?.forEach((t, i) => {
    const h = info[nach.get(t.id)]; if (!h || t.h > SILO_AB) return; const F = [C(0xffffff), C(0xe9ebe4), C(0xf4eedd), C(0xd8dfdf)][i % 4], y0 = h.zg - 0.6, y1 = h.zg + t.h, r = t.r, n = r > 7 ? 48 : 32, W = Math.max(1, Math.round(2 * Math.PI * r / 18)), dach = y1 + Math.max(0.35, r * 0.075), versatz = (i * 0.37) % 1;
    for (const b of [mantel, stahl, sockel, schrift]) b.lage(t.x, t.z, 0);
    const vier = (a, b, c, d, ua, ub, uc, ud, f) => { mantel.dreieck(a, b, c, f); mantel.uv.push(...ua, ...ub, ...uc); mantel.dreieck(a, c, d, f); mantel.uv.push(...ua, ...uc, ...ud); };
    for (let k = 0; k < n; k++) {
      const a = k / n * 2 * Math.PI, b = (k + 1) / n * 2 * Math.PI, u0 = k / n * W + versatz, u1 = (k + 1) / n * W + versatz; vier(P(a, r, y0), P(b, r, y0), P(b, r, y1), P(a, r, y1), [u0, 0], [u1, 0], [u1, 1], [u0, 1], F);
      const q = p => [p[0] / 18 + versatz, p[2] / 18]; const A = P(a, r, y1), B = P(b, r, y1), D = [0, dach, 0]; mantel.dreieck(A, B, D, F.map(c => c * 0.8)); mantel.uv.push(...q(A), ...q(B), ...q(D));
    }
    // Eckennormalen rund statt kantig (nur Mantel)
    sockel.zylinder(0, y0 - 0.3, 0, r + 0.5, 0.95, C(0xa8a49a), n, r + 0.42); stahl.zylinder(0, y1 - 0.12, 0, r + 0.09, 0.14, GRAU, n, r + 0.09, null);
    // Wendeltreppe am Mantel: Stufen, Wangen, Handlauf mit Pfosten; oben Podest
    const st = Math.round((y1 - y0 - 0.6) / 0.21), dw = 0.27 / (r + 0.45), w0 = i * 1.7, dreh = i % 2 ? 1 : -1, B0 = r + 0.06, B1 = r + 0.86, w = k => w0 + dreh * k * dw, Y = k => y0 + 0.65 + k * 0.21;
    for (let k = 0; k < st; k++) { const [a, b] = dreh > 0 ? [w(k), w(k + 1.15)] : [w(k + 1.15), w(k)], y = Y(k); stahl.vier(P(a, B0, y), P(a, B1, y), P(b, B1, y), P(b, B0, y), GRAU); stahl.vier(P(a, B0, y - 0.04), P(b, B0, y - 0.04), P(b, B1, y - 0.04), P(a, B1, y - 0.04), DUNKEL); if (k % 5 === 0) stahl.balken(P(w(k), B1, y), P(w(k), B1, y + 1.05), 0.045, GELB); }
    for (let k = 0; k < st; k += 4) { const e = Math.min(st, k + 4); for (const z of [1.05, 0.55]) stahl.balken(P(w(k), B1, Y(k) + z), P(w(e), B1, Y(e) + z), 0.045, GELB); stahl.balken(P(w(k), B1, Y(k) - 0.08), P(w(e), B1, Y(e) - 0.08), 0.11, GRAU); }
    { const a = w(st), b = w(st + 5); stahl.vier(P(Math.min(a, b), B0 - 0.6, y1 + 0.08), P(Math.min(a, b), B1, y1 + 0.08), P(Math.max(a, b), B1, y1 + 0.08), P(Math.max(a, b), B0 - 0.6, y1 + 0.08), GRAU); stahl.balken(P(a, B1, y1 + 1.1), P(b, B1, y1 + 1.1), 0.045, GELB); stahl.balken(P(b, B1, y1), P(b, B1, y1 + 1.1), 0.045, GELB); stahl.balken(P(b, B1, y1 + 1.1), P(b, r, y1 + 1.1), 0.045, GELB); }
    const m = Math.max(10, Math.round(2 * Math.PI * r / 1.9)); for (let k = 0; k < m; k++) { const a = k / m * 2 * Math.PI, b = (k + 1) / m * 2 * Math.PI, R = r - 0.08; stahl.balken(P(a, R, y1), P(a, R, y1 + 1.05), 0.04, GELB); for (const z of [1.05, 0.55]) stahl.balken(P(a, R, y1 + z), P(b, R, y1 + z), 0.035, GELB); }   // Geländer am Dachrand
    // Entlüftung und Mannloch auf dem Dach, zwei Rohrstutzen mit Schieber und Handrad, Mannloch im Mantel
    stahl.zylinder(0, dach - 0.05, 0, 0.16, 0.7, GRAU, 8); stahl.zylinder(0, dach + 0.6, 0, 0.34, 0.16, GRAU, 8, 0.1); { const [x, , z] = P(w0 + 2.2, r * 0.6, 0); stahl.zylinder(x, y1 + (dach - y1) * 0.4 - 0.1, z, 0.42, 0.35, DUNKEL, 12); }
    for (const q of [-0.07, 0.07]) { const a = w0 + Math.PI + q * 14 / r, E = d => P(a, r + d, y0 + 1.05); stahl.balken(E(-0.2), E(1.7), 0.32, GRAU); stahl.balken(E(0.75), E(0.95), 0.52, DUNKEL); stahl.balken(P(a, r + 0.85, y0 + 1.05), P(a, r + 0.85, y0 + 1.75), 0.09, DUNKEL); const [x, , z] = P(a, r + 0.85, 0); stahl.zylinder(x, y0 + 1.75, z, 0.24, 0.05, C(0x9c2318), 10); stahl.balken(P(a, r + 1.6, y0 + 1.15), P(a, r + 1.6, y0 - 0.1), 0.32, GRAU); }
    { const a = w0 + Math.PI * 0.62, M = (d, b, z) => P(a + b / r, r + d, y0 + 1.5 + z); for (let k = 0; k < 14; k++) { const c = k / 14 * 2 * Math.PI, e = (k + 1) / 14 * 2 * Math.PI; stahl.dreieck(M(0.16, 0, 0), M(0.16, Math.sin(c) * 0.42, Math.cos(c) * 0.42), M(0.16, Math.sin(e) * 0.42, Math.cos(e) * 0.42), GRAU); stahl.vier(M(0.16, Math.sin(c) * 0.42, Math.cos(c) * 0.42), M(0.16, Math.sin(e) * 0.42, Math.cos(e) * 0.42), M(-0.1, Math.sin(e) * 0.42, Math.cos(e) * 0.42), M(-0.1, Math.sin(c) * 0.42, Math.cos(c) * 0.42), DUNKEL); } }
    // Nummer und Warnung, auf zwei Seiten dem Mantel nach gebogen
    const zeigen = (mitte, unten, hoch, breit, u0, u1, v0, v1) => { const T = Math.max(2, Math.ceil(breit / 0.8)); for (let k = 0; k < T; k++) { const f = q => mitte + (q / T - 0.5) * breit / r, R = r + 0.035, U = q => u0 + (u1 - u0) * q / T, a = P(f(k), R, unten), b = P(f(k + 1), R, unten), c = P(f(k + 1), R, unten + hoch), d = P(f(k), R, unten + hoch); schrift.dreieck(a, b, c, WEISS); schrift.uv.push(U(k), v0, U(k + 1), v0, U(k + 1), v1); schrift.dreieck(a, c, d, WEISS); schrift.uv.push(U(k), v0, U(k + 1), v1, U(k), v1); } };
    const z = String(i + 1), gr = Math.min(2.6, r * 0.42); for (const s of [0, Math.PI]) { const m0 = w0 + dreh * -0.9 + s; [...z].forEach((c, k) => zeigen(m0 + (k - (z.length - 1) / 2) * gr * 0.72 / r, y0 + t.h * 0.62, gr, gr, c / 10, (Number(c) + 1) / 10, 0.5, 1)); const b = Math.min(7, r * 1.3); zeigen(m0, y0 + t.h * 0.62 - b * 0.13, b * 0.1, b, 0, 1, 0, 0.5); }
  });
}
// Mantel und Dach: Normalen je Tank rund rechnen (Bau legt flache Normalen an)
function rundeMantel(b, H) { const lage = H.tanks ?? []; if (!lage.length) return; for (let i = 0; i < b.p.length; i += 3) { if (Math.abs(b.n[i + 1]) > 0.5) continue; let t = null, bd = 1e9; for (const q of lage) { const d = Math.abs(Math.hypot(b.p[i] - q.x, b.p[i + 2] - q.z) - q.r); if (d < bd) { bd = d; t = q; } } const dx = b.p[i] - t.x, dz = b.p[i + 2] - t.z, l = Math.hypot(dx, dz) || 1; b.n[i] = dx / l; b.n[i + 1] = 0; b.n[i + 2] = dz / l; } }

// ---- Gangways mit Geländer und Leisten, Festmacherleinen (gehen mit dem Schiff unter); Höhen über dem Wasserspiegel
function gangways(stahl) {
  const S = SCHIFF, D = S.deck, g = S.gang, k0 = KAI_H + 0.05; stahl.frei(); stahl.ort = (u, y, v) => [v, y, u];
  for (const u of g.u) {
    const a = S.breit / 2 - 0.35, e = S.breit / 2 + g.l, P = (q, t, y) => [q, y + D + 0.03 + (k0 - D) * t, a + (e - a) * t]; stahl.vier(P(u - g.b / 2, 0, 0), P(u + g.b / 2, 0, 0), P(u + g.b / 2, 1, 0), P(u - g.b / 2, 1, 0), C(0x9aa09f));
    for (const r of [-1, 1]) { const q = u + r * (g.b / 2 + 0.05); stahl.balken(P(q, 0, -0.06), P(q, 1, -0.06), 0.2, GRAU); for (const y of [0.55, 1.05]) stahl.balken(P(q, 0, y), P(q, 1, y), 0.05, GELB); for (let i = 0; i <= 6; i++) stahl.balken(P(q, i / 6, 0), P(q, i / 6, 1.05), 0.05, GELB); }
    for (let i = 1; i < 20; i++) stahl.balken(P(u - g.b / 2, i / 20, 0.02), P(u + g.b / 2, i / 20, 0.02), 0.05, GRAU);
  }
  for (const [u, y, v, uk] of [[53, S.back + 1.75, 5.7, 72], [46, S.back + 1.75, 7.8, 36], [-59, S.heck + 0.9, 9.5, -74], [-57, S.heck + 0.9, 9.5, -44]]) { const A = [u, y, v], B = [uk, KAI_H + 0.35, S.breit / 2 + 1.8]; let p = A; for (let i = 1; i <= 10; i++) { const t = i / 10, q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 1.1 * Math.sin(Math.PI * t), A[2] + (B[2] - A[2]) * t]; stahl.balken(p, q, 0.08, C(0xb9ae8c)); p = q; } }
}

// ---- Modelle: Frachter (nah/fern) und Kräne (Instanzen; Portal fest, Oberteil gedreht)
const laden = datei => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/hafen/' + datei).then(g => { const k = {}; g.scene.updateMatrixWorld(true); for (const n of g.scene.children) { const netze = []; n.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material.side = THREE.DoubleSide; if (m.material.map) m.material.map.anisotropy = 8; netze.push(m); } }); k[n.name] = { knoten: n, netze }; } return k; });
// Das Rot des Modells leuchtet in der Sonne wie Spielzeug: Rottöne entsättigen und abdunkeln, dazu grobe Flecken (Abrieb, Schmutz, Rost) in Modellkoordinaten; die fast schwarzen Eisenteile etwas heller
function deckTon(m, meer) {   // meer: Wasserspiegel – darüber ein nasser, dunkler Streifen mit Algen und eine Kalkkante (26.12.)
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDk;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vDk = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vDk; float dkH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dkN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dkH(i), dkH(i + vec3(1,0,0)), f.x), mix(dkH(i + vec3(0,1,0)), dkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(dkH(i + vec3(0,0,1)), dkH(i + vec3(1,0,1)), f.x), mix(dkH(i + vec3(0,1,1)), dkH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
 { vec3 c = diffuseColor.rgb; float rot = smoothstep(0.08, 0.3, c.r - max(c.g, c.b)), grau = dot(c, vec3(0.3, 0.59, 0.11));
   float n = 0.5 * dkN(vDk * 0.7) + 0.3 * dkN(vDk * 2.9) + 0.2 * dkN(vDk * 11.0), fein = dkN(vDk * vec3(38.0, 9.0, 38.0));
   c = mix(c, mix(vec3(grau), c, 0.72) * 0.62, rot); c *= 0.72 + 0.5 * n + 0.12 * (fein - 0.5);
   c = mix(c, vec3(0.17, 0.085, 0.045) * (0.7 + 0.6 * fein), smoothstep(0.62, 0.74, n) * 0.6); c += 0.018 * smoothstep(0.05, 0.0, grau);
   float nh = vDk.y - (${meer.toFixed(3)}) - 0.25 * (n - 0.5); c = mix(c, c * vec3(0.34, 0.36, 0.33), 1.0 - smoothstep(0.35, 0.62, nh)); c = mix(c, vec3(0.022, 0.034, 0.014) * (0.7 + 0.6 * fein), (1.0 - smoothstep(0.02, 0.3, nh)) * 0.8); c += vec3(0.10, 0.095, 0.085) * smoothstep(0.10, 0.0, abs(nh - 0.74)) * n; diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'frachter' + meer; m.needsUpdate = true;
}
const NAH_SCHIFF = 85, NAH_KRAN = 120;   // m
// Drehung des Oberteils gegen die Fahrtrichtung: meist hinaus aufs Wasser (−v, −90°), je Kran etwas anders; der Kran am Schiff schwenkt über Luke 3
const DREHUNG = [-1.35, -1.9, -0.9, -2.3, -0.92, -1.6, -2.6, -1.2, -1.75, -0.7, -2.1, -1.45];
class Kraene {
  constructor(gruppe, k, liste) {
    this.orte = liste.map(([x, y, z, w], i) => ({ x, z, portal: new THREE.Matrix4().makeRotationY(w).setPosition(x, y, z), oben: new THREE.Matrix4().makeRotationY(w + DREHUNG[i % DREHUNG.length]).setPosition(x, y, z) })); this.teile = [];
    for (const teil of ['portal', 'oben']) for (const stufe of ['nah', 'fern']) for (const m of k[`${teil}_${stufe}`].netze) { const n = new THREE.InstancedMesh(m.geometry, m.material, liste.length); n.name = `kran_${teil}_${stufe}`; n.castShadow = n.receiveShadow = true; n.count = 0; gruppe.add(n); this.teile.push({ n, teil, nah: stufe === 'nah', eigen: m.matrixWorld.clone() }); }
    this.stand = '';
  }
  stufen(x, z) {
    const nah = this.orte.map(o => Math.hypot(o.x - x, o.z - z) < NAH_KRAN), s = nah.join(); if (s === this.stand) return; this.stand = s; const M = new THREE.Matrix4();
    for (const t of this.teile) { let c = 0; this.orte.forEach((o, i) => { if (nah[i] === t.nah) t.n.setMatrixAt(c++, M.multiplyMatrices(o[t.teil], t.eigen)); }); t.n.count = c; t.n.visible = c > 0; t.n.instanceMatrix.needsUpdate = true; if (c) t.n.computeBoundingSphere(); }
  }
}

export async function hafenZeichnen(scene, daten) {
  const H = daten.hafen, gel = daten.gelaende; if (!H || gel.meer == null) return null; const t0 = performance.now();
  const gruppe = new THREE.Group(); gruppe.name = 'hafen'; const beton = new Bau(), kaiStahl = new Bau(), mantel = new Bau(true), tankStahl = new Bau(), schrift = new Bau(true), gang = new Bau(), bild = { gruppe, aktualisieren() {} };
  kai(beton, kaiStahl, H, gel.meer); if (daten.hausInfo) tanks(mantel, tankStahl, beton, schrift, H, daten.hausInfo); rundeMantel(mantel, H);
  const stoff = (feld, m, st, rau, metall) => texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rau, metalness: metall, side: THREE.DoubleSide }), feld, m, st), mB = stoff(SP.beton, 1.6, 0.9, 0.93, 0), mS = stoff(SP.lack, 1.4, 0.8, 0.62, 0.15);
  const l = new THREE.TextureLoader(), bildchen = (n, farbe) => { const t = l.load(`welt/texturen/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const mT = mantel.p.length ? new THREE.MeshStandardMaterial({ vertexColors: true, map: bildchen('tank_c', true), normalMap: bildchen('tank_n'), roughness: 0.66, metalness: 0.1, side: THREE.DoubleSide }) : null;
  for (const n of [beton.netz(mB, 'kai'), kaiStahl.netz(mS, 'kaistahl'), mantel.netz(mT, 'tanks'), tankStahl.netz(mS, 'tankstahl')]) if (n) gruppe.add(n);
  if (schrift.p.length) { const n = schrift.netz(new THREE.MeshStandardMaterial({ map: beschriftung(), transparent: true, alphaTest: 0.35, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), 'tankschrift'); n.castShadow = false; gruppe.add(n); }
  if (H.plakate?.length) { const p = plakateBauen(Bau, H.plakate, gel, C), l = [p.rahmen.netz(mS, 'plakatrahmen'), p.bild]; for (const n of l) if (n) gruppe.add(n); if (daten.kollision.plakatBruch && l[0]) bild.kipper = new PlakatKipper(l, p.stueck, H.plakate, gel, daten.kollision.plakatBruch); }
  const cont = containerZeichnen(gruppe, Bau, H.container, gel);
  scene.add(gruppe); const [fr, kr] = await Promise.all([H.schiff ? laden('frachter.glb') : null, H.kraene?.length ? laden('kran.glb') : null].map(p => p?.catch?.(e => { console.warn('[hafen] Modell fehlt', e?.message); return null; }) ?? p));
  const kraene = kr ? new Kraene(gruppe, kr, H.kraene.map(([x, z, w]) => [x, gel.terrainAn(x, z), z, w])) : null;
  if (H.schiff) {   // 'schiffdreh': um die Schiffsmitte auf Höhe des Wasserspiegels, damit es sinken kann (client/schiffklient.mjs)
    const d = new THREE.Group(), lage = new THREE.Group(); d.name = 'schiffdreh'; d.position.set(H.schiff.x, gel.meer, H.schiff.z); lage.rotation.y = H.schiff.w; d.add(lage); gangways(gang); lage.add(gang.netz(mS, 'gangways')); if (fr) { lage.add(fr.nah.knoten, fr.fern.knoten); for (const m of new Set([...fr.nah.netze, ...fr.fern.netze].map(n => n.material))) deckTon(m, gel.meer); } gruppe.add(d);
  }
  bild.aktualisieren = (x, z, dt = 0) => { bild.kipper?.aktualisieren(dt); kraene?.stufen(x, z); cont?.aktualisieren(x, z); if (fr) { const [u, v] = schiffLage(H.schiff, x, z), nah = Math.hypot(Math.max(0, Math.abs(u) - SCHIFF.lang / 2), Math.max(0, Math.abs(v) - SCHIFF.breit / 2)) < NAH_SCHIFF; fr.nah.knoten.visible = nah; fr.fern.knoten.visible = !nah; } };
  schneeAuf(gruppe); bild.aktualisieren(0, 0); let n = 0; gruppe.traverse(m => { if (m.isMesh && m.visible) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); }); console.log(`[hafen] ${Math.round(performance.now() - t0)} ms, ${Math.round(n)} Dreiecke`);
  return bild;
}
