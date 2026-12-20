// 0.97 Hinlegen und Aufstehen der Soldaten und Spielfiguren mit Gewehr aus echten Bewegungsaufnahmen (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu;
// Gregor: „Hinlegen und Aufstehen der Soldaten ist sehr hässlich, zumindest das Aufstehen muss echter aussehen“). Bisher kippte die Figur über das Knie (soldatpose.mjs weicheLage).
// Daten: daten/bewegung_lage.json (tools/cmu_bewegung.mjs) – je Bild die Weltdrehung jedes Knochens gegenüber der T-Pose und die Hüfte in Hüfthöhen.
// Übertragung auf das Skelett der Figur (einmal je Figurenart, wie tools/echt/retarget.mjs): Ziel-Weltdrehung = Delta · Angleichung · Ruhedrehung des Ziels; die Angleichung dreht den
// Knochen der Ruhepose (Knochen → Kind) auf die Richtung der Quelle (Kopf, Füße, Zehen ohne). Hüfte waagerecht mit der Hüfthöhe skaliert, senkrecht so, dass der tiefste
// Auflagepunkt (Zehen, Knöchel, Knie, linke Hand/Ellbogen, Becken, Brust, Kopf mit Radius) auf dem Boden liegt – nichts schwebt, nichts sinkt ein.
// Ablauf je Bild (nach Mixer, Haltung und weicheLage): lageWechsel(fig, lw, soll, dt) erkennt den Wechsel Liegen ↔ Stehen und gibt die Lage zurück, die die alte Haltung
// zeigen soll (bis zur Mitte die alte, danach die neue – dort ist der Clip voll sichtbar); lageWechselAnwenden(...) legt den Clip darüber und blendet am Anfang und Ende
// weich in die Haltung davor bzw. danach. Gewehr: Die Darsteller trugen keins – die rechte Hand hält es tief an der rechten Seite (Lauf nach vorn, nie in den Boden),
// der rechte Arm greift per IK; die linke Hand stützt sich wie aufgenommen ab.
import { ROBBEN, robben, robbSchritt } from './robben.mjs';
import * as THREE from 'three';
import { griffZiel, armAnZiel, waffeAusHand, stuetzZiel } from './griffik.mjs';
import { zweiKnochenIK } from './ik.mjs';
import { STUETZ_GRIFF } from './sockets.mjs';
import { AUFSTEHEN_S, HINLEGEN_S, LAGE_EIN, LAGE_AUS } from '../gemeinsam/lagezeiten.mjs';
export { AUFSTEHEN_S, HINLEGEN_S };

let quelle = null, laden = null;
export function lageBewegungLaden(url = 'daten/bewegung_lage.json') {
  return (laden ??= fetch(url).then(r => (r.ok ? r.json() : null)).then(d => (quelle = d)).catch(() => null));
}
export const lageBewegungSetzen = d => { quelle = d; laden = Promise.resolve(d); };   // Tests/Werkzeuge

export const KIND = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
const ERSATZ_KIND = { Spine: ['Spine2', 'Neck'], Spine1: ['Neck'], Spine2: ['Head'] };   // fehlt der Wirbel darüber
// Auflagepunkte: Knochenursprung und Radius in Hüfthöhen (Knöchel und Zehen: Höhe in der Ruhepose). Rechte Hand/Ellbogen nicht: der Arm hält das Gewehr.
const AUFLAGE = { LeftToeBase: 'ruhe', RightToeBase: 'ruhe', LeftFoot: 'ruhe', RightFoot: 'ruhe', LeftLeg: 0.06, RightLeg: 0.06, LeftHand: 0.035, LeftForeArm: 0.045, Hips: 0.115, Spine2: 0.13, Head: 0.1 };
const HAND_IK = new Set(['LeftHand', 'LeftForeArm']);   // die linke Hand setzt die IK auf den Boden – sie bestimmt die Körperhöhe nicht
const GRAD = Math.PI / 180;
// 0.98.1 Gregor: „sieht aus, als ob ihr Genick gebrochen ist, der Kopf ist viel zu weit hinten“ – echte Liegehaltung: Schultern auf den Ellbogen etwas angehoben, Kopf nur leicht
// gehoben und nach vorn zum Schaft geneigt (Wange am Schaft, die Augen blicken über die Visierung), Hals nur mäßig überstreckt.
export const LIEGEN = { wirbel: [5, 7, 9], blick: 22, hals: 0.4, rollen: 10, knoechel: 1.2, huefteVoll: 0.12, huefteAus: 0.22 };   // Grad: Brust anheben je Wirbel (von unten), Gesicht so weit unter die Waagerechte, Hals von der Brust zum Kopf (Anteil),
// Kopf zur rechten Wange neigen; Knöchel auf das 1,2-Fache ihrer Standhöhe absenken; in den Clips gilt die Haltung bis zur Hüfthöhe huefteVoll ganz, ab huefteAus nicht mehr (Hüfthöhen)
export const finde = (wurzel, n) => { let r = null; wurzel.traverse(o => { if (!r && o.isBone && (o.name === n || o.name === 'mixamorig' + n || o.name === 'mixamorig:' + n)) r = o; }); return r; };

