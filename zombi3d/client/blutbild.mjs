// 16.12. Gregor: „Blutspritzer verbessern, wenn man getroffen wird oder Feinde trifft“ – vorher ein einziger weicher Fleck für alles. Gerechnete Formen (keine Fotos):
// ein Blatt mit 4 × 2 Feldern, G = Dicke (für Farbe und Glanz), A = Deckung. Verschmelzende Tropfen als Summe von Kugeln mit Schwelle, dadurch scharfe, glatte Ränder.
// Felder: 0–2 gerichtete Spritzer (Flugrichtung nach oben im Bild), 3 einzelne Tropfen, 4–5 Lachen, 6 Wandspritzer mit Ablaufspuren, 7 feiner Sprühregen.
export const FELDER = { spritzer: [0, 1, 2], tropfen: [3], lache: [4, 5], wand: [6], nebel: [7] }, SPALTEN = 4, ZEILEN = 2;

function zufall(saat) { let z = saat >>> 0; return () => (z = (Math.imul(z, 1664525) + 1013904223) >>> 0) / 4294967296; }
// Feld n × n; kugeln: [x, y, r, sx, sy, w] in 0..1 (sx, sy Streckung, w Drehung)
function rechnen(n, kugeln, schwelle = 0.5) {
  const f = new Float32Array(n * n);
  for (const [x, y, r, sx = 1, sy = 1, w = 0] of kugeln) {
    const R = r * Math.max(sx, sy) * 1.8 * n, X = x * n, Y = y * n, c = Math.cos(w), s = Math.sin(w), rx = r * sx * 1.8 * n, ry = r * sy * 1.8 * n;
    for (let j = Math.max(2, Math.floor(Y - R)); j < Math.min(n - 2, Y + R); j++) for (let i = Math.max(2, Math.floor(X - R)); i < Math.min(n - 2, X + R); i++) {
      const dx = i + 0.5 - X, dy = j + 0.5 - Y, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, q = 1 - u * u - v * v; if (q > 0) f[j * n + i] += q * q;
    }
  }
  const px = new Uint8ClampedArray(n * n * 4);
  for (let k = 0; k < n * n; k++) { const q = f[k] - schwelle, a = Math.max(0, Math.min(1, q / 0.1 + 0.5)), d = Math.max(0, Math.min(1, q / 1.1)); px[k * 4] = px[k * 4 + 1] = px[k * 4 + 2] = 255 * Math.sqrt(d); px[k * 4 + 3] = 255 * a; }
  return px;
}
// gerichteter Spritzer: Treffpunkt unten, Strahlen nach oben, vorne einzelne, längliche Tropfen
function spritzer(r) {
  const k = []; for (let i = 0; i < 12; i++) k.push([0.5 + (r() - 0.5) * 0.2, 0.74 + (r() - 0.5) * 0.16, 0.014 + r() * 0.024]);
  for (let i = 0; i < 17; i++) {
    const w = (r() - 0.5) * 1.5 * (0.5 + r() * 0.5), l = 0.16 + r() * 0.5, n = 3 + Math.floor(r() * 4), g = 0.006 + r() * 0.013;
    for (let q = 0; q < n; q++) { const t = (q + 0.4 + r() * 0.6) / n, d = 0.06 + l * t; k.push([0.5 + Math.sin(w) * d, 0.75 - Math.cos(w) * d, g * (1.25 - 0.75 * t) * (q === n - 1 ? 1.45 : 1), 1, 1.5 + r() * 2.4 * (1 - t * 0.5), w]); }
  }
  for (let i = 0; i < 46; i++) { const w = (r() - 0.5) * 2.1, d = 0.14 + r() ** 0.7 * 0.55; k.push([0.5 + Math.sin(w) * d, 0.75 - Math.cos(w) * d, 0.003 + r() ** 3 * 0.011, 1, 1 + r(), w]); }
  return k;
}
function tropfen(r) { const k = [[0.5, 0.5, 0.17], [0.55, 0.46, 0.11]]; for (let i = 0; i < 13; i++) { const w = r() * 6.283, d = 0.23 + r() * 0.2; k.push([0.5 + Math.cos(w) * d, 0.5 + Math.sin(w) * d, 0.008 + r() ** 2 * 0.03, 1 + r(), 1, w]); } return k; }
function lache(r) {
  const k = []; for (let i = 0; i < 34; i++) { const w = r() * 6.283, d = Math.sqrt(r()) * 0.25; k.push([0.5 + Math.cos(w) * d * 1.1, 0.5 + Math.sin(w) * d, 0.075 + r() * 0.06]); }
  for (let i = 0; i < 4; i++) { const w = r() * 6.283; for (let q = 0; q < 6; q++) k.push([0.5 + Math.cos(w + q * 0.05) * (0.24 + q * 0.028), 0.5 + Math.sin(w + q * 0.05) * (0.24 + q * 0.028), 0.05 - q * 0.005]); }   // Zungen in den Rand
  for (let i = 0; i < 14; i++) { const w = r() * 6.283, d = 0.39 + r() * 0.07; k.push([0.5 + Math.cos(w) * d, 0.5 + Math.sin(w) * d, 0.004 + r() * 0.011]); }
  return k;
}
function wand(r) {
  const k = []; for (let i = 0; i < 14; i++) { const w = r() * 6.283, d = r() * 0.07; k.push([0.5 + Math.cos(w) * d, 0.3 + Math.sin(w) * d, 0.02 + r() * 0.035]); }
  for (let i = 0; i < 70; i++) { const w = r() * 6.283, d = 0.07 + r() ** 1.4 * 0.2; k.push([0.5 + Math.cos(w) * d, 0.3 + Math.sin(w) * d, 0.003 + r() ** 2 * 0.014, 1, 1 + r() * 1.8, w + 1.571]); }
  for (let i = 0; i < 9; i++) { const x = 0.5 + (r() - 0.5) * 0.24, y = 0.3 + r() * 0.07, l = 0.12 + r() * 0.42, g = 0.005 + r() * 0.005, n = Math.ceil(l / 0.008); for (let q = 0; q <= n; q++) k.push([x + Math.sin(q * 0.13 + i) * 0.003, y + l * q / n, g * (1 - 0.35 * q / n)]); k.push([x + Math.sin(n * 0.13 + i) * 0.003, y + l, g * 1.35, 1, 1.5]); }   // Ablaufspuren mit Tropfen am Ende
  return k;
}
function nebel(r) { const k = []; for (let i = 0; i < 170; i++) { const w = r() * 6.283, d = r() ** 0.75 * 0.44; k.push([0.5 + Math.cos(w) * d, 0.5 + Math.sin(w) * d, 0.0026 + r() ** 4 * 0.013, 1, 1 + r(), w + 1.571]); } return k; }

