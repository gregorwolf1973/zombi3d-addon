// 25.12.2026 Gregor: „Prüfe die Bewegungsabläufe der Soldaten und Zivilisten … Welche Bewegungen fehlen?“ – Alltag der Zivilisten: auf der Bank sitzen, miteinander reden, zuhören,
// telefonieren, etwas tragen, im Garten arbeiten. Daten: daten/bewegung_alltag.json (tools/ual_bewegung.mjs, Universal Animation Library, CC0), je Figur einmal auf ihr Skelett übertragen
// (client/geste.mjs uebertragen) und als gewöhnlicher Clip abgespielt. Humpeln gibt es dort nicht: humpelClip rechnet es aus dem Gehen der Figur.
import * as THREE from 'three';
import { uebertragen } from './geste.mjs';
import { zweiKnochenIK } from './ik.mjs';

let quelle = null, laden = null;
export function alltagLaden(url = 'daten/bewegung_alltag.json') { return (laden ??= fetch(url).then(r => (r.ok ? r.json() : null)).then(d => (quelle = d)).catch(() => null)); }
export const alltagSetzen = d => { quelle = d; laden = Promise.resolve(d); };   // Tests/Werkzeuge

// Name im Netz (gemeinsam/menschen.mjs MENSCH_ANIM) → Clip der Quelle
export const ALLTAG = { sitzen: 'sitzen', sitzreden: 'sitzreden', reden: 'reden', zuhoeren: 'zuhoeren', kopfschuetteln: 'nein', nicken: 'ja', telefonieren: 'telefonieren', tragen: 'tragen', ernten: 'ernten', giessen: 'giessen' };