// Bewegung auf das Skelett von `szene` (unbewegte Figur aus figurLaden) übertragen → { namen, hips, clips: { name: { n, fps, dauer, q (lokal, n·k·4), p (Hüfte lokal, n·3) } } } | null
const cache = new WeakMap();
export function lageBewegungFuer(szene) {
  if (!quelle || !szene) return null;
  if (cache.has(szene)) return cache.get(szene);
  let r = null;
  try { r = uebertragen(szene, quelle); } catch (e) { console.warn('Lagewechsel: Übertragung fehlgeschlagen', e.message); }
  cache.set(szene, r); return r;
}
function uebertragen(szene, d) {
  szene.updateMatrixWorld(true);
  const inv = szene.matrixWorld.clone().invert(), K = d.knochen, I = Object.fromEntries(K.map((n, i) => [n, i]));
  const knoten = K.map(n => finde(szene, n));
  if (K[0] !== 'Hips' || !knoten[0] || !knoten[I.LeftUpLeg] || !knoten[I.Spine2] && !knoten[I.Spine]) return null;
  // Ruhepose (Szenenraum)
  const ruheWelt = new Map(), welt0 = o => { if (!ruheWelt.has(o)) { const m = inv.clone().multiply(o.matrixWorld), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); ruheWelt.set(o, { p, q, s: s.x }); } return ruheWelt.get(o); };
  const R = knoten.map(o => (o ? welt0(o).q : null));
  const A = K.map((n, i) => {
    const o = knoten[i], ziel = d.richtung[n]; if (!o || !ziel) return new THREE.Quaternion();
    let kind = KIND[n] && finde(szene, KIND[n]); if (!kind) for (const e of ERSATZ_KIND[n] ?? []) if ((kind = finde(szene, e))) break;
    if (!kind) return new THREE.Quaternion();
    const ist = welt0(kind).p.clone().sub(welt0(o).p); if (ist.lengthSq() < 1e-10) return new THREE.Quaternion();
    return new THREE.Quaternion().setFromUnitVectors(ist.normalize(), new THREE.Vector3(...ziel));
  });
  const hoehe = welt0(knoten[0]).p.y; if (!(hoehe > 0.05)) return null;
  const radius = K.map((n, i) => (knoten[i] && AUFLAGE[n] !== undefined ? (AUFLAGE[n] === 'ruhe' ? Math.max(0.015, welt0(knoten[i]).p.y) : AUFLAGE[n] * hoehe) : null));
  const index = new Map(knoten.map((o, i) => [o, i]).filter(([o]) => o));
  const linkerArm = [I.LeftArm, I.LeftForeArm, I.LeftHand].every(i => knoten[i]);
  const k = K.length, D = new THREE.Quaternion();
  const weltDrehungen = (c, f) => K.map((n, i) => {
    if (!knoten[i]) return null; const o = (f * k + i) * 4;
    return D.set(c.q[o] / 1e4, c.q[o + 1] / 1e4, c.q[o + 2] / 1e4, c.q[o + 3] / 1e4).normalize().clone().multiply(A[i]).multiply(R[i]);
  });
  // ein Bild: Weltdrehungen W, Hüfte hw (Szenenraum), handAuf 0…1 → lokale Drehungen in q ab Stelle o, Hüfte lokal in p ab Stelle op
  const bild = (W, hw, handAuf, q, o, p, op) => {
    let lage = fk(szene, knoten, index, W, hw);
    let tief = Infinity; radius.forEach((r, i) => { if (r !== null && !HAND_IK.has(K[i])) tief = Math.min(tief, lage.get(knoten[i]).p.y - r); });
    hw.y -= tief; lage = fk(szene, knoten, index, W, hw);
    if (linkerArm) {   // linke Hand: liegt sie in der Aufnahme auf, kommt sie auf den Boden der Figur (die Arme sind anders lang); nie darunter
      const s = lage.get(knoten[I.LeftArm]).p, e = lage.get(knoten[I.LeftForeArm]).p, h = lage.get(knoten[I.LeftHand]).p, rH = radius[I.LeftHand];
      const y = Math.max(rH, h.y + (rH - h.y) * handAuf);
      if (Math.abs(y - h.y) > 1e-4) {
        const pol = e.clone().sub(s.clone().add(h).multiplyScalar(0.5)), r = zweiKnochenIK(s.toArray(), s.distanceTo(e), e.distanceTo(h), [h.x, y, h.z], pol.toArray());
        const qo = new THREE.Quaternion().setFromUnitVectors(e.clone().sub(s).normalize(), new THREE.Vector3(...r.ellbogen).sub(s).normalize());
        const e2 = new THREE.Vector3(...r.ellbogen), h2 = h.clone().sub(s).applyQuaternion(qo).add(s);
        const qu = new THREE.Quaternion().setFromUnitVectors(h2.sub(e2).normalize(), new THREE.Vector3(...r.hand).sub(e2).normalize());
        W[I.LeftArm] = qo.clone().multiply(W[I.LeftArm]); W[I.LeftForeArm] = qu.multiply(qo).multiply(W[I.LeftForeArm]);   // die Hand behält ihre Weltdrehung
        lage = fk(szene, knoten, index, W, hw);
      }
    }
    const el = lage.get(knoten[0].parent) ?? { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
    p.set(hw.clone().sub(el.p).applyQuaternion(el.q.clone().invert()).divideScalar(el.s || 1).toArray(), op);
    for (let i = 0; i < k; i++) { const b = knoten[i]; if (!b) continue; const l = lage.get(b).lq; q.set([l.x, l.y, l.z, l.w], o + i * 4); }
    return lage;
  };
  const hueftWelt = (c, f) => new THREE.Vector3(c.h[f * 3] / 1e4 * hoehe, c.h[f * 3 + 1] / 1e4 * hoehe, c.h[f * 3 + 2] / 1e4 * hoehe);
  // Anschlag-Oberkörper (0.98.1): Brust über die Wirbel anheben, Kopf zum Schaft – im Liegen ganz, in den Clips nahe der Bauchlage (Hüfte tief) anteilig, damit Clip und
  // Liegehaltung zusammenpassen (vorher lag das Gesicht am Ende des Hinlegens am Boden und hob sich dann ruckartig). faktor: Anteil der Brustanhebung, kopf: Anteil der Kopfhaltung.
  const quer = new THREE.Vector3(1, 0, 0), vorAchse = new THREE.Vector3(0, 0, 1), summe = LIEGEN.wirbel.reduce((a, b) => a + b, 0);
  const brust = (c, f) => { const o = (f * k + I.Spine2) * 4; return Math.asin(klemme(new THREE.Vector3(...d.richtung.Spine2).applyQuaternion(D.set(c.q[o] / 1e4, c.q[o + 1] / 1e4, c.q[o + 2] / 1e4, c.q[o + 3] / 1e4).normalize()).y, -1, 1)) / GRAD; };
  const ab = d.clips.hinlegen, brustLiegen = brust(ab, ab.bilder - 1) + summe;   // Brustneigung im Liegen (Grad über der Waagerechten)
  const anheben = (W, faktor, kopf) => {
    const heben = (i, grad) => { if (W[i] && grad) W[i].premultiply(new THREE.Quaternion().setFromAxisAngle(quer, -grad * GRAD)); };
    let teil = 0;
    for (const [n, g] of [['Spine', LIEGEN.wirbel[0]], ['Spine1', LIEGEN.wirbel[1]], ['Spine2', LIEGEN.wirbel[2]]]) { teil += g * faktor; heben(I[n], teil); }
    for (const n of ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']) heben(I[n], teil);
    if (W[I.Head] && kopf > 0) {   // Kopf: Gesicht nach vorn, um LIEGEN.blick gesenkt (über die Visierung), zur rechten Wange geneigt – fest vorgegeben, die Aufnahme liegt hier auf der Wange
      const AR = i => A[i].clone().multiply(R[i]), delta = i => W[i].clone().multiply(AR(i).invert());
      const ziel = new THREE.Quaternion().setFromAxisAngle(quer, LIEGEN.blick * GRAD).multiply(new THREE.Quaternion().setFromAxisAngle(vorAchse, LIEGEN.rollen * GRAD));
      const dh = delta(I.Head).slerp(ziel, kopf);
      if (W[I.Neck]) { const dn = delta(I.Neck).slerp((W[I.Spine2] ? delta(I.Spine2) : delta(I.Neck)).slerp(dh, LIEGEN.hals), kopf); W[I.Neck] = dn.multiply(AR(I.Neck)); }   // Hals zwischen Brust und Kopf
      W[I.Head] = dh.multiply(AR(I.Head));
    } else heben(I.Neck, teil);
    return W;
  };
  const clips = {};
  for (const [name, c] of Object.entries(d.clips)) {
    const n = c.bilder, q = new Float32Array(n * k * 4), p = new Float32Array(n * 3);
    for (let f = 0; f < n; f++) {
      const u = glatt(klemme((LIEGEN.huefteAus - c.h[f * 3 + 1] / 1e4) / (LIEGEN.huefteAus - LIEGEN.huefteVoll), 0, 1));   // nahe der Bauchlage
      const faktor = u * klemme((brustLiegen - brust(c, f)) / summe, 0, 1);
      bild(anheben(weltDrehungen(c, f), faktor, u), hueftWelt(c, f), (c.hand?.[f] ?? 0) / 100, q, f * k * 4, p, f * 3);
    }
    clips[name] = { n, fps: c.fps, dauer: c.dauer, q, p, g: c.g ? Float32Array.from(c.g, v => v / 1e4) : null };   // 0.99.150 g: Gleitanteil (Hüfthöhen, je Bild x, z), siehe lageWechselAnwenden
  }
  // Liegen im Anschlag: letzte Lage des Hinlegens mit dem Anschlag-Oberkörper (die Arme führt lageWechselAnwenden ans Gewehr)
  const W = anheben(weltDrehungen(ab, ab.bilder - 1), 1, 1);
  // Unterschenkel flach auf den Boden (in der Aufnahme lagen die Füße angehoben): um das Knie drehen, bis der Knöchel unten ist; Fuß und Zehen drehen mit
  const hwL = hueftWelt(ab, ab.bilder - 1), mL = ab.bilder - 1; if (ab.g) { hwL.x += ab.g[mL * 2] / 1e4 * hoehe; hwL.z += ab.g[mL * 2 + 1] / 1e4 * hoehe; }   // 0.99.150 Hinlegen mit fester Wurzel: die Liegelage am Standort (h + g, wie bisher)
  { const lage = fk(szene, knoten, index, W, hwL); let tief = Infinity; radius.forEach((r, i) => { if (r !== null && !HAND_IK.has(K[i])) tief = Math.min(tief, lage.get(knoten[i]).p.y - r); }); hwL.y -= tief; }   // erst auf den Boden
  for (const S of ['Left', 'Right']) {
    const iU = I[S + 'Leg'], iF = I[S + 'Foot'], iZ = I[S + 'ToeBase']; if (!knoten[iU] || !knoten[iF]) continue;
    const lage = fk(szene, knoten, index, W, hwL), e = lage.get(knoten[iU]).p, h = lage.get(knoten[iF]).p, y = radius[iF] * LIEGEN.knoechel;
    if (h.y <= y) continue;
    const alt = h.clone().sub(e), L = alt.length(), dy = Math.max(-L * 0.98, y - e.y), waag = new THREE.Vector3(alt.x, 0, alt.z).normalize().multiplyScalar(Math.sqrt(L * L - dy * dy));
    const qu = new THREE.Quaternion().setFromUnitVectors(alt.normalize(), waag.setY(dy).normalize());
    for (const i of [iU, iF, iZ]) if (W[i]) W[i].premultiply(qu);
  }
  const lq = new Float32Array(k * 4), lp = new Float32Array(3);
  bild(W, hwL, 0, lq, 0, lp, 0);
  return { namen: K.filter((n, i) => knoten[i]), alle: K, hips: K[0], clips, liegen: { q: lq, p: lp }, hoehe };
}
// Weltlage (Szenenraum) der abgebildeten Knochen und ihrer Vorfahren: Map Knoten → { p, q, s, lq (lokale Drehung) }; W = Weltdrehungen je abgebildetem Knochen
export function fk(szene, knoten, index, W, hipsWelt) {
  const aus = new Map();
  const welt = o => {
    if (aus.has(o)) return aus.get(o);
    let r;
    if (o === szene || !o.parent) r = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, lq: new THREE.Quaternion() };
    else {
      const el = welt(o.parent), i = index.get(o), lq = i !== undefined ? el.q.clone().invert().multiply(W[i]) : o.quaternion.clone();
      const q = el.q.clone().multiply(lq), s = el.s * o.scale.x;
      const p = o === knoten[0] ? hipsWelt.clone() : o.position.clone().multiplyScalar(el.s).applyQuaternion(el.q).add(el.p);
      r = { p, q, s, lq };
    }
    aus.set(o, r); return r;
  };
  for (const o of knoten) if (o) welt(o);
  return aus;
}

