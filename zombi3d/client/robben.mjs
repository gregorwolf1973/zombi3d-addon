// 11.12. Gregor: Gleiten nach Bundeswehr-Art. Wer sich liegend bewegt, zieht abwechselnd ein Bein flach seitlich an (Knie am Boden, Ferse unten), die Schultern
// arbeiten gegengleich (Ellbogen), das Becken bleibt tief, die Waffe vorn über dem Boden. Alles Drehungen um die Hochachse: nichts hebt vom Boden ab.
import * as THREE from 'three';

export const ROBBEN = { weg: 0.9, bein: 55, knie: 95, schulter: 11, becken: 6, arm: 22, vor: 0.1 };   // m je Doppelschritt, Grad, m je 0,5 m Armlänge
const GRAD = Math.PI / 180, HOCH = new THREE.Vector3(0, 1, 0), _r = new THREE.Quaternion(), _w = new THREE.Quaternion();
// Knochen um die Hochachse der Welt drehen
function drehen(b, grad) {
  if (!b || !grad) return;
  b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(_w);
  b.quaternion.premultiply(_w.clone().invert().multiply(_r.setFromAxisAngle(HOCH, grad * GRAD)).multiply(_w));
}

// Zustand je Figur aus dem zurückgelegten Weg: { u: Phase, a: Stärke 0…1 }
export function robbSchritt(fig, x, z) {
  const s = fig.robb ??= { x, z, u: 0, a: 0 }, weg = Math.hypot(x - s.x, z - s.z);
  s.x = x; s.z = z;
  if (weg > 1) { s.a = 0; return s; }   // versetzt, nicht gekrochen
  s.u += weg / ROBBEN.weg * Math.PI * 2;
  s.a += ((weg > 0.001 ? 1 : 0) - s.a) * 0.12;
  return s;
}

// Nach dem Setzen der liegenden Haltung aufrufen. knochen(name) → Knochen; ohneWaffe: auch die Arme greifen abwechselnd vor
export function robben(s, knochen, wl, ohneWaffe) {
  const a = s.a * wl; if (a < 0.01) return;
  const w = Math.sin(s.u);
  drehen(knochen('Spine'), ROBBEN.becken * w * a);
  drehen(knochen('Spine2'), -ROBBEN.schulter * w * a);
  for (const [S, v] of [['Left', 1], ['Right', -1]]) {
    const an = Math.max(0, v * w) ** 0.8 * a;
    drehen(knochen(S + 'UpLeg'), -v * ROBBEN.bein * an);
    drehen(knochen(S + 'Leg'), v * ROBBEN.knie * an);
    if (ohneWaffe) drehen(knochen(S + 'Arm'), v * ROBBEN.arm * v * w * -a);
  }
}
