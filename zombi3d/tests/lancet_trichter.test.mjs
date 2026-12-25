// 24.12. Gregor: Feinddrohnen auf die Panzerhaubitze höher, langsamer und mit Richtungsanzeige; Schutz im Granattrichter; abgewehrter Einbruch zählt
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FeindDrohnen, KI } from '../server/feinddrohnen.mjs';
import { LANCET } from '../gemeinsam/drohne.mjs';
import { registerHooks } from 'node:module';
import { GrossAngriff, ZAEHLT } from '../server/grossangriff.mjs';
import { ladeWelt } from '../server/welt.mjs';

const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { markenPlatz, WARNER } = await import('../client/drohnenwarner.mjs');
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');

test('Lancet: Anflug mindestens 17 s in der Höhe (24.12. abends 50 % schneller), Restzeit stimmt, wartende schon als Richtung gemeldet', () => {
  let treffer = 0; const f = { x: 0, z: 0 }, raum = { welt: { gelaende: { terrainAn: () => 0 }, kollision: {} }, einschlaege: { ausloesen() {}, sprengen() {} }, kriegswaffen: { panzerTreffer: () => treffer++ }, drohnen: { abwehr: () => null }, zombies: { schuesse: [] } };
  const S = new FeindDrohnen(raum, () => 0.3), q = S.start(f), w = S.start(f, 7), spaet = S.start(f, KI.warnung + 5), soll = S.rest(q);
  assert.deepEqual(S.netz().map(e => [e[0], e[4], e[6]]), [[q.sid, LANCET, 0], [w.sid, LANCET, 1]]); assert.ok(!S.netz().some(e => e[0] === spaet.sid), 'zu früh: noch keine Warnung');
  let t = 0, hoch = 0; while (S.liste.includes(q) && t < 60) { if (Math.hypot(q.d.x, q.d.z) > KI.sturz + 5) hoch = Math.min(hoch || 99, q.d.y); S.schritt(0.05); t += 0.05; }
  assert.ok(t > 17 && t < 27, `Anflug ${t.toFixed(1)} s`); assert.ok(Math.abs(t - soll) < 2.5, `gemeldet ${soll.toFixed(1)} s, wirklich ${t.toFixed(1)} s`); assert.ok(hoch > 50, 'bleibt oben bis zum Sturz'); assert.equal(treffer, 1);
});

test('Warnmarke: im Bild als Rahmen, sonst als Pfeil am Rand auf der richtigen Seite', () => {
  assert.deepEqual(markenPlatz(0.2, -0.1, false), { x: 0.2, y: -0.1, drin: true, w: 0 });
  const r = markenPlatz(2, 0, false); assert.ok(!r.drin && Math.abs(r.x - WARNER.rand) < 1e-9 && Math.abs(r.w - 90) < 1e-6, 'rechts');
  const h = markenPlatz(0.3, 0.2, true); assert.ok(!h.drin && h.x < 0 && h.y < 0, 'hinter einem, links: unten links');
});

test('Granattrichter: geduckt deutlich weniger, stehend etwas weniger, kein Schutz bei Einschlag im selben Trichter', async () => {
  const { EinschlagSystem, WIRKUNG, TRICHTER_SCHUTZ } = await import('../server/einschlag.mjs'), welt = ladeWelt(path.join(CLIENT, 'welt')), gg = welt.gelaende, k = welt.kollision, lauf = new Map(), lp = new Map();
  const raum = { welt, lauf, broadcast() {}, zerst: { sprengen() {}, zaeuneMelden() {}, einst: {} }, zombies: { merkeLaerm() {}, liste: new Map() }, einst: {}, spielerGetroffen: (id, n) => lp.set(id, n) }, E = new EinschlagSystem(raum, () => 0.5);
  let p = null; for (let i = 0; i < 4000 && !p; i++) { const x = -900 + (i % 60) * 30 + 7, z = -900 + Math.floor(i / 60) * 30 + 11; if (welt.boden.bei(x, z) === 'gras' && E.trichterArt(x, gg.terrainAn(x, z) + 0.2, z, 3, 0) && !E.amHaus(x, z, 14) && k.sichtfrei(x, z, x + 6, z, 0)) p = [x, z]; }
  const [x, z] = p, sprengen = (wo, o) => { lauf.clear(); lp.clear(); lauf.set('a', { x, z, ebene: 0, ...o }); E.sprengen(wo[0], wo[1], 3); return lp.get('a') ?? 0; }, da = [x + 6, z];
  const frei = sprengen(da, {}), freiG = sprengen(da, { geduckt: true }); assert.ok(frei > 20, 'ohne Trichter ' + frei);
  E.ausloesen(x, gg.terrainAn(x, z) + 0.2, z, 3); assert.ok(k.erdwerke.trichterBei(x, z), 'Trichter da');
  const steht = sprengen(da, {}) / frei, geduckt = sprengen(da, { geduckt: true }) / freiG;
  assert.ok(Math.abs(steht - (1 - TRICHTER_SCHUTZ.steht)) < 0.06, 'stehend ' + steht); assert.ok(Math.abs(geduckt - (1 - TRICHTER_SCHUTZ.geduckt)) < 0.06, 'geduckt ' + geduckt);
  assert.ok(sprengen([x + 0.5, z], { geduckt: true }) > WIRKUNG[3].spieler * 0.8, 'im selben Trichter: voll'); E.neuStart();
});

test('Zurückgeworfener Einbruch zählt als Auftrag, wenn ein Spieler dabei war', () => {
  const lauf = (nah, s) => {
    let gezaehlt = 0; const raum = { einst: { spielart: 'gefecht', truppen: { gsAn: false, gaRuhe: 60 } }, lauf: new Map([['a', { x: nah, z: 0, seite: 'bw' }], ['b', { x: 0, z: 0, bot: {} }]]), zombies: { liste: new Map() }, gegner: { funk() {} }, aufgaben: { einbruchAbgewehrt: () => gezaehlt++ } };
    const G = new GrossAngriff(raum); G.lauf = { seit: 0, stellen: [{ start: 6, trupps: [], K: null }], gegen: null, endkampf: false, mitte: { x: 0, z: 0 }, pkt: 'Pkt 0802' };
    for (let i = 0; i < s; i++) G.verfolgen(1); G.lauf.gegen = {}; G.verfolgen(1); assert.equal(G.lauf, null); return gezaehlt;
  };
  assert.equal(lauf(50, ZAEHLT.s + 1), 1); assert.equal(lauf(ZAEHLT.nah + 100, ZAEHLT.s + 1), 0, 'weit weg'); assert.equal(lauf(50, 3), 0, 'nur kurz dabei');
});
