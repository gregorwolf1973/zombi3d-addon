// 25.12.2026 Bruchkante eines eingestürzten Hausabschnitts (gemeinsam/einsturz.mjs, client/einsturz.mjs): aufgerissene Außenwände in ihrer Dicke, abgebrochene Geschossdecken mit
// Bewehrungsstahl, darüber angedeutete Zimmer (Tapeten, Türen, Möbel). Begehbare Geschosse zeigen ihre wirklichen Räume, hier kommen nur Decken- und Wandenden dazu. Reine Rechnung,
// drei Netze je Haus: putz (Wände, Decken, Möbel), holz (Böden) und teile (Oberflächenblatt der Trümmer: Mauerwerk, Beton, Stahl)
import * as THREE from 'three';
import { bruchQuader, FELD, feldUV, klumpen, zz } from './truemmerformen.mjs';
import { einKante, KANTE_H as H, KANTE_R, KANTE_V } from './innenschnitt.mjs';

export class Flaechen {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  dreieck(P, N, U, C) { for (let i = 0; i < 3; i++) { this.p.push(...P[i]); this.n.push(...N); this.uv.push(...U[i]); this.c.push(...C[i]); } }
  // Viereck a b c d (reihum); Drehsinn richtet sich nach der Normalen
  viereck(a, b, c, d, N, U, C) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], k = (e[1] * f[2] - e[2] * f[1]) * N[0] + (e[2] * f[0] - e[0] * f[2]) * N[1] + (e[0] * f[1] - e[1] * f[0]) * N[2];
    if (k < 0) { [b, d] = [d, b]; U = [U[0], U[3], U[2], U[1]]; C = [C[0], C[3], C[2], C[1]]; } this.dreieck([a, b, c], N, [U[0], U[1], U[2]], [C[0], C[1], C[2]]); this.dreieck([a, c, d], N, [U[0], U[2], U[3]], [C[0], C[2], C[3]]);
  }
  geo() { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); for (const [k, l, m] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, m)); g.computeBoundingSphere(); return g; }
}
// Schnitt des Umrisses mit der Querlinie u → [[v0, v1], …]
export function querschnitt(ring, A, u) { const l = []; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], a = p[0] * A.ux + p[1] * A.uz, b = q[0] * A.ux + q[1] * A.uz; if ((a > u) === (b > u)) continue; const t = (u - a) / (b - a), x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; l.push(-x * A.uz + z * A.ux); } l.sort((a, b) => a - b); const aus = []; for (let i = 0; i + 1 < l.length; i += 2) aus.push([l[i], l[i + 1]]); return aus; }
const schnittmenge = (P, Q) => P.flatMap(([a, b]) => Q.map(([c, d]) => [Math.max(a, c), Math.min(b, d)]).filter(([x, y]) => y - x > 0.8));

