// 0.97 Hinlegen und Aufstehen aus Bewegungsaufnahmen (CMU, client/lagewechsel.mjs, Daten client/daten/bewegung_lage.json aus tools/cmu_bewegung.mjs):
// Clips vorhanden und so lang wie die Sperrzeiten, Bodenkontakt im Anfangs- und Endbild auf einem Mixamo-Testskelett, Überblendung ohne Sprung, Sperre nur während des Clips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { AUFSTEHEN_S, HINLEGEN_S, LAGE_EIN, LAGE_AUS } from '../gemeinsam/lagezeiten.mjs';

// Client-Module importieren 'three' (Importmap im Browser) – hier auf die mitgelieferte Datei lenken
const threeUrl = new URL('../client/lib/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(threeUrl)}, shortCircuit: true } : n(s, c); }`));
const THREE = await import('three');
const LW = await import('../client/lagewechsel.mjs');

const daten = JSON.parse(fs.readFileSync(new URL('../client/daten/bewegung_lage.json', import.meta.url), 'utf8'));
LW.lageBewegungSetzen(daten);

// Mixamo-Testskelett in T-Pose (Blick +Z, links +X), Hüfte 0,98 m, Knöchel 8 cm, Zehen 1 cm über dem Boden
function skelett() {
  const szene = new THREE.Group(), b = (name, el, x, y, z) => { const o = new THREE.Bone(); o.name = name; o.position.set(x, y, z); el.add(o); return o; };
  const hips = b('Hips', szene, 0, 0.98, 0), sp = b('Spine', hips, 0, 0.1, 0), sp1 = b('Spine1', sp, 0, 0.12, 0), sp2 = b('Spine2', sp1, 0, 0.12, 0);
  b('Head', b('Neck', sp2, 0, 0.15, 0), 0, 0.1, 0);
  for (const [S, v] of [['Left', 1], ['Right', -1]]) {
    b(S + 'HandMiddle1', b(S + 'Hand', b(S + 'ForeArm', b(S + 'Arm', b(S + 'Shoulder', sp2, 0.05 * v, 0.1, 0), 0.12 * v, 0, 0), 0.28 * v, 0, 0), 0.25 * v, 0, 0), 0.08 * v, 0, 0);
    b(S + 'ToeBase', b(S + 'Foot', b(S + 'Leg', b(S + 'UpLeg', hips, 0.1 * v, -0.05, 0), 0, -0.43, 0), 0, -0.42, 0), 0, -0.07, 0.13);
  }
  szene.updateMatrixWorld(true);
  return szene;
}
const knochen = wurzel => { const m = {}; wurzel.traverse(o => { if (o.isBone) m[o.name] = o; }); return m; };
const weltY = o => o.getWorldPosition(new THREE.Vector3()).y;
const FUESSE = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];