// ---- Ablauf je Figur ----
const klemme = (v, a, b) => Math.min(b, Math.max(a, v)), glatt = u => u * u * (3 - 2 * u);
const dauer = art => (art === 'auf' ? AUFSTEHEN_S : HINLEGEN_S);
const UMDENKEN_S = 0.3;   // Überblenden beim Umentscheiden mitten im Wechsel
// Wechsel erkennen und Lage für die alte Haltung liefern. lw = Gewichte { k, l } (soldatlogik.lageGewichte), soll 0 stehen | 1 knien | 2 liegen.
// Ohne Daten oder passendes Skelett: soll unverändert (alter Übergang über das Knie).
export function lageWechsel(fig, lw, soll, dt, frei = true) {   // frei = false: ohne Clip wechseln (Spieler ohne Gewehr liegt gekippt, figur.mjs)
  const z = fig.lwx;
  if (!z) { fig.lwx = { soll, art: null, t: 0 }; if (!quelle) lageBewegungLaden(); lw.k = soll === 1 ? 1 : 0; lw.l = soll === 2 ? 1 : 0; return soll; }   // erstes Bild: gleich in der Lage
  if (!frei || !quelle || !fig.mixer || !lageBewegungFuer(fig.daten?.szene)) { z.soll = soll; z.art = null; return soll; }
  if (soll !== z.soll) {
    const war = z.soll; z.soll = soll;
    if (z.art === 'auf' && soll === 2) { z.t = (1 - z.t / AUFSTEHEN_S) * HINLEGEN_S; z.art = 'ab'; z.um = UMDENKEN_S; }   // es überlegt sich anders: rückwärts auf dem anderen Clip
    else if (z.art === 'ab' && soll === 0) { z.t = (1 - z.t / HINLEGEN_S) * AUFSTEHEN_S; z.art = 'auf'; z.um = UMDENKEN_S; }   // (andere Aufnahme: kurz aus der letzten Haltung überblenden)
    else if (z.art) z.art = null;   // Knien: alter Übergang
    else if (war === 2 && soll === 0 && lw.l > 0.98) { z.art = 'auf'; z.t = 0; }
    else if (war === 0 && soll === 2 && lw.l < 0.02 && lw.k < 0.02) { z.art = 'ab'; z.t = 0; }
  }
  if (!z.art) return soll;
  z.t += dt * (fig.lageTempo?.[z.art] ?? 1) * (z.art === 'auf' && fig.lageEile > 1 ? fig.lageEile : 1); z.um = Math.max(0, (z.um ?? 0) - dt);   // 0.99.44 losrennen aus dem Liegen: Aufstehen im Laufschritt; 20.12. Spieler: lageTempo (gemeinsam/lagezeiten.mjs SPIELER_LAGE_TEMPO)
  const T = dauer(z.art);
  if (z.t >= T) { z.art = null; return soll; }
  const eff = (z.art === 'auf') === (z.t < T / 2) ? 2 : 0;
  lw.k = 0; lw.l = eff === 2 ? 1 : 0;
  return eff;
}
export const lageWechselLaeuft = fig => !!fig?.lwx?.art;
// sperrt die Bewegung (Spieler): solange der Clip voll läuft, nicht in der Ausblendung am Ende
// 0.99.44 Gregor: „aufstehen, loslaufen, ohne zusätzliche Wartezeit“ – wer aus dem Liegen losrennt (fig.lageEile > 1), steht schneller auf und läuft dabei schon los
export const LAGE_EILE = 1.5;   // 20.12. zusätzlich zu SPIELER_LAGE_TEMPO: Aufstehen im Laufschritt ≈ 0,6 s
export const lageWechselSperrt = fig => { const z = fig?.lwx; return !!z?.art && !(z.art === 'auf' && fig.lageEile > 1) && z.t < dauer(z.art) - LAGE_AUS[z.art]; };
export function lageWechselAbbrechen(fig) { if (fig?.lwx) fig.lwx.art = null; }

