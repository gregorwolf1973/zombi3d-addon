// 0.99.151 Gregor 11.12.: jeder Schuss treibt den Mündungsrauch der vorherigen Schüsse nach vorn, der verblasst dann schneller
import test from 'node:test';
import assert from 'node:assert/strict';
import { RauchPool, ART, SCHUSS_STOSS } from '../client/rauchpool.mjs';

test('zweiter Schuss stößt den alten Mündungsrauch nach vorn und verkürzt ihn; seitlich und hinten bleibt er', () => {
  let s = 1; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const p = new RauchPool(64, z), m = [0, 1.5, 0], d = [0, 0, 1];
  p.schussrauch(m, d, 1); p.schritt(0.3, 0, 0);
  const alt = p.p.filter(q => q.an && q.art === ART.MUENDUNG).map(q => ({ q, vz: q.vz, rest: q.T - q.t }));
  assert.ok(alt.length >= 2);
  const fern = p.neu(ART.MUENDUNG, 3, 1.5, 0, 0, 0, 0, 0.1, 0.5, 0.8, 3), fernT = fern.T;   // 3 m seitlich: unberührt
  p.schussrauch(m, d, 1);
  for (const a of alt) { assert.ok(a.q.vz >= SCHUSS_STOSS.v * 0.3, `nach vorn gestoßen (${a.q.vz.toFixed(2)})`); assert.ok(a.q.T - a.q.t < a.rest, 'verblasst schneller'); }
  assert.equal(fern.T, fernT); assert.equal(fern.vz, 0);
  for (let i = 0; i < 20; i++) p.schussrauch(m, d, 1);   // MG-Feuerstoß: Tempo wird angehoben, nicht aufaddiert
  for (const q of p.p) if (q.an) assert.ok(Math.hypot(q.vx, q.vy, q.vz) < SCHUSS_STOSS.v + 3, 'kein Hochschaukeln');
});
