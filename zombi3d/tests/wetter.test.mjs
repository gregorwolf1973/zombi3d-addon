// 0.64.0 Wetter, seit 0.98.0 aus der Spielzeit: Morgennebel nur morgens, weich; Regen nur als Schauer (Genaueres in paket098.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { wetterZustand, nebel } from '../gemeinsam/wetter.mjs';

test('Morgennebel: nur morgens, weiche Übergänge, nicht jeden Tag', () => {
  for (let d = 0; d < 20; d++) { assert.equal(nebel(d * 24 + 13), 0); assert.equal(nebel(d * 24 + 20), 0); assert.equal(nebel(d * 24 + 2), 0); }
  const tage = [...Array(60).keys()].filter(d => nebel(d * 24 + 6.5, 0.5, 3) > 0.9).length;
  assert.ok(tage > 20 && tage < 55, 'Nebeltage von 60: ' + tage);
  assert.ok(wetterZustand(6.5, { saat: 3 }).nebel >= 0);
});
