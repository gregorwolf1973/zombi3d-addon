// Griffpunkte und Arm-IK (E5), gemeinsam für die Außenansicht (griffhaltung.mjs) und die Ego-Arme (egosicht.mjs).
// Jede Waffe hat zwei Punkte im Waffenrahmen (daten/waffenlage.json, Fassung 3): `griff` (Handfläche der Waffenhand) und `vorder` (Handfläche der Stützhand).
// Jede Hand hat einen Handrahmen (Object3D am Handknochen): Ursprung = Mitte der Handfläche, +X = Fingerrichtung, +Y = Daumenseite, +Z = X × Y
// (rechte Hand: aus dem Handrücken, linke Hand: aus der Handfläche) – dieselbe Vereinbarung wie die Hand-Sockets in sockets.mjs.
// Die IK führt die HANDFLÄCHE (nicht das Handgelenk) an den Punkt: Handdrehung = Zielrahmen, Handgelenk = Zielpunkt − gedrehter Versatz, Ober-/Unterarm analytisch (ik.mjs) mit Ellbogen-Hinweis.
import * as THREE from 'three';
import { zweiKnochenIK } from './ik.mjs';

const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _s = new THREE.Vector3();
const GRAD = Math.PI / 180;

// Knochen um eine Drehung im Weltraum drehen (Drehpunkt = Knochenursprung); Kinder folgen
export function weltDrehen(knochen, qd) {
  knochen.updateWorldMatrix(true, false);
  knochen.getWorldQuaternion(_q); _q.premultiply(qd);
  knochen.parent.getWorldQuaternion(_p); knochen.quaternion.copy(_p.invert().multiply(_q));
  knochen.updateWorldMatrix(false, true);
}
// Weltdrehung bzw. Weltposition eines Knochens setzen (Eltern bleiben)
export function weltQuatSetzen(knochen, q) { knochen.parent.getWorldQuaternion(_p); knochen.quaternion.copy(_p.invert().multiply(q)); knochen.updateWorldMatrix(false, true); }
export function weltPosSetzen(knochen, p) { knochen.parent.updateWorldMatrix(true, false); knochen.position.copy(p); knochen.parent.worldToLocal(knochen.position); knochen.updateWorldMatrix(false, true); }

// Handrahmen aus der Ruhepose bauen und an den Handknochen hängen. hand/mittel/zeige/klein = Handgelenk und Grundgelenke von Mittel-, Zeige- und kleinem Finger;
// seite 'R' | 'L'; tiefe (m) = Handflächenmitte liegt so weit unter der Knochenebene (zur Handfläche hin); anteil = Lage zwischen Handgelenk und Mittelfinger-Grundgelenk.
export function handRahmen(hand, mittel, zeige, klein, seite, { tiefe = 0.012, anteil = 0.72, name = 'Handrahmen_' + seite } = {}) {
  hand.updateWorldMatrix(true, true);
  const h = hand.getWorldPosition(new THREE.Vector3()), m = mittel.getWorldPosition(new THREE.Vector3()), i = zeige.getWorldPosition(new THREE.Vector3()), k = klein.getWorldPosition(new THREE.Vector3());
  const X = m.clone().sub(h).normalize(), Y = i.sub(k); Y.addScaledVector(X, -Y.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y), o = h.clone().lerp(m, anteil).addScaledVector(Z, seite === 'L' ? tiefe : -tiefe);
  const welt = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(o), lokal = new THREE.Matrix4().copy(hand.matrixWorld).invert().multiply(welt);
  const s = new THREE.Object3D(); s.name = name; lokal.decompose(s.position, s.quaternion, s.scale); hand.add(s); s.updateWorldMatrix(false, false);
  return s;
}

