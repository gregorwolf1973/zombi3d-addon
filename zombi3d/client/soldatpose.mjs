// 0.91.0 Haltungen der Soldaten aus dem Code (die Quaternius-Figuren haben dafür keine Clips), nach Mixer und haltungAnwenden aufrufen:
// - weicheLage: Knien und Liegen mit Übergang (Gregor: „Hinlegen/Aufstehen mit Übergang“). Gewichte 0…1 laufen in LAGE_ZEIT s hin; wer sich hinlegt
//   oder aufsteht, geht dabei über das Knie. Gemischt wird zwischen der stehenden Pose und den fertigen Posen aus lagePose (client/lagepose.mjs).
// - duckGehen: geduckt gehen – Körper etwas tiefer, Füße bleiben, wo der Gehen-Clip sie hinsetzt (Zwei-Knochen-IK beugt die Knie), Rücken rund nach vorn, Schultern hoch,
//   Kopf schaut weiter nach vorn, Waffe tief im Anschlag.
// - handAufSchulter: Angriffstrupp in der Reihe – die Stützhand liegt auf der Schulter des Vordermanns.
import * as THREE from 'three';
import { zweiKnochenIK } from './ik.mjs';
import { weltDrehen, weltQuatSetzen } from './griffik.mjs';
import { knochenStd } from './sockets.mjs';
import { lagePose } from './lagepose.mjs';
import { LAGE_ZEIT, DUCK, SCHULTER, naeher, lageGewichte, vordermann, animDarstellung } from './soldatlogik.mjs';
export { LAGE_ZEIT, DUCK, SCHULTER, naeher, lageGewichte, vordermann, animDarstellung };

const NAMEN = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'];
const knochen = fig => fig.poseKnochen ??= Object.fromEntries(NAMEN.map(n => [n, knochenStd(fig.gruppe, n)]));
const ort = (b, v = new THREE.Vector3()) => b.getWorldPosition(v);
const q = new THREE.Quaternion(), _a = new THREE.Vector3(), _m = new THREE.Vector3(), _e = new THREE.Vector3();

function richten(von, nach, ziel) {
  const a = ort(von), ist = ort(nach).sub(a).normalize(), soll = ziel.clone().sub(a).normalize();
  weltDrehen(von, q.setFromUnitVectors(ist, soll).clone());
}
function glied(oben, mitte, ende, ziel, pol) {
  if (!oben || !mitte || !ende) return;
  ort(oben, _a); ort(mitte, _m); ort(ende, _e);
  const r = zweiKnochenIK(_a.toArray(), _a.distanceTo(_m), _m.distanceTo(_e), ziel.toArray(), pol.toArray());
  richten(oben, mitte, new THREE.Vector3(...r.ellbogen)); richten(mitte, ende, new THREE.Vector3(...r.hand));
}
const merken = (fig, k) => ({ q: NAMEN.map(n => k[n]?.quaternion.clone()), p: fig.gruppe.position.clone(), rx: fig.gruppe.rotation.x });
function herstellen(fig, k, s) { NAMEN.forEach((n, i) => s.q[i] && k[n].quaternion.copy(s.q[i])); fig.gruppe.position.copy(s.p); fig.gruppe.rotation.x = s.rx; fig.gruppe.updateMatrixWorld(true); }


// Mischung aus Stehen, Knien (wk) und Liegen (wl)
export function weicheLage(fig, wk, wl, y, blick, zielBlick = blick) {
  const g = fig.gruppe; g.rotation.order = 'YXZ'; if (g.rotation.x) g.rotation.x = 0;
  if (wk < 0.002 && wl < 0.002) return;
  if (!fig.mixer) return;
  if (wk > 0.998 && wl < 0.002) return lagePose(fig, 1, y, blick);
  if (wl > 0.998) return lagePose(fig, 2, y, blick, zielBlick);
  const k = knochen(fig); if (!k.RightUpLeg || !k.Hand_R) return;
  g.updateMatrixWorld(true);
  const steh = merken(fig, k);
  let kn = null, li = null;
  if (wk > 0.002) { lagePose(fig, 1, y, blick); kn = merken(fig, k); herstellen(fig, k, steh); }
  if (wl > 0.002) { lagePose(fig, 2, y, blick, zielBlick); li = merken(fig, k); herstellen(fig, k, steh); }
  NAMEN.forEach((n, i) => {
    const b = k[n]; if (!b || !steh.q[i]) return;
    if (kn) b.quaternion.slerp(kn.q[i], wk);
    if (li) b.quaternion.slerp(li.q[i], wl);
  });
  if (kn) g.position.lerp(kn.p, wk);
  if (li) { g.position.lerp(li.p, wl); g.rotation.x = li.rx * wl; }
  g.updateMatrixWorld(true);
}

// 11.12. Kopf um die Hochachse drehen (Winkel gegen den Körper), Hals trägt gut ein Drittel; nach Mixer, Haltung und Lage aufrufen
const HOCH = new THREE.Vector3(0, 1, 0);
export function kopfDrehen(fig, winkel) {
  if (Math.abs(winkel) < 0.01 || !fig.mixer) return;
  const k = knochen(fig); if (!k.Head) return;
  fig.gruppe.updateMatrixWorld(true);
  if (k.Neck) weltDrehen(k.Neck, q.setFromAxisAngle(HOCH, winkel * 0.4).clone());
  weltDrehen(k.Head, q.setFromAxisAngle(HOCH, winkel * (k.Neck ? 0.6 : 1)).clone());
  fig.gruppe.updateMatrixWorld(true);
}

