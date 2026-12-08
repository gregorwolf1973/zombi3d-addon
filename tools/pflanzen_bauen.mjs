// Pflanzenmodelle für Zombi3D (0.11.1) aus dem Quaternius Stylized Nature MegaKit (CC0) → zombi3d/client/modelle/pflanzen/<name>.glb
// Bäume auf ~1500 Dreiecke vereinfacht, Normal-Maps weg, Texturen ≤ 512 px WebP, meshopt. Aufruf: node tools/pflanzen_bauen.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, flatten, join, weld, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen/quaternius/Stylized_Nature_MegaKit/glTF');
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/pflanzen');
// Name → Ziel-Dreiecke (0 = unverändert)
export const PFLANZEN = { CommonTree_1: 1500, CommonTree_2: 1500, CommonTree_3: 1500, CommonTree_4: 1500, CommonTree_5: 1500, Pine_1: 1200, Pine_2: 1200, Pine_3: 1200,
  Bush_Common: 500, Bush_Common_Flowers: 600, Plant_1_Big: 0, Plant_7: 0, Fern_1: 0, Grass_Common_Short: 0, Grass_Wispy_Short: 0, Flower_3_Group: 0, Flower_4_Group: 0, Rock_Medium_1: 300 };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
fs.mkdirSync(AUS, { recursive: true });
const dreiecke = doc => { let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) t += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; return Math.round(t); };
for (const [name, ziel] of Object.entries(PFLANZEN)) {
  const doc = await io.read(path.join(Q, name + '.gltf'));
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); m.setMetallicFactor(0); }
  // Bush_Common trägt im Kit die rote Herbsttextur der TwistedTrees – grüne Blätter der normalen Bäume nehmen (passt zu den Bäumen)
  if (name === 'Bush_Common') for (const tx of doc.getRoot().listTextures()) if (/TwistedTree/.test(tx.getURI())) { tx.setImage(fs.readFileSync(path.join(Q, 'Leaves_NormalTree_C.png'))); tx.setURI('Leaves_NormalTree_C.png'); }
  await doc.transform(prune(), dedup(), flatten(), join(), weld());
  const vorher = dreiecke(doc);
  if (ziel && vorher > ziel) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: ziel / vorher, error: 0.25, lockBorder: false }));
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const z = path.join(AUS, name + '.glb'); await io.write(z, doc);
  console.log(`${name}: ${vorher} → ${dreiecke(await io.read(z))} Dreiecke, ${(fs.statSync(z).size / 1024).toFixed(0)} KB`);
}
