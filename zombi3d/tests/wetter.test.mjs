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

test('12.12. Wind zum Wetter: nie über 3 m/s, mal windstill, Böen nur bei Wind', async () => {
  const W = await import('../gemeinsam/wetter.mjs');
  let mx = 0, still = 0, mittel = 0, n = 0, nebelMx = 0;
  for (let h = 0; h < 600; h += 0.2) {
    const z = W.wetterZustand(h, { saat: 9 }), g = W.windGrund(h, z, 9), v0 = Math.hypot(...g);
    if (z.nebel > 0.9) nebelMx = Math.max(nebelMx, v0);
    for (let s = 0; s < 100; s += 9) { const v = Math.hypot(...W.windMitBoe(g, W.boe(h * 100 + s, 9))); mx = Math.max(mx, v); if (v < 0.3) still++; if (v >= 1 && v <= 3) mittel++; n++; }
  }
  assert.ok(mx <= W.WIND_MAX + 1e-9, `max ${mx}`);
  assert.ok(still / n > 0.1 && still / n < 0.5, `windstill ${still / n}`);
  assert.ok(mittel / n > 0.3, `1–3 m/s ${mittel / n}`);
  assert.ok(nebelMx < 0.6, `bei Nebel ${nebelMx}`);
  assert.deepEqual(W.windMitBoe([0, 0], 1), [0, 0]);
});
