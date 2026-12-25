// 25.12.2026 Gregor: „Prüfe die Bewegungsabläufe der Soldaten … Kannst du die wesentlich verbessern?“ – was den Clips fehlt, aus dem Code (nach dem Mixer, vor der Waffenhaltung, damit Gewehr und
// Hände den Schultern folgen; client/griffhaltung.mjs):
//  schrittRichtung  – die Beine laufen dorthin, wohin er geht, der Oberkörper bleibt auf dem Ziel (seitwärts, schräg, rückwärts); auch das Drehen auf der Stelle
//  zucken           – Trefferreaktion je Stelle (Brust, Schulter, Rücken, Bauch, Bein)
//  lugen            – an der Hausecke: Füße hinter der Ecke, Oberkörper neigt sich hinaus
//  fuesseAufBoden   – Treppen, Böschungen, Bordsteine: jeder Fuß steht auf seinem Boden
//  verwundetPose, ziehPose – Verwundeter auf dem Rücken, der Kamerad zieht ihn (server/verwundete.mjs)
//  handzeichen      – der Truppführer winkt vor bzw. hebt die Faust (nach der Waffenhaltung: der linke Arm verlässt das Gewehr)
// Winkel innerhalb der Gelenkgrenzen (Hüfte drehen je 43°, Rumpf gegen Becken rund 45°), Rechnung geprüft in tests/soldatenbewegung.test.mjs, Bilder mit einem CPU-Zeichner angesehen.
import * as THREE from 'three';
import { weltDrehen, weltQuatSetzen } from './griffik.mjs';
import { glied, ort } from './lagepose.mjs';
import { knochenStd } from './sockets.mjs';
import { STELLE } from '../gemeinsam/soldatentun.mjs';

const GRAD = Math.PI / 180, HOCH = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), klemme = (v, a, b) => Math.min(b, Math.max(a, v)), rund = a => Math.atan2(Math.sin(a), Math.cos(a));
const NAMEN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'Clavicle_L', 'Clavicle_R', 'UpperArm_L', 'Forearm_L', 'Hand_L', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
export const teile = fig => fig.bewegK ??= Object.fromEntries(NAMEN.map(n => [n, knochenStd(fig.gruppe, n) ?? null]));
const um = (b, achse, w) => { if (b && Math.abs(w) > 1e-4) weltDrehen(b, q.setFromAxisAngle(achse, w).clone()); };
// Beine können gegen den Oberkörper gedreht sein (schrittRichtung): dorthin beugen die Knie
const beinVor = (fig, blick) => { const b = blick + (fig.beinW ?? 0); return new THREE.Vector3(Math.sin(b), 0, Math.cos(b)); };
const achsen = blick => ({ vor: new THREE.Vector3(Math.sin(blick), 0, Math.cos(blick)), links: new THREE.Vector3(Math.cos(blick), 0, -Math.sin(blick)) });

