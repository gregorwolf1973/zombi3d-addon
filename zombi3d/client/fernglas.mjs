// 12.12. Gregor („Fernglas als Ausrüstungsgegenstand … die Figur hält es sichtbar vor die Augen“): Fernglas an der Figur (Flag-Bit 11, server/m3.mjs 'fernglas').
// Lage vor den Augen wie die ABC-Maske (client/abcmaske.mjs maskeLage, am Kopfknochen); beide Hände greifen per IK die Rohre von außen
// (Handflächen nach innen, Finger über die Rohre, Daumen darunter). Das Gewehr hängt derweil am Riemen (griffhaltung.mjs POSEN.lang.haengen), eine Pistole steckt weg.
import * as THREE from 'three';
import { maskeLage } from './abcmaske.mjs';
import { armAnZiel } from './griffik.mjs';

const KOERPER = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.7 });
const GUMMI = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
const GLAS = new THREE.MeshStandardMaterial({ color: 0x1b2730, roughness: 0.1, metalness: 0.5 });
const ROHR = { abst: 0.033, r: 0.024, vorn: 0.15 };   // m: halber Augenabstand, Rohrhalbmesser, Länge

// Ursprung wie maskeLage: Gesichtsoberfläche zwischen den Augen; x = links der Figur, y oben, z nach vorn
function glasBauen() {
  const g = new THREE.Group(); g.name = 'fernglas';
  const teil = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); return m; };
  for (const s of [-1, 1]) {
    teil(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 14), GUMMI, s * ROHR.abst, 0, 0.022);                        // Augenmuschel
    teil(new THREE.CylinderGeometry(ROHR.r, 0.021, 0.1, 16), KOERPER, s * ROHR.abst, 0, 0.08);                         // Rohr
    teil(new THREE.CylinderGeometry(0.028, ROHR.r, 0.035, 16), GUMMI, s * ROHR.abst, 0, 0.145);                      // Objektiv
    teil(new THREE.CircleGeometry(0.024, 16), GLAS, s * ROHR.abst, 0, 0.1631).rotation.x = 0;                          // Glas vorn
  }
  const steg = new THREE.Mesh(new THREE.BoxGeometry(ROHR.abst * 2, 0.018, 0.06), KOERPER); steg.position.set(0, 0.006, 0.07); steg.castShadow = true; g.add(steg);
  return g;
}

export function fernglasSetzen(fig, an) {
  an = !!an; if (!fig?.koerper || fig.fernglasAn === an) return; fig.fernglasAn = an;
  if (!an) { fig.fernglas?.removeFromParent(); return; }
  if (!fig.fernglas) {
    const lage = fig.abcMaskeLage ??= maskeLage(fig.koerper); if (!lage) return;
    fig.fernglas = glasBauen(); lage.lokal.decompose(fig.fernglas.position, fig.fernglas.quaternion, fig.fernglas.scale);
    fig.fernglas.userData.knochen = lage.knochen;
  }
  fig.fernglas.userData.knochen.add(fig.fernglas);
  if (fig.nurS) { fig.nurS = false; fig.nurSchatten(true); }   // Ego-Sicht: nur als Schatten
}

// Handlage im Glasrahmen: Finger (X) nach oben und etwas vorn, Daumenseite (Y, kleiner → Zeigefinger) zum Gesicht; bei beiden Händen zeigt so die Handfläche nach innen
const _hq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0.93, 0.37), new THREE.Vector3(0, 0.37, -0.93), new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0.93, 0.37), new THREE.Vector3(0, 0.37, -0.93))));
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _zp = new THREE.Vector3(), _zq = new THREE.Quaternion(), _pol = new THREE.Vector3(), _u = new THREE.Vector3();
const GRIFF = { aussen: 0.05, unten: -0.008, vorn: 0.085 };   // m im Glasrahmen: Handflächenmitte neben dem Rohr

// Nach allen anderen Haltungsschritten (figur.mjs haltungAnwenden): Hände an die Rohre
export function fernglasHalten(fig) {
  const gh = fig.griffH, glas = fig.fernglas; if (!fig.fernglasAn || !gh?.ok || !glas?.parent) return;
  glas.updateWorldMatrix(true, false); glas.matrixWorld.decompose(_p, _q, _s);
  const m = _s.x;   // Maßstab der Figur (Glas in Metern gebaut)
  for (const [arm, seite] of [[gh.R, -1], [gh.L, 1]]) {   // rechts = −x im Glasrahmen
    _zp.set(seite * (ROHR.abst + GRIFF.aussen), GRIFF.unten, GRIFF.vorn).multiplyScalar(m).applyQuaternion(_q).add(_p);
    _zq.copy(_q).multiply(_hq);
    _pol.set(seite * 0.8, -1, -0.2).applyQuaternion(_q).normalize();   // Ellbogen nach außen unten
    _u.copy(_pol); armAnZiel(arm, _zp, _zq, _u, 1);
  }
  fig.fingerStellen?.(fig.finger, FAUST); fig.fingerStellen?.(fig.fingerL, FAUST);
}
const FAUST = { daumen: 0.5, zeige: 0.55, mittel: 0.6, ring: 0.65, klein: 0.7 };
