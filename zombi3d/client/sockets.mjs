// Einheitliche Hand-Sockets und Fingergriff (seit 0.8.2). Statt je Skelett eigene Messwerte gibt es
//  1. Standardnamen für die Knochen (STANDARD: Hand_R, Forearm_L, Thumb_R_1 …) → Mixamo-Namen der Helden-GLB (der Figurenbau tools/echt/basis.mjs hat alle Rigs schon auf diese Mixamo-Namen gebracht),
//  2. je Hand einen Socket-Knoten (Kind des Handknochens). Achsen: Ursprung = Mitte der Handfläche, +X = Fingerrichtung, +Y = Daumenseite/oben, +Z = X × Y
//     (rechte Hand: aus dem Handrücken, linke Hand: aus der Handfläche – bei der rechten Hand ergibt die rechtshändige Achsenfolge die Gegenrichtung).
//     Lage je Held in client/daten/handsockets.json (Position + Quaternion relativ zum Handknochen),
//  3. je Waffe eine Lage relativ zum rechten Socket in client/daten/waffenlage.json (waffenmodelle.mjs) samt Fingergriff (griff 0–1 je Finger, hier angewandt).
// Beide Dateien bearbeitet man in der Waffen-Werkstatt (werkstatt.html), nicht von Hand.
import * as THREE from 'three';
import { FINGER } from '../gemeinsam/handdaten.mjs';

// Standardname → Knochenname im Rig (Mixamo)
export const STANDARD = {
  Hips: 'Hips', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head',
  Clavicle_L: 'LeftShoulder', UpperArm_L: 'LeftArm', Forearm_L: 'LeftForeArm', Hand_L: 'LeftHand',
  Clavicle_R: 'RightShoulder', UpperArm_R: 'RightArm', Forearm_R: 'RightForeArm', Hand_R: 'RightHand',
};
const FINGERNAME = { daumen: 'Thumb', zeige: 'Index', mittel: 'Middle', ring: 'Ring', klein: 'Pinky' };
for (const [seite, S] of [['L', 'Left'], ['R', 'Right']]) for (const f of FINGER) for (let i = 1; i <= 3; i++) STANDARD[`${FINGERNAME[f]}_${seite}_${i}`] = `${S}Hand${FINGERNAME[f]}${i}`;
export const rigName = std => THREE.PropertyBinding.sanitizeNodeName(STANDARD[std] ?? std);
export function knochenStd(wurzel, std) { const n = rigName(std); let r = null; wurzel.traverse(o => { if (o.isBone && o.name === n) r = o; }); return r; }

// Größter Beugewinkel je Gelenk (Grad bei griff = 1): Grund-, Mittel-, Endgelenk
const MAX_GRAD = { daumen: [30, 40, 45], zeige: [75, 95, 60], mittel: [75, 95, 60], ring: [75, 95, 60], klein: [75, 95, 60] };

// Comic-Helden (Quaternius Zombie Apocalypse Kit): eigenes Skelett ohne Handgelenk und Mixamo-Namen. Die Waffe sitzt wie im Kit an Middle1.L (Waffenhand = linke Körperseite),
// die Stützhand ist Middle1.R. „R“ heißt in diesem Modul darum „Waffenhand“, „L“ „Stützhand“ – für alle Rigs.
export const KIT_HAENDE = { R: 'Middle1.L', L: 'Middle1.R' };
export const istKit = wurzel => !!knochenStd(wurzel, KIT_HAENDE.R);
const handKnochen = (wurzel, seite) => knochenStd(wurzel, istKit(wurzel) ? KIT_HAENDE[seite] : 'Hand_' + seite);

