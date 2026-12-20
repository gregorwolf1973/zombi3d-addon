// 20.12. Gregor („Trümmer schweben über neuen Kratern“): Trümmer liegen auf dem Trichterboden, nicht auf der alten Wiese
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { Gelaende } = await import('../gemeinsam/gelaende.mjs');
const { erdwerkeEinbauen, trichterMass } = await import('../gemeinsam/erdwerke.mjs');
const { TruemmerPool, ARTEN } = await import('../client/truemmerpool.mjs');
const { bodenMitErdwerk } = await import('../client/truemmer.mjs');

function welt() {
  const nh = 101, g = new Gelaende(new Float32Array(nh * nh).fill(5), { nh, raster: 2, groesse: 200, zref: 0 });
  erdwerkeEinbauen(g, null, null); return g;
}
test('liegende Stücke sinken mit dem neuen Trichter, Dachstücke und ferne Stücke bleiben', () => {
  const g = welt(), pool = new TruemmerPool({ boden: (x, z) => bodenMitErdwerk(g, x, z) });
  const mitte = pool.neu('stein', 0.5, 0, 0, 0, 0, 0, 1), fern = pool.neu('stein', 30, 0, 0, 0, 0, 0, 1), dach = pool.neu('ziegel', 0.3, 0, 0.3, 0, 0, 0, 1);
  for (const q of [mitte, fern]) pool.hinlegen(q, pool.arten.stein);
  dach.dachY = 9; pool.hinlegen(dach, pool.arten.ziegel);
  const vorher = mitte.y; assert.ok(Math.abs(vorher - 5 - ARTEN.stein.h) < 1e-6);
  const { r, t } = trichterMass(3, 1); g.erdwerke.kraterDazu(0, 0, r, t);
  assert.ok(pool.neuSetzen(0, 0, r * 1.75) >= 1);
  assert.ok(mitte.y < vorher - t * 0.5, `Stein in der Mitte liegt unten (${mitte.y.toFixed(2)} statt ${vorher.toFixed(2)})`);
  assert.ok(Math.abs(mitte.y - (g.hoeheAn(0.5, 0) + ARTEN.stein.h)) < 0.02, 'genau auf dem Trichterboden');
  assert.ok(Math.abs(fern.y - vorher) < 1e-6, 'fern: unverändert'); assert.ok(Math.abs(dach.y - 9 - ARTEN.ziegel.h) < 1e-6, 'Dach: unverändert');
});
test('fallende Stücke landen im Trichter und nicht auf der alten Höhe', () => {
  const g = welt(), pool = new TruemmerPool({ boden: (x, z) => bodenMitErdwerk(g, x, z) });
  const { r, t } = trichterMass(2, 1); g.erdwerke.kraterDazu(0, 0, r, t);
  const q = pool.neu('brocken', 0.2, 8, 0.2, 0, 0, 0, 1);
  for (let i = 0; i < 400 && !q.ruht; i++) pool.schritt(0.02);
  assert.ok(q.ruht && q.y < 5 - t * 0.5, `liegt im Trichter (${q.y.toFixed(2)})`);
});
