// Soldaten als Helden (0.47): Zwischen-GLB aus den Rocketbox-Militärfiguren (MIT) für figur_bauen.mjs (Typ „mixamo“).
// Biped „Bip01“ → kanonische Mixamo-Namen MIT Fingern (Waffengriff); Gesichts- und Hilfsknochen gehen in den nächsten bekannten Elternknochen. Oberschenkel hängen danach
// am Becken, Schlüsselbeine an der Brust (wie menschen_bauen.mjs). Texturen: *_flecktarn.png (tools/soldaten_flecktarn.mjs), sonst die Originale.
// Aufruf: node tools/echt/rocketbox_vorab.mjs [Military_Male_01,…|alle]   Ausgabe: ~/code/zombi3d-quellen/berufe/bau/<ordner>_vorab.glb (nur lokal)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import * as THREE from './node_modules/three/build/three.module.js';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { tgaLesen } from './tga.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen'), B = path.join(Q, 'berufe'), ZIV = path.join(Q, 'zivilisten');   // Zivilisten der Stadt als Helden (Krieg): Aufruf mit zivilisten/Male_Adult_01
const FBXLIB = path.join(Q, 'fbxlib/node_modules/three/examples/jsm/loaders/FBXLoader.js');
const FINGER = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const BIP = { Pelvis: 'Hips', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head',
  ...Object.fromEntries(['L', 'R'].flatMap(s => { const S = s === 'L' ? 'Left' : 'Right'; return [
    [`${s}_Clavicle`, S + 'Shoulder'], [`${s}_UpperArm`, S + 'Arm'], [`${s}_Forearm`, S + 'ForeArm'], [`${s}_Hand`, S + 'Hand'],
    [`${s}_Thigh`, S + 'UpLeg'], [`${s}_Calf`, S + 'Leg'], [`${s}_Foot`, S + 'Foot'], [`${s}_Toe0`, S + 'ToeBase'],
    ...FINGER.flatMap((f, i) => ['', '1', '2'].map((g, j) => [`${s}_Finger${i}${g}`, `${S}Hand${f}${j + 1}`]))]; })) };
const ELTERN = { LeftUpLeg: 'Hips', RightUpLeg: 'Hips', LeftShoulder: 'Spine2', RightShoulder: 'Spine2' };

globalThis.window ??= { URL: { createObjectURL: () => '', revokeObjectURL() {} } }; globalThis.self ??= globalThis.window;
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }) };
const { FBXLoader } = await import(pathToFileURL(FBXLIB));
const fbxLesen = datei => { const b = fs.readFileSync(datei), warn = console.warn; console.warn = () => {};
  try { return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); } finally { console.warn = warn; } };