// ---- Schrittrichtung ----
// Winkel der Bewegung gegen den Blick (rad, + = nach links wie blick) → { rueck, bein }: ab RUECK_AN läuft der Clip rückwärts (zurück unter RUECK_AUS), die Beine drehen um den Rest
export const SCHRITT = { rueckAn: 1.85, rueckAus: 1.3, max: 80 * GRAD, hueft: 0.5, tempo: 5.5, ab: 0.35 };   // rad, rad, rad, Anteil der Hüfte (Rest: Oberschenkel), rad/s, m/s
export function schrittZiel(winkel, warRueck = false) {
  const a = Math.abs(rund(winkel)), rueck = a > (warRueck ? SCHRITT.rueckAus : SCHRITT.rueckAn);
  return { rueck, bein: klemme(rueck ? rund(winkel - Math.PI) : rund(winkel), -SCHRITT.max, SCHRITT.max) };
}
// Beine um `bein` rad gegen den Oberkörper drehen: Hüfte zur Hälfte, Oberschenkel den Rest, die Wirbelsäule dreht den Rumpf zurück
export function schrittRichtung(fig, bein) {
  fig.beinW = bein;
  if (Math.abs(bein) < 0.02 || !fig.mixer) return;
  const k = teile(fig); if (!k.Hips || !k.LeftUpLeg) return;
  fig.gruppe.updateMatrixWorld(true);
  const h = bein * SCHRITT.hueft; um(k.Hips, HOCH, h);
  const w = [k.Spine, k.Spine1, k.Spine2].filter(Boolean); for (const b of w) um(b, HOCH, -h / w.length);
  um(k.LeftUpLeg, HOCH, bein - h); um(k.RightUpLeg, HOCH, bein - h); fig.gruppe.updateMatrixWorld(true);
}
// Drehen auf der Stelle: die Füße bleiben zurück, bis der Körper STAND.max weiter ist, dann setzen sie um. e merkt sich fb (Richtung der Füße) und fu (setzt gerade um); → Winkel der Beine gegen den Blick
export const STAND = { max: 38 * GRAD, tempo: 3.2 };
export function standDrehen(e, blick, dt) {
  e.fb ??= blick; let d = rund(e.fb - blick);
  if (Math.abs(d) > STAND.max * 1.8) { e.fb = blick + Math.sign(d) * STAND.max * 1.8; d = rund(e.fb - blick); }
  if (Math.abs(d) > STAND.max) e.fu = true;
  if (e.fu) { const s = STAND.tempo * dt; if (Math.abs(d) <= s) { e.fb = blick; e.fu = false; d = 0; } else { e.fb -= Math.sign(d) * s; d = rund(e.fb - blick); } }
  return d;
}

// ---- gebückt rennen unter Beschuss (w 0…1): der ganze Rumpf neigt sich aus der Hüfte nach vorn, Knie etwas mehr gebeugt, der Kopf bleibt oben ----
export const GEBUECKT = { neigen: 30, tief: 0.07, kopf: 20 };   // Grad, m, Grad
export function gebueckt(fig, w, blick) {
  if (w < 0.01 || !fig.mixer) return; const k = teile(fig); if (!k.Hips || !k.LeftFoot) return; const { vor, links } = achsen(blick), g = fig.gruppe; g.updateMatrixWorld(true);
  const f = [k.LeftFoot, k.RightFoot].map(b => ({ p: ort(b), r: b.getWorldQuaternion(new THREE.Quaternion()) })); g.position.y -= GEBUECKT.tief * g.scale.y * w;
  for (const [b, a] of [[k.Hips, 0.4], [k.Spine, 0.25], [k.Spine1, 0.2], [k.Spine2, 0.15]]) um(b, links, GEBUECKT.neigen * a * w * GRAD);
  um(k.Neck, links, -GEBUECKT.kopf * 0.4 * w * GRAD); um(k.Head, links, -GEBUECKT.kopf * 0.6 * w * GRAD); g.updateMatrixWorld(true); beineSetzen(k, f, beinVor(fig, blick)); g.updateMatrixWorld(true);
}

