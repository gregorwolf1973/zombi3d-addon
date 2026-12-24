// 23.12.2026 Gregor: „das herumfliegende Gras beim Schießen muss echter aussehen“ – Bild mit echten Halmen für client/dreckspray.mjs → zombi3d/client/welt/texturen/halme.webp
// Quelle: ambientCG Foliage001, Foliage005, Foliage006 (CC0), entpackt in zombi3d-quellen/pzh-gras-2312/ambientcg/ (nicht im Repo).
// Aufbau 1024 × 1024: oben 16 schmale Felder (64 × 512) mit je einem gerade gezogenen Halm (Spitze oben), unten 4 breite Felder (256 × 512): dürrer Kringel, zwei Rispen, Büschel mit Erdballen.
// Farbe = Halmfarbe geteilt durch die mittlere Halmfarbe × MITTE (linear): das Spiel malt damit seine eigene Wiesenfarbe an, trockene Spitzen bleiben trocken.
// Ausgabe zusätzlich: Breite/Länge je Feld (für HALM_BREITE in client/dreckspray.mjs). Aufruf: node tools/halme_bauen.mjs [Quellordner]
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const hier = path.dirname(fileURLToPath(import.meta.url)), Q = process.argv[2] ?? path.join(process.env.HOME, 'code/zombi3d-quellen/pzh-gras-2312/ambientcg');
const AUS = path.join(hier, '../zombi3d/client/welt/texturen/halme.webp'), MITTE = 0.3, G = 1024, FB = 64, FH = 512;
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, srgb = v => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

