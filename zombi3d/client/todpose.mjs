// 20.12. Gregor: „Stehende sollen beim Sterben auch mal auf den Bauch/das Gesicht fallen oder seitlich … Abwechslung!“ und „liegende Tote sollen den Kopf fallen lassen“
// Es gibt nur einen Sterbe-Clip (Death, rückwärts). Die anderen Stürze entstehen aus den Lagen (client/lagepose.mjs): Knie knicken ein, dann kippt die Figur
// um die Füße nach vorn bzw. zur Seite in die Bauchlage; seitlich wird sie zusätzlich um die Körperachse auf die Flanke gerollt. Danach sackt sie zusammen (todLiegen).
import * as THREE from 'three';
import { weicheLage } from './soldatpose.mjs';
import { knochen, ort, glied } from './lagepose.mjs';
import { weltDrehen } from './griffik.mjs';
import { lageWechselAnwenden } from './lagewechsel.mjs';

export const TOD = Object.freeze({ knick: 0.22, fall: 0.55, sacken: 0.45, rolle: 1.3, flanke: 0.08, weit: 0.95, kopfBoden: 0.13, kopfDreh: 1.0, brust: 0.22 });
// Anteile je Trefferrichtung: [rück, vorn, seitlich]; von hinten getroffen fällt man eher nach vorn
const ANTEIL = { vorn: [0.5, 0.2, 0.3], hinten: [0.15, 0.6, 0.25] };
const zz = n => { let h = 2166136261; for (const c of String(n)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 10007) / 10007; };
// id: Soldat (gleich auf allen Bildschirmen); vonHinten: Schütze hinter ihm
export function todArt(id, vonHinten = false) {
  const [r, v] = ANTEIL[vonHinten ? 'hinten' : 'vorn'], x = zz(id);
  if (x < r) return 'rueck';
  if (x < r + v) return 'vorn';
  return zz(id + 's') < 0.5 ? 'links' : 'rechts';
}
const glatt = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
// Sturz nach vorn oder zur Seite; T = Sekunden seit dem Tod. Nach Mixer und setzePose aufrufen (Grundclip: Stehen mit Zielhaltung, ohne Waffe).
// Erst knicken die Knie ein und der Körper kippt um die Füße (gekippte Lage aus lagepose.mjs), in der zweiten Hälfte geht er in die aufgenommene Bauchlage über
// (lagewechsel.mjs lageWechselAnwenden), die Hüfte TOD.weit vor dem Standort.
export function todFall(fig, art, T, x, y, z, blick) {
  const g = fig.gruppe, s = g.scale.y, seite = art === 'links' ? 1 : art === 'rechts' ? -1 : 0, fb = blick + seite * Math.PI / 2, sb = Math.sin(fb), cb = Math.cos(fb);
  const u = Math.max(0, Math.min(1, (T - TOD.knick) / TOD.fall)), wl = u * u, wk = 0.55 * glatt(T / TOD.knick) * (1 - u);
  g.rotation.order = 'YXZ'; g.rotation.y = fb; g.updateMatrixWorld(true);
  weicheLage(fig, wk, wl, y, fb);
  g.position.x += sb * 0.95 * s * wl; g.position.z += cb * 0.95 * s * wl;   // um die Füße kippen, nicht zurückrutschen (lagePose legt die Mitte auf den Standort)
  g.updateMatrixWorld(true);
  lageWechselAnwenden(fig, x + sb * TOD.weit * s, y, z + cb * TOD.weit * s, fb, glatt((u - 0.45) / 0.55));
  if (seite) {   // auf die Flanke rollen (um die Körperachse durch die Hüfte), Brust zur alten Blickrichtung
    const k = knochen(fig), lang = new THREE.Vector3(sb, 0, cb), v = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick));
    if (fig.todRolle === undefined) fig.todRolle = new THREE.Vector3(0, -1, 0).applyAxisAngle(lang, TOD.rolle).dot(v) > 0 ? 1 : -1;   // Brust zeigt in der Bauchlage nach unten
    g.updateMatrixWorld(true); const dreh = _q.setFromAxisAngle(lang, fig.todRolle * TOD.rolle * glatt(u)), p = k.Spine ? ort(k.Spine) : g.position.clone();
    g.position.sub(p).applyQuaternion(dreh).add(p); g.quaternion.premultiply(dreh); g.position.y += TOD.flanke * s * glatt(u);
  }
  g.updateMatrixWorld(true);
  return { fb, u };
}
// Zusammensacken am Boden: Brust flach, Kopf sinkt bis auf den Boden (Wange auf), Arme fallen locker neben den Körper. fb = Richtung Füße → Kopf, s = 0…1
export function todLiegen(fig, y, fb, s, o = {}) {
  s = glatt(s); if (s <= 0) return;
  const k = knochen(fig), g = fig.gruppe; if (!k.Head || !k.UpperArm_R || !k.Neck) return;
  g.updateMatrixWorld(true);
  const lang = new THREE.Vector3(Math.sin(fb), 0, Math.cos(fb)), quer = new THREE.Vector3(Math.cos(fb), 0, -Math.sin(fb)), wange = o.wange ?? 1;
  const senken = (n, w) => k[n] && weltDrehen(k[n], _q.setFromAxisAngle(quer, w));   // quer = links: positiv senkt nach vorn
  if (!o.flanke) {
    // Brust ablegen: Oberkörper senken, bis die Brust (Spine2) knapp über dem Boden liegt
    if (k.Spine2) for (let i = 0; i < 6 && ort(k.Spine2).y > y + TOD.brust; i++) { senken('Spine1', 0.06 * s); senken('Spine2', 0.06 * s); g.updateMatrixWorld(true); }
    // Kopf: Hals und Kopf senken, bis der Kopf aufliegt, dann zur Seite drehen
    for (let i = 0; i < 12 && ort(k.Head).y > y + TOD.kopfBoden + 0.02; i++) { senken('Neck', 0.07 * s); senken('Head', 0.07 * s); g.updateMatrixWorld(true); }
    for (const [n, w] of [['Neck', 0.35], ['Head', 0.65]]) weltDrehen(k[n], _q.setFromAxisAngle(lang, wange * w * TOD.kopfDreh * s));
  } else {   // auf der Flanke: Kopf kippt zur Bodenseite, bis er aufliegt
    const unten = new THREE.Vector3(), hals = ort(k.Neck), kopf = ort(k.Head); unten.crossVectors(kopf.clone().sub(hals), new THREE.Vector3(0, -1, 0));
    if (unten.lengthSq() > 1e-4) { unten.normalize(); for (let i = 0; i < 10 && ort(k.Head).y > y + TOD.kopfBoden + 0.04; i++) { weltDrehen(k.Neck, _q.setFromAxisAngle(unten, 0.07 * s)); weltDrehen(k.Head, _q.setFromAxisAngle(unten, 0.07 * s)); g.updateMatrixWorld(true); } }
  }
  g.updateMatrixWorld(true);
  // Arme: Hand vorn bzw. neben der Hüfte auf den Boden (IK), weich von der bisherigen Haltung dorthin
  const mitte = k.Spine2 ? ort(k.Spine2) : ort(k.Neck), arme = ['UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L'].map(n => k[n]), vorher = arme.map(b => b?.quaternion.clone());
  for (const [i, vor, aus] of [[0, o.armR ?? -0.35, 0.3], [3, o.armL ?? 0.3, 0.42]]) {
    if (!arme[i]) continue;
    const sch = ort(arme[i]), raus = sch.clone().sub(mitte).setY(0); if (raus.lengthSq() < 1e-6) raus.copy(quer); raus.normalize();
    const ziel = sch.clone().addScaledVector(lang, vor).addScaledVector(raus, aus); ziel.y = y + 0.05;
    glied(arme[i], arme[i + 1], arme[i + 2], ziel, raus.clone().add(Y));
  }
  arme.forEach((b, i) => { if (b) { _q.copy(b.quaternion); b.quaternion.copy(vorher[i]).slerp(_q, s); } });
  g.updateMatrixWorld(true);
  // Beine: ein Fuß, der in die Luft ragt (aufgenommene Bauchlage, auf die Flanke gerollt), sinkt auf den Boden, Knie nach vorn
  const beine = ['RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'].map(n => k[n]), bv = beine.map(b => b?.quaternion.clone());
  for (const i of [0, 3]) { const f = beine[i + 2] && ort(beine[i + 2]); if (!f || f.y < y + 0.2) continue; f.y = y + 0.1; glied(beine[i], beine[i + 1], beine[i + 2], f, lang.clone().sub(Y)); g.updateMatrixWorld(true); }
  beine.forEach((b, i) => { if (b) { _q.copy(b.quaternion); b.quaternion.copy(bv[i]).slerp(_q, s); } });
  g.updateMatrixWorld(true);
}
