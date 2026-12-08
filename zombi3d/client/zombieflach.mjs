// Tote Kriecher liegen flach (auch ohne Mixamo-Datei): aus dem Skelett eines Zombie-Modells eine Bauchlage rechnen – Oberkörper, Kopf (auf der Wange),
// Arme und Beine liegen am Boden – und als Clip „Tot_Flach“ ablegen. Funktioniert mit Mixamo-Skeletten und dem Quaternius-Skelett (Knoten „Body“, freie Füße am Root).
// Wird beim Laden jedes Zombie-Modells einmal gerechnet (zombiefiguren.mjs). Rechnet auch in Node (Tests): three als Datei, nicht über die Import-Map.
import * as THREE from './lib/three.module.js';

export const FLACH_DAUER = 0.5;   // s: Länge des Clips (eine Haltung; das Hinsinken ist die Überblendung)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const X90 = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), X180 = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI);
const BODEN_RAND = 0.01, RUMPF_LUFT = 0.05, KOPF_HOCH = 0.06;   // m: Spiel über dem Boden; so weit dürfen Glieder einsinken, damit der Rumpf aufliegt; so weit darf der Kopf darüber oder darin sein

const weltPos = o => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
const weltDreh = o => o.getWorldQuaternion(new THREE.Quaternion());
// Welt-Drehung eines Knochens setzen (lokal zurückrechnen)
function drehSetzen(knochen, wurzel, welt) {
  knochen.quaternion.copy(weltDreh(knochen.parent).invert().multiply(welt)); wurzel.updateMatrixWorld(true);
}
// Knochen so drehen, dass die Richtung Knochen → Kind in der Welt `ziel` ist (kürzester Bogen)
function ausrichten(wurzel, knochen, kind, ziel) {
  if (!knochen || !kind) return;
  const ist = weltPos(kind).sub(weltPos(knochen)); if (ist.lengthSq() < 1e-8) return;
  drehSetzen(knochen, wurzel, new THREE.Quaternion().setFromUnitVectors(ist.normalize(), ziel.clone().normalize()).multiply(weltDreh(knochen)));
}
// Knochen an eine Weltposition setzen (nur für die freien Füße des Quaternius-Skeletts)
function posSetzen(knochen, wurzel, welt) { knochen.position.copy(knochen.parent.worldToLocal(welt.clone())); wurzel.updateMatrixWorld(true); }

// Knochen nach Namen (erster Treffer)
export function knochenKarte(wurzel) { const m = new Map(); wurzel.traverse(o => { if (o.isBone && !m.has(o.name)) m.set(o.name, o); }); return m; }

