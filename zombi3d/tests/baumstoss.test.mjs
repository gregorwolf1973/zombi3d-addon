// 21.12. Bäume und liegende Stämme unter Kettenfahrzeugen (gemeinsam/baumstoss.mjs, server/zerstoerung.mjs walzen, server/fahren.mjs baumStoss)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { baumStufe, baumBremse, baumSchaden, BAUM_STOSS, aufschlagT } from '../gemeinsam/baumstoss.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { sperrenHindernisse } from '../gemeinsam/sperren.mjs';
import { BAUM_TOENE, TON_VORGABE, TON_KATALOG, istMitgeliefert } from '../gemeinsam/toene.mjs';
import { KriegsWaffen, PANZERUNG } from '../server/kriegswaffen.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { BaumStoss } from '../client/baumstoss.mjs';
import { licht } from '../gemeinsam/tageszeit.mjs';

const ms = kmh => kmh / 3.6;
test('Staffel: Bremse und Schaden nach Stammdicke und Tempo', () => {
  assert.deepEqual([0.1, 0.149, 0.15, 0.29, 0.3, 0.5].map(baumStufe), [0, 0, 1, 1, 2, 2]);
  assert.equal(baumBremse(10, 0.1), 10); assert.equal(baumBremse(10, 0.2), 8); assert.equal(baumBremse(10, 0.4), 5); assert.equal(baumBremse(-10, 0.4), -5);
  assert.equal(baumBremse(3, 0.4), BAUM_STOSS.mindest, 'nie langsamer als Schritttempo'); assert.equal(baumBremse(1, 0.4), 1, 'langsam bleibt unverändert');
  assert.equal(baumSchaden(ms(60), 0.29), 0); assert.equal(baumSchaden(ms(29), 0.4), 0);
  for (const [kmh, a] of [[30.01, 0.05], [45, 0.1], [60, 0.15], [70, 0.15], [-60, 0.15]]) assert.ok(Math.abs(baumSchaden(ms(kmh), 0.4) - a) < 1e-3, kmh + ' km/h');
});
test('Panzerung: Bäume lassen immer 10 % übrig, reparieren nichts', () => {
  const meld = [], kw = Object.create(KriegsWaffen.prototype); kw.schaden = new Map(); kw.raum = { clientSenden: (s, a, t) => meld.push(t) };
  const f = { art: 'leopard', insassen: ['a'] };
  kw.baumStoss(f, 0.15); assert.equal(meld[0], '⚠ Baum gerammt! Panzerung noch 85 %');
  for (let i = 0; i < 20; i++) kw.baumStoss(f, 0.15);
  assert.ok(Math.abs(kw.schaden.get(f) - PANZERUNG.leopard.lp * 0.9) < 1e-9); assert.equal(meld.at(-1), '⚠ Baum gerammt! Panzerung noch 10 %');
  kw.schaden.set(f, 95); assert.equal(kw.baumStoss(f, 0.15), 0); assert.equal(kw.schaden.get(f), 95, 'stärkerer Schaden bleibt');
  assert.equal(kw.baumStoss({ art: 'unimog' }, 0.15), 0);
});
const V = { verhau: [[0, 10, Math.PI / 2, 6, 0.4], [50, 50, 0, 6, 0.4]], drachenzaehne: [[20, 0, 0]] };
test('Baumverhau: Ketten rollen darüber, Räder und Drachenzähne nicht', () => {
  const h = new Hindernisse(sperrenHindernisse(V));
  assert.ok(h.trifft(0, 10, 0.3, { ohne: -1 }), 'Rad bleibt hängen'); assert.ok(!h.trifft(0, 10, 0.3, { ohne: -1, panzer: true }), 'Kette frei');
  assert.ok(h.trifft(20, 0, 0.3, { ohne: -1, panzer: true }), 'Drachenzahn sperrt auch Panzer');
  assert.deepEqual(h.verhauUnter(0, 8, 0, 1, 3.5, 1.8).map(a => a.vi), [0]); assert.deepEqual(h.verhauUnter(0, 0, 0, 1, 3.5, 1.8), []);
});
test('Walzen: Stamm einmal gemeldet, im Stand für Beitretende, eben Umgefahrenes zählt nicht doppelt', () => {
  const raus = [], baeume = [[0, 0, 10]], staemme = [];
  const kol = { hind: new Hindernisse(sperrenHindernisse(V)), baeume, baumR: [0.4], staemme, baeumeBei: () => (staemme.length ? [] : [0]), stuempfeBei: () => [],
    baumFaellen: () => { staemme.push({ k: 0, x0: 0, z0: 0, x1: 0, z1: 8, r: 0.4, L: 8, ux: 0, uz: 1 }); return true; } };
  const z = Object.create(ZerstoerSystem.prototype); Object.assign(z, { raum: { welt: { kollision: kol }, broadcast: (a, m) => raus.push(m), einst: { fahr: { zerst: { baeume: true } } } }, baeume: new Map(), platt: new Set(), stumpfPlatt: new Set(), verhauPlatt: new Set(), baumZeit: new Map(), mkBaum: new Map() });
  const a = {}; z.walzen(0, 0, 0, 1, 3.5, 1.8, 0, a); assert.equal(a.r, 0.4); assert.equal(a.rl, undefined, 'gerade gefällt: kein zweiter Stoß'); assert.ok(z.platt.has(0));
  const b = {}; z.walzen(0, 8, 0, 1, 3.5, 1.8, 0, b); assert.equal(b.rl, 0.2); assert.deepEqual(raus.at(-1).v, [0]);
  const n = raus.length, c = {}; z.walzen(0, 8.2, 0, 1, 3.5, 1.8, 0, c); assert.deepEqual(c, {}); assert.equal(raus.length, n);
  z.walzen(50, 50, 0, 1, 3.5, 1.8, 0, c, false); assert.deepEqual([...z.verhauPlatt], [0], 'Radfahrzeug drückt nichts platt');
});
test('Fahren: Bremse mit Pause, liegender Stamm höchstens wie ein mittlerer Baum', () => {
  const s = Object.create(FahrSystem.prototype), sch = []; s.raum = { kriegswaffen: { baumStoss: (f, a) => sch.push(a) } };
  const f = { v: ms(60) }; s.baumStoss(f, { r: 0.4 }); assert.ok(Math.abs(f.v - ms(30)) < 1e-9); assert.ok(Math.abs(sch[0] - 0.15) < 1e-6);
  s.baumStoss(f, { r: 0.4 }); assert.ok(Math.abs(f.v - ms(30)) < 1e-9, 'Pause zwischen zwei Bremsungen');
  const g = { v: 10 }; s.baumStoss(g, { rl: 0.45 }); assert.equal(g.v, 8); const k = { v: 10 }; s.baumStoss(k, { r: 0.1 }); assert.equal(k.v, 10); assert.ok(sch.length <= 2);
});
test('Töne: Dateien da und mitgeliefert; Bruch beim Kippen, Aufschlag derselben Aufnahme bei der Landung', () => {
  for (const d of BAUM_TOENE) { assert.ok(fs.existsSync(new URL('../client/toene/' + d, import.meta.url)), d); assert.ok(istMitgeliefert(d)); }
  for (const id of ['baumGross', 'baumGrossAuf', 'baumMittel', 'baumMittelAuf', 'baumDuenn', 'stammBruch', 'fahrtGeaest']) { assert.ok(TON_KATALOG.some(t => t.id === id), id); assert.ok(TON_VORGABE[id].dateien.length, id); }
  const auf = [], stoss = [], kol = { baeume: [[0, 0, 10], [3, 0, 8], [60, 0, 8]], baumR: [0.4, 0.2, 0.1], staemme: [] };
  const panzer = { k: 7, art: 'leopard', x: 0, z: -3, v: 12 }, B = new BaumStoss({ ton: () => ({ spiele: (id, p, v, h, o) => auf.push([id, o.nr]) }), fahrK: () => ({ liste: [panzer], fahr: { eigen: { k: 7 } }, dar: { stoss: (k, a) => stoss.push([k, a]) } }), kollision: kol, gelaende: { terrainAn: () => 0 } });
  B.faellt(0); assert.ok(B.kamera(), 'Kamera ruckelt'); B.aufschlag({ i: 0, x: 0, z: 0 }); B.faellt(1); B.faellt(2); B.aufschlag({ i: 2, x: 60, z: 0 });
  assert.deepEqual(auf.map(a => a[0]), ['baumGross', 'baumGrossAuf', 'baumMittel', 'baumDuenn']); assert.equal(auf[0][1], auf[1][1], 'gleiche Aufnahme'); 
  assert.equal(stoss.length, 2, 'der ferne Baum ruckelt nicht'); assert.ok(stoss[0][1] > stoss[1][1]);
  B.starts = []; auf.length = 0; B.stamm(0); assert.equal(auf.length, 0, 'eben umgefahren: kein zweites Krachen'); B.verhau([0, 0, 0, 6, 0.4]); assert.equal(auf[0][0], 'stammBruch');
  assert.ok(Math.abs(aufschlagT() - 0.85) < 1e-9 && aufschlagT(0.6) < 0.6, 'angelehnt trifft früher auf');
});
test('Mond: nachts meldet das Licht den Mond als Quelle (keine Sonnenscheibe in der Himmelskuppel)', () => {
  const c = { nachtBeginn: 19, nachtEnde: 6, nachtDunkel: 50 }; assert.equal(licht(12, c).sonneAktiv, true); for (const h of [20.5, 0, 3]) assert.equal(licht(h, c).sonneAktiv, false);
  assert.match(fs.readFileSync(new URL('../client/ultra.mjs', import.meta.url), 'utf8'), /multiplyScalar\(sonneAktiv \?/);
});
test('Wanne: der erste Stoß wirkt, ein schwächerer überschreibt ihn nicht', async () => {   // 23.12. warf beim ersten Baum einen Fehler, der Rest der Meldung ging verloren
  const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: DREI, shortCircuit: true } : n(q, c)) });
  const { FahrzeugDarstellung } = await import('../client/fahrzeugdarstellung.mjs'), o = {}, d = { objekte: new Map([[7, o]]) }, stoss = (k, a) => FahrzeugDarstellung.prototype.stoss.call(d, k, a);
  stoss(7, 0.05); assert.equal(o.stoss.a, 0.05); stoss(7, 0.01); assert.equal(o.stoss.a, 0.05); stoss(7, 0.08); assert.equal(o.stoss.a, 0.08); stoss(8, 0.1);
});
