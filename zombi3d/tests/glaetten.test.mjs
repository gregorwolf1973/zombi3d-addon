// 0.64.0 Weiche Darstellung: Drehen wird nachgeführt, kurzes Stocken unterbricht die Gehbewegung nicht
import test from 'node:test';
import assert from 'node:assert/strict';
import { drehen, ruhigeAnim, DREH_MAX } from '../gemeinsam/glaetten.mjs';

test('Drehen: nie schneller als die Grenze, über ±180° den kurzen Weg, am Ende genau am Ziel', () => {
  let a = drehen(null, 1, 0.016); assert.equal(a, 1);
  a = drehen(0, Math.PI * 0.9, 0.05); assert.ok(a > 0 && a <= DREH_MAX * 0.05 + 1e-9);
  assert.ok(Math.abs(drehen(3.1, -3.1, 0.016)) > 3.1 - 1e-9, 'kurzer Weg');
  for (let i = 0; i < 120; i++) a = drehen(a, 2, 0.016); assert.ok(Math.abs(a - 2) < 1e-3);
});

test('Kurzes Stehen bleibt Gehen, längeres wird Stehen; andere Bewegungen sofort', () => {
  const o = {}; assert.equal(ruhigeAnim(o, 1, 0.05), 1); assert.equal(ruhigeAnim(o, 0, 0.1), 1); assert.equal(ruhigeAnim(o, 1, 0.1), 1);
  assert.equal(ruhigeAnim(o, 0, 0.1), 1); assert.equal(ruhigeAnim(o, 0, 0.2), 0); assert.equal(ruhigeAnim(o, 3, 0.01), 3); assert.equal(ruhigeAnim(o, 0, 0.01), 0, 'nach Angriff sofort');
});