// ---- Zucken: t s nach dem Treffer; schnell hinein, langsam hinaus ----
export const ZUCKEN = { dauer: 0.95, hoch: 0.08 };
export const zuckKurve = t => (t <= 0 || t >= ZUCKEN.dauer ? 0 : t < ZUCKEN.hoch ? Math.sin(t / ZUCKEN.hoch * Math.PI / 2) : 0.5 + 0.5 * Math.cos(Math.PI * (t - ZUCKEN.hoch) / (ZUCKEN.dauer - ZUCKEN.hoch)));
// Winkel in Grad: neigen (+ nach vorn), drehen (+ nach links), kippen (+ zur linken Seite); kopf = Nicken gegen den Rumpf; sack = Hüfte tiefer (m), knie = dieses Bein gibt nach
const ZUCK = {
  [STELLE.brust]: { neigen: -24, drehen: 9, kippen: 0, kopf: 20, sack: 0.06 }, [STELLE.links]: { neigen: -9, drehen: 38, kippen: -9, kopf: 6, sack: 0.05 }, [STELLE.rechts]: { neigen: -9, drehen: -38, kippen: 9, kopf: 6, sack: 0.05 },
  [STELLE.ruecken]: { neigen: 28, drehen: -7, kippen: 0, kopf: -30, sack: 0.08 }, [STELLE.bauch]: { neigen: 40, drehen: 0, kippen: 0, kopf: -10, sack: 0.13 }, [STELLE.bein]: { neigen: 18, drehen: 0, kippen: 13, kopf: -8, sack: 0.24 },
};
export function zucken(fig, stelle, t, blick) {
  const f = zuckKurve(t), Z = ZUCK[stelle] ?? ZUCK[STELLE.brust]; if (f < 0.005 || !fig.mixer) return;
  const k = teile(fig); if (!k.Spine) return; const { vor, links } = achsen(blick);
  sacken(fig, k, Z.sack * f, blick);
  const w = [k.Spine, k.Spine1, k.Spine2].filter(Boolean);
  for (const b of w) { um(b, links, Z.neigen * f * GRAD / w.length); um(b, HOCH, Z.drehen * f * GRAD / w.length); um(b, vor, -Z.kippen * f * GRAD / w.length); }
  um(k.Neck, links, Z.kopf * f * 0.4 * GRAD); um(k.Head, links, Z.kopf * f * 0.6 * GRAD); fig.gruppe.updateMatrixWorld(true);
}
// Hüfte um h m senken, die Füße bleiben stehen (Knie beugen nach vorn)
function sacken(fig, k, h, blick) {
  if (h < 0.002 || !k.LeftFoot) return; const g = fig.gruppe, s = g.scale.y; g.updateMatrixWorld(true);
  const f = [k.LeftFoot, k.RightFoot].map(b => ({ p: ort(b), r: b.getWorldQuaternion(new THREE.Quaternion()) })); g.position.y -= h * s; g.updateMatrixWorld(true); beineSetzen(k, f, beinVor(fig, blick));
}
function beineSetzen(k, f, vor) {
  const pol = vor.clone().multiplyScalar(2).add(new THREE.Vector3(0, 0.4, 0));
  glied(k.LeftUpLeg, k.LeftLeg, k.LeftFoot, f[0].p, pol); weltQuatSetzen(k.LeftFoot, f[0].r); glied(k.RightUpLeg, k.RightLeg, k.RightFoot, f[1].p, pol); weltQuatSetzen(k.RightFoot, f[1].r);
}

// ---- Lugen: seite +1 = links hinaus, −1 = rechts; w 0…1 ----
export const LUGEN = { zeit: 0.35, neigung: 23, schub: 0.16, suche: 0.4 };   // s, Grad, m (Füße hinter die Ecke), s zwischen zwei Prüfungen
export function lugen(fig, seite, w, blick) {
  if (w < 0.01 || !fig.mixer) return; const k = teile(fig); if (!k.Spine || !k.LeftFoot) return; const { vor, links } = achsen(blick), g = fig.gruppe, s = g.scale.y;
  g.position.addScaledVector(links, -seite * LUGEN.schub * s * w); sacken(fig, k, 0.05 * w, blick); g.updateMatrixWorld(true);
  const l = [[k.Hips, 0.2], [k.Spine, 0.3], [k.Spine1, 0.25], [k.Spine2, 0.25]], f = [k.LeftFoot, k.RightFoot].map(b => ({ p: ort(b), r: b.getWorldQuaternion(new THREE.Quaternion()) }));
  for (const [b, a] of l) um(b, vor, -seite * LUGEN.neigung * a * w * GRAD);
  um(k.Head, vor, seite * LUGEN.neigung * 0.45 * w * GRAD); g.updateMatrixWorld(true); beineSetzen(k, f, beinVor(fig, blick));
}
// Steht vor ihm links oder rechts eine Ecke? frei(x0, z0, x1, z1) = Sichtlinie; → +1 (links hinaus: rechts ist die Wand), −1, 0
export function eckeAn(x, z, blick, frei) {
  const vx = Math.sin(blick), vz = Math.cos(blick), lx = vz, lz = -vx, nah = 0.55, weit = 1.6;
  const zu = s => !frei(x, z, x + lx * s * nah + vx * 0.2, z + lz * s * nah + vz * 0.2) || !frei(x + lx * s * 0.3, z + lz * s * 0.3, x + lx * s * nah + vx * weit, z + lz * s * nah + vz * weit);
  if (!frei(x, z, x + vx * weit, z + vz * weit)) return 0; const l = zu(1), r = zu(-1); return l === r ? 0 : r ? 1 : -1;
}

