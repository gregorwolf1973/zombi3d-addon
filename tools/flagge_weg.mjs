// 10.12. Gregor: die eingebrannte Flagge am Ärmel der BW-Figuren entfernen (neu und kleiner als Aufnäher im Spiel, client/patches.mjs) – mit Tarnmuster
// von direkt darunter überdeckt; dazu die Flagge der Weste B8. Einmalig: node tools/flagge_weg.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';

const M = new URL('../zombi3d/client/modelle/', import.meta.url).pathname;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

async function uebermalen(buf, name) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }), w = info.width, h = info.height;
  let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0;
  for (let y = h * 0.4 | 0; y < h * 0.65; y++) for (let x = 0; x < w * 0.35; x++) {
    const p = (y * w + x) * 3, r = data[p], g = data[p + 1], b = data[p + 2];
    if ((r > 130 && g < 60 && b < 60) || (r > 170 && g > 120 && b < 70)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++; }
  }
  if (n < 100 || x1 - x0 > w * 0.1 || y1 - y0 > h * 0.1) { console.log(name, 'keine Flagge', n); return null; }
  const s = w / 1024; x0 -= Math.round(8 * s); x1 += Math.round(8 * s); y0 -= Math.round(23 * s); y1 += Math.round(8 * s);   // Rand und das schwarze Feld oben
  const aus = Buffer.from(data), dy = y1 - y0 + Math.round(6 * s), saum = 6 * s;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const a = Math.min(1, Math.min(x - x0, x1 - x, y - y0, y1 - y) / saum), p = (y * w + x) * 3, q = ((y - dy) * w + x) * 3;
    for (let c = 0; c < 3; c++) aus[p + c] = Math.round(data[p + c] * (1 - a) + data[q + c] * a);
  }
  console.log(name, 'Flagge übermalt', x0, y0, x1, y1);
  return sharp(aus, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 88 }).toBuffer();
}

for (const n of ['bw_m5', 'bw_m6', 'bw_f1', 'bw_f2']) {
  const datei = M + `figuren/${n}.glb`, doc = await io.read(datei);
  const t = doc.getRoot().listMaterials().find(m => /_body$/.test(m.getName()))?.getBaseColorTexture();
  const neu = t && await uebermalen(Buffer.from(t.getImage()), n); if (!neu) continue;
  t.setImage(new Uint8Array(neu)).setMimeType('image/webp'); await io.write(datei, doc);
}
for (const f of fs.readdirSync(M + 'bwgesichter').filter(f => /^bw_.*_koerper\.webp$/.test(f))) {
  const neu = await uebermalen(fs.readFileSync(M + 'bwgesichter/' + f), f); if (neu) fs.writeFileSync(M + 'bwgesichter/' + f, neu);
}
{
  const datei = M + 'ausruestung/b8_weste.glb', doc = await io.read(datei);
  for (const k of doc.getRoot().listNodes()) if (k.getName() === 'flagge') { k.getMesh()?.dispose(); k.dispose(); console.log('Westenflagge entfernt'); }
  for (const m of doc.getRoot().listMaterials()) if (/_flagge$/.test(m.getName())) { for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) if (p.getMaterial() === m) p.dispose(); }
  await doc.transform(prune()); await io.write(datei, doc);
}
