// Paket L3 (11.12.2026): Rettungswagen deutsch – aus dem gelb-orangen „AMBULANCE“-Modell (rtw.glb, CC BY RCC Design) wird ein weißer RTW
// mit leuchtroten Warnstreifen und der Schrift „RETTUNGSDIENST“ (ohne Hilfsorganisations-Logo). Es wird nur die Lacktextur (Atlas 1024², LOD kleiner) übermalt:
// Gelb → Weiß, Orange → Leuchtrot, alte Schrift überdeckt, neue Schrift eingesetzt. Die Schrift steht im Atlas je Fläche so, wie die UV-Zuordnung es verlangt
// (Lage je Fläche aus der UV-Zuordnung berechnet: Seiten, Hecktür und Dach stehen im Atlas senkrecht gespiegelt; die Motorhaube trägt wie bei echten RTW Spiegelschrift.)
// Aufruf: node tools/rtw_deutsch_bauen.mjs   (liest und schreibt client/modelle/fahrzeuge/rtw.glb und rtw_lod.glb; mehrfach aufrufbar)
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const Z = fileURLToPath(new URL('../zombi3d/client/modelle/fahrzeuge/', import.meta.url));
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const WEISS = [238, 240, 242], ROT = [255, 52, 20], TEXT = '#e8280f';
const KOPF = [655, 265, 180, 145];   // Scheinwerfer/Rücklicht/Blinker im Atlas: Farben bleiben
// Schriftflächen im Atlas: [Wischfläche x, y, b, h], Textmitte, Textbreite, Schrifthöhe, Lage
const SCHRIFT = [
  { wisch: [364, 84, 236, 34], mitte: [482, 101], breit: 222, fs: 31, lage: 'flip' },   // Seite a
  { wisch: [72, 346, 228, 28], wisch2: [185, 370, 115, 9], mitte: [186, 361], breit: 216, fs: 28, lage: 'flip' },    // Seite b
  { wisch: [710, 225, 160, 24], mitte: [789, 237], breit: 148, fs: 22, lage: 'flip' },   // Hecktür (oben)
  { wisch: [80, 552, 38, 245], mitte: [99, 674], breit: 225, fs: 29, lage: 'dreh90' },   // Motorhaube: echte Spiegelschrift (lesbar im Rückspiegel des Vordermanns)
  { wisch: [30, 898, 390, 52], mitte: [222, 924], breit: 368, fs: 50, lage: 'flip' },   // Dach (Draufsicht)
];

function umfaerben(daten, w, h) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, r = daten[i], g = daten[i + 1], b = daten[i + 2];
    if (r < 90 || b > r * 0.55 || g < r * 0.25) continue;   // Grau, Dunkel, Blau: unberührt
    const px = x * 1024 / w, py = y * 1024 / h; if (px > KOPF[0] && px < KOPF[0] + KOPF[2] && py > KOPF[1] && py < KOPF[1] + KOPF[3]) continue;
    const s = Math.max(0, Math.min(1, (g / r - 0.36) / (0.86 - 0.36))), hell = Math.min(1, r / 255 * 1.02);   // 0 = orange, 1 = gelb
    for (let k = 0; k < 3; k++) daten[i + k] = Math.round((ROT[k] * (1 - s) + WEISS[k] * s) * hell);
  }
}

const svgText = ({ wisch: [x, y, w, h], wisch2, mitte: [cx, cy], breit, fs, lage }) => {
  const t = `<text x="${cx}" y="${cy + fs * 0.36}" font-family="Liberation Sans Narrow, Arial Narrow, DejaVu Sans Condensed" font-weight="bold" font-size="${fs}" text-anchor="middle" fill="${TEXT}" textLength="${breit}" lengthAdjust="spacingAndGlyphs">RETTUNGSDIENST</text>`;
  const f = [[x, y, w, h], ...(wisch2 ? [wisch2] : [])].map(([a, b, c, d]) => `<rect x="${a}" y="${b}" width="${c}" height="${d}" fill="rgb(${WEISS})"/>`).join('');
  const tr = lage === 'flip' ? `translate(0,${2 * cy}) scale(1,-1)` : lage === 'dreh180' ? `rotate(180 ${cx} ${cy})` : `rotate(90 ${cx} ${cy})`;
  return f + `<g transform="${tr}">${t}</g>`;
};

async function neuesBild(bytes) {
  const meta = await sharp(bytes).metadata(), W = meta.width, H = meta.height;
  const { data } = await sharp(bytes).resize(1024, 1024, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  umfaerben(data, 1024, 1024);
  const basis = await sharp(data, { raw: { width: 1024, height: 1024, channels: 4 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${SCHRIFT.map(svgText).join('')}</svg>`) }]).raw().toBuffer();
  return sharp(basis, { raw: { width: 1024, height: 1024, channels: 4 } }).resize(W, H, { kernel: 'lanczos3' }).webp({ quality: 90 }).toBuffer();
}

for (const datei of ['rtw.glb', 'rtw_lod.glb']) {
  const doc = await io.read(Z + datei);
  for (const t of doc.getRoot().listTextures()) t.setImage(new Uint8Array(await neuesBild(Buffer.from(t.getImage()))));
  for (const m of doc.getRoot().listMaterials()) if (m.getName() === 'Paint') m.setBaseColorFactor([0.95, 0.95, 0.95, 1]);   // Lack heller als die gedämpfte Quelle (0.59)
  await io.write(Z + datei, doc);
  console.log(datei, 'neu bemalt');
}
