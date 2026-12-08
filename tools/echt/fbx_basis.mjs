// FBX (Mixamo-Skelett, ggf. mit doppelten Bone-Knoten) -> saubere GLB-Basis in Metern: ein Skelett (eindeutige Namen ohne "mixamorig"), ein Mesh (alle Teile verschmolzen),
// Eigenanimation als Clip "Eigen". Texturen kommen später. Aufruf: node fbx_basis.mjs ein.fbx aus.glb
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { mergeDocuments } from '@gltf-transform/functions';
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const buf = fs.readFileSync(process.argv[2]);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
obj.updateMatrixWorld(true);
const M = 0.01;   // cm -> m
const sauber = n => n.replace(/^mixamorig:?/, '');
// kanonische Bones: Knoten, dessen Elternknoten nicht gleich heißt
const kan = new Map();   // Name -> Bone
obj.traverse(o => { if (o.isBone && !(o.parent?.isBone && o.parent.name === o.name)) kan.set(sauber(o.name), o); });
// Inverse Bindematrizen aus den Skeletten der Meshes
const ibm = new Map();
obj.traverse(o => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { const n = sauber(b.name); if (!ibm.has(n)) ibm.set(n, o.skeleton.boneInverses[i].clone()); }); });
const doc = new Document(), buffer = doc.createBuffer(), root = doc.getRoot(), szene = doc.createScene('Szene');
const knoten = new Map();
const namen = [...kan.keys()];
for (const n of namen) { const b = kan.get(n); const k = doc.createNode(n).setTranslation(b.position.toArray().map(v => v * M)).setRotation(b.quaternion.toArray()).setScale(b.scale.toArray()); knoten.set(n, k); }
for (const n of namen) { const b = kan.get(n); const p = b.parent?.isBone ? kan.get(sauber(b.parent.name)) : null; if (p) knoten.get(sauber(p.name)).addChild(knoten.get(n)); else szene.addChild(knoten.get(n)); }
const tmp = new THREE.Matrix4();
const ibmListe = namen.map(n => { const m = (ibm.get(n) ?? kan.get(n).matrixWorld.clone().invert()).clone(); const e = m.elements; e[12] *= M; e[13] *= M; e[14] *= M; return Float32Array.from(e); });
const ibmAcc = doc.createAccessor('ibm').setType('MAT4').setArray(Float32Array.from(ibmListe.flatMap(a => [...a]))).setBuffer(buffer);
const haut = doc.createSkin('Haut').setInverseBindMatrices(ibmAcc);
namen.forEach(n => haut.addJoint(knoten.get(n)));
// Meshteile verschmelzen
const P = [], N = [], U = [], J = [], W = [], idx = [];
let basis = 0;
obj.traverse(o => { if (!o.isSkinnedMesh) return;
  const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const v = new THREE.Vector3(); o.updateMatrixWorld(true);
  const bindM = o.bindMatrix;   // Vertexpositionen liegen im Meshraum; Skin arbeitet relativ zur Bindematrix des Meshes
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.push(v.x * M, v.y * M, v.z * M);
    v.fromBufferAttribute(nor, i).transformDirection(o.matrixWorld); N.push(v.x, v.y, v.z);
    U.push(uv.getX(i), 1 - uv.getY(i));
    for (let k = 0; k < 4; k++) { J.push(namen.indexOf(sauber(o.skeleton.bones[si.getComponent(i, k)].name))); W.push(sw.getComponent(i, k)); }
  }
  const n = g.index ? g.index.count : pos.count; for (let i = 0; i < n; i++) idx.push(basis + (g.index ? g.index.getX(i) : i)); basis += pos.count;
  console.log('Teil', o.name, 'Dreiecke', n / 3, 'matrixWorld Skala', o.matrixWorld.elements[0].toFixed(3));
});
const acc = (n, t, a, T = Float32Array) => doc.createAccessor(n).setType(t).setArray(T.from(a)).setBuffer(buffer);
const prim = doc.createPrimitive().setAttribute('POSITION', acc('p', 'VEC3', P)).setAttribute('NORMAL', acc('n', 'VEC3', N)).setAttribute('TEXCOORD_0', acc('uv', 'VEC2', U))
  .setAttribute('JOINTS_0', acc('j', 'VEC4', J, Uint16Array)).setAttribute('WEIGHTS_0', acc('w', 'VEC4', W)).setIndices(acc('i', 'SCALAR', idx, Uint32Array)).setMaterial(doc.createMaterial('zombie'));
const mesh = doc.createMesh('Zombie').addPrimitive(prim);
szene.addChild(doc.createNode('Zombie').setMesh(mesh).setSkin(haut));
// Eigenanimation
for (const clip of obj.animations) {
  const a = doc.createAnimation('Eigen');
  for (const t of clip.tracks) { const [bn, prop] = [t.name.slice(0, t.name.lastIndexOf('.')), t.name.slice(t.name.lastIndexOf('.') + 1)]; const k = knoten.get(sauber(bn)); if (!k || (prop !== 'quaternion' && prop !== 'position')) continue;
    const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(acc('t', 'SCALAR', t.times)).setOutput(acc('v', prop === 'quaternion' ? 'VEC4' : 'VEC3', prop === 'position' ? Array.from(t.values, v => v * M) : t.values));
    a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(k).setTargetPath(prop === 'quaternion' ? 'rotation' : 'translation').setSampler(s)); }
}
await new NodeIO().write(process.argv[3], doc); console.log('Knochen', namen.length, namen.join(','));