// Drehung des Stützhand-Rahmens im Waffenrahmen. 'unter': Langwaffe, die Hand trägt den Vorderschaft von unten (Handfläche nach oben, leicht nach rechts gekippt, Finger quer nach rechts-vorn,
// Daumen nach vorn); 'seite': Pistole, die Stützhand legt sich von links um die Waffenhand (Handfläche nach rechts, Finger nach vorn-unten, Daumen oben).
const basisQuat = (X, Y) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y)));
export const STUETZ = {
  unter: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 22 * GRAD).multiply(basisQuat(new THREE.Vector3(Math.sin(20 * GRAD), 0, Math.cos(20 * GRAD)), new THREE.Vector3(Math.cos(20 * GRAD), 0, -Math.sin(20 * GRAD)))),
  seite: basisQuat(new THREE.Vector3(Math.cos(35 * GRAD), -Math.sin(35 * GRAD), 0), new THREE.Vector3(Math.sin(35 * GRAD), Math.cos(35 * GRAD), 0)),
};

// Weltlage (Punkt und Drehung ohne Größe) für den Rahmen der Waffenhand: Punkt `griff` der Waffe, Drehung = Waffe · dreh⁻¹. waffe.userData: griffP (Vector3), dreh (Quaternion)
export function griffZiel(waffe, pos, quat) {
  waffe.matrixWorld.decompose(_s, quat, _s);
  pos.copy(waffe.userData.griffP).applyMatrix4(waffe.matrixWorld); quat.multiply(_q.copy(waffe.userData.dreh).invert());
}
// … und für die Stützhand: Punkt `vorder` (um `zurueck` m entlang des Laufs zum Griff hin verschoben), Drehung = Waffe · STUETZ[art]
export function stuetzZiel(waffe, art, pos, quat, zurueck = 0, versatz = null) {
  waffe.matrixWorld.decompose(_s, quat, _s);
  pos.copy(waffe.userData.vorder); if (versatz) pos.add(versatz); pos.x -= zurueck / (_s.x || 1); pos.applyMatrix4(waffe.matrixWorld); quat.multiply(art?.isQuaternion ? art : STUETZ[art] ?? STUETZ.unter);
}
// Eigener Stützhand-Rahmen im Waffenrahmen aus Fingerrichtung und Handflächen-Richtung (linke Hand: Z zeigt aus der Handfläche); Ego-Ansicht, daten/egolage.json
export function stuetzQuat(finger, flaeche) {
  const X = new THREE.Vector3(...finger).normalize(), Z = new THREE.Vector3(...flaeche); Z.addScaledVector(X, -Z.dot(X)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new THREE.Vector3().crossVectors(Z, X), Z));
}
// Schläger-Schwung (schwung.mjs): Drehung der Waffe aus der Richtung zum dicken Ende (+x) und der Fingerrichtung der greifenden Hände (die Finger zeigen nach Waffen-unten)
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _bm = new THREE.Matrix4();
export function schlaegerQuat(richtung, finger, quat) {
  _x.copy(richtung).normalize(); _y.copy(finger).negate(); _y.addScaledVector(_x, -_y.dot(_x));
  if (_y.lengthSq() < 1e-6) _y.set(0, 0, 1).addScaledVector(_x, -_x.z);
  _y.normalize(); return quat.setFromRotationMatrix(_bm.makeBasis(_x, _y, _z.crossVectors(_x, _y)));
}
export const HAND_ABSTAND = 0.085;   // m zwischen den Handflächen am Griff
// … und das Ziel der zweiten (linken) Hand unterhalb der Waffenhand, zum Knauf hin, von der anderen Seite
export function zweitGriffZiel(waffe, abstand, pos, quat) {
  waffe.matrixWorld.decompose(_s, quat, _s); const g = waffe.userData.griffP;
  pos.set(g.x - abstand / (_s.x || 1), g.y, -g.z).applyMatrix4(waffe.matrixWorld); quat.multiply(_q.copy(waffe.userData.dreh).invert());
}
// Waffenlage (Welt) aus der Hand: die Waffe sitzt so, dass ihr Griffpunkt im Rahmen der Waffenhand liegt (Gegenstück zu griffZiel). Ergebnis in pos/quat (ohne Größe).
export function waffeAusHand(rahmen, waffe, pos, quat, skala = 1) {
  rahmen.updateWorldMatrix(true, false); rahmen.matrixWorld.decompose(pos, quat, _s);
  quat.multiply(waffe.userData.dreh); pos.sub(_s.copy(waffe.userData.griffP).multiplyScalar(skala).applyQuaternion(quat));
}