// ---- Füße auf den Boden: hoehe(x, z) = Boden unter dem Fuß, y = Boden unter der Figur ----
export const FUSS_NAH = 25;   // m zur Kamera
export const FUSS = { tempo: 1.8, max: 0.34, ab: 0.025, blatt: 28 * GRAD };
export function fuesseAufBoden(fig, y, blick, hoehe, e = null, dt = 0) {
  if (!fig.mixer) return 0; const k = teile(fig); if (!k.LeftFoot || !k.RightFoot) return 0;
  const g = fig.gruppe; g.updateMatrixWorld(true); const f = [k.LeftFoot, k.RightFoot].map(b => ({ p: ort(b), r: b.getWorldQuaternion(new THREE.Quaternion()) })), d = f.map(o => { const h = hoehe(o.p.x, o.p.z) - y; return Math.abs(h) > FUSS.max ? 0 : h; });   // höher als FUSS.max: Kante (Rampe, Mauer) – der Fuß bleibt auf seiner Höhe
  if (e) { e.fh ??= [...d]; for (const i of [0, 1]) { const g0 = FUSS.tempo * dt; e.fh[i] += klemme(d[i] - e.fh[i], -g0, g0); d[i] = e.fh[i]; } }
  if (Math.max(Math.abs(d[0]), Math.abs(d[1])) < FUSS.ab) return 0;
  const { vor, links } = achsen(blick), tief = Math.min(0, d[0], d[1]); g.position.y += tief; g.updateMatrixWorld(true);   // der tiefere Fuß bestimmt die Hüfte
  f.forEach((o, i) => { o.p.y += d[i]; const st = hoehe(o.p.x + vor.x * 0.16, o.p.z + vor.z * 0.16) - hoehe(o.p.x - vor.x * 0.08, o.p.z - vor.z * 0.08), n = Math.abs(st) > 0.2 ? 0 : klemme(Math.atan2(st, 0.24), -FUSS.blatt, FUSS.blatt); if (Math.abs(n) > 0.03) o.r.premultiply(new THREE.Quaternion().setFromAxisAngle(links, -n)); });
  beineSetzen(k, f, beinVor(fig, blick)); g.updateMatrixWorld(true); return tief;
}

