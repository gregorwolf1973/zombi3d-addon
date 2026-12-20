// 20.12. Gregor: „Texturen für Haustüren, Schränke, alles in Häusern“ – Holzmaserungen für Türblätter und Möbel: client/welt/texturen/haus_holz.webp (1024 px) und haus_holz_k.webp (512 px, Tablet),
// 2 × 2 Felder, Graustufen mit Mittel 0,5 (der Farbton kommt aus Palette bzw. Türfarbe): 0 Kiefer/Buche Wood092, 1 Eiche/grau Wood049, 2 Nussbaum/Mahagoni Wood066, 3 lackiertes Holz PaintedWood008A.
// Quellen (ambientCG, CC0 1.0, 1K-JPG) in ~/code/zombi3d-quellen/haus-tex bzw. truemmer/texturen. Aufruf: node tools/haus_atlas_bauen.mjs
import os from 'node:os'; import path from 'node:path'; import sharp from 'sharp';
const Q = path.join(os.homedir(), 'code/zombi3d-quellen'), AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt/texturen');
const FELDER = [['haus-tex/Wood092', 1.0], ['truemmer/texturen/Wood049', 1.0], ['haus-tex/Wood066', 1.0], ['haus-tex/PaintedWood008A', 1.0]];
async function grau(p, F, kontrast) {   // Helligkeit, Mittel auf 128, Kontrast begrenzt
  const n = path.basename(p), b = await sharp(path.join(Q, p, n + '_1K-JPG_Color.jpg')).resize(F, F, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(), l = new Float32Array(F * F); let m = 0;
  for (let i = 0; i < F * F; i++) { l[i] = 0.3 * b[i * 3] + 0.59 * b[i * 3 + 1] + 0.11 * b[i * 3 + 2]; m += l[i]; } m /= F * F;
  const o = Buffer.alloc(F * F); for (let i = 0; i < F * F; i++) o[i] = Math.max(0, Math.min(255, 128 + (l[i] - m) * kontrast * 128 / m)); return o;
}
for (const [F, name] of [[512, 'haus_holz.webp'], [256, 'haus_holz_k.webp']]) {
  const A = Buffer.alloc(2 * F * 2 * F);
  for (let k = 0; k < 4; k++) { const f = await grau(FELDER[k][0], F, FELDER[k][1]), ox = (k % 2) * F, oy = Math.floor(k / 2) * F; for (let y = 0; y < F; y++) f.copy(A, (oy + y) * 2 * F + ox, y * F, (y + 1) * F); }
  const info = await sharp(A, { raw: { width: 2 * F, height: 2 * F, channels: 1 } }).webp({ quality: 82 }).toFile(path.join(AUS, name)); console.log(name, info.size);
}