// Ober- und Unterarm so beugen, dass das Handgelenk (jetzt bei C) auf T liegt; pol = Richtung, in die der Ellbogen weist. Reicht der Arm nicht, bleibt er gestreckt in Richtung T.
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _qd = new THREE.Quaternion();
export function armBeugen(arm, unter, handgelenk, T, pol) {
  arm.getWorldPosition(_A); unter.getWorldPosition(_B); _C.copy(handgelenk);
  const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C), r = zweiKnochenIK(_A.toArray(), l1, l2, T.toArray(), pol.toArray());
  _E.fromArray(r.ellbogen); _H.fromArray(r.hand);
  weltDrehen(arm, _qd.setFromUnitVectors(_u.copy(_B).sub(_A).normalize(), _v.copy(_E).sub(_A).normalize()));
  unter.getWorldPosition(_B); _C.sub(_A).applyQuaternion(_qd).add(_A);   // Handgelenk ist mit dem Oberarm mitgedreht
  weltDrehen(unter, _qd.setFromUnitVectors(_u.copy(_C).sub(_B).normalize(), _v.copy(_H).sub(_B).normalize()));
  return r.erreicht;
}

// Ganzer Arm einer Figur: Handrahmen `rahmen` (Kind von hand) soll die Weltlage (zielPos, zielQuat) annehmen. gewicht 0..1 blendet zwischen der Pose aus dem Clip und dem Ziel.
const _zq = new THREE.Quaternion(), _T = new THREE.Vector3(), _hw = new THREE.Vector3(), _q0 = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], _kn = new THREE.Vector3(), _ua = new THREE.Vector3(), _ha = new THREE.Vector3();
export function armAnZiel({ arm, unter, hand, rahmen }, zielPos, zielQuat, pol, gewicht = 1, maxKnick = null) {
  if (gewicht <= 0.001) return;
  _q0[0].copy(arm.quaternion); _q0[1].copy(unter.quaternion); _q0[2].copy(hand.quaternion);
  hand.updateWorldMatrix(true, false); hand.matrixWorld.decompose(_hw, _q, _s);
  _zq.copy(zielQuat).multiply(_q.copy(rahmen.quaternion).invert());   // gewünschte Weltdrehung des Handknochens
  _T.copy(rahmen.position).multiply(_s).applyQuaternion(_zq).negate().add(zielPos);   // Handgelenk = Ziel − gedrehter Versatz Handgelenk → Handfläche
  armBeugen(arm, unter, _hw, _T, pol);
  // Handgelenk höchstens maxKnick (rad) gebeugt: die Hand dreht sich so weit zum Unterarm zurück, die Handfläche bleibt am Ziel (25.12.: beim Rennen mit dem Gewehr vor der Brust waren es links 82–102°)
  for (let i = 0; maxKnick && i < 4; i++) {
    unter.getWorldPosition(_kn); hand.getWorldPosition(_hw); _ua.subVectors(_hw, _kn).normalize(); _ha.copy(rahmen.position).applyQuaternion(_zq).normalize();
    const zuviel = _ua.angleTo(_ha) - maxKnick; if (zuviel < 0.01) break;
    _zq.premultiply(_q.setFromAxisAngle(_kn.crossVectors(_ha, _ua).normalize(), zuviel)); _T.copy(rahmen.position).multiply(_s).applyQuaternion(_zq).negate().add(zielPos); armBeugen(arm, unter, _hw, _T, pol);
  }
  weltQuatSetzen(hand, _zq);
  if (gewicht < 0.999) { arm.quaternion.copy(_q0[0].slerp(arm.quaternion, gewicht)); unter.quaternion.copy(_q0[1].slerp(unter.quaternion, gewicht)); hand.quaternion.copy(_q0[2].slerp(hand.quaternion, gewicht)); arm.updateWorldMatrix(false, true); }
}

