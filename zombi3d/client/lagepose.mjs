// 0.72.1 Knien und Liegen mit Waffe im Anschlag (Gegnersoldaten): Es gibt dafür keine Clips, die Haltung entsteht aus der stehenden Zielpose.
// Nach Mixer und haltungAnwenden aufrufen. Kniend: Körper absenken, Beine per Zwei-Knochen-IK (linker Fuß vorn, rechtes Knie am Boden).
// Liegend: Figur nach vorn kippen, Brust und Kopf anheben, beide Hände mit der Drehung der Zielpose vor die Schultern holen – die Waffe zeigt weiter nach vorn.
import * as THREE from 'three';
import { zweiKnochenIK } from './ik.mjs';
import { weltDrehen, weltQuatSetzen } from './griffik.mjs';
import { knochenStd } from './sockets.mjs';

const NAMEN = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'];
export const knochen = fig => fig.lageKnochen ??= Object.fromEntries(NAMEN.map(n => [n, knochenStd(fig.gruppe, n)]));
export const ort = b => b.getWorldPosition(new THREE.Vector3());
const q = new THREE.Quaternion();
// Knochen `von` so drehen, dass die Richtung zu seinem Kind `nach` auf `ziel` zeigt
function richten(von, nach, ziel) {
  const a = ort(von), ist = ort(nach).sub(a).normalize(), soll = ziel.clone().sub(a).normalize();
  weltDrehen(von, q.setFromUnitVectors(ist, soll).clone());
}
export function glied(oben, mitte, ende, ziel, pol) {
  if (!oben || !mitte || !ende) return;
  const a = ort(oben), m = ort(mitte), e = ort(ende), r = zweiKnochenIK(a.toArray(), a.distanceTo(m), m.distanceTo(e), ziel.toArray(), pol.toArray());
  richten(oben, mitte, new THREE.Vector3(...r.ellbogen)); richten(mitte, ende, new THREE.Vector3(...r.hand));
}

// lage: 0 stehen, 1 knien, 2 liegen; y = Boden, blick = Richtung der Figur
// 0.99.22 zielBlick: Richtung von Gewehr und Oberkörper (liegend bis LIEGT_DREH_FREI neben der Körperrichtung blick, client/figur.mjs setzePose)
export function lagePose(fig, lage, y, blick, zielBlick = blick) {
  const g = fig.gruppe; g.rotation.order = 'YXZ';
  if (g.rotation.x) g.rotation.x = 0;
  if (!lage || !fig.mixer) return;
  const k = knochen(fig); if (!k.RightUpLeg || !k.Hand_R) return;
  const s = g.scale.y, vor = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), links = new THREE.Vector3(Math.cos(blick), 0, -Math.sin(blick)), hoch = new THREE.Vector3(0, 1, 0);
  const punkt = (basis, v, l, h) => basis.clone().addScaledVector(vor, v * s).addScaledVector(links, l * s).setY(y + h * s);
  g.updateMatrixWorld(true);
  if (lage === 1) {
    g.position.y = y - 0.46 * s; g.updateMatrixWorld(true);
    const r = ort(k.RightUpLeg), l = ort(k.LeftUpLeg);
    glied(k.LeftUpLeg, k.LeftLeg, k.LeftFoot, punkt(l, 0.36, 0.03, 0.09), vor.clone().add(hoch));
    glied(k.RightUpLeg, k.RightLeg, k.RightFoot, punkt(r, -0.46, -0.03, 0.12), vor.clone().sub(hoch.clone().multiplyScalar(2.2)));
    return;
  }
  const haende = [k.Hand_R, k.Hand_L].map(h => h.getWorldQuaternion(new THREE.Quaternion()));
  g.rotation.x = 1.46; g.position.addScaledVector(vor, -0.95 * s); g.position.y = y + 0.17 * s; g.updateMatrixWorld(true);
  const quer = links.clone().negate();   // Drehachse quer zur Figur: positiv = nach vorn neigen
  const neigen = (n, w) => k[n] && weltDrehen(k[n], q.setFromAxisAngle(quer, -w).clone());
  neigen('Spine1', -0.16); neigen('Spine2', -0.16); neigen('Neck', -0.4); neigen('Head', -0.45);
  let dz = zielBlick - blick; dz = Math.atan2(Math.sin(dz), Math.cos(dz));
  if (Math.abs(dz) > 0.01) {   // 0.99.22 Oberkörper zum Ziel drehen (um die Senkrechte), Arme danach in Zielrichtung
    for (const n of ['Spine1', 'Spine2']) if (k[n]) weltDrehen(k[n], q.setFromAxisAngle(hoch, dz * 0.5).clone());
    vor.set(Math.sin(zielBlick), 0, Math.cos(zielBlick)); links.set(Math.cos(zielBlick), 0, -Math.sin(zielBlick));
  }
  const rechts = ort(k.UpperArm_R), hand = punkt(rechts, 0.24, 0.1, 0.24);
  glied(k.UpperArm_R, k.Forearm_R, k.Hand_R, hand, links.clone().negate().sub(hoch)); weltQuatSetzen(k.Hand_R, haende[0]);
  glied(k.UpperArm_L, k.Forearm_L, k.Hand_L, punkt(ort(k.Hand_R), 0.25, 0.04, 0.23), links.clone().sub(hoch)); weltQuatSetzen(k.Hand_L, haende[1]);
}
