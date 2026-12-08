// Ausgebrannte Wracks (E11): „Burned-out Cars“ von Renafox (CC BY 4.0, siehe zombi3d/CREDITS.md) → zombi3d/client/modelle/fahrzeuge/wrack_1.glb, wrack_2.glb
// Die Quelle enthält zwei Autos (zwei Netze, Länge auf z) → je ein Wrack. Nur die Grundfarbe bleibt (512 px WebP; ohne Umgebungsbild wäre Metall schwarz), meshopt.
// Lage und Maßstab macht der Client (Länge des getroffenen Autos). Maße danach in gemeinsam/fahrzeuge.mjs WRACKS. Aufruf: node tools/wracks_bauen.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, flatten, join, weld, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const QUELLE = path.join(os.homedir(), 'code/zombi3d-quellen/sketchfab/k2_A2/burned-out_cars.glb');
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
for (const nr of [0, 1]) {
  const doc = await io.read(QUELLE), netze = doc.getRoot().listNodes().filter(n => n.getMesh());
  if (netze.length !== 2) throw new Error('erwartet zwei Netze, gefunden ' + netze.length);
  netze[1 - nr].getMesh().dispose();
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); m.setMetallicRoughnessTexture(null); m.setMetallicFactor(0.1); m.setRoughnessFactor(0.95); }
  await doc.transform(prune(), dedup(), flatten(), join(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, `wrack_${nr + 1}.glb`); await io.write(ziel, doc);
  const b = getBounds((await io.read(ziel)).getRoot().listScenes()[0]), l = b.max[2] - b.min[2];
  console.log(`wrack_${nr + 1}: Breite/Länge ${((b.max[0] - b.min[0]) / l).toFixed(3)}, Höhe/Länge ${((b.max[1] - b.min[1]) / l).toFixed(3)}, ${(fs.statSync(ziel).size / 1024).toFixed(0)} KB`);
}
