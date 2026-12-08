// 0.97 Gregor: „der vordere Polizist ist kein deutscher Polizist“ – die Rocketbox-Polizistin (Police_Female_01, dunkle Einsatzkleidung) wird deutsch:
// Körpertextur leicht in Dunkelblau getönt, die drei Aufschriften „POLICE“ (Brust, beide Ärmel) werden zu „POLIZEI“. Das Werkzeug tauscht die Körpertextur
// (WebP) direkt im GLB aus (Offsets der übrigen Puffer-Abschnitte werden verschoben); läuft nur einmal (Bildname bekommt „_de“).
// Aufruf: node tools/polizei_deutsch.mjs [glb]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const hier = path.dirname(fileURLToPath(import.meta.url));
const datei = process.argv[2] ?? path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'figuren', 'rb_polizistin.glb');
const b = fs.readFileSync(datei), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString()), bl = b.readUInt32LE(20 + jl), bin0 = 20 + jl + 8;
const bild = json.images.find(i => i.name.startsWith('m157_body')); if (!bild) throw new Error('Körpertextur fehlt');
if (bild.name.endsWith('_de')) { console.log('schon deutsch'); process.exit(0); }
const ansicht = json.bufferViews[bild.bufferView], alt = b.subarray(bin0 + ansicht.byteOffset, bin0 + ansicht.byteOffset + ansicht.byteLength);

const { data, info } = await sharp(alt).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 4) {   // Schwarz → Dunkelblau (Polizeiuniform), Helligkeit bleibt als Faltenzeichnung
  data[i] = Math.min(255, data[i] * 0.85 + 1); data[i + 1] = Math.min(255, data[i + 1] * 1.0 + 3); data[i + 2] = Math.min(255, data[i + 2] * 1.25 + 8);
}
// Schilder: [x, y, Breite, Höhe, gedreht]; dunkles Feld über die alte Schrift, dann weiße Schrift
const SCHILDER = [[446, 441, 82, 32], [122, 536, 62, 26], [845, 534, 62, 26]];
const svg = SCHILDER.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0b1226"/><text x="${x + w / 2}" y="${y + h * 0.72}" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="${Math.round(h * 0.62)}" text-anchor="middle" fill="#f2f2f2" textLength="${w - 8}" lengthAdjust="spacingAndGlyphs">POLIZEI</text>`).join('');
const neu = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${svg}</svg>`) }]).webp({ quality: 88 }).toBuffer();

// GLB neu zusammensetzen: Bild austauschen, alles dahinter in Puffer 0 verschieben (4-Byte-Ausrichtung)
const bin = b.subarray(bin0, bin0 + bl), ende = ansicht.byteOffset + ansicht.byteLength, pad = (4 - neu.length % 4) % 4, delta = neu.length + pad - (Math.ceil(ansicht.byteLength / 4) * 4);
const rest = bin.subarray(Math.ceil(ende / 4) * 4);
const binNeu = Buffer.concat([bin.subarray(0, ansicht.byteOffset), neu, Buffer.alloc(pad), rest]);
for (const v of json.bufferViews) {
  if (v.buffer === 0 && v.byteOffset > ansicht.byteOffset) v.byteOffset += delta;
  const e = v.extensions?.EXT_meshopt_compression; if (e && e.buffer === 0 && e.byteOffset > ansicht.byteOffset) e.byteOffset += delta;
}
ansicht.byteLength = neu.length; json.buffers[0].byteLength = binNeu.length; bild.name += '_de';
const jb = Buffer.from(JSON.stringify(json)), jp = Buffer.concat([jb, Buffer.alloc((4 - jb.length % 4) % 4, 0x20)]);
const kopf = Buffer.alloc(12); kopf.write('glTF'); kopf.writeUInt32LE(2, 4);
const jk = Buffer.alloc(8); jk.writeUInt32LE(jp.length, 0); jk.write('JSON', 4);
const bk = Buffer.alloc(8); bk.writeUInt32LE(binNeu.length, 0); bk.write('BIN\0', 4);
// ggf. weitere Chunks (Puffer 1 ist extern/eingebettet?) – hier: alles hinter dem ersten BIN-Chunk unverändert anhängen
const hinten = b.subarray(bin0 + bl);
const aus = Buffer.concat([kopf, jk, jp, bk, binNeu, hinten]); aus.writeUInt32LE(aus.length, 8);
fs.writeFileSync(datei, aus); console.log('geschrieben', datei, alt.length, '→', neu.length, 'Byte');
