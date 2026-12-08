// Ego-Arme (E5): neutrale Arme mit Handschuhen für die Ego-Ansicht aller Helden → zombi3d/client/modelle/egoarme.glb
// Quelle: „fps arms (rigged only)“ von Winterbolt Games (Netz aus MakeHuman), CC0, https://opengameart.org/content/fps-arms-rigged-only – Datei „FPS ARMS RIG 1.fbx“ unter
// ~/code/zombi3d-quellen/egoarme/fps_arms/. Schritte: FBX lesen (three FBXLoader, siehe echt/fbx_statisch.mjs), Haut und Skelett übernehmen, Hauttextur weglassen und stattdessen
// Eckpunktfarben nach Knochengewicht (Hand/Finger = Handschuh, Arm = Ärmel, dazwischen ein Bündchen), vereinfachen, meshopt. Aufruf: node tools/egoarme_bauen.mjs [ausgabe.glb]
// E14: Die MakeHuman-Arme sind für die Ego-Sicht zu schmal (Handgelenk 5,4 cm) – Arm radial um die Knochenachse verstärken (Profil DICKE), Handschuh entlang der Normalen leicht aufpolstern.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { fbxLaden } from './echt/fbx_statisch.mjs';

const QUELLE = path.join(os.homedir(), 'code/zombi3d-quellen/egoarme/fps_arms/FPS ARMS RIG 1.fbx');
const AUS = path.resolve(process.argv[2] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/egoarme.glb'));
const HANDSCHUH = [0.035, 0.036, 0.04], AERMEL = [0.1, 0.115, 0.1], BUND = [0.02, 0.02, 0.022], DREIECKE = 7000;
// Querschnitts-Faktor entlang des Arms: t = 0 Ellbogen, 1 Handgelenk (< 0 Oberarm, > 1 Handwurzel läuft auf 1 aus); POLSTER = Dicke des Handschuhs (m)
const DICKE = [[-0.4, 1.1], [0, 1.18], [0.3, 1.3], [0.6, 1.45], [0.85, 1.5], [1, 1.42], [1.22, 1]], POLSTER = 0.0022;
const { THREE, obj } = await fbxLaden(QUELLE);
let netz = null; obj.traverse(o => { if (o.isSkinnedMesh) netz = o; });
const knochen = netz.skeleton.bones, doc = new Document(), buffer = doc.createBuffer(), szene = doc.createScene('Egoarme');
// Skelett: Knoten wie in der Quelle (die Hände hängen dort nicht am Unterarm, sondern an eigenen Führungsknochen handRcontrol/handLcontrol – das passt zur IK im Client)
const knoten = new Map(); let wurzel = null;
obj.traverse(o => { if (!o.isBone) return; const k = doc.createNode(o.name).setTranslation(o.position.toArray()).setRotation(o.quaternion.toArray()).setScale(o.scale.toArray()); knoten.set(o, k); if (o.parent?.isBone) knoten.get(o.parent).addChild(k); else { wurzel = k; szene.addChild(k); } });
const ibm = new Float32Array(knochen.length * 16); knochen.forEach((b, i) => ibm.set(netz.skeleton.boneInverses[i].elements, i * 16));
const haut = doc.createSkin('Haut').setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(ibm).setBuffer(buffer)); knochen.forEach(b => haut.addJoint(knoten.get(b)));
// Netz: Eckpunkte in den Bindungsraum, Farbe nach Gewicht der Hand-/Fingerknochen
const g = netz.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new THREE.Vector3();
const istHand = knochen.map(b => /^(hand|palm|thumb|f_)/.test(b.name));
const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3), C = new Float32Array(pos.count * 3), J = new Uint16Array(pos.count * 4), W = new Float32Array(pos.count * 4);
for (let i = 0; i < pos.count; i++) {
  v.fromBufferAttribute(pos, i).applyMatrix4(netz.bindMatrix); P.set([v.x, v.y, v.z], i * 3);
  v.fromBufferAttribute(nor, i).transformDirection(netz.bindMatrix); N.set([v.x, v.y, v.z], i * 3);
  let hand = 0, summe = 0;
  for (let k = 0; k < 4; k++) { const j = si.getComponent(i, k), w = sw.getComponent(i, k); J[i * 4 + k] = j; W[i * 4 + k] = w; summe += w; if (istHand[j]) hand += w; }
  if (summe > 0) { hand /= summe; for (let k = 0; k < 4; k++) W[i * 4 + k] /= summe; }
  const f = hand > 0.5 ? HANDSCHUH : AERMEL, bund = hand > 0.2 && hand < 0.8;   // Übergang am Handgelenk = dunkles Bündchen
  C.set(bund ? BUND : f, i * 3);
}
// Verstärken (Bindungsraum): je Seite Abstand zur Linie Schulter–Ellbogen–Handgelenk mit DICKE strecken; Normalen je Ort gemittelt, damit beim Aufpolstern keine Nähte aufreißen
const bindOrt = name => { const i = knochen.findIndex(b => b.name === name); if (i < 0) throw new Error('Knochen fehlt: ' + name); return new THREE.Vector3().setFromMatrixPosition(netz.skeleton.boneInverses[i].clone().invert()); };
const arm = Object.fromEntries(['L', 'R'].map(S => [S, ['upper_arm', 'forearm', 'hand'].map(n => bindOrt(n + S))]));
const faktor = t => { if (t <= DICKE[0][0]) return DICKE[0][1]; for (let i = 1; i < DICKE.length; i++) { const [a, fa] = DICKE[i - 1], [b, fb] = DICKE[i]; if (t <= b) return fa + (fb - fa) * (t - a) / (b - a); } return DICKE.at(-1)[1]; };
const ort = i => `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`, mittel = new Map();
for (let i = 0; i < pos.count; i++) { const k = ort(i), m = mittel.get(k) ?? mittel.set(k, new THREE.Vector3()).get(k); m.x += N[i * 3]; m.y += N[i * 3 + 1]; m.z += N[i * 3 + 2]; }
const normalen = Array.from({ length: pos.count }, (_, i) => mittel.get(ort(i)).clone().normalize()), achse = new THREE.Line3(), fuss = new THREE.Vector3();
for (let i = 0; i < pos.count; i++) {
  v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  let handAnteil = 0, k = 0; for (let n = 0; n < 4; n++) { if (istHand[J[i * 4 + n]]) handAnteil += W[i * 4 + n]; if (W[i * 4 + n] > W[i * 4 + k]) k = n; }
  const [U, E, H] = arm[knochen[J[i * 4 + k]].name.replace(/_end$|control$/, '').endsWith('L') ? 'L' : 'R'], d = H.clone().sub(E);
  let t = v.clone().sub(E).dot(d) / d.lengthSq();
  if (t >= 0) fuss.copy(E).addScaledVector(d, t);
  else { achse.set(U, E).closestPointToPoint(v, false, fuss); t = Math.max(-0.4, t); }
  v.sub(fuss).multiplyScalar(faktor(t)).add(fuss).addScaledVector(normalen[i], POLSTER * handAnteil);
  P.set([v.x, v.y, v.z], i * 3);
}
const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
const mat = doc.createMaterial('Egoarme').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.85);
const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('COLOR_0', acc('VEC3', C)).setAttribute('JOINTS_0', acc('VEC4', J)).setAttribute('WEIGHTS_0', acc('VEC4', W)).setIndices(acc('SCALAR', idx));
szene.addChild(doc.createNode('Arme').setMesh(doc.createMesh('Arme').addPrimitive(prim)).setSkin(haut));
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const vorher = idx.length / 3;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, DREIECKE / vorher), error: 0.002 }), prune({ keepLeaves: true }), dedup());   // Blattknoten bleiben: forearm?_end = Handgelenk (Armlänge für die IK), Fingerspitzen
const nachher = doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
szene.setExtras({ zombi3d: { quelle: 'fps arms (rigged only), Winterbolt Games, CC0' } });
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
fs.mkdirSync(path.dirname(AUS), { recursive: true });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(AUS, doc);
console.log(`egoarme: ${knochen.length} Knochen, Dreiecke ${vorher} → ${nachher}, ${(fs.statSync(AUS).size / 1024).toFixed(0)} KB → ${AUS}`);
