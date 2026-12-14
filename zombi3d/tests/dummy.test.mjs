// Paket 0: Schuss- und Sprengdummys (gemeinsam/dummy.mjs, server/dummies.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUMMY, dummyStrahl, dummySprengung, dummyAufstellung, dummyTeil, lochDazu } from '../gemeinsam/dummy.mjs';
import { DummySystem } from '../server/dummies.mjs';
import { GRANATE } from '../gemeinsam/granaten.mjs';

const dm = { x: 0, z: 10, w: Math.PI };   // blickt zum Schützen bei (0, 0)

test('Strahl: Rumpf, Kopf, vorbei, verdeckt', () => {
  const brust = dummyStrahl(dm, 0, [0, 1.2, 0], [0, 0, 1], 100);
  assert.ok(brust && Math.abs(brust.t - (10 - DUMMY.r)) < 0.01, 'Rumpf vorn');
  assert.equal(dummyTeil(brust.loch[0]), 'Oberkörper');
  assert.ok(Math.abs(brust.loch[1]) < 0.01, 'Loch auf der Vorderseite (a ≈ 0)');
  const kopf = dummyStrahl(dm, 0, [0, DUMMY.kopfY, 0], [0, 0, 1], 100);
  assert.equal(dummyTeil(kopf.loch[0]), 'Kopf');
  assert.equal(dummyStrahl(dm, 0, [0.5, 1.2, 0], [0, 0, 1], 100), null, 'daneben');
  assert.equal(dummyStrahl(dm, 0, [0, 2.2, 0], [0, 0, 1], 100), null, 'drüber');
  assert.equal(dummyStrahl(dm, 0, [0, 1.2, 0], [0, 0, 1], 5), null, 'Einschlag davor');
  const hinten = dummyStrahl(dm, 0, [0, 1.2, 20], [0, 0, -1], 100);
  assert.ok(Math.abs(Math.abs(hinten.loch[1]) - Math.PI) < 0.01, 'von hinten: Loch auf dem Rücken');
});

test('Sprengung: nah fällt er, mittel Splitter, weit nichts', () => {
  let i = 0; const rnd = () => ((i = (i * 9301 + 49297) % 233280) / 233280);
  const nah = dummySprengung(dm, 0, 8.5, GRANATE.radius, rnd);
  assert.ok(nah.faellt != null && nah.loecher.length >= 15, 'nah: fällt, viele Löcher');
  assert.ok(Math.abs(nah.faellt - 0) < 0.01, 'fällt weg von der Sprengung (+z)');
  for (const [, a] of nah.loecher) assert.ok(Math.abs(a) < 1.3, 'Splitter auf der zugewandten Seite');
  const mittel = dummySprengung(dm, 0, 4, GRANATE.radius, rnd);
  assert.ok(mittel.faellt == null && mittel.loecher.length > 0 && mittel.loecher.length < nah.loecher.length);
  assert.equal(dummySprengung(dm, 0, -10, GRANATE.radius, rnd), null);
});

test('Löcher: höchstens DUMMY.max, die ältesten gehen', () => {
  const d = { loecher: [] }; for (let k = 0; k < DUMMY.max + 5; k++) lochDazu(d, [[k, 0, 0, 0]]);
  assert.equal(d.loecher.length, DUMMY.max); assert.equal(d.loecher[0][0], 5);
});

test('Aufstellung: Reihe frei, Vorderseite zur Startreihe; ausweichen', () => {
  const l = dummyAufstellung({ x: 0, z: 0 }, 0, 1, () => true);
  assert.equal(l.length, 3); for (const d of l) { assert.ok(d.z > 10); assert.ok(Math.abs(Math.abs(d.w) - Math.PI) < 1e-9); }
  const l2 = dummyAufstellung({ x: 0, z: 0 }, 0, 1, (x, z) => z > 22);
  assert.ok(l2.length === 3 && l2[0].z > 22, 'weiter vorn ausgewichen');
  assert.deepEqual(dummyAufstellung({ x: 0, z: 0 }, 0, 1, () => false), []);
});

test('Server: Schuss, Granate, Einschlag, aufstehen', () => {
  const gesendet = [], an = [];
  const raum = {
    welt: { standDummies: [{ ...dm, fig: 'mz_mann_polo' }], gelaende: { terrainAn: () => 0 }, kollision: { sichtfrei: () => true } },
    broadcast: (a, d) => gesendet.push([a, d]), clientSenden: (id, a, d) => an.push([id, a, d]),
    standSchuss: (id) => an.push([id, 'alt']),
    granaten: { explodieren: () => {} }, einschlaege: { sprengen: () => {} },
  };
  const S = new DummySystem(raum);
  raum.standSchuss('a', [0, 1.2, 0], [0, 0, 1], { art: 'nichts', punkt: [0, 0, 400] }, { reichweite: 400 }, {});
  assert.equal(an.at(-1)[1], 'standTreffer'); assert.match(an.at(-1)[2].text, /Dummy · 10 m · Treffer Oberkörper/);
  assert.equal(S.liste[0].loecher.length, 1); assert.equal(gesendet.at(-1)[0], 'dummy');
  raum.standSchuss('a', [3, 1.2, 0], [0, 0, 1], { art: 'nichts' }, { reichweite: 400 }, {});
  assert.equal(an.at(-1)[1], 'alt', 'vorbei: weiter an Scheiben und Zielpanzer');
  raum.granaten.explodieren({ x: 0, z: 8.5, ebene: 0 });
  assert.ok(S.liste[0].liegt != null && S.liste[0].loecher.length > 10, 'Granate 1,5 m davor: umgefallen, Splitter');
  raum.standSchuss('a', [0, 1.2, 0], [0, 0, 1], { art: 'nichts' }, { reichweite: 400 }, {});
  assert.equal(an.at(-1)[1], 'alt', 'liegend: Kugel geht drüber');
  S.schritt(DUMMY.liegen + 0.1); assert.equal(S.liste[0].liegt, null, 'steht wieder');
  const vorher = S.liste[0].loecher.length;
  raum.einschlaege.sprengen(0, 20, 2); assert.ok(S.liste[0].loecher.length > vorher, 'Einschlag Stärke 2 (8 m) in 10 m: Splitter');
  raum.welt.kollision.sichtfrei = () => false; const n = S.liste[0].loecher.length;
  raum.einschlaege.sprengen(0, 14, 2); assert.equal(S.liste[0].loecher.length, n, 'Deckung dazwischen');
  S.erneuern(); assert.equal(S.liste[0].loecher.length, 0);
  S.dazu([{ x: 0, z: 30, w: Math.PI, art: "wrack", bleibt: true }]); raum.standSchuss("a", [0, 0.8, 0], [0, 0, 1], { art: "nichts" }, { reichweite: 400 }, {});
  assert.match(an.at(-1)[2].text, /^Dummy · 10 m/, "Dummy davor zuerst");
  raum.standSchuss("a", [1, 0.8, 0], [0, 0, 1], { art: "nichts" }, { reichweite: 400 }, {}); assert.match(an.at(-1)[2].text, /^Wrack · 28 m · Treffer$/);
});
