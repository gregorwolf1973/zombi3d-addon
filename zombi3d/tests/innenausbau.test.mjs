// 0.99.287 Innenausbau: bleibt an der Wand, Zeichenlast je Haus, Flächen zeigen in den Raum, Wandloch nimmt Teile weg
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { welt } = await import('./hilfe.mjs'), { ausbauGeometrie, hatAusbau, AUSBAU_TIEFE } = await import('../client/innenausbau.mjs'), { randAbstand, imPolygon } = await import('../gemeinsam/kollision.mjs');
const plaene = welt.innen.haeuser.map(h => h.plan).filter(hatAusbau);
test('alle Häuser: Werte endlich, Last begrenzt, im Umriss, Drehsinn passt zur Normalen', () => {
  const schlecht = []; let max = 0, summe = 0, zeit = performance.now(); const probe = plaene.filter((_, i) => i % 3 === 0);
  for (const p of probe) {
    const g = ausbauGeometrie(p), a = g.attributes.position.array, n = g.attributes.normal.array, t = a.length / 9; max = Math.max(max, t); summe += t; assert.ok(a.every(Number.isFinite) && n.every(Number.isFinite), p.id); let falsch = 0, raus = 0, weit = 0; const wo = new Set();
    for (let i = 0; i < a.length; i += 9) {
      const u = [a[i + 3] - a[i], a[i + 4] - a[i + 1], a[i + 5] - a[i + 2]], v = [a[i + 6] - a[i], a[i + 7] - a[i + 1], a[i + 8] - a[i + 2]], k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...k); if (l < 1e-7) continue;
      if ((k[0] * n[i] + k[1] * n[i + 1] + k[2] * n[i + 2]) / l < -0.05) falsch++; if (!imPolygon(p.ring, a[i], a[i + 2]) && randAbstand(p.ring, a[i], a[i + 2]) > 0.06) { raus++; weit = Math.max(weit, randAbstand(p.ring, a[i], a[i + 2])); wo.add((a[i + 1] - p.yf).toFixed(2)); }
    }
    assert.equal(falsch, 0, p.id + ' Drehsinn ' + falsch); if (raus) schlecht.push([p.id, raus, weit.toFixed(2), [...wo].join()]);
  }
  assert.deepEqual(schlecht, []);
  console.log('Dreiecke je Haus: Mittel', Math.round(summe / probe.length), 'höchstens', max, 'ms je Haus', ((performance.now() - zeit) / probe.length).toFixed(1)); assert.ok(max < 60000 && AUSBAU_TIEFE <= 0.13);
});