const cache = new WeakMap();
// Clips für die unbewegte Figur `szene`; stehen = ihr Steh-Clip (gibt den Knochen, die die Quelle nicht kennt – Finger, Gesicht –, ihre Haltung)
export function alltagClips(szene, stehen) {
  if (!quelle || !szene) return {};
  if (cache.has(szene)) return cache.get(szene);
  const aus = {};
  try {
    const d = uebertragen(szene, quelle, Object.fromEntries(Object.entries(ALLTAG).map(([n, clip]) => [n, { clip, boden: true }])));
    if (d) for (const [n, c] of Object.entries(d.clips)) { if (n === 'telefonieren') handAnsOhr(szene, d.namen, c); if (n === 'tragen') kopfGerade(szene, d.namen, c); aus[n] = alsClip(szene, d.namen, c, n, stehen); }
  } catch (e) { console.warn('Gesten: Übertragung fehlgeschlagen', e.message); }
  cache.set(szene, aus); return aus;
}
// Tragen: die Quelle legt den Rumpf gegen die Last zurück und den Kopf gleich mit (27° nach oben) – Hals und Kopf drehen je zur Hälfte zurück, der Blick geht leicht nach unten über den Karton
const KOPF_TRAGEN = -4, RUMPF_VOR = 9;   // Grad: Kopf (minus = nach unten); der Rumpf lehnt sich um so viel weniger zurück
function kopfGerade(szene, namen, c) {
  const s = szene.clone(), k = namen.length, B = namen.map(n => s.getObjectByName(n)), kreuz = s.getObjectByName('Spine'), hals = s.getObjectByName('Neck'), kopf = s.getObjectByName('Head'); if (!hals || !kopf) return;
  const V = new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0); s.updateMatrixWorld(true); const ruhe = kopf.getWorldQuaternion(Q()).invert(), hoch = () => Math.asin(V.set(0, 0, 1).applyQuaternion(kopf.getWorldQuaternion(Q()).multiply(ruhe)).y);
  for (let f = 0; f < c.n; f++) {
    B.forEach((b, i) => b && b.quaternion.fromArray(c.q, (f * k + i) * 4)); s.updateMatrixWorld(true);
    const neigen = (b, w) => { const p = b.parent.getWorldQuaternion(Q()); b.quaternion.premultiply(p.clone().invert().multiply(Q().setFromAxisAngle(X, w)).multiply(p)); b.updateMatrixWorld(true); if (namen.includes(b.name)) b.quaternion.toArray(c.q, (f * k + namen.indexOf(b.name)) * 4); };
    if (kreuz) neigen(kreuz, RUMPF_VOR * Math.PI / 180); const zuviel = hoch() - KOPF_TRAGEN * Math.PI / 180; neigen(hals, zuviel / 2); neigen(kopf, zuviel / 2);
  }
}
// Telefon: die Quelle hält die Hand eine Handbreit vom Kopf weg – der rechte Arm führt sie je Bild ans Ohr (Ellbogen bleibt auf seiner Seite)
const OHR = { quer: 0.115, hoch: 0.03, vor: 0.05 };   // m: Handgelenk gegenüber dem Kopfgelenk
function handAnsOhr(szene, namen, c) {
  const s = szene.clone(), kn = n => s.getObjectByName(n), I = n => namen.indexOf(n), k = namen.length, B = namen.map(kn), arm = kn('RightArm'), ell = kn('RightForeArm'), hand = kn('RightHand'), kopf = kn('Head'); if (!arm || !ell || !hand || !kopf) return;
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ort = b => b.getWorldPosition(V()), setzen = (b, q) => { b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q)); b.updateMatrixWorld(true); };
  for (let f = 0; f < c.n; f++) {
    B.forEach((b, i) => b && b.quaternion.fromArray(c.q, (f * k + i) * 4)); B[0].position.fromArray(c.p, f * 3); s.updateMatrixWorld(true);
    const S = ort(arm), E = ort(ell), H = ort(hand), sx = Math.sign(S.x - ort(kopf).x) || -1, ziel = ort(kopf).add(V().set(sx * OHR.quer, OHR.hoch, OHR.vor));
    const r = zweiKnochenIK(S.toArray(), S.distanceTo(E), E.distanceTo(H), ziel.toArray(), V().set(sx * 0.7, -0.9, 0.35).toArray()), e2 = V().fromArray(r.ellbogen), h2 = V().fromArray(r.hand);
    setzen(arm, Q().setFromUnitVectors(E.clone().sub(S).normalize(), e2.clone().sub(S).normalize()).multiply(arm.getWorldQuaternion(Q())));
    setzen(ell, Q().setFromUnitVectors(ort(hand).sub(ort(ell)).normalize(), h2.clone().sub(ort(ell)).normalize()).multiply(ell.getWorldQuaternion(Q())));
    setzen(hand, ell.getWorldQuaternion(Q()).multiply(ell.getWorldQuaternion(Q()).invert().multiply(hand.getWorldQuaternion(Q())).slerp(Q(), 0.35)));
    for (const b of [arm, ell, hand]) b.quaternion.toArray(c.q, (f * k + I(b.name)) * 4);
  }
}
function alsClip(szene, namen, c, name, stehen) {
  const k = namen.length, zeiten = Array.from({ length: c.n }, (_, i) => i / c.fps), dauer = zeiten[c.n - 1], spuren = [], da = new Set();
  namen.forEach((n, i) => {
    const b = szene.getObjectByName(n); if (!b) return;
    const w = new Float32Array(c.n * 4); for (let f = 0; f < c.n; f++) w.set(c.q.subarray((f * k + i) * 4, (f * k + i) * 4 + 4), f * 4);
    spuren.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', zeiten, w)); da.add(n + '.quaternion');
  });
  spuren.push(new THREE.VectorKeyframeTrack('Hips.position', zeiten, c.p)); da.add('Hips.position');
  for (const t of stehen?.tracks ?? []) if (!da.has(t.name)) { const n = t.getValueSize(), w = [...t.values.slice(0, n)]; spuren.push(new t.constructor(t.name, [0, dauer], [...w, ...w])); }
  return new THREE.AnimationClip(name, dauer, spuren);
}

