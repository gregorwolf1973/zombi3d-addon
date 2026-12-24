// Mustertextur der Möbel (0.26.1), selbst erzeugt (keine Bilddateien): vier nahtlos kachelbare Graubilder in den Kanälen EINER Textur –
// R Holzmaserung (läuft in u-Richtung, mit Brettfugen), G Gewebe, B Kratzer und Rostflecken, A weiche Flecken (Schmutz, Glasur). Mittelwert je Kanal ≈ 0,5.
import { mulberry32 } from '../gemeinsam/zufall.mjs';

// Wertrauschen mit fester Periode (px × py Gitterzellen je Kachel): dadurch schließt die Textur an allen Rändern
function rauschen(seed, px, py) {
  const r = mulberry32(seed), g = Float32Array.from({ length: px * py }, () => r()), s = t => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
    const i0 = ((i % px) + px) % px, j0 = ((j % py) + py) % py, i1 = (i0 + 1) % px, j1 = (j0 + 1) % py;
    const a = g[j0 * px + i0], b = g[j0 * px + i1], c = g[j1 * px + i0], d = g[j1 * px + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
const fbm = (seed, p, oktaven) => { const l = Array.from({ length: oktaven }, (_, o) => rauschen(seed + o * 101, p << o, p << o)); return (u, v) => { let s = 0, w = 0.5, ges = 0; for (const n of l) { s += n(u, v) * w; ges += w; w *= 0.55; } return s / ges; }; };
const klemm = v => (v < 0 ? 0 : v > 1 ? 1 : v);

// Rückgabe: Uint8Array(n × n × 4)
export function stoffDaten(n = 512) { const g = stoffSchritte(n); for (;;) { const r = g.next(); if (r.done) return r.value; } }
// 22.12. dasselbe in Schritten zu 16 Zeilen (Start: die Auswahl bleibt dabei bedienbar, client/luft.mjs)
export function* stoffSchritte(n = 512) {
  const aus = new Uint8Array(n * n * 4);
  // Holz
  const verzug = fbm(11, 3, 3), faser = rauschen(23, 6, 190), poren = rauschen(31, 60, 240), brett = [0.04, -0.07, 0.01];
  // Gewebe
  const wolle = fbm(47, 24, 3), faden = 56;
  // Kratzer/Rost
  const rost = fbm(61, 5, 5), korn = rauschen(71, 128, 128), buerste = rauschen(73, 5, 220);
  // Flecken
  const fleck = fbm(83, 4, 6), fein = rauschen(89, 96, 96);
  for (let j = 0; j < n; j++) { if (j % 16 === 15) yield; for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, o = (j * n + i) * 4;
    const b = Math.floor(v * 3) % 3, vb = v * 3 - Math.floor(v * 3), w = verzug((u + b * 0.37) % 1, v);
    const ring = (v * 17 + w * 5.5 + b * 0.31) % 1, jahr = Math.pow(ring, 3) * 0.55 + (ring > 0.92 ? -0.18 * (ring - 0.92) / 0.08 : 0);
    let holz = 0.6 - jahr * 0.62 + (faser((u + w * 0.1) % 1, v) - 0.5) * 0.42 + (poren(u, v) > 0.72 ? -0.1 : 0.02) + brett[b];
    if (vb < 0.025) holz = 0.12 + vb * 4; else if (vb > 0.985) holz += 0.15;
    const tx = (u * faden) % 1, ty = (v * faden) % 1, oben = (Math.floor(u * faden) + Math.floor(v * faden)) & 1;
    const webe = 0.5 + (Math.sin(Math.PI * (oben ? tx : ty)) - 0.64) * 0.62 + (oben ? 0.05 : -0.05) + (wolle(u, v) - 0.5) * 0.75;
    const rf = rost(u, v);
    const kratz = 0.52 + (buerste(u, v) - 0.5) * 0.24 + (korn(u, v) - 0.5) * 0.16 - klemm((rf - 0.57) * 5) * 0.4;
    const fl = 0.5 + (fleck(u, v) - 0.5) * 1.7 + (fein(u, v) - 0.5) * 0.16;
    aus[o] = klemm(holz) * 255; aus[o + 1] = klemm(webe) * 255; aus[o + 2] = klemm(kratz) * 255; aus[o + 3] = klemm(fl) * 255;
  } }
  // feine Kratzer (hell und dunkel) in den Kanal B, über die Ränder fortgesetzt
  const r = mulberry32(977);
  for (let k = 0; k < 260; k++) {
    let x = r() * n, y = r() * n; const w = r() * Math.PI * 2, l = 6 + r() * r() * n * 0.22, hell = r() < 0.62 ? 55 + r() * 60 : -60;
    for (let s = 0; s < l; s++) {
      const o = ((((Math.floor(y) % n) + n) % n) * n + (((Math.floor(x) % n) + n) % n)) * 4 + 2, a = Math.sin(Math.PI * (s + 0.5) / l);
      aus[o] = Math.max(0, Math.min(255, aus[o] + hell * a)); x += Math.cos(w); y += Math.sin(w);
    }
  }
  return aus;
}
