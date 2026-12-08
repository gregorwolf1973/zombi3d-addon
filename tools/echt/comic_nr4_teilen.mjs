// Zerlegt „Super Low-poly Stylized Zombies“ (Jungle Jim, CC BY 4.0): 13 Figuren in EINER Haut mit 287 Knochen → je Figur eine GLB mit nur ihren Knochen (ohne Clips).
// Aufruf: node comic_nr4_teilen.mjs <ausgabeverzeichnis>   Ausgabe: nr4_<Materialname>.glb (Materialname steht schon in der Quelle, z. B. Cartoon_zombie3_Bake)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
const QUELLE = (process.env.HOME + '/code/zombi3d-quellen/comiczombies/nr4/super_low-poly_stylized_zombies_animated.glb');
const aus = path.resolve(process.argv[2] ?? 'nr4_teile'); fs.mkdirSync(aus, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const anzahl = (await io.read(QUELLE)).getRoot().listNodes().filter(n => n.getMesh()).length;
for (let k = 0; k < anzahl; k++) {
  const doc = await io.read(QUELLE), root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  const knoten = root.listNodes().filter(n => n.getMesh()), mein = knoten[k];
  for (const n of knoten) if (n !== mein) { n.getMesh().dispose(); n.dispose(); }
  const haut = root.listSkins()[0], J = haut.listJoints(), ibm = haut.getInverseBindMatrices().getArray();
  const benutzt = new Set(); const prims = mein.getMesh().listPrimitives();
  for (const p of prims) { const Jt = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), a = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let i = 0; i < Jt.getCount(); i++) { Jt.getElement(i, a); W.getElement(i, w); for (let q = 0; q < 4; q++) if (w[q] > 0) benutzt.add(a[q]); } }
  // Gelenke ohne Gewicht, die zum Standard-Satz gehören (z. B. fehlt bei Cartoon_zombie_new10 der Kopf ohne Gewichte): alle Nachfahren des eigenen RL_BoneRoot dazunehmen
  let wurzel = J[[...benutzt][0]]; while (wurzel && !/^RL_BoneRoot/.test(wurzel.getName())) wurzel = wurzel.getParentNode();
  const STANDARD = /^CC_Base_(Hip|Waist|Spine01|Spine02|NeckTwist01|Head|[LR]_(Clavicle|Upperarm|Forearm|Hand|Thigh|Calf|Foot))_\d+$/;
  const unter = n => { if (STANDARD.test(n.getName()) && J.includes(n)) benutzt.add(J.indexOf(n)); n.listChildren().forEach(unter); }; if (wurzel) unter(wurzel);
  const alt = [...benutzt].sort((a, b) => a - b), neu = new Map(alt.map((o, i) => [o, i]));
  for (const p of prims) { const Jt = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), a = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let i = 0; i < Jt.getCount(); i++) { Jt.getElement(i, a); W.getElement(i, w); Jt.setElement(i, a.map((x, q) => (w[q] > 0 ? neu.get(x) : 0))); } }
  const haut2 = doc.createSkin(), ia = new Float32Array(alt.length * 16); alt.forEach((o, i) => ia.set(ibm.slice(o * 16, o * 16 + 16), i * 16));
  haut2.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ia).setBuffer(root.listBuffers()[0]));
  for (const o of alt) haut2.addJoint(J[o]);
  mein.setSkin(haut2); haut.dispose();
  await doc.transform(prune());
  const mat = prims[0].getMaterial().getName().replace(/[^A-Za-z0-9_]/g, '');
  await io.write(path.join(aus, `nr4_${String(k).padStart(2, '0')}_${mat}.glb`), doc);
  console.log(k, mat, alt.length, 'Knochen');
}
