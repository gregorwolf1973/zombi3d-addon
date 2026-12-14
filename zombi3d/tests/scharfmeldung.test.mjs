import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scharfText, scharfMelden, SCHARF_MELDUNG } from '../server/scharfmeldung.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { AUFGELEGT } from '../server/gegner_ki.mjs';

test('Reichweiten nach Gregor 12.12.: Gewehre/MG 120 m, Scharfschütze 200 m, liegend/kniend +20 %', () => {
  for (const w of ['ak', 'gewehr', 'pkm', 'mg3']) assert.equal(GEGNER_WAFFEN[w].reich, 120);
  assert.equal(GEGNER_WAFFEN.scharf.reich, 200);
  assert.equal(AUFGELEGT, 1.2);
});

test('Scharfschützen-Ansage: Entfernung auf 10 m, Richtung vom Hörer aus (Norden = −z)', () => {
  assert.equal(scharfText({ x: 0, z: 0 }, { x: 0, z: -183 }), '📻 Funk: „Achtung, Scharfschütze! 180 Meter Nord!“');
  assert.equal(scharfText({ x: 0, z: 0 }, { x: 100, z: -100 }), '📻 Funk: „Achtung, Scharfschütze! 140 Meter Nordost!“');
  assert.match(scharfText({ x: 0, z: 0 }, { x: -50, z: 50 }), /70 Meter Südwest!/);
});

import { scharfTeile } from '../client/scharfansage.mjs';
import { existsSync } from 'node:fs';
test('Scharfschützen-Warnung gesprochen: Bausteine je Sprache vorhanden', () => {
  assert.deepEqual(scharfTeile('📻 Funk: „Achtung, Scharfschütze! 180 Meter Nordost!“'), ['scharf/de_achtung.ogg', 'scharf/de_m180.ogg', 'scharf/de_r1.ogg']);
  assert.deepEqual(scharfTeile('📻 Funk: „Achtung, Scharfschütze! 70 Meter Südwest!“', true)[2], 'scharf/en_r5.ogg');
  assert.equal(scharfTeile('📻 Funk: „Feind weicht aus.“'), null);
  for (const s of ['de', 'en']) for (let n = 10; n <= 500; n += 10) for (const d of [`${s}_achtung`, `${s}_m${n}`, ...Array.from({ length: 8 }, (_, i) => `${s}_r${i}`)])
    assert.ok(existsSync(new URL(`../client/toene/scharf/${d}.ogg`, import.meta.url)), d);
});

test('Scharfschützen-Ansage: nur die beschossene Seite im Umkreis, je Schütze einmal (bis „wieder“)', () => {
  const gesendet = [], client = sid => ({ sessionId: sid, send: (t, m) => gesendet.push([sid, t, m]) });
  const lauf = new Map([['a', { x: 0, z: 0, seite: 'bw' }], ['b', { x: 20, z: 0, seite: 'bw', sprache: 'en' }], ['n', { x: 0, z: 10, seite: 'n' }], ['weit', { x: 900, z: 0, seite: 'bw' }]]);
  const raum = { clients: ['a', 'b', 'n', 'weit'].map(client), lauf };
  const z = { x: 0, z: -150, seite: 'n', s: {} };
  assert.equal(scharfMelden(raum, z, lauf.get('a'), 10), 2);
  assert.deepEqual(gesendet.map(g => g[0]), ['a', 'b']);
  assert.match(gesendet[0][2], /150 Meter Nord!/);
  assert.match(gesendet[1][2], /150 Meter Nordwest!|Meter/);   // Text immer deutsch, der Client übersetzt
  assert.equal(scharfMelden(raum, z, lauf.get('a'), 20), 0, 'zweiter Schuss: keine neue Ansage');
  assert.equal(scharfMelden(raum, z, lauf.get('a'), 10 + SCHARF_MELDUNG.wieder), 2, 'nach „wieder“ s erneut');
});
