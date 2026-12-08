// Retargeting der Quaternius-Universal-Animation-Library (UAL, CC0) auf ein Mixamo-Skelett (kanonische Namen ohne "mixamorig").
// Verfahren (Welt-Delta mit Ruhepose-Angleichung): je Knochen wird die Weltdrehung der Quelle gegenüber ihrer Ruhepose (Delta D) auf die Ruhepose des Ziels gelegt,
// nachdem das Ziel zuvor per kürzestem Bogen (Knochen -> Kind) in die Ruheform der Quelle gedreht wurde ("Align"). So funktionieren auch Ziele, deren Bindepose
// keine T-Pose ist (z. B. Zombie mit vorgestreckten Armen). Für einzelne Knochen lässt sich die Angleichung abschalten (ohneAngleichung): sinnvoll dort, wo sich die Skelette nur im Aufbau unterscheiden.
// Finger bleiben in der Bindepose (Krallenhände des Modells), Hüfte bekommt die Verschiebung skaliert.
import * as THREE from 'three';
export const ZUORDNUNG = {   // Mixamo-Name -> UAL-Name
  Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head',
  LeftShoulder: 'clavicle_l', LeftArm: 'upperarm_l', LeftForeArm: 'lowerarm_l', LeftHand: 'hand_l',
  RightShoulder: 'clavicle_r', RightArm: 'upperarm_r', RightForeArm: 'lowerarm_r', RightHand: 'hand_r',
  LeftUpLeg: 'thigh_l', LeftLeg: 'calf_l', LeftFoot: 'foot_l', LeftToeBase: 'ball_l',
  RightUpLeg: 'thigh_r', RightLeg: 'calf_r', RightFoot: 'foot_r', RightToeBase: 'ball_r',
};
const KIND = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase' };
const KIND_Q = { LeftHandMiddle1: 'middle_01_l', RightHandMiddle1: 'middle_01_r' };   // Quell-Entsprechung der Kind-Knochen, die nicht in ZUORDNUNG stehen
const q = a => new THREE.Quaternion(...a), v3 = a => new THREE.Vector3(...a);
const QUER = new THREE.Vector3(1, 0, 0), HOCH = new THREE.Vector3(0, 1, 0);
// Heldinnen mit hohen Absätzen: Die Bindepose ist der Stand auf dem Ballen (Fuß gestreckt). Die Angleichung würde den Fuß auf die flache Richtung der Quelle zwingen (Vera lief 44° mit der
// Spitze nach oben auf den Absätzen). Darum bekommen die Füße nur die Drehbewegung der Clips; die Neigung wird gedämpft: Spitze anheben (Fersenauftritt) fast gar nicht – der Ballen setzt auf –,
// Abrollen nur zur Hälfte (sonst knickt der ohnehin gestreckte Fuß über).
export const ABSATZ_HELDEN = ['vera', 'mara'];
const ABSATZ = { anheben: 0.15, abrollen: 0.5, uebergang: 12 };   // Anteile der Neigung der Quelle; über „uebergang“ Grad Abrollen geht der Zeh von „starr am Fuß“ zu „flach wie in der Quelle“
const FUSS = [['LeftFoot', 'LeftToeBase'], ['RightFoot', 'RightToeBase']];
// Flache Schuhe (alle übrigen Helden, 29.11.): Füße ohne Angleichung (ohneAngleichung), also nur die Drehbewegung der Clips. Auf die Richtung Knöchel → Zehe der Quelle gezwungen, kippte der Schuh,
// weil Knöchel und Zehengelenk je Modell verschieden hoch sitzen (Romy: Spitze im Stand 5 cm angehoben, Bruno: Spitze 5 cm im Boden). So steht er flach, wenn die Quelle flach steht.
export const FLACHE_FUESSE = ['LeftFoot', 'RightFoot'];
// Bodenhöhe je Held in m (Hüfte senkrecht verschoben; gemessen mit tools/pruefen_boden.mjs). alle: gilt immer; ual: nur die UAL-Clips (figur_bauen); bewegung: nur Mixamo-Clips mit Fortbewegung.
const BODEN = {
  mia: { alle: -0.051 },        // Die Bodenhöhe beim Bau richtet sich nach dem tiefsten Eckpunkt; bei Mia liegen 5 cm unter den Sohlen unsichtbare (durchsichtige) Teile der Hose
  kim: { ual: 0.008 },          // Sohle in der Bindepose leicht geneigt, steckte im Stand 2 cm im Boden
  vera: { bewegung: -0.02 },    // Absatzschuhe: gedämpftes Abrollen, schwebten beim Gehen und Rennen 2–4 cm
  mara: { bewegung: -0.02 },
  rick: { bewegung: -0.012 },   // mit flachen Füßen beim Gehen mit Gewehr 2–3 cm in der Luft
};
export const bodenVersatz = (held, quelle, bewegung = false) => { const b = BODEN[held] ?? {}; return (b.alle ?? 0) + (quelle === 'ual' ? b.ual ?? 0 : 0) + (bewegung ? b.bewegung ?? 0 : 0); };
const HAND_MIT_AB = 25;   // Grad Unterarm-Angleichung, ab der eine Hand ohne eigene Angleichung mitgedreht wird
// VERSUCH (27.11., nicht eingesetzt: die Mixamo-Posen passen nicht zu den Comic-Proportionen – großer Kopf, kurze Arme –, Waffe und Hände landen im Kopf).
// Comic-Helden (Quaternius-Kit): Ziel-Name -> Mixamo-Quelle, GESPIEGELT (die Kit-Helden halten die Waffe links, Mixamo rechts). Beine hängen am Knoten Body,
// die Füße frei am Root (werden aus der Beinbewegung nachgeführt), kein Handgelenk (die Hand folgt dem Unterarm).
export const KIT_ZU = {
  Body: 'Hips', Abdomen: 'Spine', Torso: 'Spine2', Neck: 'Neck', Head: 'Head',
  'Shoulder.L': 'RightShoulder', 'UpperArm.L': 'RightArm', 'LowerArm.L': 'RightForeArm', 'Shoulder.R': 'LeftShoulder', 'UpperArm.R': 'LeftArm', 'LowerArm.R': 'LeftForeArm',
  'UpperLeg.L': 'RightUpLeg', 'LowerLeg.L': 'RightLeg', 'Foot.L': 'RightFoot', 'UpperLeg.R': 'LeftUpLeg', 'LowerLeg.R': 'LeftLeg', 'Foot.R': 'LeftFoot',
  // kein Handgelenk: die Handdrehung bekommen die Fingerwurzeln (die geschlossene Faust dreht mit; die Waffe hängt an Middle1)
  'Middle1.L': 'RightHand', 'Index1.L': 'RightHand', 'Pinky1.L': 'RightHand', 'Thumb1.L': 'RightHand', 'Middle1.R': 'LeftHand', 'Index1.R': 'LeftHand', 'Pinky1.R': 'LeftHand', 'Thumb1.R': 'LeftHand',
};
export const KIT_KIND = { Body: 'Abdomen', Abdomen: 'Torso', Torso: 'Neck', Neck: 'Head', 'Shoulder.L': 'UpperArm.L', 'UpperArm.L': 'LowerArm.L', 'LowerArm.L': 'Middle1.L',
  'Shoulder.R': 'UpperArm.R', 'UpperArm.R': 'LowerArm.R', 'LowerArm.R': 'Middle1.R', 'UpperLeg.L': 'LowerLeg.L', 'LowerLeg.L': 'Foot.L', 'UpperLeg.R': 'LowerLeg.R', 'LowerLeg.R': 'Foot.R' };
