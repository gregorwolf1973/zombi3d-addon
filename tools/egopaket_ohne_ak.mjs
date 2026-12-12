// 9.12. Gregor: „Die Texturen vom alten Gewehr sind noch im Spiel – die braucht es nicht mehr.“ Das Ego-Paket des Gewehrs (assets/egowaffen/ak47.glb,
// nicht im Repo) zeigt seit 0.99.6 die G95 (client/egopaket.mjs ersatz) und blendet die AK nur aus; ihre Gitter und Texturen wurden trotzdem geladen.
// Entfernt die Texturen der AK (Materialien der Gitter „SK_AK-47…“, „SM-CARGADOR…“). Die Gitter selbst bleiben (unsichtbar, wenige KB): client/egopaket.mjs
// waffeVermessen misst an ihnen, wo die G95 in den Händen sitzt. Arme, Handschuhe, Ärmel, Skelett und Clips bleiben unverändert.
// Aufruf: node tools/egopaket_ohne_ak.mjs <ein.glb> <aus.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [ein, aus] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ein), wurzel = doc.getRoot();
let weg = 0;
for (const m of wurzel.listMeshes()) {
  if (!/^(SK_AK-47|SM-CARGADOR)/.test(m.getName())) continue;
  for (const p of m.listPrimitives()) { const mt = p.getMaterial(); if (!mt) continue; mt.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setBaseColorFactor([0.2, 0.2, 0.2, 1]); weg++; }
}
await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepIndices: true }));   // nur die nun unbenutzten Texturen fallen weg
await io.write(aus, doc);
console.log(`${weg} AK-Teile ohne Textur; Texturen übrig: ${wurzel.listTextures().length}, Materialien: ${wurzel.listMaterials().map(x => x.getName()).join(', ')}`);
