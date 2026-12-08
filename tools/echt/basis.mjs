// Allgemeine Basis für Sketchfab-Figuren (Mixamo/Biped/sonstige Skelette): backt Weltlage, Einheiten und Blickrichtung ein.
// Ergebnis: eine Haut, Gelenke mit kanonischen Mixamo-Namen (ohne Präfix/Suffix), Meter, Y oben, Blick +Z, Füße bei y = 0, Hüfte bei x = z = 0,
// Scheitelhöhe = hoehe. Das Netz wird in der Bindepose (Ruhehaltung) vorgehäutet, IBM aus den neuen Weltlagen. Eigene Clips der Quelle (falls gewünscht)
// bleiben mit umgerechneten Positionskanälen erhalten.
// Aufruf: node basis.mjs <typ> <ein.glb> <aus.glb> [hoehe] [mitAnim]   (typ: mixamo | biped | hueso | base)
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';

// Skelett-Zuordnungstabellen: Quellname (ohne _NN-Suffix) -> kanonischer Mixamo-Name. Mixamo-artige Namen brauchen nur das Präfix zu verlieren.
export const TABELLEN = {
  mixamo: null,
  biped: {   // 3ds-Max-Biped (Bip01 …): Z14 Bauer
    'Bip01 Pelvis': 'Hips', 'Bip01 Spine': 'Spine', 'Bip01 Spine1': 'Spine1', 'Bip01 Spine2': 'Spine2', 'Bip01 Neck': 'Neck', 'Bip01 Head': 'Head', 'Bip01 HeadNub': 'HeadTop_End',
    'Bip01 L Clavicle': 'LeftShoulder', 'Bip01 L UpperArm': 'LeftArm', 'Bip01 L Forearm': 'LeftForeArm', 'Bip01 L Hand': 'LeftHand', 'Bip01 L Finger2': 'LeftHandMiddle1',
    'Bip01 R Clavicle': 'RightShoulder', 'Bip01 R UpperArm': 'RightArm', 'Bip01 R Forearm': 'RightForeArm', 'Bip01 R Hand': 'RightHand', 'Bip01 R Finger2': 'RightHandMiddle1',
    'Bip01 L Thigh': 'LeftUpLeg', 'Bip01 L Calf': 'LeftLeg', 'Bip01 L Foot': 'LeftFoot', 'Bip01 L Toe0': 'LeftToeBase',
    'Bip01 R Thigh': 'RightUpLeg', 'Bip01 R Calf': 'RightLeg', 'Bip01 R Foot': 'RightFoot', 'Bip01 R Toe0': 'RightToeBase',
  },
  hueso: {   // spanische Namen (H3 Survivor, 26 Knochen, ohne Finger/Zehen)
    'HuesoPelvis': 'Hips', 'HuesoEspalda1': 'Spine', 'HuesoEspalda2': 'Spine1', 'HuesoPecho': 'Spine2', 'HuesoCuello': 'Neck', 'HuesoCabeza': 'Head',
    'HuesoClavicula_L': 'LeftShoulder', 'HuesoBrazo_L': 'LeftArm', 'HuesoAntebrazo_L': 'LeftForeArm', 'HuesoMano_L': 'LeftHand',
    'HuesoClavicula_R': 'RightShoulder', 'HuesoBrazo_R': 'RightArm', 'HuesoAntebrazo_R': 'RightForeArm', 'HuesoMano_R': 'RightHand',
    'HuesoFemur_L': 'LeftUpLeg', 'HuesoPierna_L': 'LeftLeg', 'HuesoPie_L': 'LeftFoot', 'HuesoFemur_R': 'RightUpLeg', 'HuesoPierna_R': 'RightLeg', 'HuesoPie_R': 'RightFoot',
  },
  base: {   // „Base Human“-Rig (Z1)
    'Base HumanPelvis': 'Hips', 'Base HumanSpine1': 'Spine', 'Base HumanSpine2': 'Spine1', 'Base HumanRibcage': 'Spine2', 'Base HumanNeck': 'Neck', 'Base HumanHead': 'Head',
    'Base HumanLArmCollarbone': 'LeftShoulder', 'Base HumanLArmUpperarm': 'LeftArm', 'Base HumanLArmForearm': 'LeftForeArm', 'Base HumanLArmPalm': 'LeftHand',
    'Base HumanRArmCollarbone': 'RightShoulder', 'Base HumanRArmUpperarm': 'RightArm', 'Base HumanRArmForearm': 'RightForeArm', 'Base HumanRArmPalm': 'RightHand',
    'Base HumanLThigh': 'LeftUpLeg', 'Base HumanLCalf': 'LeftLeg', 'Base HumanLFoot': 'LeftFoot', 'Base HumanRThigh': 'RightUpLeg', 'Base HumanRCalf': 'RightLeg', 'Base HumanRFoot': 'RightFoot',
  },
};
// Comic-Zombies (0.10.0): ccbase = Reallusion „CC_Base“ (Nr. 4, ohne Finger und Hals, Waist→Spine), quat = Quaternius „Zombie“ (Nr. 1, ohne Hand-Knochen: Finger hängen am Unterarm),
// maya = Maya-Rig von Nr. 6 (nur die Ergebnis-Kette „RK“ ist gehäutet; COG = Hüfte, Schlüsselbein fehlt).
TABELLEN.ccbase = {
  CC_Base_Hip: 'Hips', CC_Base_Waist: 'Spine', CC_Base_Spine01: 'Spine1', CC_Base_Spine02: 'Spine2', CC_Base_NeckTwist01: 'Neck', CC_Base_Head: 'Head',
  CC_Base_L_Clavicle: 'LeftShoulder', CC_Base_L_Upperarm: 'LeftArm', CC_Base_L_Forearm: 'LeftForeArm', CC_Base_L_Hand: 'LeftHand',
  CC_Base_R_Clavicle: 'RightShoulder', CC_Base_R_Upperarm: 'RightArm', CC_Base_R_Forearm: 'RightForeArm', CC_Base_R_Hand: 'RightHand',
  CC_Base_L_Thigh: 'LeftUpLeg', CC_Base_L_Calf: 'LeftLeg', CC_Base_L_Foot: 'LeftFoot', CC_Base_R_Thigh: 'RightUpLeg', CC_Base_R_Calf: 'RightLeg', CC_Base_R_Foot: 'RightFoot',
};
// Reallusion-Helden (Rick, Bruno): wie ccbase, dazu Finger (CC_Base_<L|R>_Thumb1…3, Index, Mid, Ring, Pinky) und Zehen; die Tabelle der Comic-Zombies bleibt unverändert.
// Verdreh- und Hilfsknochen (…Twist01/02, …ShareBone) hat cc_vorab.mjs schon vorher in die Hauptknochen eingerechnet. Tabelle von DeepSeek geschrieben, geprüft.
TABELLEN.ccbaseHeld = { ...TABELLEN.ccbase, ...Object.fromEntries(['L', 'R'].flatMap(s => { const S = s === 'L' ? 'Left' : 'Right'; return [
  ...[['Thumb', 'Thumb'], ['Index', 'Index'], ['Mid', 'Middle'], ['Ring', 'Ring'], ['Pinky', 'Pinky']].flatMap(([q, m]) => [1, 2, 3].map(g => [`CC_Base_${s}_${q}${g}`, `${S}Hand${m}${g}`])),
  [`CC_Base_${s}_ToeBase`, `${S}ToeBase`]]; })) };