const _n = [], _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _gp = new THREE.Vector3(), _gq = new THREE.Quaternion();
// Haltung merken (abgebildete Knochen, Hüfte, Gruppe, Waffe in Welt) bzw. die Gruppe aufrecht an den Ort stellen
// 0.99.150 Hüftposition (ziel, im Elternraum der Hüfte) um (gx, gz) m im Figurrahmen (x links, z vorn) verschieben – Gruppe bei (x, y, z) mit Blick (sb, cb)
function hueftVersatz(g, hip, x, y, z, gx, gz, sb, cb, ziel) {
  if (!hip.parent) return;
  g.position.set(x, y, z); g.updateMatrixWorld(true); _m4.copy(hip.parent.matrixWorld).invert();
  const o = _p2.set(x, y, z).applyMatrix4(_m4), w = _gp.set(x + gx * cb + gz * sb, y, z - gx * sb + gz * cb).applyMatrix4(_m4);
  ziel.add(w.sub(o));
}
function merken(fig, kn, hip) {
  const g = fig.gruppe; g.updateMatrixWorld(true);
  kn.forEach((b, i) => { (_n[i] ??= new THREE.Quaternion()).copy(b ? b.quaternion : _q.identity()); });
  const waffe = fig.griffH && fig.waffenObjekt && fig.waffenObjekt.parent === g ? fig.waffenObjekt : null;
  return { hip: hip.position.clone(), pos: g.position.clone(), quat: g.quaternion.clone(), waffe, wm: waffe ? new THREE.Matrix4().multiplyMatrices(g.matrixWorld, waffe.matrix) : null };
}
function mischen(fig, kn, hip, alt, w) {   // gesetzte Lage mit der gemerkten mischen (w = Anteil der neuen)
  if (w >= 0.998) return;
  const g = fig.gruppe;
  kn.forEach((b, i) => { if (b) b.quaternion.copy(_q.copy(_n[i]).slerp(b.quaternion, w)); });
  hip.position.lerpVectors(alt.hip, hip.position, w);
  g.position.lerpVectors(alt.pos, g.position, w); g.quaternion.copy(_q.copy(alt.quat).slerp(g.quaternion, w));
}
const knochenVon = (fig, ziel) => fig.lwKnochen ??= ziel.alle.map(n => (ziel.namen.includes(n) ? finde(fig.koerper, n) : null));