// ---- Humpeln: Schonhinken aus dem Geh-Clip. Das verletzte Bein bleibt fast gestreckt und schwingt kürzer, auf ihm steht die Figur nur kurz (die Zeit läuft in dieser Hälfte schneller),
// der Rumpf neigt sich dabei zur verletzten Seite. seite 'Left'|'Right'. Winkel klein gehalten (Rumpf 7°), siehe Prüfung in tests/alltag.test.mjs.
export const HUMPELN = { knie: 0.35, huefte: 0.8, rumpf: 7, eile: 1.4, bilder: 24 };   // 25.12. Gregor: „immer noch ein wenig zu schnell“ – die gekürzten Schritte (Hüfte 0,6) ergaben 144 Tritte je Minute, gesund sind es 90; jetzt rund 75
export function humpelClip(szene, gehen, seite = 'Right', name = 'humpeln') {
  if (!gehen) return null;
  const s = szene.clone(), kn = n => s.getObjectByName(n), H = HUMPELN, N = H.bilder, dauer = gehen.duration, andere = seite === 'Right' ? 'Left' : 'Right';
  const hueft = kn('Hips'), knie = kn(seite + 'Leg'), ober = kn(seite + 'UpLeg'), fuss = kn(seite + 'Foot'), gegen = kn(andere + 'Foot'); if (!hueft || !knie || !ober || !fuss || !gegen) return null;
  const spurenIn = gehen.tracks.map(t => { const [n, was] = t.name.split('.'), b = s.getObjectByName(n); return b && (was === 'quaternion' || was === 'position') ? [b[was], t.createInterpolant()] : null; }).filter(Boolean);   // selbst auswerten: der Mixer schreibt unveränderte Werte nicht neu
  // Standphase des verletzten Beins: sein Fuß wandert gegenüber dem anderen nach hinten. phase(u) = −1…1, 1 = Mitte des Stands auf dem verletzten Bein
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), an = u => { for (const [ziel, i] of spurenIn) ziel.fromArray(i.evaluate(u * dauer * 0.99999)); s.updateMatrixWorld(true); };
  const hoch = Array.from({ length: N }, (_, i) => { an(i / N); return gegen.getWorldPosition(V()).y - fuss.getWorldPosition(V()).y; });   // der andere Fuß ist oben: er steht auf dem verletzten Bein
  let c = 0, d = 0; hoch.forEach((h, i) => { c += h * Math.cos(i / N * 2 * Math.PI); d += h * Math.sin(i / N * 2 * Math.PI); }); const mitte = Math.atan2(d, c) / (2 * Math.PI);
  const last = u => Math.cos((u - mitte) * 2 * Math.PI);   // 1 = ganz auf dem verletzten Bein
  // mittlere Haltung von Knie und Oberschenkel (dorthin werden die Ausschläge gestaucht); das Knie zusätzlich zur Streckung (kleinste Beugung im Clip)
  const proben = Array.from({ length: N }, (_, i) => { an(i / N); return { k: knie.quaternion.clone(), o: ober.quaternion.clone() }; });
  let kMitte = proben[0].k, best = Infinity; for (const p of proben) { const b = 2 * Math.acos(Math.min(1, Math.abs(p.k.w))); if (b < best) { best = b; kMitte = p.k; } }
  const oMitte = proben[0].o.clone(); proben.forEach((p, i) => i && oMitte.slerp(p.o.dot(oMitte) < 0 ? p.o.set(-p.o.x, -p.o.y, -p.o.z, -p.o.w) : p.o, 1 / (i + 1)));
  // Zeitverzerrung: auf dem verletzten Bein vergeht der Schritt schneller
  const rate = Array.from({ length: N }, (_, i) => (last((i + 0.5) / N) > 0 ? 1 / (1 + (H.eile - 1) * last((i + 0.5) / N)) : 1)), summe = rate.reduce((a, b) => a + b, 0);
  const zeiten = [0]; for (const r of rate) zeiten.push(zeiten[zeiten.length - 1] + r / summe * dauer); zeiten[N] = dauer;
  const knochen = []; s.traverse(o => { if (o.isBone && gehen.tracks.some(t => t.name === o.name + '.quaternion')) knochen.push(o); });
  const werte = new Map(knochen.map(b => [b.name, []])), hp = [], vorn = V().set(0, 0, 1), links = Math.sign(kn('LeftUpLeg').getWorldPosition(V()).x - kn('RightUpLeg').getWorldPosition(V()).x) || 1, sx = (seite === 'Left' ? 1 : -1) * links;
  const spine = kn('Spine'), hoehe = (() => { an(0); return hueft.getWorldPosition(V()).y; })(), gelenke = [[fuss, gegen], [kn('LeftToeBase'), kn('RightToeBase')]].map(l => l.filter(Boolean)).filter(l => l.length),
    hoehen = () => gelenke.map(l => Math.min(...l.map(b => b.getWorldPosition(V()).y))), ruhe = proben.map((_, i) => { an(i / N); return hoehen(); }).reduce((a, b) => a.map((x, i) => Math.min(x, b[i])));   // so tief liegen Knöchel und Zehen, wenn der Fuß am Boden ist
  for (let i = 0; i <= N; i++) {
    const u = (i % N) / N, l = last(u); an(u);
    knie.quaternion.slerp(kMitte, 1 - H.knie); ober.quaternion.slerp(oMitte, 1 - H.huefte); s.updateMatrixWorld(true);
    if (spine) { const pq = spine.parent.getWorldQuaternion(Q()), r = Q().setFromAxisAngle(vorn, -sx * H.rumpf * Math.max(0, l) * Math.PI / 180); spine.quaternion.premultiply(pq.clone().invert().multiply(r).multiply(pq)); }
    s.updateMatrixWorld(true);
    const p = hueft.getWorldPosition(V()); p.y -= Math.min(...hoehen().map((y, k) => y - ruhe[k]));   // nichts schwebt, nichts sinkt ein (auch die Zehen nicht)
    p.y = Math.min(p.y, hoehe + 0.06); hueft.parent.worldToLocal(p); hp.push(...p.toArray());
    for (const b of knochen) werte.get(b.name).push(...b.quaternion.toArray());
  }
  const spuren = knochen.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', zeiten, werte.get(b.name))); spuren.push(new THREE.VectorKeyframeTrack('Hips.position', zeiten, hp));
  return new THREE.AnimationClip(name, dauer, spuren);
}