// ---- Verwundeter auf dem Rücken: Grundlage ist das Ende des Sterbe-Clips (Füße am Ursprung der Figur, Kopf bei −blick); w 0…1 = Übergang aus dem Sturz bzw. ins Aufstehen;
// hoch 0…1 = der Kamerad hebt ihn an den Schultern an und zieht ----
export const LIEGT = { hoch: 34 };   // Grad: so weit richtet sich der Oberkörper beim Ziehen auf
export function verwundetPose(fig, y, blick, w, hoch = 0, zeit = 0) {
  if (w < 0.01 || !fig.mixer) return; const k = teile(fig); if (!k.Spine || !k.LeftFoot) return;
  const g = fig.gruppe, s = g.scale.y, { vor, links } = achsen(blick), atem = Math.sin(zeit * 2.4) * 1.5 * (1 - hoch); g.updateMatrixWorld(true);
  const zu = (b, x) => ort(b).lerp(x, w), fuss = (o, m, f, v, q0, h, pol) => { if (o && f) glied(o, m, f, zu(f, ort(o).addScaledVector(vor, v * s).addScaledVector(links, q0 * s).setY(y + h * s)), pol); };
  for (const [b, a] of [[k.Spine, LIEGT.hoch * 0.3 * hoch], [k.Spine1, LIEGT.hoch * 0.35 * hoch + atem], [k.Spine2, LIEGT.hoch * 0.35 * hoch], [k.Neck, 6], [k.Head, 8]]) um(b, links, a * w * GRAD);
  g.updateMatrixWorld(true);
  fuss(k.LeftUpLeg, k.LeftLeg, k.LeftFoot, 0.82, 0.08, 0.09, HOCH.clone().addScaledVector(links, 0.3)); fuss(k.RightUpLeg, k.RightLeg, k.RightFoot, 0.52 + 0.27 * hoch, -0.05, 0.1, HOCH.clone().addScaledVector(links, -0.35));   // ein Bein angewinkelt; gezogen schleifen beide Fersen
  if (k.Spine1 && k.Hand_L) { const b = ort(k.Spine1).addScaledVector(HOCH, 0.16 * s).addScaledVector(vor, 0.04 * s); glied(k.UpperArm_L, k.Forearm_L, k.Hand_L, zu(k.Hand_L, b), links.clone().addScaledVector(HOCH, 0.6)); }   // linke Hand auf der Wunde
  if (k.Hand_R) { const a = ort(k.UpperArm_R).addScaledVector(links, -0.3 * s).addScaledVector(vor, 0.4 * s).setY(y + 0.05 * s); glied(k.UpperArm_R, k.Forearm_R, k.Hand_R, zu(k.Hand_R, a), links.clone().negate().addScaledVector(HOCH, 0.2)); }
  g.updateMatrixWorld(true);
}
// Schulterpunkte des Verwundeten (dort greift der Kamerad zu)
export const schultern = fig => { const k = teile(fig); return k.UpperArm_L && k.UpperArm_R ? [ort(k.UpperArm_L), ort(k.UpperArm_R)] : null; };
// Der Kamerad: tief gebeugt rückwärts gehen, beide Hände an den Schultern des Verwundeten; griffe = schultern(Verwundeter) oder null, w 0…1
export const ZIEHEN = { tief: 0.2, beugen: 62 };
export function ziehPose(fig, griffe, w, blick) {
  if (w < 0.01 || !fig.mixer) return; const k = teile(fig), { vor, links } = achsen(blick), s = fig.gruppe.scale.y; if (!k.Hips || !k.Spine || !k.Hand_L || !k.LeftFoot) return;
  sacken(fig, k, ZIEHEN.tief * w, blick); const f = [k.LeftFoot, k.RightFoot].map(b => ({ p: ort(b), r: b.getWorldQuaternion(new THREE.Quaternion()) }));
  for (const [b, a] of [[k.Hips, 0.45], [k.Spine, 0.2], [k.Spine1, 0.2], [k.Spine2, 0.15]]) um(b, links, ZIEHEN.beugen * a * w * GRAD);
  um(k.Neck, links, -12 * w * GRAD); um(k.Head, links, -20 * w * GRAD); fig.gruppe.updateMatrixWorld(true); beineSetzen(k, f, beinVor(fig, blick)); fig.gruppe.updateMatrixWorld(true);
  const quer = p => p.dot(links), [a, b] = griffe ? (quer(griffe[0]) > quer(griffe[1]) ? griffe : [griffe[1], griffe[0]]) : [k.UpperArm_L, k.UpperArm_R].map((o, i) => ort(o).addScaledVector(HOCH, -0.5 * s).addScaledVector(vor, 0.12 * s));
  const pol = t => links.clone().multiplyScalar(t).addScaledVector(HOCH, 0.35).addScaledVector(vor, -0.6), auf = p => p.clone().addScaledVector(HOCH, 0.07 * s);
  glied(k.UpperArm_L, k.Forearm_L, k.Hand_L, ort(k.Hand_L).lerp(auf(a), w), pol(1)); glied(k.UpperArm_R, k.Forearm_R, k.Hand_R, ort(k.Hand_R).lerp(auf(b), w), pol(-1)); fig.gruppe.updateMatrixWorld(true);
}
// Gewehr auf dem Rücken, solange er beide Hände braucht: flach an der Wirbelsäule, Lauf schräg nach links oben
const _b = new THREE.Matrix4(), _m = new THREE.Matrix4();
export function waffeAufRuecken(fig, blick) {
  const o = fig.waffenObjekt, k = teile(fig); if (!o || !k.Spine2 || !k.Spine) return; const { links } = achsen(blick), s = fig.gruppe.scale.y;
  const oben = ort(k.Neck ?? k.Spine2).sub(ort(k.Spine)).normalize(), quer = links.clone().addScaledVector(oben, -links.dot(oben)).normalize(), hinten = oben.clone().cross(quer).normalize();
  const lauf = oben.clone().multiplyScalar(0.86).addScaledVector(quer, 0.5).normalize(), z = hinten.clone().negate(), yA = z.clone().cross(lauf).normalize();
  const p = ort(k.Spine1 ?? k.Spine).addScaledVector(hinten, RUECKEN.ab * s).addScaledVector(lauf, -0.2 * s); fig.gruppe.updateMatrixWorld(true);
  _b.makeBasis(lauf, yA, z).setPosition(p); _m.copy(o.parent.matrixWorld).invert().multiply(_b); const sk = o.scale.clone(); _m.decompose(o.position, o.quaternion, new THREE.Vector3()); o.scale.copy(sk); o.visible = true; if (!o.matrixAutoUpdate) o.updateMatrix(); o.updateMatrixWorld(true);
}
export const RUECKEN = { ab: 0.155 };   // m hinter der Wirbelsäule (Weste, Rucksackträger)

