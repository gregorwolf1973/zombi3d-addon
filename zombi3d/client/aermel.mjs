// Ausbildung 3a: kleines Abzeichen links auf der Brust (Abzeichen Erste Hilfe / Schießen / Lehrsaal, gemeinsam/lehrsaal.mjs abzLesen).
// Ein flaches Schild in Oliv mit bis zu vier Feldern in Bronze/Silber/Gold: oben ✚ Erste Hilfe, Mitte ◎ Schießen (Meisterschütze mit Stern), unten 📖 Lehrsaal.
// Gemessen in der Bindepose des Netzes (aermelLage), danach geht es mit dem Brustknochen mit.
import * as THREE from 'three';
import { knochenStd } from './sockets.mjs';
import { abzLesen, ABZ_FARBE } from '../gemeinsam/lehrsaal.mjs';

const texturen = new Map();   // abz → CanvasTexture (alle Figuren mit denselben Abzeichen teilen sie)
function textur(v) {
  if (texturen.has(v)) return texturen.get(v);
  const a = abzLesen(v), c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#3d4530'; g.strokeStyle = '#1d2218'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(4, 4); g.lineTo(60, 4); g.lineTo(60, 70); g.quadraticCurveTo(32, 96, 4, 70); g.closePath(); g.fill(); g.stroke();   // Wappenform
  const feld = (y, stufe, zeichen) => {
    g.fillStyle = stufe ? ABZ_FARBE[stufe] : '#555c48'; g.beginPath(); g.arc(32, y, 7.5, 0, Math.PI * 2); g.fill();
    if (!stufe) return; g.fillStyle = '#20241a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(zeichen, 32, y + 1);
  };
  feld(12, a.eh, '+'); feld(27, Math.min(3, a.schiessen), a.schiessen >= 4 ? '★' : '◎'); feld(42, a.ls, '≡'); feld(57, a.abc, '☣'); feld(72, a.pza, '⊕');   // 4a: ABC als viertes, 12.12. Panzerabwehr als fünftes Feld
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texturen.set(v, t); return t;
}
const geo = new THREE.PlaneGeometry(1, 1.5);

// fig: Figur (fig.koerper, fig.gruppe); quelle: ungeklonte Szene der Figurdaten (Ruhepose); abz: gepackter Wert (0 = keins)
export function aermelSetzen(fig, abz) {
  const v = abz | 0; if (fig.aermelAbz === v) return; fig.aermelAbz = v;
  if (fig.aermel) { fig.aermel.removeFromParent(); fig.aermel.material.dispose(); fig.aermel = null; }
  if (!v || !fig.koerper) return;
  const lage = fig.aermelLage ??= aermelLage(fig.koerper); if (!lage) return;
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: textur(v), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  m.name = 'aermelabzeichen'; lage.lokal.decompose(m.position, m.quaternion, m.scale);
  lage.knochen.add(m); fig.aermel = m;
}

// Lage in der Bindepose des Netzes (Skelett-boneInverses; die Ruhepose der Knochen weicht davon oft ab), links auf der Brust über der Tasche –
// wie die Bundeswehr Leistungsabzeichen trägt. Am Oberarm ging es nicht: die Mixamo-Animationen verdrehen den Ärmel, das Schild wanderte nach vorn oder hinten.
// Vorn = Richtung der Fußspitzen, oben = Hüfte → Kopf, links = zum linken Oberarm; Abstand = vorderste Eckpunkte des Rumpfs an dieser Stelle.
export function aermelLage(koerper) {
  const sp = knochenStd(koerper, 'Spine2') ?? knochenStd(koerper, 'Spine1'), aL = knochenStd(koerper, 'UpperArm_L'), aR = knochenStd(koerper, 'UpperArm_R');
  const hu = knochenStd(koerper, 'Hips'), ko = knochenStd(koerper, 'Head');
  if (!sp || !aL || !aR || !hu || !ko) return null;
  const netze = []; koerper.traverse(o => { if (o.isSkinnedMesh && o.skeleton.bones.includes(sp)) netze.push(o); }); if (!netze.length) return null;
  const sk = netze[0].skeleton, P = b => { const i = sk.bones.indexOf(b); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); };
  const pS = P(sp), pL = P(aL), pR = P(aR), pH = P(hu), pK = P(ko); if (!pS || !pL || !pR || !pH || !pK) return null;
  const oben = pK.clone().sub(pH).normalize(), links = pL.clone().sub(pR); links.addScaledVector(oben, -links.dot(oben));
  const breit = links.length(); if (!(breit > 1e-6)) return null; links.normalize();
  const vorn = new THREE.Vector3().crossVectors(links, oben).normalize();
  { const fu = knochenStd(koerper, 'LeftFoot'), ze = knochenStd(koerper, 'LeftToeBase'), pf = fu && P(fu), pz = ze && P(ze);   // vorn = wohin die Fußspitzen zeigen (die Bindepose steht je Modell anders)
    if (pf && pz ? pz.sub(pf).dot(vorn) < 0 : vorn.z < 0) vorn.negate(); }
  const ziel = pS.clone().addScaledVector(links, breit * 0.28).addScaledVector(oben, breit * 0.04);   // links oben auf der Brust (weiter unten halten die Arme die Waffe davor)
  let r = -Infinity; const q = new THREE.Vector3(), d = new THREE.Vector3();
  for (const n of netze) {
    const pos = n.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i).applyMatrix4(n.bindMatrix); d.copy(q).sub(ziel);   // alle Eckpunkte an der Stelle (Stoff hängt teils an Schulter-/Armknochen)
      if (Math.abs(d.dot(links)) > breit * 0.12 || Math.abs(d.dot(oben)) > breit * 0.12) continue;
      r = Math.max(r, d.dot(vorn));
    }
  }
  if (!(r > -Infinity)) return null;
  const pos = ziel.addScaledVector(vorn, r + breit * 0.03), x = new THREE.Vector3().crossVectors(oben, vorn).normalize(), g = breit * 0.17;
  const welt = new THREE.Matrix4().makeBasis(x, oben, vorn).setPosition(pos).multiply(new THREE.Matrix4().makeScale(g, g, g));
  const bS = new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(sp)]);
  return { knochen: sp, lokal: bS.multiply(welt) };
}
