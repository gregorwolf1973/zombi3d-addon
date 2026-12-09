// Partikel-Pakete (8.12.): Rauchspur und Glut im Teilchenpool – reine Rechnung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RauchPool, ART, KEIN_BODEN } from '../client/rauchpool.mjs';

test('Rauchspur: kleiner Ballen ohne Bodenbezug, bremst, vergeht; Bodenhöhe des Pools bleibt', () => {
  const p = new RauchPool(64, () => 0.5); p.boden = 12;
  const q = p.spur(1, 50, 2, 1, 2); assert.equal(q.art, ART.RAUCH); assert.equal(q.boden, KEIN_BODEN); assert.equal(p.boden, 12);
  assert.ok(q.r0 < 0.2 && q.r1 > q.r0 && q.r1 < 1, 'klein'); p.schritt(1, 0, 0); assert.ok(Math.abs(q.y - 50) < 0.5, 'bleibt in der Luft stehen');
  p.schritt(2, 0, 0); assert.equal(q.an, false, 'vergangen');
});
test('Glut: Feuerteilchen steigt und verglimmt', () => {
  const p = new RauchPool(64, () => 0.5), q = p.glut(0, 1, 0); assert.equal(q.art, ART.FEUER); assert.ok(q.r0 < 0.1);
  p.schritt(1, 3, 3); assert.ok(q.y > 2.5, 'steigt: ' + q.y); assert.ok(Math.abs(q.x) < 0.01, 'Feuer treibt nicht mit dem Wind');
  assert.ok(RauchPool.alpha(q) < 1); p.schritt(4, 0, 0); assert.equal(q.an, false);
});
