// 10.12. Gregor (Fotos einer Boxerfaust): Ego-Fäuste fest geschlossen – die vier Finger ganz eingerollt, Spitzen im Handballen, der Daumen quer über den Mittelgliedern
// von Zeige- und Mittelfinger. Vorher übernahmen die Hände die Fingerhaltung aus dem Clip „Block_Loop“ (halb offen wie Krallen, Daumen seitlich).
// Gerechnet wird einmal beim Laden im Weltraum der Hand (Rigify-Skelett des Ego-Pakets: DEF-f_<finger>0<n><Seite>, DEF-thumb0<n><Seite>, Knochen zeigen entlang lokal +y);
// zurück kommen die lokalen Drehungen, die egopaket.mjs nach jedem Mixer-Schritt setzt (fest). Unabhängig von der Handlage, weil nur die Finger relativ zur Hand gedreht werden.
import * as THREE from 'three';

const GRAD = Math.PI / 180;
// Beugung je Gelenk in Grad (Grund-, Mittel-, Endgelenk), kleiner Finger etwas mehr (er liegt tiefer im Ballen)
export const FAUST_WINKEL = { index: [88, 100, 62], middle: [90, 100, 62], ring: [92, 100, 62], pinky: [95, 100, 62] };
// Daumen quer vor der Fingerreihe: sein Grundgelenk (Ende von thumb01) liegt vor dem Mittelglied des Zeigefingers (mitte = Anteil der Gliedlänge, vor/aussen in Längen des
// Zeigefinger-Grundglieds nach vorn bzw. zur Daumenseite), die beiden vorderen Glieder laufen quer Richtung kleiner Finger, um hoch (Grad) zu den Knöcheln geneigt, und knicken um knick (Grad) zur Handfläche ab
export const DAUMEN = { mitte: 0.65, vor: 0.25, aussen: 0.15, knick: [12, 35], hoch: 0 };
// ik: Knickpunkt (Anfang des Daumen-Endglieds) per CCD neben das Mittelglied des Zeigefingers legen (spitze: Anteil des Mittelglieds ab dessen Anfang; seit: zur
// Daumenseite, auf: über die Fingeroberfläche, beides in Längen des Zeigefinger-Grundglieds), das Endglied läuft dann quer (hoch/knick in Grad). Ersetzt den Weg oben,
// der bei Armen scheitert, deren Daumengrundglied nicht bis vor die Finger reicht (z. B. egoarme_arm5).
export const DAUMEN_IK = { an: true, spitze: 0.7, seit: 0, auf: 0.2, hoch: 0, knick: 10 };
export const SPREIZ = { index: 10, middle: 2, ring: -6, pinky: -14 };   // Grad zur Seite (+ Richtung kleiner Finger), damit die eingerollten Finger ohne Lücken aneinander liegen
const FINGER = ['index', 'middle', 'ring', 'pinky'], SEITE = new WeakMap();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion();

const knochen = (szene, n) => { let r = null; szene.traverse(o => { if (!r && o.isBone && new RegExp(`^${n}(_\\d+)?$`).test(o.name)) r = o; }); return r; };
const ort = (k, v = new THREE.Vector3()) => k.getWorldPosition(v);
const richtung = (k, v = new THREE.Vector3()) => v.set(0, 1, 0).applyQuaternion(k.getWorldQuaternion(_q)).normalize();
// Knochen in Weltrichtung d drehen (kürzeste Drehung seiner +y-Achse)
function zeigen(k, d) {
  const qd = _p.setFromUnitVectors(richtung(k, _c), d);
  k.getWorldQuaternion(_q).premultiply(qd); const qe = k.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  k.quaternion.copy(qe.multiply(_q)); k.updateWorldMatrix(false, true);
}