TABELLEN.quat = {
  Hips: 'Hips', Abdomen: 'Spine', Torso: 'Spine2', Neck: 'Neck', Head: 'Head',
  'Shoulder.L': 'LeftShoulder', 'UpperArm.L': 'LeftArm', 'LowerArm.L': 'LeftForeArm', 'Shoulder.R': 'RightShoulder', 'UpperArm.R': 'RightArm', 'LowerArm.R': 'RightForeArm',
  'UpperLeg.L': 'LeftUpLeg', 'LowerLeg.L': 'LeftLeg', 'Foot.L': 'LeftFoot', 'UpperLeg.R': 'RightUpLeg', 'LowerLeg.R': 'RightLeg', 'Foot.R': 'RightFoot',
};
TABELLEN.maya = {
  COG: 'Hips', Spine_01: 'Spine', Spine_02: 'Spine1', Spine_03: 'Spine2', Neck_01: 'Neck', Neck_02: 'Head',
  L_Shoulder_RK_Jnt: 'LeftArm', L_Elbow_RK_Jnt: 'LeftForeArm', L_Hand: 'LeftHand', L_knuckle_01: 'LeftHandMiddle1',
  R_Shoulder_RK_Jnt: 'RightArm', R_Elbow_RK_Jnt: 'RightForeArm', R_Hand: 'RightHand', R_knuckle_01: 'RightHandMiddle1',
  L_Thigh_RK_Jnt: 'LeftUpLeg', L_Knee_RK_Jnt: 'LeftLeg', L_Ankle: 'LeftFoot', L_Ball: 'LeftToeBase',
  R_Thigh_RK_Jnt: 'RightUpLeg', R_Knee_RK_Jnt: 'RightLeg', R_Ankle: 'RightFoot', R_Ball: 'RightToeBase',
};
// Heldinnen (0.11.0): vroid = VRoid/VRM „J_Bip_*“ (Susi; Haar-, Brust- und Augenknochen J_Sec_*/J_Adj_* bleiben unter ihrem Namen), bip001 = 3ds-Max-Biped „Bip001 …“ (Nr. 20: nur zwei Wirbel Spine/Spine1,
// Finger mit 2 Gliedern: Finger0 = Daumen, 1 = Zeige-, 2 = Mittel-, 3 = Ring-, 4 = kleiner Finger; das Zwischenglied heißt …1, das Endglied …11 usw.).
TABELLEN.vroid = {
  J_Bip_C_Hips: 'Hips', J_Bip_C_Spine: 'Spine', J_Bip_C_Chest: 'Spine1', J_Bip_C_UpperChest: 'Spine2', J_Bip_C_Neck: 'Neck', J_Bip_C_Head: 'Head',
  ...Object.fromEntries(['L', 'R'].flatMap(s => { const S = s === 'L' ? 'Left' : 'Right'; return [
    [`J_Bip_${s}_Shoulder`, S + 'Shoulder'], [`J_Bip_${s}_UpperArm`, S + 'Arm'], [`J_Bip_${s}_LowerArm`, S + 'ForeArm'], [`J_Bip_${s}_Hand`, S + 'Hand'],
    [`J_Bip_${s}_UpperLeg`, S + 'UpLeg'], [`J_Bip_${s}_LowerLeg`, S + 'Leg'], [`J_Bip_${s}_Foot`, S + 'Foot'], [`J_Bip_${s}_ToeBase`, S + 'ToeBase'],
    ...[['Thumb', 'Thumb'], ['Index', 'Index'], ['Middle', 'Middle'], ['Ring', 'Ring'], ['Little', 'Pinky']].flatMap(([q, m]) => [1, 2, 3].map(g => [`J_Bip_${s}_${q}${g}`, `${S}Hand${m}${g}`])),
  ]; })),
};
TABELLEN.bip001 = {
  'Bip001 Pelvis': 'Hips', 'Bip001 Spine': 'Spine', 'Bip001 Spine1': 'Spine2', 'Bip001 Neck': 'Neck', 'Bip001 Head': 'Head',   // nur zwei Wirbel: der obere heißt Spine2 (Spine1 fehlt, haltung.mjs lässt fehlende Wirbel aus)
  ...Object.fromEntries(['L', 'R'].flatMap(s => { const S = s === 'L' ? 'Left' : 'Right'; return [
    [`Bip001 ${s} Clavicle`, S + 'Shoulder'], [`Bip001 ${s} UpperArm`, S + 'Arm'], [`Bip001 ${s} Forearm`, S + 'ForeArm'], [`Bip001 ${s} Hand`, S + 'Hand'],
    [`Bip001 ${s} Thigh`, S + 'UpLeg'], [`Bip001 ${s} Calf`, S + 'Leg'], [`Bip001 ${s} Foot`, S + 'Foot'], [`Bip001 ${s} Toe0`, S + 'ToeBase'],
    ...[[0, 'Thumb'], [1, 'Index'], [2, 'Middle'], [3, 'Ring'], [4, 'Pinky']].flatMap(([i, m]) => [[`Bip001 ${s} Finger${i}`, `${S}Hand${m}1`], [`Bip001 ${s} Finger${i}1`, `${S}Hand${m}2`]]),
  ]; })),
};
export const kanon = (typ, name) => {
  let n = typ === 'vroid' || typ === 'bip001' ? name : name.replace(/_\d+$/, '');   // VRoid/Biped: Zahlen am Ende gehören zum Namen (Hair1_01)
  if (/rootJoint$/.test(n)) return 'Root';
  const t = TABELLEN[typ];
  if (t) return t[n] ?? n;
  return n.replace(/^.*:/, '').replace(/^girlBone_/, '');
};