export const KIT_KIND_Q = { 'Middle1.L': 'RightHand', 'Middle1.R': 'LeftHand' };
export const KIT_FUESSE = [{ fuss: 'Foot.L', bein: 'LowerLeg.L' }, { fuss: 'Foot.R', bein: 'LowerLeg.R' }];
// Spiegelung an der Ebene x = 0 (Figur blickt nach +z): Drehung (x, y, z, w) -> (x, −y, −z, w), Punkt (x, y, z) -> (−x, y, z)
const spQ = r => new THREE.Quaternion(r.x, -r.y, -r.z, r.w), spV = v => new THREE.Vector3(-v.x, v.y, v.z);

// Skelett aus einem gltf-transform-Dokument: Knochen in Hierarchiereihenfolge { name, eltern, t, r }
export function skelett(doc) {
  // Hilfsknoten „HandMiddle1“ (Richtung der Hand; zombie_anim.mjs ergänzt ihn für die Rocketbox-Figuren) zählen als Gelenk mit
  const haut = doc.getRoot().listSkins()[0], gelenke = new Set(haut.listJoints()), liste = [], index = new Map();
  const gehe = (n, eltern) => { if (gelenke.has(n) || /^(Left|Right)HandMiddle1$/.test(n.getName())) { index.set(n, liste.length); liste.push({ name: n.getName(), eltern, t: v3(n.getTranslation()), r: q(n.getRotation()), knoten: n }); eltern = liste.length - 1; } n.listChildren().forEach(c => gehe(c, eltern)); };
  for (const s of doc.getRoot().listScenes()) s.listChildren().forEach(n => gehe(n, -1));
  // gltf-transform-Szenen können die Gelenke unter nicht-Gelenk-Knoten (Armature) haben: Elternweg über Nicht-Gelenke hinweg zählt als -1 (nur Weltlage ist dann nicht berücksichtigt)
  return { liste, nach: new Map(liste.map((b, i) => [b.name, i])) };
}
// Vorwärtskinematik: lokale Drehung/Position je Knochen -> Weltdrehung/-position (Elternknoten stehen vor Kindern)
export function fk(sk, lokal) {
  const w = [];
  sk.liste.forEach((b, i) => { const l = lokal[i], p = b.eltern >= 0 ? w[b.eltern] : null;
    if (!p) w.push({ r: l.r.clone(), t: l.t.clone() }); else w.push({ r: p.r.clone().multiply(l.r), t: l.t.clone().applyQuaternion(p.r).add(p.t) }); });
  return w;
}
export const ruhe = sk => sk.liste.map(b => ({ r: b.r.clone(), t: b.t.clone() }));