// Hand ganz ohne Fingerknochen (Einsatzkraft): Grundgelenke in Verlängerung des Unterarms, Daumenseite wie in der T-Pose nach vorn (mit dem Arm mitgedreht, falls er in der Ruhepose hängt)
function fingerlos(wurzel, hand, seite) {
  const unter = knochenStd(wurzel, 'Forearm_' + seite); if (!unter) return;
  const h = hand.getWorldPosition(new THREE.Vector3()), x = h.clone().sub(unter.getWorldPosition(new THREE.Vector3())), len = x.length() * 0.35; x.normalize();
  const dreh = wurzel.getWorldQuaternion(new THREE.Quaternion()), tPose = new THREE.Vector3(seite === 'L' ? 1 : -1, 0, 0).applyQuaternion(dreh);
  const daumen = new THREE.Vector3(0, 0, 1).applyQuaternion(dreh).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(tPose, x));
  for (const [name, quer, laengs] of [['Index', 0.3, 1], ['Middle', 0, 1], ['Pinky', -0.4, 0.9]]) {
    const b = new THREE.Bone(); b.name = rigName(`${name}_${seite}_1`); b.position.copy(hand.worldToLocal(h.clone().addScaledVector(x, laengs * len).addScaledVector(daumen, quer * len))); hand.add(b);
  }
}
// Figuren mit unvollständigen Händen (Kim: nur Daumen und Zeigefinger) bekommen unsichtbare Hilfsknochen für Mittel- und kleinen Finger (Grundgelenk), damit der Handrahmen
// (griffik.handRahmen) entsteht: Lage aus Zeigefinger und Daumen (Richtung weg vom Daumen, Abstände nach der Handlänge). Sie hängen an der Hand und bewegen nichts.
export function fingerErgaenzen(wurzel) {
  wurzel.updateMatrixWorld(true);
  for (const seite of ['R', 'L']) {
    const hand = knochenStd(wurzel, 'Hand_' + seite), zeige = knochenStd(wurzel, `Index_${seite}_1`), daumen = knochenStd(wurzel, `Thumb_${seite}_1`);
    if (hand && !Object.values(FINGERNAME).some(f => knochenStd(wurzel, `${f}_${seite}_1`))) { fingerlos(wurzel, hand, seite); continue; }
    if (!hand || !zeige || !daumen) continue;
    const vi = hand.worldToLocal(zeige.getWorldPosition(new THREE.Vector3())), vt = hand.worldToLocal(daumen.getWorldPosition(new THREE.Vector3())), len = vi.length(), x = vi.clone().normalize();
    const w = vt.clone().sub(vi); w.addScaledVector(x, -w.dot(x)); if (w.lengthSq() < 1e-12) continue; w.normalize().negate();
    for (const [name, quer, laengs] of [['Middle', 0.26, 0.04], ['Pinky', 0.72, -0.12]]) {
      if (knochenStd(wurzel, `${name}_${seite}_1`)) continue;
      const b = new THREE.Bone(); b.name = rigName(`${name}_${seite}_1`); b.position.copy(vi).addScaledVector(w, quer * len).addScaledVector(x, laengs * len); hand.add(b);
    }
  }
}

// Socket-Knoten an die Hände hängen. daten = handsockets.json (oder null), held = Name, ersatz = alte Handlage der GLB (hand.anker/hand.aim) falls der Held in der Datei fehlt.
// Optional `waffenSkala` im Eintrag der Waffenhand (Standard 1): Größe der Waffe in dieser Hand (Socket-Skalierung; Comic-Hände sind größer als die der realistischen Helden).
export function socketsAnbringen(koerper, daten, held, ersatz = null) {
  const aus = {};
  for (const seite of ['R', 'L']) {
    const hand = handKnochen(koerper, seite); if (!hand) continue;
    const e = daten?.helden?.[held]?.[seite] ?? (seite === 'R' && ersatz ? { pos: ersatz.anker, quat: ersatz.aim } : { pos: [0, 0.05, 0], quat: [0, 0, 0, 1] });
    const s = new THREE.Object3D(); s.name = 'Socket_' + seite; socketSetzen(s, e);
    hand.add(s); aus[seite] = s;
  }
  return aus;
}
// Socket live ändern (Werkstatt)
export function socketSetzen(s, e) { s.position.set(...e.pos); s.quaternion.set(...e.quat).normalize(); s.scale.setScalar(e.waffenSkala ?? 1); }