const V = (a, i = 0) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
export async function basisBauen(doc, typ, hoehe, optionen = {}) {
  const root = doc.getRoot(), skin = root.listSkins()[0];
  if (!skin) throw new Error('keine Haut');
  const gelenke = skin.listJoints(), jset = new Set(gelenke);
  const weltM = gelenke.map(j => new THREE.Matrix4().fromArray(j.getWorldMatrix()));
  const ibmA = skin.getInverseBindMatrices().getArray();
  const T0 = weltM.map(m => { const t = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(t, r, s); return { t, r, s }; });
  const namen = gelenke.map(j => kanon(typ, j.getName())), nach = new Map(namen.map((n, i) => [n, i]));
  if (nach.size !== namen.length) { const d = namen.filter((n, i) => namen.indexOf(n) !== i); throw new Error('doppelte Namen: ' + d.join(',')); }
  const gi = n => nach.get(n);
  // 1) Netz in der Bindepose vorhäuten (Welt der Quelle)
  const prims = root.listNodes().filter(n => n.getMesh() && n.getSkin()).flatMap(n => n.getMesh().listPrimitives());
  const stat = root.listNodes().filter(n => n.getMesh() && !n.getSkin());
  const skm = gelenke.map((_, i) => new THREE.Matrix4().multiplyMatrices(weltM[i], new THREE.Matrix4().fromArray(ibmA, i * 16)));
  const nrmM = skm.map(m => new THREE.Matrix3().getNormalMatrix(m));
  const pw = [];   // je Primitive: Weltpositionen/-normalen
  const tmp = new THREE.Vector3(), acc = new THREE.Vector3(), nacc = new THREE.Vector3(), nt = new THREE.Vector3();
  for (const p of prims) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), J1 = p.getAttribute('JOINTS_1'), W1 = p.getAttribute('WEIGHTS_1');
    const n = pos.getCount(), P = new Float32Array(n * 3), N = nor ? new Float32Array(n * 3) : null, a = [0, 0, 0], jv = [0, 0, 0, 0], wv = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      pos.getElement(i, a); acc.set(0, 0, 0); nacc.set(0, 0, 0);
      const sets = [[J, W]].concat(J1 ? [[J1, W1]] : []);
      for (const [JJ, WW] of sets) { JJ.getElement(i, jv); WW.getElement(i, wv);
        for (let k = 0; k < 4; k++) if (wv[k] > 0) { tmp.set(a[0], a[1], a[2]).applyMatrix4(skm[jv[k]]); acc.addScaledVector(tmp, wv[k]);
          if (N) { nor.getElement(i, a.slice(0, 3)); } } }
      P.set([acc.x, acc.y, acc.z], i * 3);
      if (N) { const nn = [0, 0, 0]; nor.getElement(i, nn); nacc.set(0, 0, 0);
        for (const [JJ, WW] of sets) { JJ.getElement(i, jv); WW.getElement(i, wv); for (let k = 0; k < 4; k++) if (wv[k] > 0) { nt.set(nn[0], nn[1], nn[2]).applyMatrix3(nrmM[jv[k]]); nacc.addScaledVector(nt, wv[k]); } }
        nacc.normalize(); N.set([nacc.x, nacc.y, nacc.z], i * 3); }
    }
    pw.push({ p, P, N });
  }
  // 2) Achsen: oben = Hüfte → Kopf, links = rechte → linke Hüfte; vorwärts = links × oben (Mixamo: Blick +Z, links = +X)
  const wp = n => T0[gi(n)]?.t;
  const hips = wp('Hips'), kopf = wp('Head') ?? wp('Neck'), lu = wp('LeftUpLeg') ?? wp('LeftArm'), ru = wp('RightUpLeg') ?? wp('RightArm');
  const oben = kopf.clone().sub(hips).normalize(), links0 = lu.clone().sub(ru), links = links0.clone().addScaledVector(oben, -links0.dot(oben)).normalize(), vor = new THREE.Vector3().crossVectors(links, oben).normalize();
  // achsen: 'welt' = Quelle ist schon Y oben / Blick +Z (Nr. 1 Quaternius): die Ausrichtung aus Hüfte → Kopf würde die gebeugte Bindepose geradebiegen und alle Clips mitkippen
  const Rm = optionen.achsen === 'welt' ? new THREE.Matrix4() : new THREE.Matrix4().makeBasis(links, oben, vor).transpose();   // Quelle → Spiel
  const Rq = new THREE.Quaternion().setFromRotationMatrix(Rm);
  let ymin = 1e9, ymax = -1e9;
  for (const { P } of pw) for (let i = 0; i < P.length; i += 3) { const y = tmp.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(Rm).y; ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
  const Sc = hoehe / (ymax - ymin), hr = hips.clone().applyMatrix4(Rm);
  const vorn = v => v.clone().applyMatrix4(Rm).multiplyScalar(Sc).add(new THREE.Vector3(-hr.x * Sc, -ymin * Sc, -hr.z * Sc));
  // 3) Netz und Normalen schreiben
  for (const { p, P, N } of pw) {
    for (let i = 0; i < P.length; i += 3) { const v = vorn(tmp.set(P[i], P[i + 1], P[i + 2])); P.set([v.x, v.y, v.z], i); if (N) { const q = tmp.set(N[i], N[i + 1], N[i + 2]).applyMatrix4(Rm).normalize(); N.set([q.x, q.y, q.z], i); } }
    p.getAttribute('POSITION').setArray(P); if (N) p.getAttribute('NORMAL').setArray(N);
    for (const s of p.listSemantics()) if (/^TEXCOORD_([1-9])/.test(s) || s === 'TANGENT' || (/^COLOR/.test(s) && !optionen.farbe)) p.setAttribute(s, null);
  }
  // 4) Gelenke: neue Weltlagen (ohne Skalierung), Elternbeziehung nur zwischen Gelenken
  const neu = T0.map(g => ({ t: vorn(g.t), r: Rq.clone().multiply(g.r) }));
  const elt = gelenke.map(j => { let p = j.getParentNode(); while (p && !jset.has(p)) p = p.getParentNode(); return p ? gelenke.indexOf(p) : -1; });
  const szene = root.listScenes()[0], tf = new Map();
  gelenke.forEach((j, i) => {
    const e = elt[i]; let lt, lr;
    if (e < 0) { lt = neu[i].t.clone(); lr = neu[i].r.clone(); }
    else { const ri = neu[e].r.clone().invert(); lt = neu[i].t.clone().sub(neu[e].t).applyQuaternion(ri); lr = ri.multiply(neu[i].r); }
    tf.set(j, { lt, lr, faktor: e < 0 ? 1 : Sc * T0[e].s.x });   // Faktor für Positionskanäle fremder Clips
    j.setName(namen[i]);
  });
  const mnodes = root.listNodes().filter(n => n.getMesh());
  for (const j of gelenke) j.getParentNode()?.removeChild(j);
  for (const n of szene.listChildren()) szene.removeChild(n);
  gelenke.forEach((j, i) => { const f = tf.get(j); j.setTranslation(f.lt.toArray()).setRotation(f.lr.toArray()).setScale([1, 1, 1]); (elt[i] < 0 ? szene : gelenke[elt[i]]).addChild(j); });
  for (const n of mnodes) { n.getParentNode()?.removeChild(n); n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); if (n.getSkin()) szene.addChild(n); }
  // statische Netze (ohne Haut): fest an die Szene (selten; hier nur gemeldet)
  if (stat.length) console.warn('Achtung: Netze ohne Haut', stat.map(n => n.getName()).join(','));
  // 5) IBM aus den neuen Weltlagen
  const ibm = skin.getInverseBindMatrices(), ia = ibm.getArray();
  neu.forEach((g, i) => { new THREE.Matrix4().compose(g.t, g.r, new THREE.Vector3(1, 1, 1)).invert().toArray(ia, i * 16); }); ibm.setArray(ia);
  skin.setSkeleton(null);
  // 6) eigene Clips: Positionskanäle umrechnen, Wurzelkanäle verwerfen
  for (const a of root.listAnimations()) {
    if (!optionen.mitAnim) { a.dispose(); continue; }
    for (const c of a.listChannels()) {
      const k = c.getTargetNode(), f = tf.get(k), pfad = c.getTargetPath();
      if (!f || elt[gelenke.indexOf(k)] < 0 || pfad === 'scale') { a.removeChannel(c); c.dispose(); continue; }
      if (pfad === 'translation') { const o = c.getSampler().getOutput(), arr = o.getArray(); for (let i = 0; i < arr.length; i++) arr[i] *= f.faktor; o.setArray(arr); }
    }
  }
  await doc.transform(prune());
  return { Sc, Rm, hoehe, hoeheRoh: ymax - ymin };
}
if (process.argv[1].endsWith('basis.mjs')) {
  const [, , typ, ein, aus, h = '1.8', mit] = process.argv;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(ein);
  const r = await basisBauen(doc, typ, +h, { mitAnim: mit === 'mitAnim' });
  await io.write(aus, doc); console.log('Basis', aus, 'Skala', r.Sc.toExponential(3), 'Rohhöhe', r.hoeheRoh.toFixed(3));
}