test('Clips vorhanden, Dauer wie die Sperrzeit, 30 Bilder/s, CMU-Quelle', () => {
  assert.match(daten.quelle, /mocap\.cs\.cmu\.edu/);
  assert.equal(daten.knochen[0], 'Hips');
  for (const [name, T] of [['aufstehen', AUFSTEHEN_S], ['hinlegen', HINLEGEN_S]]) {
    const c = daten.clips[name], k = daten.knochen.length;
    assert.ok(c, name);
    assert.equal(c.dauer, T, name + ' Dauer');
    assert.equal(c.bilder, Math.round(T * c.fps) + 1, name + ' Bilder');
    assert.equal(c.q.length, c.bilder * k * 4); assert.equal(c.h.length, c.bilder * 3); assert.equal(c.hand.length, c.bilder);
  }
  assert.ok(AUFSTEHEN_S >= 2.5 && AUFSTEHEN_S <= 3 && HINLEGEN_S >= 1.5 && HINLEGEN_S <= 2, 'Dauern laut Auftrag');
  assert.ok(fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8').includes('mocap.cs.cmu.edu'), 'CMU in CREDITS.md');
});

test('Hüfte in der Quelle: Bauchlage tief, Stand hoch; Figur bleibt am Ort', () => {
  const h = (c, f) => c.h.slice(f * 3, f * 3 + 3).map(v => v / 1e4);
  const auf = daten.clips.aufstehen, ab = daten.clips.hinlegen;
  for (const [c, lieg, steh] of [[auf, 0, auf.bilder - 1], [ab, ab.bilder - 1, 0]]) {
    assert.ok(h(c, lieg)[1] < 0.35, 'Bauchlage: Hüfte tief ' + h(c, lieg)[1]);
    assert.ok(h(c, steh)[1] > 0.85, 'Stand: Hüfte oben ' + h(c, steh)[1]);
    // 0.99.150 Aufstehen mit fester Wurzel (Füße am Platz, Hüfte bezogen auf den Standort am Ende): der alte Weg ist h + g (Gleitanteil, client/lagewechsel.mjs)
    for (const f of [lieg, steh]) { const g = c.g ? [c.g[f * 2] / 1e4, c.g[f * 2 + 1] / 1e4] : [0, 0]; assert.ok(Math.hypot(h(c, f)[0] + g[0], h(c, f)[2] + g[1]) < 0.05, 'am Ort ' + h(c, f)); }
  }
});

test('Übertragung aufs Skelett: Bodenkontakt im Anfangs- und Endbild, nichts im Boden', () => {
  const szene = skelett(), ziel = LW.lageBewegungFuer(szene);
  assert.ok(ziel, 'übertragen');
  const kopie = skelett(), kn = knochen(kopie), k = ziel.alle.length;
  const setzen = (q, p, f) => { ziel.alle.forEach((n, i) => { if (kn[n]) kn[n].quaternion.fromArray(q, (f * k + i) * 4); }); kn.Hips.position.fromArray(p, f * 3); kopie.updateMatrixWorld(true); };
  const tiefster = () => Math.min(...Object.values(kn).map(weltY));
  for (const [name, c] of Object.entries(ziel.clips)) for (const f of [0, c.n - 1]) {
    setzen(c.q, c.p, f);
    const steht = (name === 'aufstehen') === (f > 0), t = tiefster(), hy = weltY(kn.Hips);
    assert.ok(t > -0.02 && t < 0.06, `${name} Bild ${f}: tiefster Punkt ${t.toFixed(3)}`);
    if (steht) {
      assert.ok(hy > 0.85, `${name} Bild ${f}: Hüfte ${hy.toFixed(3)}`);
      for (const n of FUESSE) assert.ok(weltY(kn[n]) < 0.15, `${name} Bild ${f}: ${n} ${weltY(kn[n]).toFixed(3)} schwebt`);
    } else {
      assert.ok(hy < 0.35, `${name} Bild ${f}: Hüfte ${hy.toFixed(3)}`);
      assert.ok(weltY(kn.Head) < 0.6, `${name} Bild ${f}: Kopf ${weltY(kn.Head).toFixed(3)}`);
    }
  }
  // Liegen im Anschlag: Hüfte am Boden, Brust angehoben, nichts darunter
  setzen(ziel.liegen.q, ziel.liegen.p, 0);
  const t = tiefster();
  assert.ok(t > -0.02 && t < 0.06, 'Liegen: tiefster Punkt ' + t.toFixed(3));
  assert.ok(weltY(kn.Hips) < 0.3 && weltY(kn.Head) > weltY(kn.Hips), 'Liegen: Hüfte tief, Kopf darüber');
  // 0.98.1 Kopf nicht in den Nacken („Genick gebrochen“): Gesicht über die Visierung leicht nach unten, Kopf vor dem Hals, nur mäßig gegen die Brust überstreckt
  const vorn = o => new THREE.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
  const neigung = v => Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180 / Math.PI, gesicht = neigung(vorn(kn.Head));
  assert.ok(gesicht < -10 && gesicht > -40, 'Liegen: Gesicht ' + gesicht.toFixed(1) + '° (leicht nach unten)');
  const hals = kn.Head.getWorldPosition(new THREE.Vector3()).sub(kn.Neck.getWorldPosition(new THREE.Vector3())), brust = kn.Neck.getWorldPosition(new THREE.Vector3()).sub(kn.Spine2.getWorldPosition(new THREE.Vector3()));
  assert.ok(hals.angleTo(brust) * 180 / Math.PI < 35, 'Liegen: Hals gegen Brust ' + (hals.angleTo(brust) * 180 / Math.PI).toFixed(1) + '°');
});

// Ablauf wie im Spiel: Mixer stellt jedes Bild die Grundhaltung her (hier T-Pose), dann lageWechsel + lageWechselAnwenden
function ablauf(start, folge) {
  const szene = skelett(), koerper = skelett(), gruppe = new THREE.Group(); gruppe.add(koerper);
  const kn = knochen(koerper), ruhe = Object.fromEntries(Object.entries(kn).map(([n, o]) => [n, { q: o.quaternion.clone(), p: o.position.clone() }]));
  const fig = { mixer: {}, daten: { szene }, koerper, gruppe }, lw = { k: 0, l: 0 }, dt = 1 / 60, spur = [];
  LW.lageWechsel(fig, lw, start, dt);
  for (const [soll, s] of folge) for (let t = 0; t < s - 1e-9; t += dt) {
    for (const [n, r] of Object.entries(ruhe)) { kn[n].quaternion.copy(r.q); kn[n].position.copy(r.p); }
    gruppe.position.set(0, 0, 0); gruppe.rotation.set(0, 0, 0);
    LW.lageWechsel(fig, lw, soll, dt);
    LW.lageWechselAnwenden(fig, 0, 0, 0, 0, lw.l);
    gruppe.updateMatrixWorld(true);
    const p = n => kn[n].getWorldPosition(new THREE.Vector3());
    spur.push({ art: fig.lwx.art, t: fig.lwx.t, sperrt: LW.lageWechselSperrt(fig), hips: p('Hips'), kopf: p('Head'), fuss: Math.min(...FUESSE.map(n => p(n).y)) });
  }
  return spur;
}
const groessterSprung = (spur, n) => Math.max(...spur.slice(1).map((s, i) => s[n].distanceTo(spur[i][n])));

test('Aufstehen: Clip läuft AUFSTEHEN_S, sperrt bis zur Ausblendung, ohne Sprung', () => {
  const spur = ablauf(2, [[2, 0.2], [0, AUFSTEHEN_S + 0.5]]);
  const im = spur.filter(s => s.art === 'auf');
  assert.ok(Math.abs(im.length / 60 - AUFSTEHEN_S) < 0.05, 'Dauer ' + im.length / 60);
  assert.ok(im[0].sperrt && !im.at(-1).sperrt, 'Sperre am Anfang, nicht am Ende');
  const frei = im.find(s => !s.sperrt); assert.ok(Math.abs(frei.t - (AUFSTEHEN_S - LAGE_AUS.auf)) < 0.03, 'Sperre endet mit der Ausblendung');
  assert.ok(spur[0].hips.y < 0.35 && spur.at(-1).hips.y > 0.9, 'liegt → steht');
  assert.ok(groessterSprung(spur, 'hips') < 0.06, 'Hüfte springt ' + groessterSprung(spur, 'hips').toFixed(3));
  assert.ok(groessterSprung(spur, 'kopf') < 0.08, 'Kopf springt ' + groessterSprung(spur, 'kopf').toFixed(3));
  assert.ok(Math.min(...spur.map(s => s.fuss)) > -0.03, 'Füße nie im Boden');
  assert.ok(Math.hypot(spur.at(-1).hips.x, spur.at(-1).hips.z) < 0.05, 'steht am Ort');
});

test('Hinlegen: Clip läuft HINLEGEN_S, ohne Sprung; Umentscheiden spielt rückwärts weiter', () => {
  const spur = ablauf(0, [[0, 0.2], [2, HINLEGEN_S + 0.5]]);
  const im = spur.filter(s => s.art === 'ab');
  assert.ok(Math.abs(im.length / 60 - HINLEGEN_S) < 0.05, 'Dauer ' + im.length / 60);
  assert.ok(spur[0].hips.y > 0.9 && spur.at(-1).hips.y < 0.35, 'steht → liegt');
  assert.ok(groessterSprung(spur, 'hips') < 0.06, 'Hüfte springt ' + groessterSprung(spur, 'hips').toFixed(3));
  assert.ok(groessterSprung(spur, 'kopf') < 0.08, 'Kopf springt ' + groessterSprung(spur, 'kopf').toFixed(3));
  // mitten im Hinlegen wieder aufstehen: weiter auf dem Aufsteh-Clip an der gespiegelten Stelle, kein Sprung
  const um = ablauf(0, [[0, 0.1], [2, 0.6], [0, AUFSTEHEN_S]]);
  const i = um.findIndex(s => s.art === 'auf');
  assert.ok(i > 0 && um[i - 1].art === 'ab', 'wechselt direkt auf den anderen Clip');
  assert.ok(Math.abs(um[i].t - ((1 - 0.6 / HINLEGEN_S) * AUFSTEHEN_S + 1 / 60)) < 0.03, 'gespiegelte Stelle ' + um[i].t.toFixed(3));
  assert.ok(groessterSprung(um, 'hips') < 0.08, 'Umentscheiden: Hüfte springt ' + groessterSprung(um, 'hips').toFixed(3));
});

test('ohne Gewehr (frei = false) oder ohne Mixer: kein Clip, alte Lage sofort', () => {
  const fig = { mixer: {}, daten: { szene: skelett() } }, lw = { k: 0, l: 0 };
  LW.lageWechsel(fig, lw, 2, 1 / 60);
  assert.equal(LW.lageWechsel(fig, lw, 0, 1 / 60, false), 0); assert.equal(LW.lageWechselLaeuft(fig), false);
  const ohne = { daten: { szene: skelett() } }; LW.lageWechsel(ohne, lw, 2, 1 / 60);
  assert.equal(LW.lageWechsel(ohne, lw, 0, 1 / 60), 0); assert.equal(LW.lageWechselSperrt(ohne), false);
});
