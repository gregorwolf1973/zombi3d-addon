// 16.12. Gregor: „die Parkplätze und weißen Streifen gehen auch schöner“ – Bilder der Parkbuchten aus ambientCG-Fotos (CC0):
//  parkbucht_c/n.webp  Betonverbundpflaster (PavingStones099), 2,2 × 2,2 m, nahtlos
//  parkrand_c/n.webp   Streifen, längs nahtlos (2,2 m): obere Hälfte zweireihige Granitrinne (PavingStones046), untere Hälfte zwei Randsteine zu 1,1 m (Concrete034, Fase und Fuge gerechnet)
//  baumscheibe_c.webp  Erde mit Rindenresten (Ground037), 1,6 m
// Aufruf: node tools/parkbucht_bauen.mjs
import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const HIER = path.dirname(new URL(import.meta.url).pathname), Q = path.join(os.homedir(), 'code/zombi3d-quellen'), AUS = path.join(HIER, '../zombi3d/client/welt/texturen'), sharp = createRequire(path.join(HIER, 'x.js'))('sharp');
const P = (n, a) => path.join(Q, n === 'Concrete034' || n === 'Ground037' ? 'boden-texturen' : 'parkbucht/dl', n, `${n}_1K-JPG_${a}.jpg`);
const lies = (f, w, h, aus) => { let s = sharp(f); if (aus) s = s.extract(aus); return s.resize(w, h, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer(); };
// auf Mittelfarbe bringen, Kontrast k
function toenen(b, farbe, k, ao) { const m = [0, 0, 0], n = b.length / 3; for (let i = 0; i < b.length; i++) m[i % 3] += b[i] / n; const o = Buffer.alloc(b.length); for (let i = 0; i < b.length; i++) o[i] = Math.max(0, Math.min(255, farbe[i % 3] * (1 + (b[i] / m[i % 3] - 1) * k) * (ao ? 0.25 + 0.75 * ao[i] / 255 : 1))); return o; }
const grau = b => { for (let i = 0; i < b.length; i += 3) b[i] = b[i + 1] = b[i + 2] = 0.3 * b[i] + 0.59 * b[i + 1] + 0.11 * b[i + 2]; return b; };   // Moosgrün und Laubrot heraus, sonst kippt die Erde ins Violette
const raus = (b, w, h, n, q) => sharp(b, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: q, smartSubsample: true }).toFile(path.join(AUS, n));
const K = 1024;
// Fugen kräftiger: Tiefe aus dem Höhenbild als Verschattung
const tief = await lies(P('PavingStones099', 'Displacement'), K, K); let hoch = 0; for (const v of tief) hoch = Math.max(hoch, v); const ao = Buffer.from(tief.map(v => Math.min(255, v / hoch * 330)));
await raus(toenen(await lies(P('PavingStones099', 'Color'), K, K), [126, 124, 118], 1.35, ao), K, K, 'parkbucht_c.webp', 80);
await raus(await lies(P('PavingStones099', 'NormalGL'), K, K), K, K, 'parkbucht_n.webp', 84);
const H = 128, reihe = { left: 0, top: 608, width: K, height: 140 }, C = Buffer.alloc(K * H * 2 * 3), N = Buffer.alloc(C.length);
toenen(await lies(P('PavingStones046', 'Color'), K, H, reihe), [118, 117, 114], 1.2, await lies(P('PavingStones046', 'AmbientOcclusion'), K, H, reihe)).copy(C, 0); (await lies(P('PavingStones046', 'NormalGL'), K, H, reihe)).copy(N, 0);
// Randsteine: Höhenfeld mit 8 mm Fase rundum, unregelmäßig abgestoßenen Kanten und Fuge
const b = toenen(await lies(P('Concrete034', 'Color'), K, H, { left: 0, top: 0, width: 1024, height: 256 }), [138, 136, 129], 1.2), hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rausch = (x, y) => { const i = Math.floor(x), j = Math.floor(y), g = t => t * t * (3 - 2 * t), u = g(x - i), v = g(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const mx = 2.2 / K, my = 0.12 / H, hf = (x, y) => { const s = K / 2, r = ((x % s) + s) % s, dx = Math.min(r, s - r) * mx, dy = Math.min(y, H - 1 - y) * my, d = Math.min(dx - 0.002, dy) - 0.006 * Math.max(0, rausch(x / 22, y / 30) - 0.55); return Math.max(-0.6, Math.min(1, d / 0.008)); };   // −0,6 Fuge … 1 Fläche
for (let y = 0; y < H; y++) for (let x = 0; x < K; x++) {
  const i = (y * K + x) * 3, o = K * H * 3 + i, h = hf(x, y), f = h < 0 ? 0.35 : 0.72 + 0.28 * h, fl = 0.86 + 0.28 * rausch(x / 60, y / 40 + 9);
  for (let k = 0; k < 3; k++) C[o + k] = Math.max(0, Math.min(255, b[i + k] * f * fl)); if (h < 0) C[o + 1] = Math.min(255, C[o + 1] * 1.1);
  const nx = (hf(x - 1, y) - hf(x + 1, y)) * 0.006 / (2 * mx), ny = (hf(x, Math.min(H - 1, y + 1)) - hf(x, Math.max(0, y - 1))) * 0.006 / (2 * my), l = Math.hypot(nx, ny, 1);
  N[o] = 127.5 + 127.5 * nx / l; N[o + 1] = 127.5 + 127.5 * ny / l; N[o + 2] = 127.5 + 127.5 / l;
}
await raus(C, K, H * 2, 'parkrand_c.webp', 84); await raus(N, K, H * 2, 'parkrand_n.webp', 88);
await raus(toenen(grau(await lies(P('Ground037', 'Color'), 512, 512)), [74, 58, 43], 1.5), 512, 512, 'baumscheibe_c.webp', 80);
for (const f of ['parkbucht_c.webp', 'parkbucht_n.webp', 'parkrand_c.webp', 'parkrand_n.webp', 'baumscheibe_c.webp']) console.log(f, Math.round(fs.statSync(path.join(AUS, f)).size / 1024), 'KB');
