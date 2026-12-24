// 23.12.2026 Haltungen der Bewohner im Versteck (gemeinsam/bewohner.mjs), beim Laden der Figur aus 'stehen' gerechnet wie 'ducken' und 'deckung' (client/menschenmodelle.mjs):
// 'kauern'     – auf den Knien, Gesäß auf den Fersen, Oberkörper auf den Oberschenkeln, Hände auf dem Hinterkopf (rund 0,5 m hoch: passt unter den Tisch)
// 'aufschauen' – dieselben Beine, Oberkörper halb aufgerichtet, eine Hand auf dem Oberschenkel, die andere abwehrend nach vorn; den Kopf dreht menschenklient.mjs zum Spieler. 'aufschauen_tief' – geduckt unter der Tischplatte, eine Hand am Boden
// Winkel in Grad gegenüber dem Stand (Querachse; die Figur blickt nach +z), Richtungen [zur eigenen Seite, hoch, vorn]. Arme: das Handgelenk hat ein Ziel (an einem Knochen oder am Boden), der Ellbogen zeigt nach `ell`,
// dazu Richtung der Finger und der Handfläche. Nachgemessen an allen zwölf Figuren in tests/bewohner_haltung.test.mjs (Höhe unter der Tischplatte, nichts im Boden, Gelenkgrenzen).
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';

const BEINE = { richtung: [['UpLeg', 'Leg', [0.18, -0.56, 0.81]], ['Leg', 'Foot', [-0.05, 0.03, -1]]], fuss: 125 };
export const HALTUNG = {
  kauern: {
    dreh: [['Hips', 66], ['Spine', 82], ['Spine1', 98], ['Spine2', 106], ['Neck', 120], ['Head', 134]], atem: 1.6, zittern: 0.55,
    arme: { Left: { am: 'Head', ab: [0.1, 0.13, 0.03], ell: [0.42, -0.62, 0.66], finger: [-0.65, 0.1, 0.75], flach: [-0.25, -0.95, -0.1] }, Right: { am: 'Head', ab: [0.09, 0.11, 0.09], ell: [0.42, -0.62, 0.66], finger: [-0.75, 0.15, 0.6], flach: [-0.25, -0.95, -0.1] } },
  },
  aufschauen: {
    dreh: [['Hips', 56], ['Spine', 60], ['Spine1', 60], ['Spine2', 56], ['Neck', 28], ['Head', -2]], atem: 1.8, zittern: 0.35,
    arme: { Left: { am: 'LeftLeg', ab: [0.01, 0.115, -0.13], ell: [0.8, 0, -0.6], finger: [-0.1, -0.5, 0.86], flach: [0, -0.86, -0.5] }, Right: { am: 'Head', ab: [0.2, -0.16, 0.3], ell: [0.7, -0.7, 0], finger: [-0.1, 0.9, 0.35], flach: [0, -0.35, 0.93] } },
  },
  aufschauen_tief: {
    kopf: 0.43, dreh: [['Hips', 66], ['Spine', 80], ['Spine1', 93], ['Spine2', 97], ['Neck', 68], ['Head', 36]], atem: 1.8, zittern: 0.35,
    arme: { Left: { am: 'boden', ab: [0.2, 0.095, 0.2], ell: [0.8, 0.3, -0.5], finger: [-0.15, -0.12, 1], flach: [0, -1, -0.12] }, Right: { am: 'Head', ab: [0.17, -0.16, 0.24], ell: [0.7, -0.7, 0], finger: [-0.1, 0.9, 0.35], flach: [0, -0.35, 0.93] } },
  },
};
const DAUER = 3, TAKT = 20, KNIE = 0.115, ELL_MAX = 136;   // s Schleife, Schlüsselbilder je s, m: Mitte des Kniegelenks über dem Boden; Grad: stärkste Beugung im Ellbogen
const BEBT = [['Spine1', 1], ['Neck', 0.6], ['Head', 0.8], ['LeftArm', 1], ['RightArm', 1]];