// Höhen der Hautpunkte in der aktuellen Haltung, getrennt nach Kopf und Rumpf (je Punkt zählt der Knochen mit dem größten Gewicht)
export function hautHoehen(wurzel) {
  const alle = [], kopf = [], rumpf = [], p = new THREE.Vector3();
  wurzel.updateMatrixWorld(true);
  wurzel.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    const pos = o.geometry.attributes.position, idx = o.geometry.attributes.skinIndex, gew = o.geometry.attributes.skinWeight;
    const art = o.skeleton.bones.map(b => { for (let k = b; k?.isBone; k = k.parent) { if (k.name === 'Head') return kopf; if (/^(Hips|Spine\d?|Neck\d?)$/.test(k.name)) return b === k ? rumpf : null; if (/^(Left|Right)/.test(k.name)) return null; } return null; });
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); o.applyBoneTransform(i, p); p.applyMatrix4(o.matrixWorld);
      alle.push(p.y);
      let b = 0, g = -1; for (let j = 0; j < 4; j++) { const w = gew.getComponent(i, j); if (w > g) { g = w; b = idx.getComponent(i, j); } }
      art[b]?.push(p.y);
    }
  });
  return { alle, kopf, rumpf };
}
export const anteil = (werte, q) => { if (!werte.length) return null; const s = Float64Array.from(werte).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

// Bauchlage rechnen. wurzel: Szene des Modells (Bindehaltung), wird danach wiederhergestellt. Ergebnis: THREE.AnimationClip oder null (kein passendes Skelett).
export function flachClip(wurzel, name = 'Tot_Flach') {
  const k = knochenKarte(wurzel), K = n => k.get(n);
  const basis = K('Body') ?? K('Hips'), hueft = K('Hips'), kopf = K('Head');
  if (!basis || !hueft || !kopf || !K('LeftUpLeg')) return null;
  const alle = [...k.values()], alt = alle.map(b => ({ b, p: b.position.clone(), q: b.quaternion.clone() }));
  wurzel.updateMatrixWorld(true);
  const bindeDreh = new Map(alle.map(b => [b, weltDreh(b)]));
  const ruheHoehe = Math.max(0.5, weltPos(kopf).y);   // m: Maß für feste Abstände (Modelle in Spielgröße)
  const fussLaenge = Object.fromEntries(['Left', 'Right'].map(s => [s, K(s + 'Leg') && K(s + 'Foot') ? weltPos(K(s + 'Foot')).distanceTo(weltPos(K(s + 'Leg'))) : 0]));
  const freieFuesse = ['Left', 'Right'].filter(s => K(s + 'Foot') && K(s + 'Foot').parent !== K(s + 'Leg'));

  // 1. ganzer Körper um 90° nach vorn: oben → vorwärts (+z), Gesicht → unten
  drehSetzen(basis, wurzel, X90.clone().multiply(weltDreh(basis)));
  // 2. Rumpf, Hals und Kopf gerade nach vorn, flach
  const kette = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Neck1', 'Head'].map(K).filter(Boolean);
  for (let i = 0; i + 1 < kette.length; i++) ausrichten(wurzel, kette[i], kette[i + 1], V(0, /Neck/.test(kette[i].name) ? -0.12 : 0, 1));
  ausrichten(wurzel, kopf, K('HeadTop_End'), V(0, -0.1, 1));
  // 3. Kopf auf die Wange drehen (um die Körperachse)
  drehSetzen(kopf, wurzel, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.1).multiply(weltDreh(kopf)));
  // 4. Beine nach hinten, Arme seitlich nach vorn
  for (const [s, x] of [['Left', 1], ['Right', -1]]) {   // links = +x (Figur blickt nach +z)
    const o = K(s + 'UpLeg'), u = K(s + 'Leg'), f = K(s + 'Foot'), neig = freieFuesse.includes(s) ? -0.16 : 0, richtungU = V(0.07 * x, neig, -1).normalize();   // Quaternius: dicker Kopf und Bauch, die Beine leicht nach unten
    ausrichten(wurzel, o, u, V(0.16 * x, neig, -1));
    if (f && u) {
      if (freieFuesse.includes(s)) posSetzen(f, wurzel, weltPos(u).addScaledVector(richtungU, fussLaenge[s]));
      else ausrichten(wurzel, u, f, richtungU);
      drehSetzen(f, wurzel, X180.clone().multiply(bindeDreh.get(f)));   // Fußrücken nach unten, Zehen nach hinten
    }
    ausrichten(wurzel, K(s + 'Shoulder'), K(s + 'Arm'), V(x, 0, 0.1));
    ausrichten(wurzel, K(s + 'Arm'), K(s + 'ForeArm'), V(0.75 * x, 0, 0.5 + (x < 0 ? 0.25 : 0)));
    ausrichten(wurzel, K(s + 'ForeArm'), K(s + 'Hand') ?? K('Middle1' + s[0]), V(x < 0 ? 0.05 : -0.2 * x, 0, 1));   // Quaternius: Finger direkt am Unterarm
    ausrichten(wurzel, K(s + 'Hand'), K(s + 'HandMiddle1'), V(0, 0, 1));
  }
  // 5. auf den Boden legen: nach den Hautpunkten (ohne Netz nach den Knochen)
  const verschieben = dy => {
    posSetzen(basis, wurzel, weltPos(basis).add(V(0, dy, 0)));
    for (const s of freieFuesse) posSetzen(K(s + 'Foot'), wurzel, weltPos(K(s + 'Foot')).add(V(0, dy, 0)));
  };
  const legen = () => {
    const h = hautHoehen(wurzel);
    if (!h.alle.length) { verschieben(0.08 * ruheHoehe - Math.min(...alle.filter(b => /Hips|Spine|Neck|Head$/.test(b.name)).map(b => weltPos(b).y))); return null; }
    const tief = anteil(h.alle, 0.005), rumpf = anteil(h.rumpf, 0.02);
    verschieben(BODEN_RAND - (rumpf === null ? tief : Math.max(tief, rumpf - RUMPF_LUFT)));
    return hautHoehen(wurzel);
  };
  let h = legen();
  // 6. Der Kopf liegt auf: noch in der Luft → Hals senken, im Boden (große Köpfe) → heben
  for (let i = 0; h && i < 10; i++) {
    const unten = anteil(h.kopf, 0.02); if (unten === null || (unten <= KOPF_HOCH && unten >= -KOPF_HOCH)) break;
    const hals = K('Neck') ?? K('Spine2'); if (!hals) break;
    const l = Math.max(0.12, weltPos(kopf).distanceTo(weltPos(hals)) + 0.1);
    drehSetzen(hals, wurzel, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.max(-0.3, Math.min(0.3, Math.atan2(unten - 0.02, l)))).multiply(weltDreh(hals)));
    h = legen();
  }
  // Mitte des Körpers über den Standpunkt (Trefferzonen liegen dort)
  const mitte = weltPos(hueft); posSetzen(basis, wurzel, weltPos(basis).add(V(-mitte.x, 0, -mitte.z)));
  for (const s of freieFuesse) posSetzen(K(s + 'Foot'), wurzel, weltPos(K(s + 'Foot')).add(V(-mitte.x, 0, -mitte.z)));

  const zeiten = [0, FLACH_DAUER], spuren = [];
  for (const b of alle) {
    const q = b.quaternion.toArray(); spuren.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', zeiten, [...q, ...q]));
    if (b === basis || freieFuesse.some(s => K(s + 'Foot') === b)) { const p = b.position.toArray(); spuren.push(new THREE.VectorKeyframeTrack(b.name + '.position', zeiten, [...p, ...p])); }
  }
  for (const a of alt) { a.b.position.copy(a.p); a.b.quaternion.copy(a.q); }
  wurzel.updateMatrixWorld(true);
  wurzel.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); });
  return new THREE.AnimationClip(name, FLACH_DAUER, spuren);
}
