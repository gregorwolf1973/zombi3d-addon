// Probe: realistische Zombies (Sketchfab, CC BY 4.0) mit übertragenen UAL-Clips (Quaternius, CC0) als spielfertige GLB.
// Aufruf: node bauen.mjs scream|walker <ausgabeverzeichnis>      (Basis-GLB aus scream_basis.mjs bzw. fbx_basis.mjs, Texturen unter zombi3d-quellen/sketchfab)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, resample, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { skelett, umsetzen, ZUORDNUNG, fk, ruhe } from './retarget.mjs';
const Q = (process.env.HOME + '/code/zombi3d-quellen/'), SK = Q + 'sketchfab/';
const UAL = n => Q + `quaternius/Universal_Animation_Library${n === 2 ? '_2' : ''}/Universal Animation Library${n === 2 ? ' 2' : ''}[Standard]/Unreal-Godot/UAL${n}_Standard.glb`;
const ZIELE = {
  scream: { basis: SK + 'zombie-scream/scream_basis.glb', diff: SK + 'zombie-scream/x/textures/world_war_zombie_diffuse.png', norm: SK + 'zombie-scream/x/textures/world_war_zombie_normal.png', name: 'z_scream', tris: 9000, eigen: 'Eigen_Schrei' },
  walker: { basis: SK + 'zombie-walk-test/walk_basis.glb', diff: SK + 'zombie-walk-test/x/textures/zombie_Packed0_Diffuse.png', norm: SK + 'zombie-walk-test/x/textures/zombie_Packed0_Normal.png', name: 'z_walker', tris: 9000, eigen: 'Eigen_Walk', zuschneiden: true },
};
const Z = ZIELE[process.argv[2]], aus = process.argv[3]; fs.mkdirSync(aus, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(Z.basis), root = doc.getRoot(), buffer = root.listBuffers()[0];
for (const t of root.listTextures()) t.dispose();   // Originaltexturen (2048 px) raus, eigene 1024er kommen unten
let sk = skelett(doc);
// 1) Größe: Scheitel (HeadTop_End) auf 1,80 m; alles (Knochen, Mesh, IBM, Eigen-Animation) mitskalieren
const kopf = fk(sk, ruhe(sk))[sk.nach.get('HeadTop_End')].t.y, S = 1.8 / kopf;
for (const b of sk.liste) if (b.eltern >= 0 || b.name === 'Hips') b.knoten.setTranslation(b.knoten.getTranslation().map(v => v * S));
for (const b of sk.liste) if (b.eltern < 0 && b.name === 'Root') b.knoten.setTranslation(b.knoten.getTranslation().map(v => v * S));
const haut = root.listSkins()[0], ibm = haut.getInverseBindMatrices(), ia = ibm.getArray(); for (let i = 0; i < ia.length; i += 16) { ia[i + 12] *= S; ia[i + 13] *= S; ia[i + 14] *= S; } ibm.setArray(ia);
for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) { const pos = p.getAttribute('POSITION'), a = pos.getArray(); for (let i = 0; i < a.length; i++) a[i] *= S; pos.setArray(a); }
for (const a of root.listAnimations()) { a.setName(Z.eigen); for (const c of a.listChannels()) if (c.getTargetPath() === 'translation') { const o = c.getSampler().getOutput(), arr = o.getArray(); for (let i = 0; i < arr.length; i++) arr[i] *= S; o.setArray(arr); } }
console.log('Skala', S.toFixed(3), 'Kopfhöhe vorher', kopf.toFixed(3));
sk = skelett(doc);
// 2) Clips übertragen
const quelle = { 1: await io.read(UAL(1)), 2: await io.read(UAL(2)) }, qsk = { 1: skelett(quelle[1]), 2: skelett(quelle[2]) };
const CLIPS = [['Idle', 2, 'Zombie_Idle_Loop'], ['Walk', 2, 'Zombie_Walk_Fwd_Loop'], ['Run', 1, 'Jog_Fwd_Loop'], ['Run_Sprint', 1, 'Sprint_Loop'], ['Idle_Attack', 2, 'Zombie_Scratch'], ['HitReact', 1, 'Hit_Chest'], ['Death', 1, 'Death01']];
const acc = (t, a, T = Float32Array) => doc.createAccessor().setType(t).setArray(T.from(a)).setBuffer(buffer);
const tempo = {}, anteil = { Walk: 0.55, Run: 0.42, Run_Sprint: 0.42 };
for (const [name, lib, qn] of CLIPS) {
  const clip = quelle[lib].getRoot().listAnimations().find(a => a.getName() === qn); if (!clip) throw new Error('Clip fehlt ' + qn);
  const r = umsetzen(sk, qsk[lib], clip), an = doc.createAnimation(name);
  const zeit = acc('SCALAR', r.zeiten);
  for (const [nm, daten] of r.rot) { const k = root.listNodes().find(n => n.getName() === nm); const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc('VEC4', daten)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(k).setTargetPath('rotation').setSampler(s)); }
  const hk = root.listNodes().find(n => n.getName() === 'Hips'), s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc('VEC3', r.hueft)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(hk).setTargetPath('translation').setSampler(s));
  if (anteil[name]) tempo[name] = +(r.fussSpanne / (anteil[name] * r.dauer)).toFixed(3);
  console.log(name, '<-', qn, 'Dauer', r.dauer.toFixed(2), 'Fussspanne', r.fussSpanne.toFixed(2), tempo[name] ?? '');
}
// 3) Texturen (max. 1024) + Material
const mat = root.listMaterials()[0] ?? doc.createMaterial('zombie'); mat.setName('zombie').setMetallicFactor(0).setRoughnessFactor(0.9);
const prim = root.listMeshes()[0].listPrimitives()[0]; prim.setMaterial(mat);
let crop = null;
if (Z.zuschneiden) {   // genutzten UV-Bereich ausschneiden (Atlas ist zu großen Teilen leer) und UVs umrechnen
  const uv = prim.getAttribute('TEXCOORD_0'), a = uv.getArray(); let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
  for (let i = 0; i < a.length; i += 2) { u0 = Math.min(u0, a[i]); u1 = Math.max(u1, a[i]); v0 = Math.min(v0, a[i + 1]); v1 = Math.max(v1, a[i + 1]); }
  u0 = Math.max(0, Math.floor(u0 * 64) / 64); v0 = Math.max(0, Math.floor(v0 * 64) / 64); u1 = Math.min(1, Math.ceil(u1 * 64) / 64); v1 = Math.min(1, Math.ceil(v1 * 64) / 64);
  for (let i = 0; i < a.length; i += 2) { a[i] = (a[i] - u0) / (u1 - u0); a[i + 1] = (a[i + 1] - v0) / (v1 - v0); } uv.setArray(a);
  crop = { u0, u1, v0, v1 }; console.log('UV-Ausschnitt', JSON.stringify(crop));
}
async function bild(datei, q) {
  let s = sharp(datei).removeAlpha(); const m = await sharp(datei).metadata();
  if (crop) s = s.extract({ left: Math.round(crop.u0 * m.width), top: Math.round(crop.v0 * m.height), width: Math.round((crop.u1 - crop.u0) * m.width), height: Math.round((crop.v1 - crop.v0) * m.height) });
  return s.resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
}
mat.setBaseColorTexture(doc.createTexture('farbe').setImage(await bild(Z.diff, 84)).setMimeType('image/jpeg'));
mat.setNormalTexture(doc.createTexture('normal').setImage(await bild(Z.norm, 88)).setMimeType('image/jpeg'));
mat.setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null);
for (const i of [mat.getBaseColorTextureInfo(), mat.getNormalTextureInfo()]) i.setTexCoord(0);   // Sketchfab-Material verwies teils auf UV-Satz 1
// 4) Geometrie auf Zieldreiecke bringen
await doc.transform(weld());
const dr = () => prim.getIndices().getCount() / 3; console.log('Dreiecke vorher', dr());
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Z.tris / dr(), error: 0.05 })); console.log('Dreiecke nachher', dr());
root.listScenes()[0].setExtras({ zombi3d: { clipTempo: tempo, fest: true } });
await doc.transform(prune(), dedup(), resample());
// LOD
const ld = await io.readBinary(await io.writeBinary(doc));
for (const a of ld.getRoot().listAnimations()) a.dispose();
const lp = ld.getRoot().listMeshes()[0].listPrimitives()[0];
await ld.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.1 }), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
for (const t of ld.getRoot().listTextures()) t.dispose();
console.log('LOD Dreiecke', lp.getIndices().getCount() / 3);
await io.write(path.join(aus, Z.name + '_lod.glb'), ld);
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(path.join(aus, Z.name + '.glb'), doc);
for (const f of [Z.name, Z.name + '_lod']) console.log(f, (fs.statSync(path.join(aus, f + '.glb')).size / 1024).toFixed(0), 'KB');