// Fingerketten für ein beliebiges Skelett: namen = { daumen: [Knochen…], zeige: […], … } (Grund- bis Endglied), n = Richtung zur Handfläche (Welt, Ruhepose).
// Ergebnis wie sockets.fingerVorbereiten (für sockets.fingerAnwenden): je Glied Ruhedrehung, Beugeachse im Gelenkrahmen, größter Winkel.
const MAX_GRAD = { daumen: [25, 35, 45], zeige: [75, 95, 60], mittel: [75, 95, 60], ring: [75, 95, 60], klein: [75, 95, 60] };
export function fingerKetten(finger, n) {
  const ketten = {}, w = k => k.getWorldPosition(new THREE.Vector3());
  for (const [f, knochen] of Object.entries(finger)) {
    if (knochen.some(k => !k)) continue;
    const pos = knochen.map(w), z = knochen.length, spitze = knochen[z - 1].children[0];
    pos.push(spitze ? w(spitze) : pos[z - 1].clone().add(pos[z - 1].clone().sub(pos[z - 2])));
    ketten[f] = knochen.map((k, i) => {
      const d = pos[i + 1].clone().sub(pos[i]).normalize(), achse = new THREE.Vector3().crossVectors(d, n);
      if (achse.lengthSq() < 1e-8) achse.set(0, 0, 1); achse.normalize(); k.getWorldQuaternion(_q);
      return { knochen: k, ruhe: k.quaternion.clone(), achse: achse.applyQuaternion(_q.invert()), max: MAX_GRAD[f][i] * GRAD };
    });
  }
  // Daumen anlegen (Faust): das Grundglied dreht zusätzlich quer zur Hand, bis der Daumen zum Mittelglied des Zeigefingers zeigt (DAUMEN_QUER-Anteil des Winkels);
  // genutzt nur, wenn der Griff `daumenQuer` setzt (sockets.fingerAnwenden). Achse und Winkel aus dem Skelett in Ruhepose, im Gelenkrahmen gespeichert.
  const d0 = finger.daumen, z0 = finger.zeige;
  if (ketten.daumen && z0?.[1] && d0[1]) {
    const a = w(d0[0]), dir = w(d0[1]).sub(a).normalize(), ziel = w(z0[1]).sub(a).normalize(), achse = new THREE.Vector3().crossVectors(dir, ziel);
    if (achse.lengthSq() > 1e-8) { d0[0].getWorldQuaternion(_q); ketten.daumen[0].quer = { achse: achse.normalize().applyQuaternion(_q.invert()), max: Math.acos(Math.max(-1, Math.min(1, dir.dot(ziel)))) * DAUMEN_QUER }; }
    // vordere Daumenglieder: in der Faust quer über die Finger beugen (Richtung kleiner Finger) statt zur Handfläche
    const quer = finger.klein?.[0] ? w(finger.klein[0]).sub(w(z0[0])).normalize() : null;
    if (quer) for (let i = 1; i < ketten.daumen.length; i++) {
      const k = d0[i], di = (d0[i + 1] ? w(d0[i + 1]) : w(k).add(w(k).sub(w(d0[i - 1])))).sub(w(k)).normalize(), ax = new THREE.Vector3().crossVectors(di, quer);
      if (ax.lengthSq() > 1e-8) { k.getWorldQuaternion(_q); ketten.daumen[i].querBeuge = ax.normalize().applyQuaternion(_q.invert()); }
    }
  }
  return ketten;
}
const DAUMEN_QUER = 1;