// Eigentempo eines Lauf-Clips (m/s): so schnell wandert der Fuß, der gerade am Boden ist, unter der Hüfte nach hinten
export function clipTempo(szene, clip) {
  if (!clip) return 0;
  const s = szene.clone(), kn = n => s.getObjectByName(n), teile = clip.tracks.map(t => { const [n, was] = t.name.split('.'), b = kn(n); return b && b[was]?.fromArray ? [b[was], t.createInterpolant()] : null; }).filter(Boolean), N = 40, V = () => new THREE.Vector3(), weg = [], alt = {};
  for (let i = 0; i <= N; i++) {
    for (const [z, p] of teile) z.fromArray(p.evaluate(i / N * clip.duration * 0.9999)); s.updateMatrixWorld(true);
    const h = kn('Hips').getWorldPosition(V()), f = ['LeftFoot', 'RightFoot'].map(n => kn(n).getWorldPosition(V())), k = f[0].y <= f[1].y ? 0 : 1, rel = f.map(p => p.z - h.z);
    if (alt.k === k && alt.rel) weg.push((alt.rel[k] - rel[k]) / (clip.duration / N)); alt.k = k; alt.rel = rel;
  }
  weg.sort((a, b) => a - b); return weg.length ? weg[Math.floor(weg.length / 2)] : 0;
}