// ---- Handzeichen des Truppführers mit der linken Hand; art 'vor' (Arm hoch, nach vorn schwingen), 'halt' (Faust auf Kopfhöhe, Oberarm waagerecht) ----
export const ZEICHEN = { vor: 1.5, halt: 1.4, ein: 0.25, aus: 0.3 };
export function handzeichen(fig, art, t, blick) {
  const D = ZEICHEN[art]; if (!D || t <= 0 || t >= D || !fig.mixer) return false; const k = teile(fig); if (!k.UpperArm_L || !k.Hand_L) return false;
  fig.gruppe.updateMatrixWorld(true); const { vor, links } = achsen(blick), s = fig.gruppe.scale.y, S = ort(k.UpperArm_L), la = S.distanceTo(ort(k.Forearm_L)) + ort(k.Forearm_L).distanceTo(ort(k.Hand_L)), w = glatt(Math.min(1, t / ZEICHEN.ein, (D - t) / ZEICHEN.aus));
  let ziel, pol;
  if (art === 'halt') { ziel = S.clone().addScaledVector(links, 0.27 * s).addScaledVector(vor, 0.08 * s).addScaledVector(HOCH, 0.27 * s); pol = links.clone().addScaledVector(HOCH, -0.5).addScaledVector(vor, 0.1); }
  else { const u = klemme((t - 0.35) / 0.65, 0, 1), a = (100 - 88 * glatt(u)) * GRAD; ziel = S.clone().addScaledVector(vor, Math.cos(a) * la * 0.93).addScaledVector(HOCH, Math.sin(a) * la * 0.93).addScaledVector(links, 0.1 * s); pol = links.clone().addScaledVector(HOCH, -0.6); }
  const alt = [k.UpperArm_L, k.Forearm_L].map(b => b.quaternion.clone()); glied(k.UpperArm_L, k.Forearm_L, k.Hand_L, ziel, pol);
  [k.UpperArm_L, k.Forearm_L].forEach((b, i) => { const neu = b.quaternion.clone(); b.quaternion.copy(alt[i]).slerp(neu, w); }); if (k.Clavicle_L && art === 'vor') um(k.Clavicle_L, vor, 7 * w * GRAD);
  fig.gruppe.updateMatrixWorld(true); return true;
}
const glatt = x => { const u = klemme(x, 0, 1); return u * u * (3 - 2 * u); };
