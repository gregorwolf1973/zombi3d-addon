// 16.12. Bodentexturen der Grafikstufe „Ultra“: dieselben sechs Schichten wie boden_c.jpg (tools/texturen_vorbereiten.py), aber 1024 px und mit Relief.
//  boden_ultra_c.webp  Farbe (Mittelfarben wie boden_c.jpg, Umgebungsverdeckung eingerechnet), Schichten untereinander
//  boden_ultra_c_k.webp  dasselbe mit 512 px je Schicht (21.12.)
//  boden_ultra_n.jpg   R, G = Normale (x nach rechts, y nach oben im Bild), B = Rauheit; ohne Farbunterabtastung, sonst verschmieren die Normalen
// Aufruf: node tools/boden_ultra_bauen.mjs [Ordner mit je einem Unterordner je ambientCG-Asset, 1K-JPG]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module';
const HIER = path.dirname(new URL(import.meta.url).pathname), Q = process.argv[2] || path.join(os.homedir(), 'code/zombi3d-quellen/boden-texturen'), AUS = path.join(HIER, '../zombi3d/client/welt/texturen');
const sharp = createRequire(path.join(process.env.WERKZEUGE || path.join(os.homedir(), 'code/zombi3d-addon/tools/node_modules'), 'x.js'))('sharp');
const K = 1024, SCHICHTEN = [['Grass004', [98, 112, 62], 1.05, 0.7], ['Ground037', [92, 82, 56], 1.0, 0.7], ['PavingStones070', [150, 146, 139], 0.95, 0.8], ['Asphalt031', [112, 112, 115], 1.0, 0.6], ['Concrete034', [150, 149, 145], 1.4, 0], ['Gravel023', [143, 134, 117], 0.95, 0.8],
  // 20.12. Gregor: „Das Gehwegpflaster und die Straßenbelag-Textur sollten sich abwechseln.“ – 6 zweiter Asphalt (rissig, geflickt), 7 Gehwegplatten, 8 Kleinpflaster
  ['Asphalt026C', [104, 104, 107], 1.0, 0.6], ['PavingStones128', [158, 155, 148], 0.9, 0.7], ['PavingStones151', [138, 134, 128], 0.95, 0.8]];   // Name, Mittelfarbe, Kontrast, Anteil Verdeckung
async function lies(name, art, kanaele) {
  const f = path.join(Q, name, `${name}_1K-JPG_${art}.jpg`); if (!fs.existsSync(f)) return null;
  const m = await sharp(f).metadata(); let b;
  if (m.width === 2 * m.height) { const h = await sharp(f).resize(K, K / 2).toColourspace(kanaele === 1 ? 'b-w' : 'srgb').removeAlpha().raw().toBuffer(); b = Buffer.concat([h, h]); }   // Querformat: zweimal übereinander
  else b = await sharp(f).resize(K, K).toColourspace(kanaele === 1 ? 'b-w' : 'srgb').removeAlpha().raw().toBuffer();
  if (b.length !== K * K * kanaele) throw new Error(name + ' ' + art + ': ' + b.length); return b;
}
const C = Buffer.alloc(K * K * 3 * SCHICHTEN.length), N = Buffer.alloc(C.length);
for (const [i, [name, farbe, kontrast, verdeckt]] of SCHICHTEN.entries()) {
  const c = await lies(name, 'Color', 3), n = await lies(name, 'NormalGL', 3), r = await lies(name, 'Roughness', 1), ao = verdeckt ? await lies(name, 'AmbientOcclusion', 1) : null, o = i * K * K * 3, f = new Float32Array(c.length), m = [0, 0, 0];
  for (let p = 0; p < K * K; p++) for (let k = 0; k < 3; k++) { const v = c[p * 3 + k] * (ao ? 1 - verdeckt * (1 - ao[p] / 255) : 1); f[p * 3 + k] = v; m[k] += v / (K * K); }
  for (let p = 0; p < K * K; p++) { for (let k = 0; k < 3; k++) C[o + p * 3 + k] = Math.max(0, Math.min(255, Math.round(farbe[k] * (1 + (f[p * 3 + k] / m[k] - 1) * kontrast)))); N[o + p * 3] = n[p * 3]; N[o + p * 3 + 1] = n[p * 3 + 1]; N[o + p * 3 + 2] = r[p]; }
}
const roh = { raw: { width: K, height: K * SCHICHTEN.length, channels: 3 } };
await sharp(C, roh).webp({ quality: 82, smartSubsample: true }).toFile(path.join(AUS, 'boden_ultra_c.webp')); await sharp(N, roh).jpeg({ quality: 84, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(path.join(AUS, 'boden_ultra_n.jpg'));
// 21.12. Stufe „Eigene Einstellung“ ohne Bodenrelief: Farbe in halber Auflösung, jede Schicht für sich verkleinert (sonst mischen sich die Ränder)
const H = K / 2, klein = await Promise.all(SCHICHTEN.map((_, i) => sharp(C.subarray(i * K * K * 3, (i + 1) * K * K * 3), { raw: { width: K, height: K, channels: 3 } }).resize(H, H, { kernel: 'mitchell' }).raw().toBuffer()));
await sharp(Buffer.concat(klein), { raw: { width: H, height: H * SCHICHTEN.length, channels: 3 } }).webp({ quality: 84, smartSubsample: true }).toFile(path.join(AUS, 'boden_ultra_c_k.webp'));
for (const f of ['boden_ultra_c.webp', 'boden_ultra_c_k.webp', 'boden_ultra_n.jpg']) console.log(f, Math.round(fs.statSync(path.join(AUS, f)).size / 1024), 'KB');