const TAPETEN = [[0.62, 0.55, 0.4], [0.42, 0.52, 0.42], [0.62, 0.42, 0.36], [0.36, 0.46, 0.58], [0.66, 0.62, 0.52], [0.55, 0.36, 0.3], [0.6, 0.56, 0.3], [0.5, 0.42, 0.52], [0.36, 0.5, 0.48], [0.68, 0.66, 0.62]], BOEDEN = [[0.72, 0.5, 0.3], [0.5, 0.34, 0.2], [0.62, 0.36, 0.22], [0.8, 0.66, 0.46]], WEISS = [0.66, 0.65, 0.61], BETON = [0.86, 0.85, 0.82], ROST = [0.75, 0.6, 0.5];
const mal = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// Stück einer freigelegten Trennwand (≈ 0,5 m breit) von a nach b, oben schräg ya → yb: Ziegel, je Geschoss des verschwundenen Hauses Putz in Zimmerfarbe, unten und oben ausgebrochen
export function wandStueck(N, { a, b, unten, ya, yb, n, boden, e, t, saat }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), lo = Math.min(ya, yb), P = (s, y, d = 0) => [a[0] + (b[0] - a[0]) * s + n[0] * d, y, a[1] + (b[1] - a[1]) * s + n[2] * d];
  for (let y = unten; y < Math.max(ya, yb) - 0.01; y += 0.9) { const y0a = Math.min(y, ya), y0b = Math.min(y, yb), y1a = Math.min(y + 0.9, ya), y1b = Math.min(y + 0.9, yb), k = saat + t * 7.7 + y * 3.3, dx = zz(k, 5) * (1 - L), F = mal([1, 0.95, 0.9], 0.72 + 0.25 * zz(k, 7)), U = (s, h) => feldUV(FELD.mauer, dx + s * L, (h - y) / 0.9 * 0.96 + 0.02);
    N.teile.viereck(P(0, y0a), P(1, y0b), P(1, y1b), P(0, y1a), n, [U(0, y0a), U(1, y0b), U(1, y1b), U(0, y1a)], [F, F, F, F]); }
  for (let k = 0; k < e; k++) { const raum = Math.floor((t + 20 * zz(saat, k)) / 3.4), c = TAPETEN[Math.floor(zz(saat + raum * 1.7, k + 3) * TAPETEN.length)], u = boden + k * H + 0.12 + 0.5 * zz(saat + t * 5, k) ** 2, o = Math.min(lo - 0.15, boden + (k + 1) * H - 0.24 - 0.55 * zz(saat + t * 9, k + 5) ** 2); if (o - u < 0.4 || zz(saat + t * 3, k + 9) < 0.14) continue;
    const f = mal(c, 0.8), g = mal(c, 0.62), W = (s, h) => [(t + s * L) * 0.7, h * 0.7]; N.putz.viereck(P(0, u, 0.012), P(1, u, 0.012), P(1, o, 0.012), P(0, o, 0.012), n, [W(0, u), W(1, u), W(1, o), W(0, o)], [g, g, f, f]); }
}
// E: Eintrag aus Einstuerze; kante: { u, richtung (−1: stehend ist das Haus bei kleinerem u), saat }; oben(v): Dachoberkante; echt: Zahl der begehbaren Geschosse; waende: ihre Wandstücke
// [[Wand, Geschoss]]; N: { putz, holz, teile, fern } (Flaechen) – fern: Rückwände der begehbaren Geschosse, solange ihre Räume noch nicht gezeichnet sind
export function bruchBauen(E, kante, { oben, echt = 0, waende = [], tief = 3.2, stahl = true }, N) {
  const { A } = E.T, { u: U0, richtung: r, saat, n: GE = 1, st = false, ton: FASSADE = [0.55, 0.52, 0.47] } = kante, yf = E.yf, v00 = A.v0, K = (y, v) => einKante(y, v - v00, saat, GE, A.v1 - A.v0, st);
  const P = (w, y, v) => { const u = U0 + r * w; return [u * A.ux - v * A.uz, yf + y, u * A.uz + v * A.ux]; }, nW = s => [A.ux * r * s, 0, A.uz * r * s], nV = s => [-A.uz * s, 0, A.ux * s], HOCH = [0, 1, 0], TIEF = [0, -1, 0];   // w: m ins stehende Haus hinein (negativ: in die Lücke)
  const z = (...k) => { let s = E.nr * 0.137 + saat * 31; for (const q of k) s = zz(s * 57.3 + q * 3.11, q); return s; };
  const spannen = [0.35, tief * 0.5, tief].map(w => querschnitt(E.ring, A, U0 + r * w)).reduce(schnittmenge), aussen = querschnitt(E.ring, A, U0 + r * 0.02).filter(([a, b]) => b - a > 0.8);
  if (!aussen.length) return;
  const dachAn = v => oben(v), mitte = ([a, b]) => { const l = []; for (let i = 1; i < 6; i++) l.push(dachAn(a + (b - a) * i / 6) - yf); return l.sort((x, y) => x - y); };
  // Flicken im Oberflächenblatt: je Fläche ein Ausschnitt von b × h m (Feld = 1 m), Versatz nach Zufall
  const blatt = (feld, b, h, k) => { const x = Math.min(1, b), y = Math.min(1, h), dx = zz(k, 5) * (1 - x), dy = zz(k, 6) * (1 - y); return [feldUV(feld, dx, dy), feldUV(feld, dx + x, dy), feldUV(feld, dx + x, dy + y), feldUV(feld, dx, dy + y)]; };
  // abgebrochenes Wandende zwischen va und vb (Dicke), y0 … y1: Ziegelschicht für Ziegelschicht wie der Schnitt im Shader, mit den Stufen dazwischen
  const wandende = (va, vb, y0, y1, feld, ton, vK = null) => {
    const teile = []; let v = va; while (v < vb - 1e-3) { const e = vK !== null ? vb : Math.min(vb, v00 + (Math.floor((v - v00) / KANTE_V + 1e-6) + 1) * KANTE_V); teile.push([v, e]); v = e; }
    for (const [a, b] of teile) { let alt = null; for (let j = Math.floor(y0 / KANTE_R + 1e-6); j * KANTE_R < y1 - 1e-3;) {
      const grenze = Math.min(y1, (j + 1) * KANTE_R, (Math.floor(Math.max(y0, j * KANTE_R) / H + 1e-6) + 1) * H), u = Math.max(y0, j * KANTE_R), stuecke = grenze < Math.min(y1, (j + 1) * KANTE_R) - 1e-3 ? [[u, grenze], [grenze, Math.min(y1, (j + 1) * KANTE_R)]] : [[u, grenze]];
      for (const [s, t] of stuecke) { const w = -(K((s + t) / 2, vK ?? (a + b) / 2) - 0.012), f = ton * (0.8 + 0.4 * z(j, Math.round(a * 9))), F = mal([1, 0.96, 0.92], f), k = j * 7.7 + a; N.teile.viereck(P(w, s, a), P(w, s, b), P(w, t, b), P(w, t, a), nW(-1), blatt(feld, b - a, t - s, k), [F, F, F, F]);
        if (alt !== null && Math.abs(alt - w) > 0.01) N.teile.viereck(P(alt, s, a), P(alt, s, b), P(w, s, b), P(w, s, a), w < alt ? TIEF : HOCH, blatt(FELD.mauer, b - a, Math.abs(alt - w), k + 3), [F, F, F, F].map(c => mal(c, w < alt ? 0.55 : 1.05))); alt = w; }
      j++; } }
  };
  // Geschossdecke von y0 bis y1, Vorderkante ausgebrochen, nach innen bis w1
  const decke = (a, b, y0, y1, w1, boden, nr, unten = WEISS) => {
    for (let v = a; v < b - 1e-3;) {
      const e = Math.min(b, v00 + (Math.floor((v - v00) / KANTE_V + 1e-6) + 1) * KANTE_V), m = (v + e) / 2, w = -(Math.max(K(y0 + 0.03, m), K(Math.max(y1 - 0.03, y0), m), K(y1 + 0.05, m)) + 0.04 + 0.3 * z(nr, Math.round(v * 7))), wo = w + 0.12 * z(nr + 3, Math.round(v * 5)), F = mal(BETON, 0.75 + 0.4 * z(nr, Math.round(v * 11))), D = mal(F, 0.5);
      N.teile.viereck(P(w, y0, v), P(w, y0, e), P(wo, y1, e), P(wo, y1, v), nW(-1), blatt(FELD.kies, e - v, y1 - y0, v + nr), [D, D, F, F]);
      for (const [q, s] of [[v, -1], [e, 1]]) N.teile.viereck(P(w, y0, q), P(0.3, y0, q), P(0.3, y1, q), P(wo, y1, q), nV(s), blatt(FELD.beton, 1, y1 - y0, v * 3 + nr), [D, D, F, F]);
      const T = f => { const [x, y] = [e - v, f]; return [[0, 0], [x, 0], [x, y], [0, y]].map(([i, j]) => [(v + i) * 0.7, j * 0.7]); }, hell = mal(boden, 0.95), dunkel = mal(boden, 0.34), M = Math.min(w1, 0.9);
      N.teile.viereck(P(wo, y1, v), P(wo, y1, e), P(-0.05, y1 + 0.002, e), P(-0.05, y1 + 0.002, v), HOCH, blatt(FELD.beton, e - v, 0.9, v * 5 + nr), [F, F, F, F]);
      if (w1 > 0.5) { N.holz.viereck(P(-0.08, y1 + 0.008, v), P(-0.08, y1 + 0.008, e), P(M, y1 + 0.008, e), P(M, y1 + 0.008, v), HOCH, T(M), [hell, hell, mal(boden, 0.75), mal(boden, 0.75)]); N.holz.viereck(P(M, y1 + 0.008, v), P(M, y1 + 0.008, e), P(w1, y1 + 0.008, e), P(w1, y1 + 0.008, v), HOCH, T(w1 - M), [mal(boden, 0.75), mal(boden, 0.75), dunkel, dunkel]); }
      const uh = mal(unten, 0.8), ud = mal(unten, 0.3), W = Math.max(w1, 0.4); N.putz.viereck(P(w, y0, v), P(w, y0, e), P(W, y0, e), P(W, y0, v), TIEF, T(W - w), [uh, uh, ud, ud]);
      if (stahl) for (let q = v + 0.08 + 0.1 * z(nr, v); q < e; q += 0.24) {   // Bewehrung: ragt heraus und hängt nach unten
        const l = 0.12 + 0.85 * z(nr + 5, Math.round(q * 31)) ** 2.2, kn = z(nr + 6, Math.round(q * 37)), y = (y0 + y1) / 2 + (kn - 0.5) * 0.08, x = q + (kn - 0.5) * 0.3 * l; stab(P(w + 0.05, y, q), P(w - l * 0.55, y - 0.03 - 0.1 * l, (q + x) / 2)); if (l > 0.3) stab(P(w - l * 0.55, y - 0.03 - 0.1 * l, (q + x) / 2), P(w - l * (0.75 + 0.2 * kn), y - l * (0.2 + 0.6 * kn), x)); }
      v = e;
    }
  };
  const stab = (a, b, d = 0.009) => { const S = nV(1); for (const [n, x] of [[HOCH, S], [S, HOCH], [TIEF, S], [nV(-1), HOCH]]) { const o = q => [q[0] + n[0] * d, q[1] + n[1] * d, q[2] + n[2] * d], e = (q, s) => [q[0] + x[0] * d * s, q[1] + x[1] * d * s, q[2] + x[2] * d * s]; N.teile.viereck(e(o(a), -1), e(o(a), 1), e(o(b), 1), e(o(b), -1), n, blatt(FELD.rost, 0.1, 0.5, a[0]), [ROST, ROST, ROST, ROST]); } };
  // Quader im Zimmer (Möbel): w0…w1, y0…y1, v0…v1
  const quader = (L, w0, w1, y0, y1, a, b, c, dunkelAb = 0) => { const s = w => 1 - 0.62 * Math.max(0, Math.min(1, (w - dunkelAb) / tief)), f0 = mal(c, s(w0)), f1 = mal(c, s(w1)), g = (x, y) => [[0, 0], [x, 0], [x, y], [0, y]].map(q => [q[0] * 0.8, q[1] * 0.8]);
    L.viereck(P(w0, y0, a), P(w0, y0, b), P(w0, y1, b), P(w0, y1, a), nW(-1), g(b - a, y1 - y0), [mal(f0, 0.7), mal(f0, 0.7), f0, f0]); L.viereck(P(w0, y1, a), P(w0, y1, b), P(w1, y1, b), P(w1, y1, a), HOCH, g(b - a, w1 - w0), [mal(f0, 1.12), mal(f0, 1.12), f1, f1]);
    for (const [q, n] of [[a, -1], [b, 1]]) L.viereck(P(w0, y0, q), P(w1, y0, q), P(w1, y1, q), P(w0, y1, q), nV(n), g(w1 - w0, y1 - y0), [mal(f0, 0.6), mal(f1, 0.6), mal(f1, 0.85), mal(f0, 0.85)]); };
  // senkrechte Wandfläche quer zur Bruchkante bei v, Ende ausgezackt wie wandende
  const laengswand = (L, v, seite, y0, y1, w1, c, vK) => { for (let j = Math.floor(y0 / KANTE_R + 1e-6); j * KANTE_R < y1 - 1e-3; j++) { const s = Math.max(y0, j * KANTE_R), t = Math.min(y1, (j + 1) * KANTE_R), w = -(K((s + t) / 2, vK) - 0.012), h0 = mal(c, 1.0), h1 = mal(c, 0.34), g = [[w, s], [w1, s], [w1, t], [w, t]].map(q => [q[0] * 0.7, q[1] * 0.7]); L.viereck(P(w, s, v), P(w1, s, v), P(w1, t, v), P(w, t, v), nV(seite), g, [h0, h1, h1, h0]); } };

  // ---- Was noch hängt und liegt (Gregors Foto): Lage im Raster x = in die Lücke hinaus, y hoch, z längs der Kante; dreh: Winkel um z (nach unten kippen), um x (verwinden)
  const lage = (w, y, v, kipp = 0, wind = 0, gier = 0) => { const X = new THREE.Vector3(-A.ux * r, 0, -A.uz * r), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3().crossVectors(X, Y); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...P(w, y, v)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(wind, gier, -kipp, 'YZX'))); };
  const VM = (M, x, y, z) => M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), betonFeld = q => (Math.abs(q.y) > 0.6 ? FELD.beton : FELD.kies);
  // Betonplatte an ihrer Bewehrung: Scharnier bei (w, y, v), kippt um kipp nach unten
  const haenger = (w, y, v, l, b, kipp, k, d = 0.15, c = BETON) => {
    const luft = 0.1 + 0.18 * z(k, 1), M = lage(w, y, v, kipp, (z(k, 2) - 0.5) * 0.25, (z(k, 3) - 0.5) * 0.3), f = 0.72 + 0.3 * z(k, 4); if (N.trumm) N.trumm.dazu(bruchQuader(l, d, b, { enden: [0.1, 0.45], kante: 0.035, n: [5, 1, 4], saat: Math.round(z(k, 5) * 99) }), { feld: betonFeld, m: 1.2, ton: mal(c, f), lage: VM(M, luft + l / 2, 0, 0) });
    if (stahl) for (let q = -b / 2 + 0.12; q < b / 2; q += 0.27) { const s = new THREE.Vector3(luft + 0.12, 0, q).applyMatrix4(M), a = P(w + 0.1, y, v + q), m = [(a[0] + s.x) / 2, (a[1] + s.y) / 2 + 0.07, (a[2] + s.z) / 2]; stab(a, m); stab(m, [s.x, s.y, s.z]); const e = new THREE.Vector3(luft + l - 0.2, 0, q).applyMatrix4(M), g = new THREE.Vector3(luft + l + 0.15 + 0.35 * z(k, Math.round(q * 9)), 0.05 * (z(k, q) - 0.5), q + 0.1).applyMatrix4(M); stab([e.x, e.y, e.z], [g.x, g.y - 0.08, g.z]); }
  };
  const brocken = (w, y, v, g, k, feld = null) => { if (N.trumm) N.trumm.dazu(z(k, 6) < 0.55 ? klumpen(g * 0.55, Math.round(z(k, 7) * 99), 0, 0.7) : bruchQuader(g * 1.5, g * 0.28, g, { enden: [0.1, 0.25], kante: 0.02, n: [2, 1, 2], saat: Math.round(z(k, 8) * 99) }), { feld: feld ?? (z(k, 9) < 0.4 ? FELD.mauer : betonFeld), m: 0.8, ton: 0.62 + 0.4 * z(k, 10), lage: lage(w, y + g * 0.16, v, (z(k, 11) - 0.5) * 0.7, (z(k, 12) - 0.5) * 0.6, z(k, 13) * 6.28) }); };
  // Kabel oder Bewehrungsstahl, der von einer Decke herunterhängt
  const faden = (w, y, v, l, k) => { let a = P(w, y, v); for (let i = 1; i <= 4; i++) { const b = P(w - 0.12 * i * z(k, i), y - l * i / 4, v + (z(k, i + 5) - 0.5) * 0.25); stab(a, b, 0.007); a = b; } };

  // ---- Außenwände in voller Höhe
  const hoehen = aussen.map(mitte), DICK = 0.3;
  for (const [i, [a, b]] of aussen.entries()) for (const [va, vb, vK] of [[a + 0.004, a + DICK, a + 0.01], [b - DICK, b - 0.004, b - 0.01]]) wandende(va, vb, 0.02, Math.max(0.4, Math.min(dachAn(vK), dachAn((va + vb) / 2)) - yf - 0.05), z(i) < 0.5 ? FELD.mauer : FELD.ziegel, 0.95, vK);
  for (const [w, og] of waende) {   // wirkliche Innenwände, die über die Bruchlinie laufen
    const ua = w.a[0] * A.ux + w.a[1] * A.uz, ub = w.b[0] * A.ux + w.b[1] * A.uz; if (w.gel || (ua - U0) * (ub - U0) >= 0 || Math.abs(ub - ua) < 0.8 * Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])) continue; const t = (U0 - ua) / (ub - ua), x = w.a[0] + (w.b[0] - w.a[0]) * t, q = w.a[1] + (w.b[1] - w.a[1]) * t, v = -x * A.uz + q * A.ux, d = (w.d ?? 0.12) / 2;
    if (!w.aus) wandende(v - d + 0.004, v + d - 0.004, og * H + 0.02, og * H + Math.min(w.h ?? 2.6, 2.6), FELD.mauer, 0.95);
  }
  // ---- Geschosse
  for (const [i, [a, b]] of spannen.entries()) {
    const h = mitte([a, b]), flach = h[4] - h[0] < 0.7, hoch = Math.min(dachAn(a + 0.4), dachAn(b - 0.4)) - yf, n = Math.max(1, Math.min(30, Math.floor((flach ? h[2] : hoch) / H + 0.22))), innenA = a + DICK, innenB = b - DICK, breite = innenB - innenA, zahl = Math.max(1, Math.round(breite / 3.7)), teiler = [innenA]; for (let k = 1; k < zahl; k++) teiler.push(innenA + breite * (k + 0.5 * (z(i, k) - 0.5)) / zahl); teiler.push(innenB);
    for (let k = 1; k < n; k++) decke(a + 0.02, b - 0.02, k * H - 0.2, k * H - (k < echt ? 0.012 : 0), k < echt ? 0.35 : k === echt && echt ? tief : tief, BOEDEN[Math.floor(z(i, k, 9) * BOEDEN.length)], k * 13 + i);
    const dachU = flach ? Math.max(n * H - 0.2, h[0] - 0.45) : n * H - 0.2, dachO = flach ? h[0] - 0.03 : n * H; decke(a + 0.02, b - 0.02, Math.min(dachU, dachO - 0.1), dachO, flach ? 0.4 : 1.8, [0.5, 0.42, 0.34], n * 13 + i);
    // hängende Platten, Schutt auf den vorstehenden Decken, Fassadenteile und Kabel
    if (N.trumm) for (let k = 1; k <= n; k++) for (let q = 0; q < zahl; q++) {
      const va = teiler[q] + 0.12, vb = teiler[q + 1] - 0.12, br = vb - va, id = 400 + k * 17 + q * 3.3 + i * 5, m = (va + vb) / 2, y = k * H - 0.1, kv = Math.max(K(y - 0.1, m), k < n ? K(y + 0.15, m) : 0); if (br < 1) continue;
      if (z(id, 20) < (GE > 2 ? 0.8 : 0.3) && k > 1) haenger(-kv - 0.02, y, m + (z(id, 21) - 0.5) * br * 0.25, k === 2 ? 0.9 + 0.5 * z(id, 22) : Math.min(2.5, 1.2 + 1.5 * z(id, 22)), br * (0.45 + 0.4 * z(id, 23)), 0.75 + 0.7 * z(id, 24), id);
      if (k > 1 && k < n && GE > 2 && z(id, 40) < 0.55) haenger(-K(k * H + 1.2, m) + 0.25, k * H + 1.5 + 0.8 * z(id, 41), va + br * z(id, 42), 1.1 + 1.1 * z(id, 43), 0.8 + 0.7 * z(id, 44), 0.9 + 0.55 * z(id, 45), id + 60, 0.09, mal(TAPETEN[Math.floor(z(id, 46) * TAPETEN.length)], 1.25));   // Stück einer Zimmerwand mit Tapete
      if (k < n && k >= echt) { const auf = K(k * H - 0.4, m), zu = K(k * H + 0.6, m), frei = auf - zu; for (let j = 0, zz1 = frei > 0.5 ? 7 : 3; j < zz1; j++) brocken(-(frei > 0.5 ? zu + (frei - 0.1) * z(id, j, 30) : zu * z(id, j, 31) - 0.9 * z(id, j, 32)), k * H, va + br * z(id, j, 33), 0.16 + 0.34 * z(id, j, 34) ** 2, id + j * 0.77); }
      if (k > 1) for (let j = 0; j < 3; j++) if (z(id, 25, j) < 0.5) faden(-kv + 0.05, y - 0.05, va + br * z(id, 26, j), 0.6 + 1.8 * z(id, 27, j), id + 0.5 + j);
    }
    if (N.trumm && GE > 2) for (let k = 2; k < n; k++) for (const [v, s] of [[a, -1], [b, 1]]) { const id = 700 + k * 11 + s + i * 5; if (z(id, 1) > 0.7) continue; const kv = K(k * H + 1.4, v - s * 0.05), hoch2 = 1.2 + 1.1 * z(id, 2), M = lage(-kv + 0.05, k * H + 2.3, v - s * 0.12, 0.5 + 0.8 * z(id, 3), s * (0.05 + 0.2 * z(id, 4)));   // Stück der Außenwand in Hausfarbe, hängt schräg an einer Ecke
      N.trumm.dazu(bruchQuader(hoch2, 0.22, 1.5, { enden: [0.1, 0.4], kante: 0.03, n: [4, 1, 4], saat: k * 3 + s }).rotateX(Math.PI / 2), { feld: q => (Math.abs(q.z) > 0.6 ? FELD.beton : FELD.kies), m: 1.6, ton: FASSADE.map(c => 0.22 + 0.7 * c), lage: VM(M, 0.15 + hoch2 / 2, -0.5, 0) }); for (let j = 0; j < 3 && stahl; j++) { const e = new THREE.Vector3(0.3, -0.2 - 0.3 * j, 0).applyMatrix4(M); stab(P(-kv + 0.15, k * H + 2.25 - 0.3 * j, v - s * 0.12), [e.x, e.y, e.z]); } }
    for (let k = 0; k < n; k++) {
      const F = k < echt ? N.fern : N, y0 = k * H + 0.01, y1 = Math.min(k === n - 1 ? dachU : Infinity, (k + 1) * H - 0.2);
      if (k < echt) { if (F) { const c = mal(TAPETEN[Math.floor(z(i, k, 3) * TAPETEN.length)], 0.3); F.viereck(P(2.6, y0, innenA), P(2.6, y0, innenB), P(2.6, y1, innenB), P(2.6, y1, innenA), nW(-1), [[0, 0], [breite, 0], [breite, 2.6], [0, 2.6]], [c, c, c, c]); for (const [v, s] of [[innenA, 1], [innenB, -1]]) laengswand(F, v, s, y0, y1, 2.6, mal(c, 2), v - s * (DICK - 0.01)); } continue; }
      for (let q = 0; q < zahl; q++) {
        const va = teiler[q] + (q ? 0.06 : 0), vb = teiler[q + 1] - (q < zahl - 1 ? 0.06 : 0), br = vb - va, art = z(i, k, q, 1), bad = br < 2.6 && art < 0.6, c = bad ? [0.6, 0.68, 0.68] : TAPETEN[Math.floor(z(i, k, q, 2) * TAPETEN.length)], d = tief * (0.72 + 0.28 * z(i, q, 4)), hc = mal(c, 0.42), hu = mal(c, 0.34);
        N.putz.viereck(P(d, y0, va), P(d, y0, vb), P(d, y1, vb), P(d, y1, va), nW(-1), [[va, 0], [vb, 0], [vb, 2.6], [va, 2.6]].map(x => [x[0] * 0.7, x[1] * 0.7]), [hu, hu, hc, hc]);
        laengswand(N.putz, va, 1, y0, y1, d, c, q ? va - 0.06 : a + 0.01); laengswand(N.putz, vb, -1, y0, y1, d, c, q < zahl - 1 ? vb + 0.06 : b - 0.01); if (q) wandende(va - 0.116, va - 0.004, y0, y1, FELD.mauer, 0.95, va - 0.06);
        if (z(i, k, q, 5) < 0.75) { const tv = va + 0.15 + (br - 1.15) * z(i, k, q, 6), holz = mal([0.5, 0.42, 0.32], 0.36 + 0.3 * z(i, k, q, 7)); if (br > 1.3) { quader(N.putz, d - 0.035, d - 0.01, y0, y0 + 2.08, tv - 0.06, tv + 0.92, mal(holz, 2.2)); quader(N.putz, d - 0.045, d - 0.02, y0, y0 + 2.02, tv, tv + 0.86, z(i, k, q, 8) < 0.4 ? [0.05, 0.045, 0.04] : mal(holz, 1.3)); } }
        // Möbel: was nicht mit hinuntergefallen ist
        const m = z(i, k, q, 10), links = z(i, k, q, 11) < 0.5, L = links ? va + 0.05 : vb - 0.05, s = links ? 1 : -1, sp = (x, y) => (links ? [L + x, L + y] : [L - y, L - x]);
        if (bad) { quader(N.putz, d - 1.6, d - 0.1, y0, y0 + 0.55, ...sp(0, 0.7), [0.85, 0.85, 0.82]); if (br > 1.6) quader(N.putz, d - 0.5, d - 0.05, y0 + 0.6, y0 + 0.82, ...sp(0.95, 1.45), [0.85, 0.85, 0.82]); }
        else if (m < 0.3) { quader(N.holz, d - 2.05, d - 0.08, y0, y0 + 0.28, ...sp(0, 0.95), [0.5, 0.34, 0.2]); quader(N.putz, d - 2.0, d - 0.12, y0 + 0.28, y0 + 0.46, ...sp(0.03, 0.92), [0.75, 0.72, 0.68]); quader(N.putz, d - 2.0, d - 0.75, y0 + 0.4, y0 + 0.5, ...sp(0, 0.95), TAPETEN[Math.floor(z(i, k, q, 12) * 9)]); }
        else if (m < 0.62) { quader(N.holz, d - 0.62, d - 0.02, y0, y0 + 2.0, ...sp(0.05, Math.min(br - 0.2, 1.5)), mal([0.62, 0.42, 0.26], 0.7 + 0.5 * z(i, k, q, 13))); }
        else if (m < 0.85) { quader(N.putz, d - 0.62, d - 0.02, y0, y0 + 0.86, ...sp(0, Math.min(br - 0.1, 1.9)), [0.72, 0.7, 0.62]); quader(N.putz, d - 0.36, d - 0.02, y0 + 1.4, y0 + 2.05, ...sp(0, Math.min(br - 0.1, 1.9)), [0.62, 0.52, 0.36]); if (br > 2.5) quader(N.putz, d - 0.66, d - 0.04, y0, y0 + 1.6, ...sp(1.95, 2.5), [0.82, 0.82, 0.8]); }
        if (!bad && br > 2.4 && z(i, k, q, 14) < 0.45) { const tv = links ? vb - 0.012 : va + 0.012, w0 = 0.35, w1 = Math.min(d - 0.3, w0 + 1.8), R = [0.42, 0.09, 0.07], g = [0.62, 0.42, 0.2]; for (const [e, f] of [[0, g], [0.09, R], [0.36, mal(R, 0.55)], [0.44, R]]) { const ez = Math.min(e, 0.44), W0 = w0 + ez * 1.1, W1 = w1 - ez * 1.1; if (W1 - W0 < 0.1) continue; N.putz.viereck(P(W0, y0 + 0.75 + ez, tv - s * 0.0), P(W1, y0 + 0.75 + ez, tv), P(W1, y0 + 2.05 - ez, tv), P(W0, y0 + 2.05 - ez, tv), nV(-s), [[0, 0], [1, 0], [1, 1], [0, 1]], [f, mal(f, 0.6), mal(f, 0.6), f].map(x => mal(x, 0.95))); } }   // Teppich an der Wand
        if (z(i, k, q, 15) < 0.6) { const lv = (va + vb) / 2, lw = 0.4 + 0.8 * z(i, k, q, 16), l = 0.35 + 0.3 * z(i, k, q, 17); stab(P(lw, y1, lv), P(lw - 0.05, y1 - l, lv + 0.02), 0.006); quader(N.putz, lw - 0.13, lw + 0.08, y1 - l - 0.1, y1 - l, lv - 0.09, lv + 0.12, [0.95, 0.85, 0.6]); }
      }
    }
    if (!flach) {   // Dachboden: Giebelwand ein Stück dahinter, Sparren und Untersicht der Dachhaut
      const y0 = n * H + 0.012, S = 0.45, w1 = 1.8; for (let v = a + 0.03; v < b - 0.04; v += S) { const e = Math.min(b - 0.03, v + S), t0 = Math.max(y0, dachAn(v) - yf - 0.1), t1 = Math.max(y0, dachAn(e) - yf - 0.1), m = (v + e) / 2, F = mal([1, 0.94, 0.9], 0.36), G = mal([0.8, 0.7, 0.6], 0.5), G1 = mal(G, 0.4), w = -(K(t0, m) - 0.02), hang = Math.hypot(e - v, t1 - t0) || 1;
        N.teile.viereck(P(w1, y0, v), P(w1, y0, e), P(w1, t1, e), P(w1, t0, v), nW(-1), blatt(FELD.ziegel, e - v, 0.9, v), [F, F, F, F]);
        const nn = nV(1).map(x => x * (t1 - t0) / hang); nn[1] = -(e - v) / hang; N.teile.viereck(P(w, t0, v), P(w, t1, e), P(w1, t1, e), P(w1, t0, v), nn, blatt(FELD.altholz, e - v, 1, v * 2), [G, G, G1, G1]);
        for (const sw of [0.05, 0.95]) { const o = sw - 0.05, u = sw + 0.05, f = mal([0.95, 0.82, 0.66], 1 - sw * 0.4); N.teile.viereck(P(o, t0 - 0.16, v), P(o, t1 - 0.16, e), P(o, t1, e), P(o, t0, v), nW(-1), blatt(FELD.altholz, 1, 0.16, v), [f, f, f, f]); N.teile.viereck(P(o, t0 - 0.16, v), P(o, t1 - 0.16, e), P(u, t1 - 0.16, e), P(u, t0 - 0.16, v), nn, blatt(FELD.altholz, 1, 0.1, v), [f, f, f, f].map(x => mal(x, 0.6))); }
      }
    }
  }
}