// Quell-Clip an Zeit t abtasten: Map Knoten -> { r?, t? }
function abtaster(clip) {
  const kanaele = new Map();
  for (const c of clip.listChannels()) { const n = c.getTargetNode(), p = c.getTargetPath(); if (p !== 'rotation' && p !== 'translation') continue; const s = c.getSampler(); (kanaele.get(n) ?? kanaele.set(n, {}).get(n))[p] = { zeit: s.getInput().getArray(), wert: s.getOutput().getArray(), stufe: s.getInterpolation() === 'STEP' }; }
  const dauer = Math.max(...clip.listSamplers().map(s => s.getInput().getMax([])[0]));
  const wert = (k, t, n) => { const lang = n, { zeit, wert, stufe } = k; let i = 0; while (i < zeit.length - 1 && zeit[i + 1] <= t) i++; const j = Math.min(zeit.length - 1, i + 1), f = stufe || j === i ? 0 : (t - zeit[i]) / (zeit[j] - zeit[i]);
    const a = Array.from(wert.slice(i * lang, i * lang + lang)), b = Array.from(wert.slice(j * lang, j * lang + lang)); return { a, b, f }; };
  return { dauer, an: (n, t) => { const k = kanaele.get(n); if (!k) return {}; const o = {};
    if (k.rotation) { const { a, b, f } = wert(k.rotation, t, 4); o.r = q(a).slerp(q(b), f); }
    if (k.translation) { const { a, b, f } = wert(k.translation, t, 3); o.t = v3(a).lerp(v3(b), f); } return o; } };
}