// Rocketbox steht in A-Haltung (Arme schräg unten, Handflächen zum Körper). Fingerkrümmung und Hände im Spiel erwarten die T-Haltung (Arme waagerecht, Handflächen unten,
// links = +X): Ober- und Unterarm samt allem darunter werden gedreht, die restliche Verdrehung zur Hälfte im Unterarm, zur Hälfte im Handgelenk. welt wird geändert;
// Rückgabe = je Knochen die Matrix, mit der sich seine Netzpunkte mitbewegen.
function tHaltung(welt, nr, eltern) {
  const vorher = welt.map(w => ({ t: w.t.clone(), r: w.r.clone() })), eins = new THREE.Vector3(1, 1, 1), ort = n => welt[nr.get(n)].t;
  const unter = (i, j) => { for (; i >= 0; i = eltern[i]) if (i === j) return true; return false; };
  const dreh = (name, q) => { const j = nr.get(name), mitte = welt[j].t.clone(); welt.forEach((w, i) => { if (unter(i, j)) { w.t.sub(mitte).applyQuaternion(q).add(mitte); w.r.premultiply(q); } }); };
  for (const [S, x] of [['Left', 1], ['Right', -1]]) {
    const X = new THREE.Vector3(x, 0, 0);
    for (const [a, b] of [['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) dreh(S + a, new THREE.Quaternion().setFromUnitVectors(ort(S + b).clone().sub(ort(S + a)).normalize(), X));
    dreh(S + 'Hand', new THREE.Quaternion().setFromUnitVectors(ort(S + 'HandMiddle1').clone().sub(ort(S + 'Hand')).normalize(), X));
    const quer = ort(S + 'HandIndex1').clone().sub(ort(S + 'HandPinky1')); quer.x = 0; quer.normalize();   // Daumenseite soll nach vorn (+Z)
    const winkel = Math.atan2(quer.y, quer.z), halb = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), winkel / 2);
    dreh(S + 'ForeArm', halb); dreh(S + 'Hand', halb);
  }
  return welt.map((w, i) => new THREE.Matrix4().compose(w.t, w.r, eins).multiply(new THREE.Matrix4().compose(vorher[i].t, vorher[i].r, eins).invert()));
}

async function textur(ordner, material, tarn) {
  const dateien = fs.readdirSync(ordner), art = material.replace(/^s?[mf]\d+_/, '').replace('equpiment', 'equipment');   // Tippfehler im Rocketbox-Material (Police_Male_03)
  const f = dateien.find(d => d.endsWith(`_${art}_color_${tarn}.png`)) ?? dateien.find(d => d.endsWith(`_${art}_color.tga`));
  if (!f) throw new Error(`Textur fehlt: ${ordner} ${material}`);
  const voll = path.join(ordner, f);
  let s; if (f.endsWith('.tga')) { const t = tgaLesen(voll); s = sharp(t.data, { raw: { width: t.width, height: t.height, channels: t.channels } }); } else s = sharp(voll);
  return { bild: await s.removeAlpha().png().toBuffer(), datei: f };
}

async function bauen(eintrag, io) {
  const [name0, variante] = eintrag.split('+'), zivil = name0.startsWith('zivilisten/'), name = name0.replace('zivilisten/', ''), tarn = variante === 'gefecht' ? 'digital' : 'flecktarn';   // Military_Male_01+gefecht: Gegner in Digitaltarn
  const ordner = path.join(zivil ? ZIV : B, name), obj = fbxLesen(path.join(ordner, name + '.fbx')); obj.updateMatrixWorld(true);
  let netz = null; obj.traverse(o => { if (o.isSkinnedMesh) { if (netz) throw new Error('mehrere Netze'); netz = o; } });
  const alle = []; obj.traverse(o => { if (o.isBone) alle.push(o); });
  const kanon = b => BIP[b.name.replace(/^Bip01_?/, '')];
  const bleib = alle.filter(kanon), nr = new Map(bleib.map((b, i) => [kanon(b), i]));
  for (const n of Object.values(BIP)) if (!nr.has(n)) throw new Error('Knochen fehlt: ' + n);
  const ziel = alle.map(b => { for (let o = b; o?.isBone; o = o.parent) if (kanon(o)) return nr.get(kanon(o)); return nr.get('Hips'); });
  const welt = bleib.map(b => { const t = new THREE.Vector3(), r = new THREE.Quaternion(); b.matrixWorld.decompose(t, r, new THREE.Vector3()); return { t: t.multiplyScalar(0.01), r }; });
  const eltern = bleib.map(b => { const n = kanon(b); if (n === 'Hips') return -1; if (ELTERN[n]) return nr.get(ELTERN[n]);
    for (let o = b.parent; o?.isBone; o = o.parent) if (kanon(o)) return nr.get(kanon(o)); return nr.get('Hips'); });

  const diff = tHaltung(welt, nr, eltern);

  const doc = new Document(), buffer = doc.createBuffer(), szene = doc.createScene(name);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
  const knoten = bleib.map((b, i) => { const p = eltern[i] >= 0 ? welt[eltern[i]] : null, pi = p?.r.clone().invert();
    return doc.createNode(kanon(b)).setTranslation((p ? welt[i].t.clone().sub(p.t).applyQuaternion(pi) : welt[i].t).toArray()).setRotation((p ? pi.multiply(welt[i].r) : welt[i].r).toArray()); });
  knoten.forEach((k, i) => (eltern[i] >= 0 ? knoten[eltern[i]] : szene).addChild(k));
  const haut = doc.createSkin(name), ibm = new Float32Array(bleib.length * 16);
  knoten.forEach((k, i) => { haut.addJoint(k); new THREE.Matrix4().compose(welt[i].t, welt[i].r, new THREE.Vector3(1, 1, 1)).invert().toArray(ibm, i * 16); });
  haut.setInverseBindMatrices(acc('MAT4', ibm));

  const g = netz.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const quelle = netz.skeleton.bones.map(b => alle.indexOf(b)), a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const mats = [].concat(netz.material), mesh = doc.createMesh(name), info = [];
  for (let m = 0; m < mats.length; m++) {
    const ecken = new Map(), idx = [], pos = [], nor = [], uv = [], gj = [], gw = [];
    for (const q of g.groups) { if (q.materialIndex !== m) continue; for (let i = q.start; i < q.start + q.count; i++) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(N, i).add(a); netz.applyBoneTransform(i, a); netz.applyBoneTransform(i, b);
      a.applyMatrix4(netz.matrixWorld).multiplyScalar(0.01); b.applyMatrix4(netz.matrixWorld).multiplyScalar(0.01).sub(a).normalize();
      const je = new Map(); for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 0) { const z = ziel[quelle[SI.getComponent(i, k)]]; je.set(z, (je.get(z) ?? 0) + w); } }
      const vier = [...je].sort((x, y) => y[1] - x[1]).slice(0, 4), s = vier.reduce((x, e) => x + e[1], 0), j = [0, 0, 0, 0], w = [0, 0, 0, 0];
      vier.forEach(([jj, ww], k) => { j[k] = jj; w[k] = ww / s; });
      const p0 = a.clone(), n0 = b.clone(); a.set(0, 0, 0); b.set(0, 0, 0);   // Netz in die T-Haltung mitnehmen
      for (let k = 0; k < 4; k++) if (w[k]) { a.addScaledVector(v.copy(p0).applyMatrix4(diff[j[k]]), w[k]); b.addScaledVector(v.copy(n0).applyMatrix3(nm.setFromMatrix4(diff[j[k]])), w[k]); }
      b.normalize();
      const t = [U.getX(i), 1 - U.getY(i)], schluessel = [a.x, a.y, a.z, b.x, b.y, b.z, ...t, j[0], j[1]].map(v => Math.round(v * 2e4)).join(',');
      let e = ecken.get(schluessel); if (e === undefined) { ecken.set(schluessel, e = ecken.size); pos.push(a.x, a.y, a.z); nor.push(b.x, b.y, b.z); uv.push(...t); gj.push(...j); gw.push(...w); }
      idx.push(e); } }
    // Berufe (0.68.0): lose Waffen im Netz weglassen; die Visiere (Deckkraft-Netz) wären ohne Durchsicht schwarze Platten vor dem Gesicht
    if (/_(pistol|shotgun|machinegun)$/.test(mats[m].name) || (/_opacity$/.test(mats[m].name) && ['Construction_Male_01', 'Police_Female_01'].includes(name))) continue;
    if (!idx.length) continue;
    const t = await textur(ordner, mats[m].name, tarn);
    const mat = doc.createMaterial(mats[m].name).setBaseColorTexture(doc.createTexture(mats[m].name).setImage(t.bild).setMimeType('image/png')).setMetallicFactor(0).setRoughnessFactor(0.85);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', Uint32Array.from(idx))).setAttribute('POSITION', acc('VEC3', Float32Array.from(pos))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(nor)))
      .setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(uv))).setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(gj))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(gw))));
    info.push(`${mats[m].name} ${idx.length / 3} ← ${t.datei}`);
  }
  szene.addChild(doc.createNode('netz').setMesh(mesh).setSkin(haut));
  const aus = path.join(B, 'bau', name + (variante ? '_' + variante : '') + '_vorab.glb'); fs.mkdirSync(path.dirname(aus), { recursive: true }); await io.write(aus, doc);
  console.log(name, '\n  ' + info.join('\n  '));
}
const arg = process.argv[2], liste = !arg || arg === 'alle' ? fs.readdirSync(B).filter(n => n.startsWith('Military_')) : arg.split(',');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const n of liste) await bauen(n, io);
