// 0.65.0 Bewegungen des Brockens (Boss): sein Modell bringt keine mit, darum werden sie beim Laden aus dem Skelett gerechnet (Stehen, Knöchelgang, Hieb, Sturz).
// Gedreht wird um Achsen der Welt (x = quer, +x-Drehung senkt, was nach vorn zeigt); Hände und Füße hängen im Modell an eigenen IK-Knochen und werden
// jedes Bild an das Ende des Arm- bzw. Beinstrangs gesetzt. Rechnet auch in Node (Tests).
import * as THREE from './lib/three.module.js';
import { BOSS_TAKT, BOSS_WIRKUNG } from '../gemeinsam/boss.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const glatt = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// Verlauf über Stützstellen [Zeit, Wert]
const verlauf = (t, p) => { if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * glatt((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };

export function brockenClips(szene) {
  const wurzel = szene, K = new Map(); wurzel.traverse(o => { const n = o.name.replace(/[.\[\]:/]/g, '').replace(/_\d+$/, ''); if (!K.has(n)) K.set(n, o); });
  const k = n => K.get(n);
  const teile = { rumpf: k('spine1'), kopf: k('head'), maul: k('lowermouth'), wurzel: k('_rootJoint'), armL: k('arm1L'), armR: k('arm1R'), ellL: k('arm2L'), ellR: k('arm2R'), beinL: k('leg1L'), beinR: k('leg1R'), knieL: k('leg2L'), knieR: k('leg2R') };
  const anker = [['arm2L_end', 'arm_IKL'], ['arm2R_end', 'arm_IKR'], ['leg3L_end', 'leg_IKL'], ['leg3R_end', 'leg_IKR']].map(([e, i]) => ({ ende: k(e), ik: k(i) }));
  if (Object.values(teile).some(o => !o) || anker.some(a => !a.ende || !a.ik)) throw new Error('Boss-Skelett unvollständig');
  wurzel.updateMatrixWorld(true);
  for (const a of anker) a.rel = a.ende.matrixWorld.clone().invert().multiply(a.ik.matrixWorld);
  const bewegt = [...new Set([...Object.values(teile), ...anker.map(a => a.ik)])];
  const ruhe = new Map(bewegt.map(o => [o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }]));
  const zurueck = () => { for (const [o, r] of ruhe) { o.position.copy(r.p); o.quaternion.copy(r.q); o.scale.copy(r.s); } wurzel.updateMatrixWorld(true); };
  const dreh = (o, achse, w) => {
    if (!w) return; const eltern = o.parent.getWorldQuaternion(new THREE.Quaternion()), welt = o.getWorldQuaternion(new THREE.Quaternion());
    o.quaternion.copy(eltern.invert().multiply(new THREE.Quaternion().setFromAxisAngle(achse, w).multiply(welt))); o.updateMatrixWorld(true);
  };
  const heben = (o, dy) => { if (!dy) return; const p = o.getWorldPosition(V()); p.y += dy; o.position.copy(o.parent.worldToLocal(p)); o.updateMatrixWorld(true); };
  const haengen = () => { for (const a of anker) { const m = new THREE.Matrix4().copy(a.ik.parent.matrixWorld).invert().multiply(a.ende.matrixWorld).multiply(a.rel); m.decompose(a.ik.position, a.ik.quaternion, a.ik.scale); a.ik.updateMatrixWorld(true); } };
  const bauen = (name, dauer, pose, bildrate = 30) => {
    const n = Math.max(2, Math.round(dauer * bildrate) + 1), zeiten = [], q = new Map(bewegt.map(o => [o, []])), p = new Map(bewegt.map(o => [o, []]));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) * dauer; zeiten.push(t); zurueck(); pose(t, dauer); haengen();
      for (const o of bewegt) { q.get(o).push(...o.quaternion.toArray()); p.get(o).push(...o.position.toArray()); }
    }
    zurueck();
    return new THREE.AnimationClip(name, dauer, bewegt.flatMap(o => [new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', zeiten, q.get(o)), new THREE.VectorKeyframeTrack(o.name + '.position', zeiten, p.get(o))]));
  };
  const Z2 = Math.PI * 2;
  return {
    Idle: bauen('Idle', 3, (t, d) => { const a = Math.sin(t / d * Z2); heben(teile.wurzel, a * 0.03); dreh(teile.rumpf, X, a * 0.035); dreh(teile.kopf, Y, Math.sin(t / d * Z2 + 1) * 0.28); dreh(teile.maul, X, 0.1 + Math.max(0, Math.sin(t / d * Z2 * 2)) * 0.18); }),
    // Knöchelgang: Arm und gegenüberliegendes Bein gemeinsam; nach vorn schwingt das Glied angehoben
    Walk: bauen('Walk', 1.2, (t, d) => {
      const f = t / d * Z2, s = Math.sin(f), heb = Math.max(0, Math.cos(f)), hebG = Math.max(0, -Math.cos(f));
      heben(teile.wurzel, Math.abs(Math.cos(f)) * 0.07 - 0.03); dreh(teile.rumpf, Z, s * 0.07); dreh(teile.rumpf, X, Math.cos(f * 2) * 0.04); dreh(teile.kopf, Z, -s * 0.06); dreh(teile.maul, X, 0.15);
      dreh(teile.armL, X, -s * 0.38 - heb * 0.18); dreh(teile.ellL, X, -heb * 0.4); dreh(teile.armR, X, s * 0.38 - hebG * 0.18); dreh(teile.ellR, X, -hebG * 0.4);
      dreh(teile.beinR, X, -s * 0.28); dreh(teile.knieR, X, heb * 0.3); dreh(teile.beinL, X, s * 0.28); dreh(teile.knieL, X, hebG * 0.3);
    }),
    // Hieb: aufbäumen, beide Fäuste niederschmettern (Treffer bei BOSS_WIRKUNG), zurück
    Idle_Attack: bauen('Idle_Attack', BOSS_TAKT, t => {
      const w = BOSS_WIRKUNG, auf = verlauf(t, [[0, 0], [w - 0.28, 1], [w - 0.1, 1], [w + 0.05, 0], [BOSS_TAKT, 0]]), schlag = verlauf(t, [[0, 0], [w - 0.1, 0], [w + 0.05, 1], [w + 0.45, 1], [BOSS_TAKT, 0]]);
      heben(teile.wurzel, auf * 0.06 - schlag * 0.04); dreh(teile.rumpf, X, -auf * 0.42 + schlag * 0.2); dreh(teile.kopf, X, -auf * 0.2); dreh(teile.maul, X, auf * 0.5 + schlag * 0.25);
      for (const [arm, ell, seite] of [[teile.armL, teile.ellL, 1], [teile.armR, teile.ellR, -1]]) { dreh(arm, X, -auf * 1.35 - schlag * 0.35); dreh(arm, Z, seite * auf * 0.3); dreh(ell, X, -auf * 0.35 + schlag * 0.15); }
    }),
    // Sturz: kurz hoch, dann sackt er zusammen und kippt auf die Seite
    Death: bauen('Death', 2.4, t => {
      const auf = verlauf(t, [[0, 0], [0.45, 1], [0.9, 0]]), fall = verlauf(t, [[0.5, 0], [1.7, 1]]);
      heben(teile.wurzel, auf * 0.2 + fall * 0.42); dreh(teile.wurzel, Z, fall * 1.15); dreh(teile.rumpf, X, -auf * 0.35 + fall * 0.2); dreh(teile.kopf, X, -auf * 0.4 + fall * 0.45); dreh(teile.maul, X, auf * 0.6 + fall * 0.35);
      dreh(teile.armL, X, -auf * 0.7 + fall * 0.35); dreh(teile.armR, X, -auf * 0.7 - fall * 0.5); dreh(teile.knieL, X, fall * 0.5); dreh(teile.knieR, X, fall * 0.35);
    }),
  };
}
