// 10.12. „Body Bag01“ (AaronJC, CC BY 4.0; Quelle zombi3d-quellen/leichensack/) → zombi3d/client/modelle/leichensack.glb (512-px-WebP, Meshopt), liegt mittig auf y = 0.
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const hier = path.dirname(new URL(import.meta.url).pathname);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(path.join(hier, '../../zombi3d-quellen/leichensack/body_bag01.glb')), szene = doc.getRoot().listScenes()[0];
const b = getBounds(szene), mitte = doc.createNode('mitte').setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1] - 0.01, -(b.min[2] + b.max[2]) / 2]);
for (const n of szene.listChildren()) mitte.addChild(n);
szene.addChild(mitte);
await doc.transform(prune(), dedup(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const ziel = path.join(hier, '../zombi3d/client/modelle/leichensack.glb');
await io.write(ziel, doc);
console.log(ziel, getBounds(szene));