// seite 'L' | 'R', vorsatz der Knochennamen ('DEF-' im Ego-Paket, '' bei den gerechneten Ego-Armen aus egosicht.mjs); gibt [[Knochen, lokale Drehung], …] zurück (leer, wenn das Skelett nicht passt)
export function faustBallen(szene, seite, vorsatz = 'DEF-') {
  const k = n => knochen(szene, `${vorsatz}${n}${seite}`);
  const f = Object.fromEntries(FINGER.map(n => [n, [1, 2, 3].map(i => k(`f_${n}0${i}`))])), daumen = [1, 2, 3].map(i => k(`thumb0${i}`));
  if (![...Object.values(f).flat(), ...daumen].every(Boolean)) return [];
  szene.updateMatrixWorld(true);
  // Handrahmen: vorn = Grundgelenke entlang, quer = Zeige- → kleiner Finger; Handfläche = senkrecht dazu, Seite aus der Lage des Daumens (er sitzt auf der Seite der Handfläche)
  const grund = FINGER.map(n => ort(f[n][0])), mitte = grund[1].clone().add(grund[2]).multiplyScalar(0.5);
  const quer = grund[3].clone().sub(grund[0]).normalize(), basis = mitte.clone().sub(ort(f.middle[0].parent.parent)).normalize();
  const vor = basis.addScaledVector(quer, -basis.dot(quer)).normalize();
  const flaeche = new THREE.Vector3().crossVectors(vor, quer), hand = f.middle[0].parent.parent;
  if (!SEITE.has(hand)) SEITE.set(hand, ort(daumen[1], _a).sub(mitte).dot(flaeche) < 0 ? -1 : 1);   // beim ersten Mal (Ruhepose) gemessen: später liegt der Daumen schon vorn
  flaeche.multiplyScalar(SEITE.get(hand));
  // Finger einrollen: jedes Glied um die Achse quer zur Fingerrichtung zur Handfläche hin
  for (const n of FINGER) {
    const g = f[n], los = ort(g[0]).sub(ort(g[0].parent)).normalize().applyAxisAngle(flaeche, SPREIZ[n] * GRAD * SEITE.get(hand)), achse = new THREE.Vector3().crossVectors(los, flaeche).normalize();
    let w = 0;
    for (let i = 0; i < 3; i++) { w += FAUST_WINKEL[n][i] * GRAD; zeigen(g[i], los.clone().applyAxisAngle(achse, w)); }
  }
  // Daumen: Grundglied zielt auf den Punkt vor dem Zeigefinger-Mittelglied, die vorderen Glieder liegen quer
  const L1 = ort(f.index[0]).distanceTo(ort(f.index[1])), mittel = f.index[1];   // Längen im Weltraum (manche Arme sind im Skelett skaliert)
  const gelenk = ort(mittel).addScaledVector(richtung(mittel, _b), ort(mittel).distanceTo(ort(f.index[2])) * DAUMEN.mitte).addScaledVector(vor, L1 * DAUMEN.vor).addScaledVector(quer, -L1 * DAUMEN.aussen);
  zeigen(daumen[0], gelenk.sub(ort(daumen[0])).normalize());
  const knickAchse = new THREE.Vector3().crossVectors(quer, flaeche).normalize();
  const hochAchse = new THREE.Vector3().crossVectors(quer, vor).normalize();   // dreht „quer“ zu den Knöcheln hin (reicht das Grundglied nicht bis zum Zielpunkt, läuft der Daumen schräg hinauf)
  for (let i = 1; i < 3; i++) zeigen(daumen[i], quer.clone().applyAxisAngle(hochAchse, DAUMEN.hoch * GRAD * (i === 1 ? 1 : 0.4)).applyAxisAngle(knickAchse, DAUMEN.knick[i - 1] * GRAD));
  if (DAUMEN_IK.an) {   // wie auf Gregors Boxer-Fotos: Grundglieder steigen seitlich am Zeigefinger auf, das Endglied liegt quer über den Mittelgliedern
    const k = ort(f.index[1]).lerp(ort(f.index[2]), DAUMEN_IK.spitze).addScaledVector(quer, -L1 * DAUMEN_IK.seit).addScaledVector(flaeche, L1 * DAUMEN_IK.auf);
    for (let it = 0; it < 20; it++) for (let i = 1; i >= 0; i--) {   // CCD: Anfang des Endglieds auf den Knickpunkt k
      const o = ort(daumen[i]), a = ort(daumen[2], _c).sub(o).normalize(), z = k.clone().sub(o).normalize(); if (a.dot(z) > 0.99999) continue;
      daumen[i].getWorldQuaternion(_q).premultiply(_p.setFromUnitVectors(a, z));
      daumen[i].quaternion.copy(daumen[i].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(_q)); daumen[i].updateWorldMatrix(false, true);
    }
    zeigen(daumen[2], quer.clone().applyAxisAngle(hochAchse, DAUMEN_IK.hoch * GRAD).applyAxisAngle(knickAchse, DAUMEN_IK.knick * GRAD));
  }
  return [...Object.values(f).flat(), ...daumen].map(b => [b, b.quaternion.clone()]);
}
