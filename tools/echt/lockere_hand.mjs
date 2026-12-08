// Lockere Hand (ohne Waffe): Beugung je Fingergelenk, Finger etwas zusammengeführt. Skelett wie retarget.mjs `skelett` mit kanonischen Mixamo-Namen (LeftHandIndex1 …).
// Gebraucht von figur_bauen.mjs (Helden) und tools/menschen_bauen.mjs (Menschen der Stadt).
import * as THREE from 'three';
import { fk, ruhe } from './retarget.mjs';
const LOCKER = { Index: [10, 18, 10], Middle: [14, 22, 12], Ring: [17, 26, 14], Pinky: [20, 28, 16], Thumb: [0, 8, 12] };   // Beugung je Gelenk in Grad
const ZUSAMMEN = { Index: 0.6, Middle: 0, Ring: 0.6, Pinky: 0.65, Thumb: 0.3 };   // Anteil, um den die Spreizung zum Mittelfinger (Daumen: zum Zeigefinger) zurückgeht
// anteil: nur ein Teil der Beugung (Rocketbox-Hände sind schon in der Bindepose leicht gekrümmt, tools/menschen_bauen.mjs)
export function lockereHand(sk, anteil = 1) {
  const aus = new Map(), w = fk(sk, ruhe(sk)), ort = n => w[sk.nach.get(n)]?.t, richt = (a, b) => ort(a) && ort(b) ? ort(b).clone().sub(ort(a)).normalize() : null;
  for (const seite of ['Left', 'Right']) {
    const H = seite + 'Hand', mitte = ort(H + 'Middle1') ? 'Middle' : 'Index', X = richt(H, H + mitte + '1'); if (!X) continue;
    // Handfläche aus den Fingergrundgelenken (wie griffik.handRahmen): quer = zur Daumenseite
    const quer = richt(H + (ort(H + 'Pinky1') ? 'Pinky1' : 'Index1'), H + (ort(H + 'Pinky1') ? 'Index1' : 'Thumb1')); if (!quer) continue;
    quer.addScaledVector(X, -quer.dot(X)).normalize();
    const flaeche = new THREE.Vector3().crossVectors(X, quer).multiplyScalar(seite === 'Left' ? 1 : -1);
    for (const [f, winkel] of Object.entries(LOCKER)) {
      const d1 = richt(H + f + '1', H + f + '2'), bezug = f === 'Thumb' ? richt(H + 'Index1', H + 'Index2') : richt(H + mitte + '1', H + mitte + '2'); if (!d1) continue;
      const neu = bezug ? d1.clone().lerp(bezug, ZUSAMMEN[f]).normalize() : d1.clone(), zusammen = new THREE.Quaternion().setFromUnitVectors(d1, neu);
      const zur = f === 'Thumb' ? flaeche.clone().sub(quer).normalize() : flaeche;
      [1, 2, 3].forEach((g, j) => {
        const i = sk.nach.get(H + f + g); if (i === undefined) return;
        const k = sk.nach.get(H + f + (g + 1)), d = (k !== undefined ? richt(H + f + g, H + f + (g + 1)) : richt(H + f + (g - 1), H + f + g)) ?? neu, ax = new THREE.Vector3().crossVectors(d.applyQuaternion(zusammen), zur);
        const rw = new THREE.Quaternion(); if (ax.length() > 1e-4) rw.setFromAxisAngle(ax.normalize(), winkel[j] * anteil * Math.PI / 180);
        if (g === 1) rw.multiply(zusammen);   // erst zusammenführen, dann beugen
        aus.set(sk.liste[i].name, sk.liste[i].r.clone().multiply(w[i].r.clone().invert().multiply(rw).multiply(w[i].r)));
      });
    }
  }
  return aus;
}