// Fingerketten der rechten Hand vorbereiten – ZUR RUHEPOSE aufrufen (Skelett noch unbewegt, vor dem ersten Mixer-Update).
// Beugeachse je Finger: senkrecht zur Fingerrichtung, zur Handfläche hin (T-Pose: Handflächen nach unten), im Rahmen des jeweiligen Gelenks gespeichert.
export function fingerVorbereiten(koerper, seite = 'R') {
  if (istKit(koerper)) return kitFingerVorbereiten(koerper, seite);
  const hand = knochenStd(koerper, 'Hand_' + seite); if (!hand) return null;
  koerper.updateMatrixWorld(true);
  const ketten = {}, runter = new THREE.Vector3(0, -1, 0), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const f of FINGER) {
    const knochen = [1, 2, 3].map(i => knochenStd(koerper, `${FINGERNAME[f]}_${seite}_${i}`)); if (knochen.some(k => !k)) continue;
    const spitze = knochen[2].children.find(c => c.isBone) ?? null;   // Endknochen (…4) für die Richtung des letzten Gliedes
    const pos = knochen.map(k => k.getWorldPosition(new THREE.Vector3())); pos.push(spitze ? spitze.getWorldPosition(new THREE.Vector3()) : pos[2].clone().add(pos[2].clone().sub(pos[1])));
    ketten[f] = knochen.map((k, i) => {
      const d = pos[i + 1].clone().sub(pos[i]).normalize(), achse = new THREE.Vector3().crossVectors(d, runter);   // Drehung von d zur Handfläche (−Y)
      if (achse.lengthSq() < 1e-8) achse.set(0, 0, 1); achse.normalize();
      k.matrixWorld.decompose(p, q, s);
      return { knochen: k, ruhe: k.quaternion.clone(), achse: achse.applyQuaternion(q.clone().invert()), max: MAX_GRAD[f][i] * Math.PI / 180 };
    });
  }
  return ketten;
}
// Comic-Helden (Quaternius-Kit): Finger Thumb1–2, Index1–3, Middle1–3, Pinky1–3 (kein Ringfinger, kein Handgelenk); Waffenhand „R“ = Knochen .L (KIT_HAENDE).
// Die Arme hängen in der Ruhepose, „unten“ taugt nicht als Handflächenrichtung: Handfläche n aus Fingerrichtung d (Middle1→Middle2) und Daumenseite t (Pinky1→Index1),
// n = KIT_PALM[sx] · (d × t). Beugeachse je Glied a = d_i × n (positive Drehung um a führt das Glied zur Handfläche).
export const KIT_PALM = { '.L': -1, '.R': 1 };
// [Name, Glieder, erstes Glied]: Middle1 trägt den Hand-Socket (KIT_HAENDE) – bewegt er sich, wandern Waffe bzw. Griffpunkt mit. Der Mittelfinger beugt darum erst ab Middle2.
const KIT_FINGER = { daumen: ['Thumb', 2, 1], zeige: ['Index', 3, 1], mittel: ['Middle', 3, 2], klein: ['Pinky', 3, 1] };
function kitFingerVorbereiten(koerper, seite) {
  const sx = KIT_HAENDE[seite].slice(-2), kn = n => knochenStd(koerper, n + sx), w = k => k.getWorldPosition(new THREE.Vector3());
  const m1 = kn('Middle1'), m2 = kn('Middle2'), i1 = kn('Index1'), p1 = kn('Pinky1'); if (!m1 || !m2 || !i1 || !p1) return null;
  koerper.updateMatrixWorld(true);
  const d = w(m2).sub(w(m1)).normalize(), t = w(i1).sub(w(p1)).normalize();
  const n = new THREE.Vector3().crossVectors(d, t).multiplyScalar(KIT_PALM[sx]).normalize();
  const ketten = {}, p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const [f, [name, glieder, ab]] of Object.entries(KIT_FINGER)) {
    const knochen = Array.from({ length: glieder - ab + 1 }, (_, i) => kn(name + (ab + i))); if (knochen.some(k => !k)) continue;
    const z = knochen.length, spitze = knochen[z - 1].children.find(c => c.isBone) ?? null, vorher = kn(name + (ab - 1));
    const pos = knochen.map(w); pos.push(spitze ? w(spitze) : pos[z - 1].clone().add(pos[z - 1].clone().sub(z > 1 ? pos[z - 2] : w(vorher))));
    ketten[f] = knochen.map((k, i) => {
      const di = pos[i + 1].clone().sub(pos[i]).normalize(), achse = new THREE.Vector3().crossVectors(di, n);
      if (achse.lengthSq() < 1e-8) achse.crossVectors(d, n); achse.normalize();
      k.matrixWorld.decompose(p, q, s);
      return { knochen: k, ruhe: k.quaternion.clone(), achse: achse.applyQuaternion(q.clone().invert()), max: MAX_GRAD[f][i + ab - 1] * Math.PI / 180 };
    });
  }
  return ketten;
}
// Stützhand an der Waffe: Vorgabe, solange in waffenlage.json kein griffL steht (Werkstatt: „Finger linke Hand“)
export const STUETZ_GRIFF = { daumen: 0.3, zeige: 0.5, mittel: 0.55, ring: 0.6, klein: 0.6 };
const _q = new THREE.Quaternion();
// griff = { daumen, zeige, mittel, ring, klein } (0–1) oder null (= Ruhepose, wenn keine Waffe gehalten wird)
export function fingerAnwenden(ketten, griff) {
  if (!ketten) return;
  for (const [f, kette] of Object.entries(ketten)) for (const g of kette) {
    const w = griff ? griff[f] ?? 0 : 0;
    g.knochen.quaternion.copy(g.ruhe);
    if (g.quer && griff?.daumenQuer > 0) g.knochen.quaternion.multiply(_q.setFromAxisAngle(g.quer.achse, griff.daumenQuer * g.quer.max));   // Daumen quer anlegen (Faust, griffik.fingerKetten)
    if (w > 0) g.knochen.quaternion.multiply(_q.setFromAxisAngle(g.querBeuge && griff?.daumenQuer > 0 ? g.querBeuge : g.achse, w * g.max));
  }
}
