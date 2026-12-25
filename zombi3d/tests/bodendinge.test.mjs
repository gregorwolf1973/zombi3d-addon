// 0.59.0 Abgelegte Gegenstände: jeder hat eine eigene Form (oder ist eine Waffe mit Modell), ein Netz je Gegenstand, am Boden aufliegend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
const quelle = readFileSync(new URL('../client/bodendinge.mjs', import.meta.url), 'utf8');

test('jeder Gegenstand hat eine Form oder ein Waffenmodell', () => {
  const waffen = ['ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp', 'pistole', 'gewehr', 'schrot', 'armbrust', 'messer', 'schlaeger', 'faust'];
  for (const id of Object.keys(GEGENSTAENDE)) assert.ok(waffen.includes(id) || new RegExp(`^  ${id}: \\(\\) =>`, 'm').test(quelle), id);
});
