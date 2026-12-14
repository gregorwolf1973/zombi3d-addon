// Ausbildung 4a: ABC-Schutzmaske an der Figur (Flag-Bit 10, server/abc.mjs) – einfache Form aus Grundkörpern: Gesichtsteil aus Gummi, zwei Augenfenster,
// Filter an der linken Wange. Lage wie beim Brustabzeichen (client/aermel.mjs) in der Bindepose gemessen: vor dem Gesicht in Augenhöhe, dann am Kopfknochen.
import * as THREE from 'three';
import { knochenStd } from './sockets.mjs';

const GUMMI = new THREE.MeshStandardMaterial({ color: 0x2a2e25, roughness: 0.85 });
const GLAS = new THREE.MeshStandardMaterial({ color: 0x1b2730, roughness: 0.15, metalness: 0.4 });
const FILTER = new THREE.MeshStandardMaterial({ color: 0x4b5334, roughness: 0.7 });
const RING = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 });

// Maske in Metern; Ursprung = Gesichtsoberfläche zwischen den Augen, x rechts (aus Sicht der Figur links = −x), y oben, z nach vorn
function maskeBauen() {
  const g = new THREE.Group(); g.name = 'abcmaske';
  const teil = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const platte = teil(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), GUMMI, 0, -0.035, -0.045, Math.PI / 2, 0, 0);   // Halbschale nach vorn
  platte.scale.set(0.083, 0.075, 0.118);
  for (const s of [-1, 1]) {
    teil(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 18), RING, s * 0.034, 0.004, 0.024, Math.PI / 2, 0, 0);
    teil(new THREE.CylinderGeometry(0.019, 0.019, 0.014, 18), GLAS, s * 0.034, 0.004, 0.027, Math.PI / 2, 0, 0);
  }
  teil(new THREE.CylinderGeometry(0.02, 0.022, 0.03, 14), RING, 0, -0.075, 0.035, Math.PI / 2 + 0.35, 0, 0);          // Sprechmembran/Ventil vorn
  teil(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 18), FILTER, 0.058, -0.07, 0.02, Math.PI / 2, 0.9, 0);          // Filter links an der Wange (aus Sicht der Figur)
  teil(new THREE.TorusGeometry(0.075, 0.006, 6, 24, Math.PI), GUMMI, 0, 0.005, -0.06, 0, 0, 0).scale.set(1.05, 1.1, 1);   // Kopfband über der Stirn
  return g;
}

// Lage in der Bindepose: Kopfknochen, oben = Hüfte → Kopf, vorn = Fußspitzen, Augenhöhe ≈ 0,3 Schulterbreiten über dem Kopfknochen
export function maskeLage(koerper) {
  const ko = knochenStd(koerper, 'Head'), hu = knochenStd(koerper, 'Hips'), aL = knochenStd(koerper, 'UpperArm_L'), aR = knochenStd(koerper, 'UpperArm_R');
  if (!ko || !hu || !aL || !aR) return null;
  const netze = []; koerper.traverse(o => { if (o.isSkinnedMesh && o.skeleton.bones.includes(ko)) netze.push(o); }); if (!netze.length) return null;
  const sk = netze[0].skeleton, P = b => { const i = sk.bones.indexOf(b); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); };
  const pK = P(ko), pH = P(hu), pL = P(aL), pR = P(aR); if (!pK || !pH || !pL || !pR) return null;
  const oben = pK.clone().sub(pH).normalize(), links = pL.clone().sub(pR); links.addScaledVector(oben, -links.dot(oben));
  const breit = links.length(); if (!(breit > 1e-6)) return null; links.normalize();
  const vorn = new THREE.Vector3().crossVectors(links, oben).normalize();
  { const fu = knochenStd(koerper, 'LeftFoot'), ze = knochenStd(koerper, 'LeftToeBase'), pf = fu && P(fu), pz = ze && P(ze); if (pf && pz ? pz.sub(pf).dot(vorn) < 0 : vorn.z < 0) vorn.negate(); }
  const auge = pK.clone().addScaledVector(oben, breit * 0.3);
  let r = -Infinity; const q = new THREE.Vector3(), d = new THREE.Vector3();
  for (const n of netze) {
    const pos = n.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i).applyMatrix4(n.bindMatrix); d.copy(q).sub(auge);
      if (Math.abs(d.dot(links)) > breit * 0.12 || Math.abs(d.dot(oben)) > breit * 0.1) continue;
      r = Math.max(r, d.dot(vorn));
    }
  }
  if (!(r > -Infinity) || r > breit) r = breit * 0.3;   // kein Gesicht gefunden (Helm o. Ä.): Schätzwert
  const meter = breit / 0.33;   // Schulterbreite (Oberarmgelenke) eines Erwachsenen ≈ 0,33 m → Maßstab der Figur
  const pos = auge.addScaledVector(vorn, r - 0.012 * meter), x = new THREE.Vector3().crossVectors(oben, vorn).normalize();
  const welt = new THREE.Matrix4().makeBasis(x, oben, vorn).setPosition(pos).multiply(new THREE.Matrix4().makeScale(meter, meter, meter));
  return { knochen: ko, lokal: new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(ko)]).multiply(welt) };
}

// fig: Figur (fig.koerper); an: Maske tragen
export function maskeSetzen(fig, an) {
  an = !!an; if (!fig?.koerper || fig.abcMaskeAn === an) return; fig.abcMaskeAn = an;
  if (!an) { fig.abcMaske?.removeFromParent(); return; }
  if (!fig.abcMaske) {
    const lage = fig.abcMaskeLage ??= maskeLage(fig.koerper); if (!lage) return;
    fig.abcMaske = maskeBauen(); lage.lokal.decompose(fig.abcMaske.position, fig.abcMaske.quaternion, fig.abcMaske.scale);
    fig.abcMaske.userData.knochen = lage.knochen;
  }
  fig.abcMaske.userData.knochen.add(fig.abcMaske);
  if (fig.nurS) { fig.nurS = false; fig.nurSchatten(true); }   // Ego-Sicht: auch die Maske nur als Schatten (wie client/tracht.mjs)
}
