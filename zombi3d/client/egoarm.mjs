// Ego-Arme (E14): Armkette des Viewmodels vom Handgelenk aus rückwärts legen. Schulter und Oberarm sind nicht zu sehen, deshalb braucht es keine IK mit fester Schulter:
// Die Hand steht fest (Handrahmen am Griffpunkt), der Unterarm läuft in eine Wunschrichtung dorthin und dreht sich um seine Achse GENAU mit der Hand (Swing-Twist: nur Abknicken,
// keine Verdrehung am Handgelenk – sonst schnürt die Haut dort ein), der Ellbogen wird entsprechend gesetzt, der Oberarm führt von dort nach unten-hinten aus dem Bild und rollt mit.
import * as THREE from 'three';
import { weltQuatSetzen, weltPosSetzen } from './griffik.mjs';

const GRAD = Math.PI / 180, OBEN = { R: new THREE.Vector3(-0.15, 0.75, -0.65).normalize(), L: new THREE.Vector3(0.15, 0.75, -0.65).normalize() };   // Schulter → Ellbogen (Kamerakoordinaten)
const _hq = new THREE.Quaternion(), _d = new THREE.Quaternion(), _qu = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _s = new THREE.Quaternion(), _i = new THREE.Quaternion();
const _T = new THREE.Vector3(), _E = new THREE.Vector3(), _gerade = new THREE.Vector3(), _richtung = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _sk = new THREE.Vector3();

// Ruhepose merken. a = { clav, arm, unter, ende, ctrl, hand, rahmen } (Seite = Endung des Handrahmen-Namens)
export function armVorbereiten(a) {
  a.clav.updateWorldMatrix(true, true); a.hand.updateWorldMatrix(true, false);
  const A = a.arm.getWorldPosition(new THREE.Vector3()), E = a.unter.getWorldPosition(new THREE.Vector3()), H = a.ende.getWorldPosition(new THREE.Vector3());
  a.seite = a.rahmen.name.slice(-1);
  a.ruhe = { arm: a.arm.getWorldQuaternion(new THREE.Quaternion()), unter: a.unter.getWorldQuaternion(new THREE.Quaternion()), hand: a.hand.getWorldQuaternion(new THREE.Quaternion()),
    ober: E.clone().sub(A).normalize(), achse: H.clone().sub(E).normalize(), l1: A.distanceTo(E), l2: E.distanceTo(H), skala: a.unter.scale.clone() };
  return a;
}

// Handrahmen auf (pos, quat) setzen. wahl = { arm: Wunschrichtung Ellbogen → Handgelenk, knick: Grenzwinkel (Grad) zum geraden Handgelenk, streck: Länge des Unterarms }
export function armLegen(a, pos, quat, wahl) {
  const r = a.ruhe, streck = wahl.streck ?? 1;
  a.hand.getWorldScale(_sk); _hq.copy(quat).multiply(_i.copy(a.rahmen.quaternion).invert());   // Weltdrehung des Handknochens
  _T.copy(a.rahmen.position).multiply(_sk).applyQuaternion(_hq).negate().add(pos);   // Handgelenk = Ziel − gedrehter Versatz Handgelenk → Handfläche
  _d.copy(_hq).multiply(_i.copy(r.hand).invert()); _gerade.copy(r.achse).applyQuaternion(_d);   // Unterarm, wenn das Handgelenk wie in der Ruhepose stünde
  _richtung.fromArray(wahl.arm).normalize();
  const winkel = _gerade.angleTo(_richtung), max = wahl.knick * GRAD;
  if (winkel > max) { _i.identity().slerp(_s.setFromUnitVectors(_gerade, _richtung), max / winkel); _richtung.copy(_gerade).applyQuaternion(_i); }   // erst die Drehung, dann das Ziel überschreiben
  _qu.setFromUnitVectors(_gerade, _richtung).multiply(_d).multiply(r.unter);
  _E.copy(_T).addScaledVector(_richtung, -r.l2 * streck);
  // Oberarm: rollt mit dem Unterarm, knickt am Ellbogen nur ab
  _d.copy(_qu).multiply(_i.copy(r.unter).invert()); _v.copy(r.ober).applyQuaternion(_d);
  const ober = OBEN[a.seite];
  _qa.setFromUnitVectors(_v, ober).multiply(_d).multiply(r.arm);
  a.unter.scale.copy(r.skala); a.unter.scale.y *= streck;   // Längsachse des Knochens ist +y; die Hand hängt nicht daran
  a.clav.updateWorldMatrix(true, true);
  _v.copy(_E).addScaledVector(ober, -r.l1).sub(a.arm.getWorldPosition(_p)).add(a.clav.getWorldPosition(_p)); weltPosSetzen(a.clav, _v);
  weltQuatSetzen(a.arm, _qa); weltQuatSetzen(a.unter, _qu);
  weltPosSetzen(a.ctrl, _T); weltQuatSetzen(a.hand, _hq);
}

// Handgelenk gegenüber der Ruhepose: Drehung Unterarm → Hand zerlegt in Verdrehung um die Unterarmachse und Abknicken (Grad)
export function armMessen(a) {
  const r = a.ruhe, u = a.unter.getWorldQuaternion(new THREE.Quaternion()).multiply(r.unter.clone().invert()), rel = u.invert().multiply(a.hand.getWorldQuaternion(new THREE.Quaternion()).multiply(r.hand.clone().invert()));
  const p = r.achse.x * rel.x + r.achse.y * rel.y + r.achse.z * rel.z, dreh = 2 * Math.atan2(Math.abs(p), Math.abs(rel.w));
  const knick = r.achse.angleTo(r.achse.clone().applyQuaternion(rel));
  return { dreh: dreh / GRAD, knick: knick / GRAD };
}
