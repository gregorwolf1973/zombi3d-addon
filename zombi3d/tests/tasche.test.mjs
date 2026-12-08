// 0.15.1: Eine größere Tasche (Rucksack) wird beim Aufnehmen sofort angelegt – auch bei vollem Inventar; eine zweite landet normal im Inventar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventar } from '../server/inventar.mjs';
import { TRAG_PLAETZE, RUCKSACK_PLAETZE } from '../gemeinsam/gegenstaende.mjs';

test('Rucksack wird beim Aufnehmen sofort angelegt', () => {
  const inv = new Inventar();
  for (let i = 0; i < TRAG_PLAETZE; i++) inv.hinzu('verband', 99);   // voll
  assert.equal(inv.plaetze.length, inv.max);
  assert.ok(inv.platzFuer('rucksack') >= 1, 'trotz vollem Inventar passt die Tasche (wird angelegt)');
  assert.equal(inv.hinzu('rucksack', 1), 1);
  assert.equal(inv.rucksack, true); assert.equal(inv.max, RUCKSACK_PLAETZE); assert.equal(inv.zaehle('rucksack'), 0, 'liegt nicht im Inventar');
  assert.match(inv.angelegt, /angelegt: 16 Plätze/);
  assert.equal(inv.hinzu('rucksack', 1), 1); assert.equal(inv.zaehle('rucksack'), 1, 'zweiter Rucksack kommt ins Inventar');
});