// Nach weicheLage aufrufen. x, y, z = Ort (Boden), blick = Richtung der Figur, wl = Gewicht der Liegehaltung (lageGewichte l)
const LIEG_TIEFER = 0.02;
export function lageWechselAnwenden(fig, x, y, z, blick, wl = 0) {
  liegendeWaffe(fig);
  if (!fig.mixer) return;
  const ziel = lageBewegungFuer(fig.daten?.szene); if (!ziel) return;
  const kn = knochenVon(fig, ziel), hip = kn[0], g = fig.gruppe, k = ziel.alle.length;
  // 0.99.150 Paket E: Soldaten rückt der Server beim Aufstehen um fig.aufstehRueck m zurück (gemeinsam/lagezeiten.mjs) – solange der Clip läuft, liegt die alte Lage
  // noch dort, wo sie lag (so weit vor dem neuen Standort)
  const rueck = fig.lwx?.art === 'auf' ? fig.aufstehRueck ?? 0 : 0, sb = Math.sin(blick), cb = Math.cos(blick);
  const vor = fig.lwx?.art === 'ab' ? fig.hinlegVor ?? 0 : 0;   // 0.99.150 Soldaten rückt der Server beim Hinlegen um so viel nach vorn (gemeinsam/lagezeiten.mjs hinlegVor)
  if (wl > 0.002) {   // Liegen im Anschlag (ersetzt die gekippte Haltung aus lagepose.mjs)
    const alt = merken(fig, kn, hip);
    g.rotation.set(0, blick, 0, 'YXZ'); g.position.set(x + sb * rueck, y, z + cb * rueck);
    kn.forEach((b, i) => { if (b) b.quaternion.fromArray(ziel.liegen.q, i * 4); });
    hip.position.fromArray(ziel.liegen.p, 0);
    mischen(fig, kn, hip, alt, wl); g.position.y -= LIEG_TIEFER * Math.min(1, wl); g.updateMatrixWorld(true);   // 20.12. gemessen lag die Hüfte ~3 cm zu hoch (2 cm: sonst stecken die Stiefelspitzen im Boden)
    const rb = robbSchritt(fig, x, z), gewehr = !!alt.waffe && fig.waffenObjekt?.visible !== false;
    if (!fig.lwx?.art) { robben(rb, n => kn[ziel.alle.indexOf(n)], wl, !gewehr); g.updateMatrixWorld(true); }
    if (alt.waffe) gewehrAnschlag(fig, alt.waffe, alt.wm, wl, y, blick, fig.lwx?.art ? 0 : rb.a * Math.sin(rb.u) * ROBBEN.vor);
  }
  const st = fig.lwx; if (!st?.art) return;
  const c = ziel.clips[st.art === 'auf' ? 'aufstehen' : 'hinlegen'], T = c.dauer, t = klemme(st.t, 0, T);
  const w = glatt(klemme(Math.min(t / LAGE_EIN[st.art], (T - t) / LAGE_AUS[st.art], 1), 0, 1));
  // 0.99.150 Hinlegen mit Vorrücken: die Haltung davor steht noch am alten Standort (Stehanteil 1 − wl; die Liegelage aus dem Zweig oben liegt schon am neuen)
  const standVor = vor * (1 - klemme(wl, 0, 1));
  if (w < 0.002) { if (standVor > 1e-4) hueftVersatz(g, hip, x, y, z, 0, -standVor, sb, cb, hip.position); return; }
  const alt = merken(fig, kn, hip);
  if (standVor > 1e-4) hueftVersatz(g, hip, x, y, z, 0, -standVor, sb, cb, alt.hip);
  // Clip-Bild (lineare Mischung zweier Bilder)
  const f = klemme(t * c.fps, 0, c.n - 1), i0 = Math.floor(f), i1 = Math.min(c.n - 1, i0 + 1), a = f - i0;
  g.rotation.set(0, blick, 0, 'YXZ'); g.position.set(x, y, z);
  kn.forEach((b, i) => { if (b) b.quaternion.copy(_q.fromArray(c.q, (i0 * k + i) * 4).slerp(_q2.fromArray(c.q, (i1 * k + i) * 4), a)); });
  hip.position.fromArray(c.p, i0 * 3).lerp(_p.fromArray(c.p, i1 * 3), a);
  if (c.g && hip.parent) {   // 0.99.150 Aufstehen: der Clip steht mit den Füßen am Platz (Hüfte bezogen auf den Standort am Ende). Ohne Zurückrücken (Spielfiguren) gleitet er wie bisher
    // um g; mit Zurückrücken (Soldaten) entfällt er im Verhältnis rueck : Clipversatz (die ~0,12 Hüfthöhen seitlich kommen beim Einblenden aus der Liegehaltung).
    // Als Hüftversatz, damit Überblenden und Umentscheiden ihn mitnehmen.
    // Hinlegen mit Vorrücken: der Clip bezieht sich auf den Standort am Anfang, der liegt jetzt vor m hinter dem (vorgerückten) Standort – konstant −vor, g im Verhältnis kleiner
    const H = ziel.hoehe * g.scale.y, m = c.n - 1, k = rueck > 0 ? 1 - klemme(rueck / (Math.abs(c.g[1]) * H || 1), 0, 1) : vor > 0 ? 1 - klemme(vor / (Math.abs(c.g[m * 2 + 1]) * H || 1), 0, 1) : 1;
    const gx = (c.g[i0 * 2] * (1 - a) + c.g[i1 * 2] * a) * H * k, gz = (c.g[i0 * 2 + 1] * (1 - a) + c.g[i1 * 2 + 1] * a) * H * k - vor;
    if (Math.abs(gx) + Math.abs(gz) > 1e-5) hueftVersatz(g, hip, x, y, z, gx, gz, sb, cb, hip.position);
  }
  mischen(fig, kn, hip, alt, w);
  const letzt = fig.lwLetzt ??= { q: new Float32Array(k * 4), p: new THREE.Vector3() };
  if (st.um > 0) { const u = glatt(1 - st.um / UMDENKEN_S); kn.forEach((b, i) => { if (b) b.quaternion.copy(_q.fromArray(letzt.q, i * 4).slerp(b.quaternion, u)); }); hip.position.lerpVectors(letzt.p, hip.position, u); }
  kn.forEach((b, i) => { if (b) b.quaternion.toArray(letzt.q, i * 4); }); letzt.p.copy(hip.position);
  g.updateMatrixWorld(true);
  if (alt.waffe) gewehrTragen(fig, alt.waffe, alt.wm, w, y, blick);
  if (w > 0.5 && fig.fingerL) fig.fingerStellen?.(fig.fingerL, null);   // die linke Hand stützt sich ab: Finger locker
}

