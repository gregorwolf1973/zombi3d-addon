// 12.12. Gregor (Grabenkampf): „Gehen hintereinander, Hintermann an Schulter zum Decken“ – der Hintermann legt die linke Hand auf die linke Schulter
// des Vordermanns (Flag-Bit 12, server/grabenkampf.mjs gkSchulter). Das Gewehr hängt derweil am Riemen (wie beim Fernglas, griffhaltung.mjs POSEN.lang.haengen),
// die rechte Hand hält den Griff. Ausgeschiedene im Duellsimulator (Flag-Bit 13) tragen ein rotes „AUS“ über dem Kopf.
import * as THREE from 'three';
import { armAnZiel, griffZiel } from './griffik.mjs';

// Vordermann: die nächste Figur vor fig (höchstens 1,5 m, in Blickrichtung)
export function vordermann(fig, kandidaten) {
  const p = fig.gruppe.position, b = fig.gruppe.rotation.y, vx = Math.sin(b), vz = Math.cos(b); let best = null, bd = 1.5;
  for (const k of kandidaten) {
    if (!k || k === fig || !k.gruppe?.visible) continue;
    const dx = k.gruppe.position.x - p.x, dz = k.gruppe.position.z - p.z, d = Math.hypot(dx, dz);
    if (d < bd && dx * vx + dz * vz > 0.3 * d) { best = k; bd = d; }
  }
  return best;
}
export function schulterSetzen(fig, vorder) { fig.schulterAn = !!vorder; fig.schulterVorder = vorder ?? null; }

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(0, -1, 0), _m = new THREE.Matrix4();
const _pol = new THREE.Vector3(), _gp = new THREE.Vector3(), _gq = new THREE.Quaternion();
const FLACH = { daumen: 0.15, zeige: 0.25, mittel: 0.28, ring: 0.3, klein: 0.32 };
// nach allen anderen Haltungsschritten (figur.mjs haltungAnwenden)
export function schulterHalten(fig) {
  const gh = fig.griffH, v = fig.schulterVorder; if (!fig.schulterAn || !gh?.ok || !v?.griffH?.ok || !v.gruppe.visible) return;
  const sch = v.griffH.L.arm; sch.updateWorldMatrix(true, false); sch.getWorldPosition(_p);
  const bv = v.gruppe.rotation.y; _x.set(Math.sin(bv), 0, Math.cos(bv));   // Finger nach vorn (Blickrichtung des Vordermanns)
  _p.y += 0.07; _p.addScaledVector(_x, -0.04);                              // Handfläche oben auf der Schulter, etwas hinten
  _y.crossVectors(_z, _x);                                                  // linke Hand: Z aus der Handfläche (nach unten), Daumen zum Hals
  _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  const b = fig.gruppe.rotation.y; _pol.set(Math.cos(b) * 0.7, -1, -Math.sin(b) * 0.7).normalize();   // Ellbogen nach unten außen (links)
  armAnZiel(gh.L, _p, _q, _pol, 1);
  fig.fingerStellen?.(fig.fingerL, FLACH);
  const w = fig.waffenObjekt;
  if (w?.visible && w.parent && w.userData?.griffP && w.userData.dreh) {   // rechte Hand am Griff des hängenden Gewehrs
    w.updateWorldMatrix(true, false); griffZiel(w, _gp, _gq);
    _pol.set(-Math.cos(b) * 0.7, -1, Math.sin(b) * 0.7).normalize(); armAnZiel(gh.R, _gp, _gq, _pol, 1);
  }
}

// rotes „AUS“ über dem Kopf (Duellsimulator)
let ausTextur = null;
function ausSchild() {
  if (!ausTextur) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#c62828'; g.beginPath(); g.roundRect(4, 8, 120, 48, 10); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AUS', 64, 33);
    ausTextur = new THREE.CanvasTexture(c); ausTextur.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ausTextur, depthTest: false, transparent: true })); s.scale.set(0.6, 0.3, 1); s.position.y = 2.25; s.renderOrder = 10; s.name = 'gk-aus';
  return s;
}
export function ausSetzen(fig, an) {
  an = !!an; if (!fig?.gruppe || fig.gkAus === an) return; fig.gkAus = an;
  if (an) fig.gruppe.add(fig.gkAusSchild ??= ausSchild()); else fig.gkAusSchild?.removeFromParent();
}
