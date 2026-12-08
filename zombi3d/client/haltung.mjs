// Waffenhaltung der COMIC-HELDEN (Kit-Skelett; alle anderen Helden seit E5: griffhaltung.mjs) nach dem AnimationMixer-Update, jedes Bild:
// 1. Aim-Offset: Wirbelsäule (Spine/Spine1/Spine2 anteilig) dreht den Oberkörper, bis die Laufachse zum Zielpunkt (Fadenkreuz) zeigt.
// 2. Stützhand: Zwei-Knochen-IK (Oberarm–Unterarm–Hand) führt das Handgelenk der linken Hand an den Punkt `vorder` der Waffe (um handVersatz zurückgesetzt).
// Beides blendet über ein Gewicht weich ein/aus (Zielen, Nachladen, Schlagen). Die Waffenhand (rechts) hängt starr an der Waffe (siehe waffenmodelle.mjs).
// Knochennamen stehen je Skelett-Typ in einer Tabelle. Alle Figuren des Spiels tragen seit 0.8.0 die kanonischen Mixamo-Namen (der Figurenbau tools/echt/basis.mjs
// ordnet Biped-, Mixamo-, spanische u. a. Skelette dorthin um, siehe TABELLEN dort); deshalb genügt hier eine Tabelle.
import * as THREE from 'three';
import { zweiKnochenIK } from './ik.mjs';
import { knochenStd } from './sockets.mjs';
import { weltDrehen } from './griffik.mjs';

// Knochen über Standardnamen (sockets.mjs: STANDARD → Rig-Namen); unbekannte Namen gelten als Rig-Name
export const MIXAMO_SKELETT = {
  spine: [['Spine', 0.3], ['Spine1', 0.3], ['Spine2', 0.4]],   // Anteil an der Gesamtdrehung (Summe 1)
  waffenHand: 'Hand_R',                                        // an dessen Socket hängt die Waffe
  waffenArm: { arm: 'UpperArm_R', unter: 'Forearm_R', hand: 'Hand_R', gegen: 'UpperArm_L' },   // Waffenarm: Langwaffen werden per IK näher an den Körper gezogen (Anschlag)
  stuetz: { arm: 'UpperArm_L', unter: 'Forearm_L', hand: 'Hand_L' },   // Stützhand (IK)
  gegenSchulter: 'UpperArm_R',                                 // für die Richtung „nach außen“ des Ellbogens
  handVersatz: 0.05,                                           // m: Handflächenmitte vor dem Handgelenk – nur ohne linken Socket (sonst gilt dessen Position)
};
// Comic-Helden (Quaternius-Kit, 43 Knochen, kein Handgelenk: Hand = Unterarm, Endpunkt der IK = Fingergrundgelenk Middle1). Waffenhand ist links (wie im Kit), egoSeite spiegelt die Ego-Handlage.
export const KIT_SKELETT = {
  spine: [['Abdomen', 0.4], ['Torso', 0.6]],
  waffenHand: 'Middle1.L',
  waffenArm: { arm: 'UpperArm.L', unter: 'LowerArm.L', hand: 'Middle1.L', gegen: 'UpperArm.R' },
  stuetz: { arm: 'UpperArm.R', unter: 'LowerArm.R', hand: 'Middle1.R' },
  gegenSchulter: 'UpperArm.L',
  handVersatz: 0,
};
export const knochenName = n => THREE.PropertyBinding.sanitizeNodeName(n);
export function knochenFinden(wurzel, name) { return knochenStd(wurzel, name); }