async function laden(name, dreh) {
  const o = f => { const s = sharp(path.join(Q, `${name}_2K-JPG/${name}_2K-JPG_${f}.jpg`)); return dreh ? s.rotate(dreh) : s; };
  const c = await o('Color').removeAlpha().raw().toBuffer({ resolveWithObject: true }), m = await o('Opacity').greyscale().raw().toBuffer({ resolveWithObject: true });
  return { w: c.info.width, h: c.info.height, c: c.data, m: m.data, mk: m.info.channels, name };
}
// zusammenhängende Teile der Maske, von links nach rechts
function teile(b) {
  const l = new Int32Array(b.w * b.h), aus = []; let nr = 0; const st = [];
  for (let i = 0; i < l.length; i++) {
    if (l[i] || b.m[i * b.mk] < 110) continue; nr++; const t = { nr, n: 0, x0: 1e9, x1: 0, y0: 1e9, y1: 0 }; st.push(i); l[i] = nr;
    while (st.length) { const k = st.pop(), x = k % b.w, y = (k / b.w) | 0; t.n++; t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x); t.y0 = Math.min(t.y0, y); t.y1 = Math.max(t.y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= b.w || v >= b.h) continue; const j = v * b.w + u; if (!l[j] && b.m[j * b.mk] >= 110) { l[j] = nr; st.push(j); } } }
    if (t.y1 - t.y0 > b.h * 0.12 || t.x1 - t.x0 > b.w * 0.12) aus.push(t);
  }
  b.l = l; return aus.sort((p, q) => p.x0 - q.x0);
}
// bilineare Probe: [r, g, b linear, Deckung dieses Teils]
function probe(b, t, x, y) {
  x = Math.max(0, Math.min(b.w - 1.001, x)); y = Math.max(0, Math.min(b.h - 1.001, y)); const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, r = [0, 0, 0, 0];
  for (const [u, v, g] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const k = (y0 + v) * b.w + x0 + u; for (let j = 0; j < 3; j++) r[j] += lin(b.c[k * 3 + j]) * g; const n = b.l[k]; r[3] += (n === t.nr || n === 0 ? b.m[k * b.mk] / 255 : 0) * g; }
  return r;
}
const bild = new Float32Array(G * G * 4), breiten = [];
// Halm gerade ziehen: je Zeile Mitte und Breite aus der Maske (geglättet)
function gerade(b, t, feld) {
  const n = t.y1 - t.y0 + 1, mi = new Float64Array(n), br = new Float64Array(n);
  for (let y = 0; y < n; y++) { let a = 1e9, z = -1; for (let x = t.x0; x <= t.x1; x++) if (b.l[(y + t.y0) * b.w + x] === t.nr) { a = Math.min(a, x); z = x; } if (z < 0) { mi[y] = mi[y - 1] ?? t.x0; br[y] = 0; } else { mi[y] = (a + z) / 2; br[y] = z - a + 1; } }
  const glatt = new Float64Array(n), R = Math.round(n * 0.012); for (let y = 0; y < n; y++) { let s = 0, k = 0; for (let j = -R; j <= R; j++) { const q = y + j; if (q >= 0 && q < n) { s += mi[q]; k++; } } glatt[y] = s / k; }
  const b95 = [...br].sort((p, q) => p - q)[Math.floor(n * 0.95)] * 1.12; breiten[feld] = b95 / n;   // Feldbreite = größte Halmbreite + Rand
  for (let v = 0; v < FH; v++) for (let u = 0; u < FB; u++) {
    const w = (v + 0.5) / FH * 1.02 - 0.01, y = w * (n - 1), yi = Math.max(0, Math.min(n - 1, Math.round(y))), x = glatt[yi] + ((u + 0.5) / FB - 0.5) * b95 * 1.06, k = (v * G + feld * FB + u) * 4, s = 4;
    const S = [0, 0, 0, 0]; for (let e = 0; e < s; e++) { const p = probe(b, t, x + (e % 2 - 0.5) * b95 / FB * 0.5, y + t.y0 + ((e >> 1) - 0.5) * n / FH * 0.5); for (let j = 0; j < 4; j++) S[j] += p[j] / s; }
    if (w < 0 || w > 1 || u === 0 || u === FB - 1 || v === 0) S[3] = 0; bild.set(S, k);
  }
}
// ganzes Teil in ein breites Feld (256 × 512), Seitenverhältnis bleibt
function ganz(b, t, feld) {
  const B = 256, w = t.x1 - t.x0 + 9, h = t.y1 - t.y0 + 9, m = Math.max(w / (B - 8), h / (FH - 8)); breiten[16 + feld] = 0.5;
  for (let v = 0; v < FH; v++) for (let u = 0; u < B; u++) { const S = [0, 0, 0, 0]; for (let e = 0; e < 4; e++) { const p = probe(b, t, (t.x0 + t.x1) / 2 + (u + 0.5 - B / 2 + (e % 2 - 0.5) * 0.5) * m, (t.y0 + t.y1) / 2 + (v + 0.5 - FH / 2 + ((e >> 1) - 0.5) * 0.5) * m); for (let j = 0; j < 4; j++) S[j] += p[j] / 4; }
    if (u < 2 || v < 2 || u > B - 3 || v > FH - 3) S[3] = 0; bild.set(S, ((v + FH) * G + feld * B + u) * 4); }
}
const A = await laden('Foliage001'), D = await laden('Foliage005', 270), C = await laden('Foliage006'), ta = teile(A), td = teile(D), tc = teile(C);
for (const [n, l] of [['001', ta], ['005', td], ['006', tc]]) console.log(n, l.map(t => `${t.x1 - t.x0}×${t.y1 - t.y0}`).join(' '));
const schmal = l => l.filter(t => (t.x1 - t.x0) < (t.y1 - t.y0) * 0.3), breit = l => l.filter(t => (t.x1 - t.x0) >= (t.y1 - t.y0) * 0.3);
const kringel = ta.at(-1), halme = [...schmal(ta).filter(t => t !== kringel).map(t => [A, t]), ...schmal(td).map(t => [D, t]), ...schmal(tc).map(t => [C, t])].slice(0, 16);
console.log('Halme', halme.length); halme.forEach(([b, t], i) => gerade(b, t, i)); ganz(A, kringel, 0); breit(tc).slice(0, 2).forEach((t, i) => ganz(C, t, 1 + i));
// mittlere Farbe der Halme → neutral
const mw = [0, 0, 0]; let mg = 0; for (let v = 0; v < FH; v++) for (let u = 0; u < halme.length * FB; u++) { const k = (v * G + u) * 4, a = bild[k + 3]; for (let j = 0; j < 3; j++) mw[j] += bild[k + j] * a; mg += a; }
for (let j = 0; j < 3; j++) mw[j] /= mg; console.log('Mittel (linear)', mw.map(v => v.toFixed(3)).join(' '));
// Farbe neutralisieren: grün wird grau mit Zeichnung; Sättigung der Abweichung gedämpft, damit nichts knallt
const norm = (r, g, b) => { const q = [r / mw[0], g / mw[1], b / mw[2]], l = q[0] * 0.3 + q[1] * 0.6 + q[2] * 0.1; return q.map((v, j) => Math.min(3.2, l + (v - l) * [0.34, 0.4, 0.12][j]) * MITTE); };
for (let k = 0; k < bild.length; k += 4) { const q = norm(bild[k], bild[k + 1], bild[k + 2]); bild[k] = q[0]; bild[k + 1] = q[1]; bild[k + 2] = q[2]; }
// Büschel (Feld 3): Halme fächern aus einem Erdballen; der Ballen (unterste 24 %) bekommt im Shader Erdfarbe
let saat = 7; const zf = () => (saat = (saat * 16807) % 2147483647) / 2147483647, X0 = 768, Y0 = 512, FX = 128, FY = 415;
const setz = (x, y, c, a) => { if (a <= 0 || x < 2 || y < 2 || x > 253 || y > 509) return; const k = ((y + Y0) * G + X0 + x) * 4, alt = bild[k + 3], neu = a + alt * (1 - a); for (let j = 0; j < 3; j++) bild[k + j] = (c[j] * a + bild[k + j] * alt * (1 - a)) / neu; bild[k + 3] = neu; };
for (let i = 0; i < 15; i++) {
  const f = (zf() * halme.length) | 0, w0 = (i / 14 - 0.5) * 0.7 + (zf() - 0.5) * 0.16, L = 190 + zf() * 190 - Math.abs(i - 7) * 7, kr = (zf() - 0.3) * 0.6 * Math.sign(w0 || 1), bh = Math.max(4.5, L * Math.min(0.055, breiten[f]) / 2), hell = 0.7 + zf() * 0.5; let x = FX + (zf() - 0.5) * 34, y = FY + 10;
  for (let s = 0; s < 1; s += 0.35 / L) { const w = w0 + kr * s * s; x += Math.sin(w) * 0.35; y -= Math.cos(w) * 0.35;
    for (let q = -bh; q <= bh; q += 0.5) { const px = Math.round(x + Math.cos(w) * q), py = Math.round(y + Math.sin(w) * q), k = (Math.min(FH - 1, Math.round((1 - s) * (FH - 1))) * G + f * FB + Math.round((q / bh * 0.5 + 0.5) * (FB - 1))) * 4; if (bild[k + 3] > 0.5) setz(px, py, [bild[k] * hell, bild[k + 1] * hell, bild[k + 2] * hell], Math.min(1, bh - Math.abs(q) + 0.25)); } }
}
const rau = (x, y) => { const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j; return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
for (let i = 0; i < 26; i++) { let x = FX + (zf() - 0.5) * 90, y = 455 + zf() * 20, w = Math.PI + (zf() - 0.5) * 1.3; const L = 20 + zf() * 32; for (let s = 0; s < L; s += 0.5) { w += (zf() - 0.5) * 0.25; x += Math.sin(w) * 0.5; y -= Math.cos(w) * 0.5; setz(Math.round(x), Math.round(y), [0.5, 0.45, 0.4], 0.8 * (1 - s / L)); } }   // Würzelchen
for (let y = 385; y < 500; y++) for (let x = 40; x < 216; x++) { const dx = (x - FX) / 62, dy = (y - 442) / 42, w = Math.atan2(dy, dx), r = Math.hypot(dx, dy), rd = 0.74 + 0.34 * rau(w * 2.4 + 9, 3) + 0.14 * rau(w * 9, 7), a = Math.max(0, Math.min(1, (rd - r) * 14)); if (a > 0) { const n = 0.45 * rau(x / 13, y / 13) + 0.35 * rau(x / 5, y / 5) + 0.35 * rau(x / 2, y / 2), l = MITTE * (0.35 + 1.15 * n) * (1.15 - 0.5 * (dy * 0.5 + 0.5)); setz(x, y, [l, l, l], a); } }
breiten[19] = 0.5;
// Ränder ausbluten lassen: durchsichtige Bildpunkte bekommen die Farbe der Nachbarn (keine dunklen Säume beim Verkleinern)
for (let r = 0; r < 24; r++) { const alt = bild.slice(); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const k = (y * G + x) * 4; if (alt[k + 3] > 0.02 || alt[k + 3] < 0) continue; let n = 0; const s = [0, 0, 0]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= G || v >= G) continue; const j = (v * G + u) * 4; if (alt[j + 3] > 0.02 || alt[j + 3] < 0) { n++; for (let q = 0; q < 3; q++) s[q] += alt[j + q]; } } if (n) { for (let q = 0; q < 3; q++) bild[k + q] = s[q] / n; bild[k + 3] = -1; } } }
const roh = Buffer.alloc(G * G * 4); for (let k = 0; k < bild.length; k += 4) { for (let j = 0; j < 3; j++) roh[k + j] = srgb(bild[k + 3] === 0 ? MITTE : bild[k + j]); roh[k + 3] = Math.max(0, Math.min(255, bild[k + 3] * 255)); }
await sharp(roh, { raw: { width: G, height: G, channels: 4 } }).webp({ quality: 84, alphaQuality: 92, exact: true }).toFile(AUS);
const { size } = await import('node:fs').then(f => f.statSync(AUS)); console.log('HALM_BREITE', JSON.stringify(breiten.map(v => +v.toFixed(3)))); console.log(AUS, (size / 1024).toFixed(0), 'KB');