export function haltungClip(szene, stehen, name) {
  const H = HALTUNG[name], s = SkeletonUtils.clone(szene), mixer = new THREE.AnimationMixer(s); mixer.clipAction(stehen).play(); mixer.update(0); s.updateMatrixWorld(true);
  const kn = n => s.getObjectByName(n), hueft = kn('Hips'); if (!hueft) return stehen;
  const quer = new THREE.Vector3(1, 0, 0), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ort = k => k.getWorldPosition(V()), gesetzt = new Set();
  const stand = new Map(); s.traverse(o => { if (o.isBone) stand.set(o.name, { q: o.getWorldQuaternion(Q()), p: ort(o) }); });
  const setzen = (k, q) => { k.quaternion.copy(k.parent.getWorldQuaternion(Q()).invert().multiply(q)); k.updateMatrixWorld(true); gesetzt.add(k.name); };
  const dreh = (n, grad) => { const k = kn(n); if (k) setzen(k, Q().setFromAxisAngle(quer, grad * Math.PI / 180).multiply(stand.get(n).q)); };
  for (const [n, grad] of H.dreh) dreh(n, grad);   // Rumpf von der Hüfte nach oben
  for (const seite of ['Left', 'Right']) {
    const sx = Math.sign(stand.get(seite + 'UpLeg').p.x - stand.get('Hips').p.x) || (seite === 'Left' ? 1 : -1), ziel = ([x, y, z]) => V().set(x * sx, y, z).normalize();
    for (const [n, kind, r] of BEINE.richtung) { const k = kn(seite + n), a = stand.get(seite + n), b = stand.get(seite + kind); if (k && b) setzen(k, Q().setFromUnitVectors(b.p.clone().sub(a.p).normalize(), ziel(r)).multiply(a.q)); }
    dreh(seite + 'Foot', BEINE.fuss);
  }
  s.updateMatrixWorld(true); const bodenY = Math.min(ort(kn('LeftLeg')).y, ort(kn('RightLeg')).y) - KNIE;
  if (H.kopf) for (let mehr = 1; mehr <= 9 && ort(kn('Head')).y - bodenY > H.kopf; mehr++) for (const [n, grad] of H.dreh) if (n !== 'Hips') dreh(n, grad + mehr);   // große Figuren beugen sich tiefer
  for (const seite of ['Left', 'Right']) {
    const A = H.arme[seite], arm = kn(seite + 'Arm'), ell = kn(seite + 'ForeArm'), hand = kn(seite + 'Hand'); if (!arm || !ell || !hand) continue;
    const S = ort(arm), sx = Math.sign(stand.get(seite + 'Arm').p.x - stand.get('Hips').p.x) || 1, v = ([x, y, z]) => V().set(x * sx, y, z), la = ort(ell).distanceTo(S), lu = ort(hand).distanceTo(ort(ell));
    const bezug = A.am === 'boden' ? V().set(stand.get('Hips').p.x, bodenY, S.z) : ort(kn(A.am)), weg = bezug.add(v(A.ab)).sub(S), nah = Math.sqrt(la * la + lu * lu - 2 * la * lu * Math.cos((180 - ELL_MAX) * Math.PI / 180)), d = Math.max(nah, Math.min((la + lu) * 0.985, weg.length()));
    weg.normalize(); const pol = v(A.ell).addScaledVector(weg, -v(A.ell).dot(weg)).normalize(), c = (la * la + d * d - lu * lu) / (2 * la * d), E = S.clone().addScaledVector(weg, la * c).addScaledVector(pol, la * Math.sqrt(Math.max(0, 1 - c * c))), T = S.clone().addScaledVector(weg, d);
    setzen(arm, Q().setFromUnitVectors(ort(ell).sub(S).normalize(), E.clone().sub(S).normalize()).multiply(arm.getWorldQuaternion(Q())));
    setzen(ell, Q().setFromUnitVectors(ort(hand).sub(ort(ell)).normalize(), T.sub(E).normalize()).multiply(ell.getWorldQuaternion(Q())));
    const achsen = (f, h) => { const z = f.clone().normalize(), y = h.clone().addScaledVector(z, -h.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };   // Finger und Handfläche; im Stand zeigt die Handfläche zum Oberschenkel
    const h0 = stand.get(seite + 'Hand'); setzen(hand, achsen(v(A.finger), v(A.flach)).multiply(achsen(h0.p.clone().sub(stand.get(seite + 'ForeArm').p), v([-1, 0, 0])).invert()).multiply(h0.q));
  }
  s.updateMatrixWorld(true);
  const z = ['Head', 'LeftFoot', 'RightFoot', 'LeftLeg'].map(n => ort(kn(n)).z), h = ort(hueft);
  h.y -= bodenY; h.z -= (Math.max(...z) + 0.1 + Math.min(...z) - 0.15) / 2; h.x = 0; hueft.parent.worldToLocal(h);   // Knie am Boden, Körper mittig über der Stelle
  const n = DAUER * TAKT, zeiten = Array.from({ length: n + 1 }, (_, i) => i / TAKT), fest = new Map([...gesetzt].map(k => [k, kn(k).quaternion.clone()])), spuren = stehen.tracks.filter(t => { const [k, was] = t.name.split('.'); return !fest.has(k) && !(k === 'Hips' && was === 'position'); }).map(t => t.clone());
  for (const [k, q] of fest) {
    const b = BEBT.findIndex(e => e[0] === k), werte = [];
    if (b < 0) { spuren.push(new THREE.QuaternionKeyframeTrack(k + '.quaternion', [0, DAUER], [...q.toArray(), ...q.toArray()])); continue; }
    for (const t of zeiten) {   // Atmen (eine Welle je Schleife) und feines Zittern (ganze Wellen je Schleife: kein Sprung am Ende)
      const p = t / DAUER * Math.PI * 2, atem = k.startsWith('Spine') ? Math.sin(p) * H.atem : 0, bebt = (Math.sin(p * 17 + b * 1.9) * 0.6 + Math.sin(p * 22 + b * 2.7) * 0.4) * (0.6 + 0.4 * Math.sin(p * 2 + b)) * H.zittern * BEBT[b][1];
      werte.push(...q.clone().multiply(Q().setFromEuler(new THREE.Euler((atem + bebt) * Math.PI / 180, 0, bebt * 0.6 * Math.PI / 180))).toArray());
    }
    spuren.push(new THREE.QuaternionKeyframeTrack(k + '.quaternion', zeiten, werte));
  }
  spuren.push(new THREE.VectorKeyframeTrack('Hips.position', [0, DAUER], [...h.toArray(), ...h.toArray()]));
  return new THREE.AnimationClip(name, DAUER, spuren.map(t => { if (t.times[t.times.length - 1] > DAUER) t.trim(0, DAUER); return t; }));
}
// Kopf (Hals und Kopf je zur Hälfte) um `winkel` rad zur Seite drehen – nach dem Mixer, der die Knochen jedes Mal neu setzt
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), HOCH = new THREE.Vector3(0, 1, 0);
export const KOPF_MAX = 1.25;   // rad (72°)
export function kopfDrehen(knochen, winkel) {
  for (const k of knochen) { k.parent.getWorldQuaternion(_p); _q.setFromAxisAngle(HOCH, winkel / knochen.length); k.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p)); k.updateMatrixWorld(true); }
}