const MAX_AIM = 75 * Math.PI / 180, Q0 = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export class Haltung {
  constructor(wurzel, skelett = MIXAMO_SKELETT, sockets = null) {
    this.wurzel = wurzel; this.socketL = sockets?.L ?? null; this.aim = 0; this.ik = 0; this.ok = false; this.skelett = skelett;
    const sp = skelett.spine.map(([n, f]) => [knochenFinden(wurzel, n), f]).filter(([b]) => b), summe = sp.reduce((a, [, f]) => a + f, 0) || 1;   // fehlende Wirbel auslassen, Anteile neu auf 1 bringen
    this.spine = sp.map(([b, f]) => [b, f / summe]);
    const st = skelett.stuetz;
    this.arm = knochenFinden(wurzel, st.arm); this.unter = knochenFinden(wurzel, st.unter); this.hand = knochenFinden(wurzel, st.hand); this.gegen = knochenFinden(wurzel, skelett.gegenSchulter);
    const wa = skelett.waffenArm;
    this.wArm = { arm: knochenFinden(wurzel, wa.arm), unter: knochenFinden(wurzel, wa.unter), hand: knochenFinden(wurzel, wa.hand), gegen: knochenFinden(wurzel, wa.gegen) };
    this.ok = this.spine.length > 0 && !!(this.arm && this.unter && this.hand && this.gegen) && Object.values(this.wArm).every(Boolean);
  }
  // waffe = Objekt in der Waffenhand (userData.vorder/muendung), ziel = Weltpunkt (Fadenkreuz) oder null, aimAn/ikAn = gewünscht, dt für das Ein-/Ausblenden, ruck = Rückstoß 0–1
  anwenden(waffe, ziel, aimAn, ikAn, dt, ruck = 0) {
    const k = Math.min(1, dt * 10);
    this.aim += ((aimAn && ziel ? 1 : 0) - this.aim) * k; this.ik += ((ikAn ? 1 : 0) - this.ik) * k;
    if (!this.ok || !waffe || (this.aim < 0.01 && this.ik < 0.01)) return;
    this.wurzel.updateMatrixWorld(true);
    if (this.ik >= 0.01 && waffe.userData.anzug) this.anschlag(waffe.userData.anzug, this.ik);   // erst den Waffenarm beugen, dann zielen (korrigiert die Lauflage), dann die Stützhand
    if (this.aim >= 0.01 && ziel) this.zielen(waffe, ziel, this.aim, ruck);
    if (this.ik >= 0.01 && waffe.userData.vorder) this.stuetzhand(waffe.userData.vorder, this.ik);
  }
  // Oberkörper so drehen, dass die Laufachse (+x der Waffe) auf `ziel` zeigt; ruck hebt den Lauf kurz an (Rückstoß)
  zielen(waffe, ziel, w, ruck) {
    waffe.updateWorldMatrix(true, false);
    const lauf = _a.setFromMatrixColumn(waffe.matrixWorld, 0).normalize(), mue = waffe.userData.muendung ? waffe.userData.muendung.getWorldPosition(_b) : _b.setFromMatrixPosition(waffe.matrixWorld);
    const soll = _c.copy(ziel).sub(mue).normalize();
    const qd = new THREE.Quaternion().setFromUnitVectors(lauf, soll), ang = 2 * Math.acos(Math.min(1, Math.abs(qd.w)));
    if (ang > MAX_AIM) qd.slerp(Q0, 1 - MAX_AIM / ang);   // nicht überdrehen
    if (ruck > 0.01) { const quer = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), lauf).normalize(); qd.premultiply(new THREE.Quaternion().setFromAxisAngle(quer, -0.07 * ruck)); }
    for (const [b, f] of this.spine) { const qt = new THREE.Quaternion().slerpQuaternions(Q0, qd, f * w); weltDrehen(b, qt); }
  }
  // Zwei-Knochen-IK für einen Arm: Hand (Handgelenk) auf T bringen, Ellbogen nach unten-außen (aussen = Richtung von der Gegenschulter zu dieser Schulter)
  ikArm({ arm, unter, hand, gegen }, T) {
    const A = arm.getWorldPosition(new THREE.Vector3()), B = unter.getWorldPosition(new THREE.Vector3()), C = hand.getWorldPosition(new THREE.Vector3());
    const aussen = A.clone().sub(gegen.getWorldPosition(new THREE.Vector3())).normalize();
    const pol = new THREE.Vector3(0, -1, 0).addScaledVector(aussen, 0.7);
    const r = zweiKnochenIK(A.toArray(), A.distanceTo(B), B.distanceTo(C), T.toArray(), pol.toArray());
    const E = new THREE.Vector3().fromArray(r.ellbogen), H = new THREE.Vector3().fromArray(r.hand);
    weltDrehen(arm, new THREE.Quaternion().setFromUnitVectors(B.clone().sub(A).normalize(), E.clone().sub(A).normalize()));
    const B2 = unter.getWorldPosition(new THREE.Vector3()), C2 = hand.getWorldPosition(new THREE.Vector3());
    weltDrehen(unter, new THREE.Quaternion().setFromUnitVectors(C2.sub(B2).normalize(), H.clone().sub(B2).normalize()));
  }
  // Waffenarm: Hand um `anzug` (m) zur Schulter zurückziehen (Ellbogen beugt sich; Langwaffe liegt näher am Körper)
  anschlag(anzug, w) {
    const { arm, hand } = this.wArm; this.wurzel.updateMatrixWorld(true);
    const A = arm.getWorldPosition(new THREE.Vector3()), C = hand.getWorldPosition(new THREE.Vector3());
    this.ikArm(this.wArm, C.clone().addScaledVector(C.clone().sub(A).normalize(), -anzug * w));
  }
  // Stützhand an `vorder` führen: der linke Socket (Mitte der Handfläche) soll auf den Punkt, das Handgelenk liegt um die Socket-Position davor; Ellbogen nach unten-außen.
  // Ohne linken Socket: Handgelenk um handVersatz entlang des Unterarms zurück (alter Weg).
  stuetzhand(vorder, w) {
    const { unter, hand } = this;
    this.wurzel.updateMatrixWorld(true);
    if (this.preHandMerken) (this.preHand ??= new THREE.Matrix4()).copy(hand.matrixWorld);   // Werkstatt: Handlage VOR der IK (damit rechnet zurueck), für das Zurückrechnen des linken Haltepunkts
    const B = unter.getWorldPosition(new THREE.Vector3()), C = hand.getWorldPosition(new THREE.Vector3());
    const zurueck = this.socketL ? this.socketL.getWorldPosition(new THREE.Vector3()).sub(C) : C.clone().sub(B).normalize().multiplyScalar(this.skelett.handVersatz ?? 0);   // Handgelenk → Handflächenmitte (Welt)
    this.ikArm(this, C.clone().lerp(vorder.getWorldPosition(new THREE.Vector3()).sub(zurueck), w));
  }
}