// Hauptfunktion: zeichnet den Quell-Clip auf das Ziel um. Gibt { name, zeiten, rot: Map(Name -> Float32Array), hueftePos, tempo } zurück
export function umsetzen(zielSk, quellSk, quellClip, optionen = {}) {
  const fps = optionen.fps ?? 30, ab = abtaster(quellClip), n = Math.max(2, Math.round(ab.dauer * fps) + 1);
  // Zuordnung Ziel-Name -> Quell-Name (Vorgabe: UAL); für Mixamo-Quellen (gleiche Namen) übergibt der Aufrufer die Identität
  const ZU = optionen.zuordnung ?? ZUORDNUNG, KQ = optionen.kindQ ?? KIND_Q, KI = optionen.kind ?? KIND, HUEFTE = optionen.huefte ?? 'Hips', SP = !!optionen.spiegeln, FUESSE = optionen.fuesse ?? [];
  const mQ = r => SP ? spQ(r) : r, mV = v => SP ? spV(v) : v;
  const ruheQ = fk(quellSk, ruhe(quellSk)), ruheZ = fk(zielSk, ruhe(zielSk));
  const qi = name => quellSk.nach.get(name), zi = name => zielSk.nach.get(name);
  // Align je Zielknochen: kürzester Bogen von der Bindelage zur Quellform (Richtung Knochen -> Kind)
  const align = zielSk.liste.map(() => new THREE.Quaternion());
  for (const [zn, kn] of Object.entries(KI)) {
    if (optionen.ohneAngleichung?.includes(zn) || (optionen.absatz && FUSS.some(f => f[0] === zn))) continue;   // Knochen behält die Form des Ziels und bekommt nur das Delta der Quelle (Rumpf und Schlüsselbeine der Helden, Füße auf Absätzen)
    const zb = zi(zn), zk = zi(kn), qb = qi(ZU[zn]), qk = qi(ZU[kn] ?? KQ[kn]); if ([zb, zk, qb, qk].some(x => x === undefined)) continue;
    const dz0 = ruheZ[zk].t.clone().sub(ruheZ[zb].t), dq0 = ruheQ[qk].t.clone().sub(ruheQ[qb].t);
    if (dz0.length() < 1e-4 || dq0.length() < 1e-4) continue;   // Knochen ohne Länge (z. B. Maya-Hüfte und erster Wirbel an derselben Stelle): keine Angleichung
    const dz = dz0.normalize(), dq = mV(dq0).normalize();
    align[zb] = new THREE.Quaternion().setFromUnitVectors(dz, dq);
  }
  // Hände ohne Mittelfingerknochen (Polizist: nur Daumen und Zeigefinger; Einsatzkraft: keine Finger) haben keine Angleichung. Wird der Unterarm dabei deutlich gedreht (hängende Arme in der Bindepose),
  // knickte das Handgelenk um 70–115° ab. Dann geht die Hand mit dem Unterarm mit (Winkel am Handgelenk wie in der Bindepose). Bei T-Pose (Kim) bleibt alles, wie es war.
  if (optionen.handMitUnterarm) for (const S of ['Left', 'Right']) {
    const h = zi(S + 'Hand'), u = zi(S + 'ForeArm'); if (h === undefined || u === undefined || zi(S + 'HandMiddle1') !== undefined) continue;
    if (2 * Math.acos(Math.min(1, Math.abs(align[u].w))) > HAND_MIT_AB * Math.PI / 180) align[h] = align[u].clone();
  }
  const hz = ruheZ[zi(HUEFTE)].t, hq = ruheQ[qi(ZU[HUEFTE])].t, k = hz.y / hq.y;
  // Füße frei am Root: Ruhelage im Rahmen des Unterschenkels merken, je Bild daraus die Weltlage
  const fussInfo = FUESSE.map(({ fuss, bein }) => { const fi = zi(fuss), bi = zi(bein); return fi === undefined || bi === undefined ? null : { fi, bi, name: fuss, off: ruheZ[fi].t.clone().sub(ruheZ[bi].t).applyQuaternion(ruheZ[bi].r.clone().invert()), pos: new Float32Array(n * 3) }; }).filter(Boolean);
  const zeiten = new Float32Array(n), rot = new Map(), hueft = new Float32Array(n * 3), fussZ = [];
  const namen = Object.keys(ZU).filter(nm => zi(nm) !== undefined && qi(ZU[nm]) !== undefined);   // Knochen, die beide Skelette haben (z. B. fehlen Zehen/Schultern bei einfachen Rigs)
  for (const nm of namen) rot.set(nm, new Float32Array(n * 4));
  const pos = optionen.hueftePos !== false;
  // Absatzschuhe: je Fuß die Richtung Knöchel → Zehe der Quelle in Ruhe und ihre Neigung (Grad, positiv = Spitze nach unten)
  const neigung = (d, quer) => Math.atan2(-d.y, d.dot(new THREE.Vector3().crossVectors(quer, HOCH).normalize())) * 180 / Math.PI;
  const absatz = !optionen.absatz ? [] : FUSS.map(([fuss, zeh]) => { const a = qi(ZU[fuss]), b = qi(ZU[zeh]); if (zi(fuss) === undefined || a === undefined || b === undefined) return null;
    const d = ruheQ[b].t.clone().sub(ruheQ[a].t); return { fuss, zeh, d, ruhe: neigung(d, QUER) }; }).filter(Boolean);
  for (let f = 0; f < n; f++) {
    const t = Math.min(ab.dauer, f / fps); zeiten[f] = f / fps; if (f === n - 1) zeiten[f] = ab.dauer;
    const ql = quellSk.liste.map((b, i) => { const o = ab.an(b.knoten, t); return { r: o.r ?? b.r.clone(), t: o.t ?? b.t.clone() }; });
    const qw = fk(quellSk, ql);
    const lok = ruhe(zielSk), welt = [], stand = new Map();   // stand: je Absatz-Fuß Korrekturdrehung und Anteil „Abrollen“ in diesem Bild
    zielSk.liste.forEach((b, i) => {
      const par = b.eltern >= 0 ? welt[b.eltern] : null, nm = b.name, qn = ZU[nm];
      if (qn !== undefined && qi(qn) !== undefined) {
        const D = mQ(qw[qi(qn)].r.clone().multiply(ruheQ[qi(qn)].r.clone().invert()));
        const wunsch = D.clone().multiply(align[i]).multiply(ruheZ[i].r);
        const heben = optionen.aufrichten?.[nm]; if (heben) wunsch.premultiply(new THREE.Quaternion().setFromAxisAngle(QUER, -heben * Math.PI / 180));   // Grad nach hinten um die Querachse der Figur
        const af = absatz.find(a => a.fuss === nm), az = absatz.find(a => a.zeh === nm);
        if (af) {   // Neigung dämpfen: um die mitgedrehte Querachse des Fußes zurückdrehen
          const quer = QUER.clone().applyQuaternion(D), nun = neigung(mV(af.d.clone()).applyQuaternion(D), quer), dn = nun - af.ruhe;
          wunsch.premultiply(new THREE.Quaternion().setFromAxisAngle(quer.normalize(), dn * ((dn < 0 ? ABSATZ.anheben : ABSATZ.abrollen) - 1) * Math.PI / 180));
          stand.set(af.zeh, Math.min(1, Math.max(0, dn / ABSATZ.uebergang)));
        }
        if (az && par && stand.has(nm)) wunsch.copy(par.r.clone().multiply(b.r).slerp(wunsch, stand.get(nm)));   // Zeh: beim Auftreten starr am Fuß, beim Abrollen flach wie in der Quelle
        lok[i].r = par ? par.r.clone().invert().multiply(wunsch) : wunsch;
        if (nm === HUEFTE && pos) { const wt = hz.clone().add(mV(qw[qi(qn)].t.clone().sub(hq)).multiplyScalar(k)); wt.y += optionen.boden ?? 0; lok[i].t = par ? wt.clone().sub(par.t).applyQuaternion(par.r.clone().invert()) : wt; }
      }
      welt.push(par ? { r: par.r.clone().multiply(lok[i].r), t: lok[i].t.clone().applyQuaternion(par.r).add(par.t) } : { r: lok[i].r.clone(), t: lok[i].t.clone() });
    });
    for (const fu of fussInfo) {   // Fußlage aus dem Unterschenkel (Weltlage) zurück in den Rahmen des Elternknotens
      const wb = welt[fu.bi], wp = fu.off.clone().applyQuaternion(wb.r).add(wb.t), par = zielSk.liste[fu.fi].eltern >= 0 ? welt[zielSk.liste[fu.fi].eltern] : null;
      const lt = par ? wp.sub(par.t).applyQuaternion(par.r.clone().invert()) : wp; fu.pos.set([lt.x, lt.y, lt.z], f * 3);
    }
    for (const nm of namen) { const r = lok[zi(nm)].r; rot.get(nm).set([r.x, r.y, r.z, r.w], f * 4); }
    const ht = lok[zi(HUEFTE)].t; hueft.set([ht.x, ht.y, ht.z], f * 3);
    fussZ.push([qw[qi(ZU.LeftFoot ?? 'LeftFoot')]?.t.z * k, qw[qi(ZU.RightFoot ?? 'RightFoot')]?.t.z * k]);
  }
  const fz = fussZ.map(a => a[0]), spanne = Math.max(...fz) - Math.min(...fz);
  return { zeiten, rot, hueft, dauer: ab.dauer, fussSpanne: spanne, fuesse: new Map(fussInfo.map(fu => [fu.name, fu.pos])) };
}
