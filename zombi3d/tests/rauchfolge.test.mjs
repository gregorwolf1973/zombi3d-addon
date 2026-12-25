// 25.12.2026 Rauch hinter einer Explosion wird vor ihr gezeichnet (client/rauchpool.mjs dahinter, client/rauch.mjs), der ferne Randdunst vor allem Rauch (client/randdunst.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dahinter } from '../client/rauchpool.mjs';

test('Ballen hinter der Wolke, davor, daneben und im Rücken', () => {
  const W = [{ x: 0, z: 70, r: 12 }];
  assert.ok(dahinter(W, 0, 300, 5, 0, 0), 'genau dahinter');
  assert.ok(dahinter(W, 45, 300, 5, 0, 0), 'schräg dahinter, in derselben Blickrichtung');
  assert.ok(!dahinter(W, 0, 40, 5, 0, 0), 'davor'); assert.ok(!dahinter(W, 0, 72, 5, 0, 0), 'mittendrin');
  assert.ok(!dahinter(W, 200, 300, 5, 0, 0), 'weit daneben'); assert.ok(!dahinter(W, 0, -300, 5, 0, 0), 'im Rücken');
  assert.ok(!dahinter([], 0, 300, 5, 0, 0)); assert.ok(!dahinter(W, 0, 0, 5, 0, 0), 'an der Kamera');
});
test('Reihenfolge: Randdunst nach dem Meer (1), vor Teilchen (2) und Rauch (8)', () => {
  const q = readFileSync(new URL('../client/randdunst.mjs', import.meta.url), 'utf8'), n = +q.match(/renderOrder = ([\d.]+)/)[1];
  assert.ok(n > 1 && n < 2, 'Randdunst ' + n);
});