// geduckt gehen (w 0…1); y = Boden, blick = Richtung der Figur
export function duckGehen(fig, w, y, blick) {
  if (w < 0.002 || !fig.mixer) return;
  const k = knochen(fig); if (!k.LeftUpLeg || !k.LeftFoot) return;
  const g = fig.gruppe, s = g.scale.y, vor = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), quer = new THREE.Vector3(-Math.cos(blick), 0, Math.sin(blick));
  g.updateMatrixWorld(true);
  const fuesse = [k.LeftFoot, k.RightFoot].map(f => ({ p: ort(f).addScaledVector(vor, 0.06 * s * w), r: f.getWorldQuaternion(new THREE.Quaternion()) }));
  g.position.y -= DUCK.tief * s * w; g.updateMatrixWorld(true);
  const pol = (fig.beinW ? new THREE.Vector3(Math.sin(blick + fig.beinW), 0, Math.cos(blick + fig.beinW)) : vor.clone()).multiplyScalar(2).add(new THREE.Vector3(0, 0.4, 0));   // 25.12. Beine laufen seitwärts: Knie dorthin
  glied(k.LeftUpLeg, k.LeftLeg, k.LeftFoot, fuesse[0].p, pol); weltQuatSetzen(k.LeftFoot, fuesse[0].r);
  glied(k.RightUpLeg, k.RightLeg, k.RightFoot, fuesse[1].p, pol); weltQuatSetzen(k.RightFoot, fuesse[1].r);
  const neigen = (n, a) => k[n] && weltDrehen(k[n], q.setFromAxisAngle(quer, a).clone());
  // DUCK: Neigung je Knochen, + = nach vorn (um quer ist negativ nach vorn, wie lagepose.mjs). 11.12. Gregor: höher, Rücken rund, Kopf eingezogen
  ['Spine', 'Spine1', 'Spine2'].forEach((n, i) => neigen(n, -DUCK.ruecken[i] * w)); neigen('Neck', -DUCK.hals * w); neigen('Head', -DUCK.kopf * w);
  for (const [arm, seite] of [[k.UpperArm_L, 1], [k.UpperArm_R, -1]]) if (arm?.parent) weltDrehen(arm.parent, q.setFromAxisAngle(vor, DUCK.schulter * seite * w).clone());   // Schultern hoch
  g.updateMatrixWorld(true);
}

// Stützhand auf den Punkt `schulter` (Welt) legen, w 0…1 (Übergang: zwischen Waffe und Schulter)
export function handAufSchulter(fig, schulter, w, blick) {
  if (w < 0.002 || !fig.mixer) return;
  const k = knochen(fig); if (!k.UpperArm_L || !k.Hand_L) return;
  const hand = ort(k.Hand_L), ziel = hand.lerp(schulter, w), links = new THREE.Vector3(Math.cos(blick), 0, -Math.sin(blick));
  glied(k.UpperArm_L, k.Forearm_L, k.Hand_L, ziel, links.add(new THREE.Vector3(0, -1, 0)));
  fig.gruppe.updateMatrixWorld(true);
}
// Punkt auf der linken Schulter einer Figur (für den Hintermann), etwas nach außen und oben
export function schulterPunkt(fig, blick, v = new THREE.Vector3()) {
  const k = knochen(fig); if (!k.UpperArm_L) return null;
  const s = fig.gruppe.scale.y; ort(k.UpperArm_L, v);
  return v.add(new THREE.Vector3(Math.cos(blick) * 0.02 * s, 0.07 * s, -Math.sin(blick) * 0.02 * s));
}

// 0.97.0 Aufgesessen (Infanterie auf dem Panzer, server/vorruecken.mjs): Figur sitzt auf dem Deck (y = Höhe des Decks), Knie angezogen, Füße vorn auf dem Deck,
// Waffe bleibt im Arm. Nach Mixer und haltungAnwenden aufrufen; w 0…1.
export const SITZ = { tief: 0.8, vor: 0.5, quer: 0.13, fuss: 0.1 };
// opt (13.12., Doorgunner): vor = Füße so weit vor der Hüfte (m), fussY = Fußhöhe in Weltmaß (Beine baumeln lassen)
export function sitzPose(fig, y, blick, w = 1, opt = null) {
  if (w < 0.002 || !fig.mixer) return;
  const k = knochen(fig); if (!k.LeftUpLeg || !k.LeftFoot || !k.RightUpLeg || !k.RightFoot) return;
  const g = fig.gruppe, s = g.scale.y, vor = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), links = new THREE.Vector3(Math.cos(blick), 0, -Math.sin(blick));
  g.updateMatrixWorld(true);
  g.position.y -= SITZ.tief * s * w; g.updateMatrixWorld(true);
  const pol = vor.clone().add(new THREE.Vector3(0, 1.6, 0));
  for (const [oben, mitte, fuss, seite] of [[k.LeftUpLeg, k.LeftLeg, k.LeftFoot, 1], [k.RightUpLeg, k.RightLeg, k.RightFoot, -1]]) {
    const ziel = ort(oben).addScaledVector(vor, (opt?.vor ?? SITZ.vor) * s).addScaledVector(links, seite * SITZ.quer * s).setY(opt?.fussY ?? y + SITZ.fuss * s);
    glied(oben, mitte, fuss, ziel, pol);
  }
  g.updateMatrixWorld(true);
}
