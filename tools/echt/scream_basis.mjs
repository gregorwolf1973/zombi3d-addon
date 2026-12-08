// Sketchfab-GLB "Zombie Scream" (Mixamo-Skelett mit _NN-Suffixen, cm) -> Basis in Metern mit kanonischen Knochennamen, ohne Tangenten/Zusatz-UVs.
// Aufruf: node scream_basis.mjs ein.glb aus.glb [mitAnim]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const M = 0.01, io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]), root = doc.getRoot(), skin = root.listSkins()[0];
for (const a of root.listAnimations()) { if (process.argv[4] === 'mitAnim') a.setName('Eigen'); else a.dispose(); }
const joints = skin.listJoints(), wurzel = joints.find(j => j.getName() === '_rootJoint');
for (const j of joints) { j.setName(j.getName() === '_rootJoint' ? 'Root' : j.getName().replace(/_\d+$/, '')); if (j !== wurzel) j.setTranslation(j.getTranslation().map(v => v * M)); }
const ibm = skin.getInverseBindMatrices(), arr = ibm.getArray();   // Translationsspalte der inversen Bindematrizen skalieren
for (let i = 0; i < arr.length; i += 16) { arr[i + 12] *= M; arr[i + 13] *= M; arr[i + 14] *= M; } ibm.setArray(arr);
// Sketchfab-Wurzel (-90° X) und FBX-Knoten (+90° X) heben sich auf -> Skelett und Mesh direkt in die Szene
const szene = root.listScenes()[0], meshKnoten = root.listNodes().filter(n => n.getMesh());
wurzel.getParentNode()?.removeChild(wurzel); szene.addChild(wurzel);
for (const n of meshKnoten) { n.getParentNode()?.removeChild(n); n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); szene.addChild(n); }
for (const k of szene.listChildren()) if (k !== wurzel && !meshKnoten.includes(k)) szene.removeChild(k);
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const pos = p.getAttribute('POSITION'), a = pos.getArray(); for (let i = 0; i < a.length; i++) a[i] *= M; pos.setArray(a);
  for (const s of p.listSemantics()) if (/^TEXCOORD_([1-9])/.test(s) || s === 'TANGENT') p.setAttribute(s, null);
}
await doc.transform(prune());
await io.write(process.argv[3], doc);
