// 24.12.2026 Eisernes Kreuz in den fertigen Bundeswehr-Modellen erneuern, ohne sie neu zu bauen: tauscht nur das Bild (tools/tarnmuster.mjs SVG_KREUZ) und rückt es am Marder
// über das kleine Kreuz seiner eigenen Textur (2,9 m hinter dem Bug, senkrechte Seitenwand). Aufruf: node tools/kreuz_setzen.mjs [Zielordner]
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp'; import { SVG_KREUZ } from './tarnmuster.mjs';
const D = path.join(import.meta.dirname, '../zombi3d/client/modelle/fahrzeuge'), AUS = process.argv[2] ?? D;
const ARTEN = ['boxer', 'boxer_lod', 'bueffel', 'bueffel_lod', 'bwpkw', 'bwpkw_lod', 'marder', 'puma', 'puma_lod', 'pzh', 'pzh_lod', 'quad', 'quad_lod', 'skyranger'];
const bild = await sharp(Buffer.from(SVG_KREUZ)).webp({ lossless: true }).toBuffer(), voll = (b, f) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, f)]);
// links und rechts sitzt das Kreuz der Textur 5 cm versetzt: kleine Drehung um y und z (halbe Winkel)
const LAGE = { marder: { translation: [0, 1.56, -2.894], rotation: [0, 0.00675, 0.00225, 0.99997], breit: 0.32 / 0.5 } };
for (const art of ARTEN) {
  const b = fs.readFileSync(path.join(D, art + '.glb')), l = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + l)), bin = b.subarray(28 + l, 28 + l + b.readUInt32LE(20 + l));
  const mat = g.materials.find(m => /^(abzeichen|kreuz)$/.test(m.name)), tex = g.textures[mat.pbrMetallicRoughness.baseColorTexture.index], img = g.images[tex.extensions?.EXT_texture_webp?.source ?? tex.source];
  let daten = bin; const v = g.bufferViews[img.bufferView];
  if (bild.length <= v.byteLength) { daten = Buffer.from(bin); bild.copy(daten, v.byteOffset ?? 0); } else { v.byteOffset = voll(bin, 0).length; daten = Buffer.concat([voll(bin, 0), voll(bild, 0)]); }
  v.byteLength = bild.length; g.buffers[v.buffer].byteLength = daten.length;
  const L = LAGE[art]; if (L) { const n = g.nodes.find(n => n.name === 'abzeichen'); if (!n.rotation) n.scale = [n.scale[0], n.scale[1] * L.breit, n.scale[2] * L.breit]; n.translation = L.translation; n.rotation = L.rotation; }
  const j = voll(Buffer.from(JSON.stringify(g)), 0x20), kopf = Buffer.alloc(20), k2 = Buffer.alloc(8); kopf.writeUInt32LE(0x46546c67, 0); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(28 + j.length + daten.length, 8); kopf.writeUInt32LE(j.length, 12); kopf.writeUInt32LE(0x4e4f534a, 16);
  k2.writeUInt32LE(daten.length, 0); k2.writeUInt32LE(0x004e4942, 4); fs.writeFileSync(path.join(AUS, art + '.glb'), Buffer.concat([kopf, j, k2, daten])); console.log(art, b.length, '→', 28 + j.length + daten.length);
}