let fertig = null;
// Canvas mit allen Feldern (einmal gerechnet). Auch für die Spritzer am Bildrand (client/blutschirm.mjs)
export function blutBlatt(n = 256) {
  if (fertig) return fertig;
  const c = document.createElement('canvas'); c.width = n * SPALTEN; c.height = n * ZEILEN; const g = c.getContext('2d');
  [spritzer, spritzer, spritzer, tropfen, lache, lache, wand, nebel].forEach((f, i) => g.putImageData(new ImageData(rechnen(n, f(zufall(917 + i * 7919))), n, n), (i % SPALTEN) * n, Math.floor(i / SPALTEN) * n));
  return fertig = c;
}
// Feld als eigenes rotes Bild mit hellem Rand und dunklem Kern (Bildschirm-Spritzer)
export function blutFeld(i, n = 256) {
  const b = blutBlatt(n), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = b.getContext('2d').getImageData((i % SPALTEN) * n, Math.floor(i / SPALTEN) * n, n, n), p = d.data;
  for (let k = 0; k < p.length; k += 4) { const t = p[k] / 255; p[k] = 150 - 78 * t; p[k + 1] = 8 - 4 * t; p[k + 2] = 6 - 3 * t; p[k + 3] *= 0.72 + 0.25 * t; }
  g.putImageData(d, 0, 0); return c;
}