// Liegen im Anschlag (lagepose.mjs kippt die ganze Figur und führt die Hände per IK nach vorn): Die Waffe hängt an der Figurgruppe und kippte mit – der Lauf zeigte in den
// Boden. Für Figuren ohne übertragene Bewegung (und als Ausgangslage der Mischung) die Waffe an die rechte Hand setzen (Griffpunkt im Handrahmen, wie griffik.waffeAusHand).
function liegendeWaffe(fig) {
  const g = fig.gruppe, waffe = fig.waffenObjekt, gh = fig.griffH;
  if (!gh || !waffe || waffe.parent !== g || Math.abs(g.rotation.x) < 0.001) return;
  g.updateMatrixWorld(true); waffeAusHand(gh.R.rahmen, waffe, _p2, _q2, waffe.userData.skala ?? 1); gh.setzen(waffe, _p2, _q2, waffe.userData.skala ?? 1);
}

// Gewehr liegend im Anschlag: Kolben an der rechten Schulter, Lauf waagerecht nach vorn (wie griffhaltung POSEN.lang.ziel), rechte Hand am Griff, linke am Vorderschaft,
// Ellbogen nach unten-außen (aufgestützt), nie unter den Boden.
export const ANSCHLAG = { rechts: -0.09, tief: -0.05, vor: 0, senken: 3, stuetzZurueck: 0.3 };   // m je 0,5 m Armlänge bzw. Grad; stuetzZurueck: linke Hand so weit zum Griff hin (Ellbogen bleibt am Boden)
function gewehrAnschlag(fig, waffe, nWaffe, w, boden, blick, schub = 0) {
  const gh = fig.griffH, u = waffe.userData, s = u.skala ?? 1, m = armLaenge(gh.R) / 0.5;
  const vor = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), rechts = new THREE.Vector3(-Math.cos(blick), 0, Math.sin(blick));
  const d = vor.clone().multiplyScalar(Math.cos(ANSCHLAG.senken * GRAD)); d.y = -Math.sin(ANSCHLAG.senken * GRAD);
  const pW = gh.R.arm.getWorldPosition(new THREE.Vector3()).addScaledVector(rechts, ANSCHLAG.rechts * m).addScaledVector(vor, (ANSCHLAG.vor + schub) * m).addScaledVector(d, -(u.hintenX ?? -0.25) * s);
  pW.y += ANSCHLAG.tief * m;
  const obenV = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), qW = new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(d, obenV, new THREE.Vector3().crossVectors(d, obenV)));
  if (w < 0.998 && nWaffe) { nWaffe.decompose(_p2, _q2, _s); pW.lerpVectors(_p2, pW, w); qW.copy(_q2.slerp(qW, w)); }
  gh.setzen(waffe, pW, qW, s);
  griffZiel(waffe, _gp, _gq); armAmBoden(gh.R, _gp, _gq, rechts, boden);
  if (u.vorder) { stuetzZiel(waffe, 'unter', _gp, _gq, ANSCHLAG.stuetzZurueck * m); armAmBoden(gh.L, _gp, _gq, rechts.clone().negate(), boden); fig.fingerStellen?.(fig.fingerL, u.fingerL ?? STUETZ_GRIFF); }
}
const armLaenge = A => { const a = A.arm.getWorldPosition(new THREE.Vector3()), e = A.unter.getWorldPosition(new THREE.Vector3()); return a.distanceTo(e) + e.distanceTo(A.hand.getWorldPosition(new THREE.Vector3())); };
// Arm-IK mit dem Ellbogen so tief wie möglich, aber nicht unter dem Boden (liegend: aufgestützt), leicht nach außen (0.98.1; vorher sprang der Ellbogen bei Bodenberührung nach oben)
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _C = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _dir = new THREE.Vector3(), _pol = new THREE.Vector3();
function armAmBoden(A, pos, quat, aussen, boden) {
  A.arm.getWorldPosition(_S); A.unter.getWorldPosition(_E); A.hand.getWorldPosition(_C);
  const l1 = _S.distanceTo(_E), l2 = _E.distanceTo(_C), roh = _dir.subVectors(pos, _S).length(); _dir.divideScalar(roh || 1);
  const d = klemme(roh, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4), ca = klemme((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), rho = Math.sqrt(1 - ca * ca) * l1;
  _C.copy(_S).addScaledVector(_dir, ca * l1);
  _u.copy(aussen).addScaledVector(_dir, -aussen.dot(_dir)); if (_u.lengthSq() < 1e-8) _u.set(0, -1, 0); _u.normalize(); _v.crossVectors(_dir, _u);
  const he = boden + 0.05; let best = Infinity;
  for (let i = 0; i < 48; i++) {
    const t = i / 48 * Math.PI * 2, ex = Math.cos(t), ey = Math.sin(t), y = _C.y + rho * (ex * _u.y + ey * _v.y);
    const wert = (y < he ? 10 * (he - y) : y - he) - 0.04 * ex;   // tief, aber nicht unter den Boden; bei Gleichstand nach außen
    if (wert < best) { best = wert; _pol.copy(_u).multiplyScalar(ex).addScaledVector(_v, ey); }
  }
  armAnZiel(A, pos, quat, _pol, 1);
}
export const TRAGEN = { vor: 0.16, rechts: 0.08, tief: 0.3, senken: 16, boden: 0.07, griffBoden: 0.13, reichweite: 0.92 };   // m je 0,5 m Armlänge, Grad, m
function gewehrTragen(fig, waffe, nWaffe, w, boden, blick) {
  const gh = fig.griffH, R = gh.R, u = waffe.userData, s = u.skala ?? 1;
  const schulter = R.arm.getWorldPosition(new THREE.Vector3()), ell = R.unter.getWorldPosition(new THREE.Vector3()), hand = R.hand.getWorldPosition(new THREE.Vector3());
  const armL = schulter.distanceTo(ell) + ell.distanceTo(hand), m = armL / 0.5;
  const vor = new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), rechts = new THREE.Vector3(-Math.cos(blick), 0, Math.sin(blick));
  const G = schulter.clone().addScaledVector(vor, TRAGEN.vor * m).addScaledVector(rechts, TRAGEN.rechts * m); G.y -= TRAGEN.tief * m;
  const gx = u.griffP?.x ?? 0, vorn = Math.max(0.3, ((u.vorneX || u.muendung?.position.x || gx + 0.5) - gx) * s), hinten = Math.max(0.15, (gx - (u.hintenX || gx - 0.3)) * s);
  const tiefst = boden + TRAGEN.boden;
  G.y = Math.max(G.y, boden + TRAGEN.griffBoden);
  // Lauf: gesenkt, aber Mündung und Kolben über dem Boden
  let dy = -Math.sin(TRAGEN.senken * GRAD);
  const unten = (tiefst - G.y) / vorn, oben = (G.y - tiefst) / hinten;
  dy = Math.max(dy, unten); if (dy > oben) dy = oben;
  dy = klemme(dy, -0.7, 0.7);
  // Reichweite des Arms
  const zuG = G.clone().sub(schulter), weit = armL * TRAGEN.reichweite; if (zuG.length() > weit) G.copy(schulter).addScaledVector(zuG.normalize(), weit);
  if (G.y < boden + TRAGEN.griffBoden) G.y = boden + TRAGEN.griffBoden;
  const d = vor.clone().multiplyScalar(Math.sqrt(1 - dy * dy)); d.y = dy;
  const obenV = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), seit = new THREE.Vector3().crossVectors(d, obenV);
  const qW = new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(d, obenV, seit));
  const pW = G.clone().sub(u.griffP ? u.griffP.clone().multiplyScalar(s).applyQuaternion(qW) : new THREE.Vector3());
  if (w < 0.998 && nWaffe) { nWaffe.decompose(_p2, _q2, _s); pW.lerpVectors(_p2, pW, w); qW.copy(_q2.slerp(qW, w)); }
  gh.setzen(waffe, pW, qW, s);
  griffZiel(waffe, _gp, _gq);
  armAmBoden(R, _gp, _gq, rechts, boden);   // die linke Hand: beim Ausblenden aus der Mischung zurück an den Vorderschaft (alte Haltung)
}
