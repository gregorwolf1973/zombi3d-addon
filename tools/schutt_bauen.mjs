// 16.12. Schuttfläche der Trümmerhaufen: wandelt die beiden Aufnahmen aus zombi3d-quellen/truemmer/schutt.html (nahtlos, 2 × 2 m, Formen aus client/truemmerformen.mjs)
// in client/welt/texturen/schutt_c.webp (Farbe) und schutt_n.webp (Relief) um. Aufruf: node tools/schutt_bauen.mjs <Ordner mit schutt_c.png und schutt_n.png>
import path from 'node:path'; import sharp from 'sharp';
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt/texturen');
for (const [k, art] of [['c', 82], ['n', 84]]) { const z = await sharp(path.join(process.argv[2], `schutt_${k}.png`)).resize(1024, 1024).removeAlpha().webp({ quality: art }).toFile(path.join(AUS, `schutt_${k}.webp`)); console.log(k, (z.size / 1024).toFixed(0) + ' kB'); }
