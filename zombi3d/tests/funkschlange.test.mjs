// Funk entzerren: Filterregel (nah/fern, Trupp, Auftrag) und Warteschlange (Reihenfolge, Vorrang, 3 s Pause, Verwerfen nach 10 s)
import test from 'node:test';
import assert from 'node:assert/strict';
import { funkBetrifft, funkVorrang, FUNK_NAH } from '../gemeinsam/funkfilter.mjs';
import { FunkSchlange, funkDauer, PAUSE_MS, WARTE_MS } from '../gemeinsam/funkschlange.mjs';
import { funkSenden } from '../server/funksenden.mjs';

test('Filter: nah ja, fern nein, Auftrag/eigen/Antwort immer', () => {
  assert.equal(FUNK_NAH, 300);
  assert.ok(funkBetrifft(120)); assert.ok(funkBetrifft(300)); assert.ok(!funkBetrifft(301)); assert.ok(!funkBetrifft(null)); assert.ok(!funkBetrifft(5000, null));
  for (const a of ['auftrag', 'eigen', 'antwort']) assert.ok(funkBetrifft(5000, a) && funkBetrifft(null, a), a);
});
test('Vorrang: Auftrag neu/erfüllt, Antwort auf Befehl; gewöhnliche Lagemeldung nicht', () => {
  for (const t of ['📻 Funk: Neuer Auftrag: Haltet X', '📻 Funk: Auftrag erfüllt', '📻 Funk: Auftrag gescheitert', '📻 Artillerie: „Feuer!“', '📻 Anna hat Hilfe gerufen: Der Bus kommt']) assert.ok(funkVorrang(t), t);
  for (const t of ['📻 Funk: „Feindmeldung: Infanterie greift aus Nordost an. Ende.“', '📻 Funk: „Streife 3: Feindkontakt! Ende.“']) assert.ok(!funkVorrang(t), t);
});
test('Server: funkSenden filtert je Client nach Nähe, Trupp und Auftrag', () => {
  const raum = { lauf: new Map([['a', { x: 0, z: 0 }], ['b', { x: 1000, z: 0 }]]) }, got = { a: [], b: [] }, cl = id => ({ sessionId: id, send: (k, m) => got[id].push([k, m]) });
  const ort = { x: 100, z: 0 };
  assert.equal(funkSenden(cl('a'), 'T', ort, null, raum), true); assert.equal(funkSenden(cl('b'), 'T', ort, null, raum), false);   // a nah (100 m), b fern (900 m)
  assert.equal(got.a[0][0], 'funk'); assert.equal(got.b.length, 0);
  assert.equal(funkSenden(cl('b'), 'A', null, 'auftrag', raum), true); assert.deepEqual(got.b[0], ['meldung', 'A']);   // Auftrag: immer
  assert.equal(funkSenden(cl('b'), 'E', ort, 'eigen', raum), true);   // eigener Trupp: immer
  assert.equal(funkSenden(cl('b'), 'N', null, null, raum), false);   // ohne Ort und ohne Bezug: nicht
  assert.equal(funkSenden(cl('b'), 'alt', ort), true);   // ohne raum wie früher
});
test('Schlange: einer nach dem anderen, 3 s Pause nach dem Spruch', () => {
  const s = new FunkSchlange({ dauer: () => 4000 }); s.ein('a', 0); s.ein('b', 0); s.ein('c', 6000);
  assert.equal(s.naechster(0), 'a'); assert.equal(s.naechster(100), null, 'läuft noch');
  assert.equal(s.naechster(4000), null, 'Pause'); assert.equal(s.naechster(4000 + PAUSE_MS - 1), null); assert.equal(s.naechster(4000 + PAUSE_MS), 'b');
  assert.equal(s.naechster(7000 + 4000 + PAUSE_MS - 1), null); assert.equal(s.naechster(7000 + 4000 + PAUSE_MS), 'c');
});
test('Schlange: Wichtiges kommt vor, sonst in Reihenfolge; gleicher Text nicht doppelt', () => {
  const s = new FunkSchlange({ dauer: () => 1000, pause: 0 }); s.ein('alt1', 0); s.ein('alt2', 0); s.ein('wichtig1', 1, true); s.ein('wichtig2', 2, true); assert.equal(s.ein('alt1', 3), false);
  assert.deepEqual([0, 1000, 2000, 3000, 4000].map(t => s.naechster(t)), ['wichtig1', 'wichtig2', 'alt1', 'alt2', null]);
});
test('Schlange: nach 10 s Wartezeit verworfen', () => {
  const s = new FunkSchlange({ dauer: () => 20000 }); s.ein('a', 0); s.ein('b', 0); s.ein('c', 5000);
  assert.equal(s.naechster(0), 'a');   // a läuft 20 s; b und c warten
  assert.equal(s.naechster(WARTE_MS), null); assert.equal(s.wartend, 2, 'genau 10 s: noch da');
  assert.equal(s.naechster(WARTE_MS + 1), null); assert.equal(s.wartend, 1, 'b verworfen (> 10 s), c wartet erst 5 s'); assert.equal(s.verworfen, 1);
  assert.equal(s.naechster(15001), null); assert.equal(s.wartend, 0); assert.equal(s.verworfen, 2);
  assert.equal(s.naechster(40000), null);
});
test('Dauer: Text mindestens 4 s, lange Sprüche länger, höchstens 9 s', () => {
  assert.equal(funkDauer('kurz'), 4000); assert.equal(funkDauer('x'.repeat(100)), 7000); assert.equal(funkDauer('x'.repeat(500)), 9000);
});
