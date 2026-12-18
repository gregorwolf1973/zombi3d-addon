// 16.12. Gregor: „Die Trümmer haben noch immer eine schlechte Grafik, auch bei Ultra“ – ein gemeinsames Oberflächenblatt für Trümmer, Verschlagbretter und Zäune:
// zombi3d/client/welt/texturen/truemmer_c.webp (Farbe) und truemmer_n.webp (Relief), 4 × 4 Felder zu 256 px (Reihenfolge = client/truemmerformen.mjs FELD).
// Quellen: ambientCG (CC0): Bricks059, Concrete034, Gravel023, Wood049, Planks023A, PaintedWood009A, Metal032, Rust003, Fabric026 in ~/code/zombi3d-quellen; Bildschirm, Buch, Papier gezeichnet.
// Aufruf: node tools/truemmer_atlas_bauen.mjs
import os from 'node:os'; import path from 'node:path'; import sharp from 'sharp';
const Q = path.join(os.homedir(), 'code/zombi3d-quellen'), T = n => path.join(Q, 'truemmer/texturen', n, n + '_1K-JPG_'), B = n => path.join(Q, 'boden-texturen', n, n + '_1K-JPG_');
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt/texturen'), F = 256, RAND = 8, K = F - 2 * RAND;
const svg = s => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${K}" height="${K}">${s}</svg>`), N0 = { r: 128, g: 128, b: 255 };
let saat = 9; const r = () => (saat = saat * 16807 % 2147483647) / 2147483647;
// Ausschnitt [x, y, b, h] eines Bilds auf ein Feld; grau: Anteil Entfärbung, mal: Farbton, hell: Helligkeitsziel (Mittelwert 0–255)
async function feld(quelle, { aus = null, grau = 0, mal = [1, 1, 1], mittel = null, kontrast = 1, dreh = 0 } = {}) {
  const ein = async art => { let s = sharp(quelle + art); if (aus) s = s.extract({ left: aus[0], top: aus[1], width: aus[2], height: aus[3] }); if (dreh) s = sharp(await s.toBuffer()).rotate(dreh); return s.resize(K, K, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(); };
  const c = await ein('Color.jpg'), n = await ein('NormalGL.jpg'); let m = 0; for (let i = 0; i < c.length; i += 3) m += 0.3 * c[i] + 0.59 * c[i + 1] + 0.11 * c[i + 2]; m /= c.length / 3; const f = mittel ? mittel / m : 1;
  for (let i = 0; i < c.length; i += 3) { const l = 0.3 * c[i] + 0.59 * c[i + 1] + 0.11 * c[i + 2]; for (let k = 0; k < 3; k++) c[i + k] = Math.max(0, Math.min(255, ((c[i + k] + (l - c[i + k]) * grau - m) * kontrast + m) * mal[k] * f)); }
  if (kontrast < 1) for (let i = 0; i < n.length; i += 3) { n[i] = 128 + (n[i] - 128) * kontrast; n[i + 1] = 128 + (n[i + 1] - 128) * kontrast; }
  return { c: await sharp(c, { raw: { width: K, height: K, channels: 3 } }).png().toBuffer(), n: await sharp(n, { raw: { width: K, height: K, channels: 3 } }).png().toBuffer() };
}
const ueber = async (f, zeichnung) => ({ ...f, c: await sharp(f.c).composite([{ input: svg(zeichnung) }]).png().toBuffer() });
const glatt = async zeichnung => ({ c: await sharp(svg(zeichnung)).flatten().png().toBuffer(), n: await sharp({ create: { width: K, height: K, channels: 3, background: N0 } }).png().toBuffer() });
const flecken = (n, farbe, gross) => Array.from({ length: n }, () => `<ellipse cx="${r() * K}" cy="${r() * K}" rx="${gross * (0.4 + r())}" ry="${gross * (0.3 + r() * 0.7)}" fill="${farbe}" opacity="${0.08 + r() * 0.2}"/>`).join('');
const weich = s => `<defs><filter id="w"><feGaussianBlur stdDeviation="5"/></filter></defs><g filter="url(#w)">${s}</g>`;
const risse = Array.from({ length: 13 }, () => { let x = 150, y = 95, w = r() * 6.283, d = `M${x} ${y}`; for (let i = 0; i < 7; i++) { x += Math.cos(w) * 26; y += Math.sin(w) * 26; w += (r() - 0.5) * 0.7; d += `L${x} ${y}`; } return `<path d="${d}" stroke="#a9b8c2" stroke-width="${0.6 + r()}" fill="none" opacity=".7"/>`; }).join('');
const zeilen = Array.from({ length: 17 }, (_, i) => `<rect x="24" y="${34 + i * 11}" width="${120 + r() * 70}" height="3" fill="#4a4a4a" opacity=".75"/>`).join('');
const felder = [
  await feld(T('Bricks059'), { aus: [372, 80, 250, 36], mal: [0.95, 0.95, 0.95] }),                      // 0 Ziegelseite
  await feld(T('Bricks059'), { aus: [40, 60, 440, 440], grau: 0.1, mal: [0.9, 0.9, 0.9] }),              // 1 Mauerwerk mit Fugen
  await ueber(await feld(B('Concrete034'), { aus: [0, 0, 500, 500], mittel: 150, mal: [1.02, 1, 0.96] }), weich(flecken(26, '#3d3a35', 22))),   // 2 Beton
  await feld(B('Gravel023'), { aus: [100, 100, 420, 420], grau: 0.3, mittel: 128, mal: [1.04, 1, 0.93] }),   // 3 Bruchkante mit Kies
  await feld(T('Wood049'), { aus: [0, 0, 700, 700], mittel: 135, mal: [1.06, 1, 0.9] }),                 // 4 helles Holz
  await feld(T('Planks023A'), { aus: [40, 340, 560, 200], mittel: 98 }),                                 // 5 altes graues Holz
  await ueber(await feld(T('PaintedWood009A'), { grau: 1, mittel: 205, mal: [1.02, 1, 0.94] }), weich(flecken(22, '#5a4c3a', 20))),   // 6 weißer Lack, schmutzig
  await ueber(await feld(T('Metal032'), { grau: 0.6, mittel: 140 }), weich(flecken(16, '#5b3a20', 16)) + Array.from({ length: 26 }, () => { const x = r() * K, y = r() * K; return `<path d="M${x} ${y}l${(r() - 0.5) * 90} ${(r() - 0.5) * 24}" stroke="#d6dbdf" stroke-width=".8" opacity=".5"/>`; }).join('')),   // 7 Blech, zerkratzt
  await feld(T('Rust003'), { aus: [100, 0, 700, 700], mittel: 62, grau: 0.45, mal: [1, 0.98, 0.95] }),                                     // 8 Rost
  await feld(T('Fabric026'), { aus: [0, 0, 300, 300], grau: 1, kontrast: 0.22, mittel: 190 }),                           // 9 Stoff (färbt die Instanz)
  await feld(B('Gravel023'), { aus: [500, 400, 300, 300], grau: 0.75, mittel: 62, mal: [1.22, 1, 0.74] }),   // 10 Erde
  await ueber(await feld(T('Fabric026'), { aus: [300, 300, 700, 700], grau: 1, kontrast: 0.22, mittel: 205, mal: [1.03, 1, 0.92] }), Array.from({ length: 6 }, (_, i) => `<rect x="${i * 40 + 12}" width="6" height="${K}" fill="#5f7590" opacity=".45"/>`).join('') + weich(flecken(18, '#6a5334', 24))),   // 11 Matratze
  await glatt(`<rect width="${K}" height="${K}" fill="#10151a"/><rect x="6" y="6" width="${K - 12}" height="${K - 12}" fill="#1b2630"/>${risse}<circle cx="150" cy="95" r="7" fill="#c9d5dc" opacity=".6"/>`),   // 12 Bildschirm, gesprungen
  await ueber(await feld(T('Fabric026'), { aus: [0, 0, 600, 600], grau: 1, kontrast: 0.22, mittel: 200 }), `<rect x="10" y="10" width="${K - 20}" height="${K - 20}" fill="none" stroke="#e8d9a0" stroke-width="3" opacity=".7"/><rect x="50" y="60" width="140" height="10" fill="#e8d9a0" opacity=".85"/><rect x="70" y="80" width="100" height="6" fill="#e8d9a0" opacity=".7"/>`),   // 13 Buchdeckel
  await glatt(`<rect width="${K}" height="${K}" fill="#e6e1d4"/>${zeilen}${weich(flecken(14, '#6b5a40', 18))}`),   // 14 Papier
  await ueber(await feld(T('Wood049'), { aus: [200, 200, 700, 700], mittel: 92, mal: [1.12, 0.95, 0.8] }), weich(flecken(12, '#1a120a', 20))),   // 15 dunkles Möbelholz
];
for (const [k, datei, art] of [['c', 'truemmer_c.webp', 88], ['n', 'truemmer_n.webp', 90]]) {
  const teile = await Promise.all(felder.map(async (f, i) => ({ input: await sharp(f[k]).extend({ top: RAND, bottom: RAND, left: RAND, right: RAND, extendWith: 'mirror' }).png().toBuffer(), left: i % 4 * F, top: Math.floor(i / 4) * F })));
  const z = await sharp({ create: { width: 4 * F, height: 4 * F, channels: 3, background: N0 } }).composite(teile).webp({ quality: art }).toFile(path.join(AUS, datei)); console.log(datei, (z.size / 1024).toFixed(0) + ' kB');
}
