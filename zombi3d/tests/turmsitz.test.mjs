// 22.12. Abgesprengter Turm: liegt eher etwas im Boden, als dass er schwebt; in den Graben fällt er hinein (client/turmwurf.mjs sitzHoehe)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { sitzHoehe, TIEF } = await import('../client/turmwurf.mjs'), { turmInnen } = await import('../client/turminnen.mjs');
// Klotz: Auflage ±1 m auf y = −0,5, Rumpf ±1,4 m bei y = 0
const P = []; P.rumpf = []; for (let x = -1; x <= 1.01; x += 0.1) for (let z = -1; z <= 1.01; z += 0.1) { P.push([x, -0.5, z]); P.rumpf.push([x * 1.4, 0, z * 1.4]); }

test('eben: TIEF m im Boden', () => assert.ok(Math.abs(sitzHoehe(P, 0, 0, () => 3, 9) - (3.5 - TIEF)) < 1e-6));
test('Buckel und Senke: kein Schweben an der tiefsten Stelle', () => { const h = (x) => 0.1 * Math.sin(x * 3), y = sitzHoehe(P, 0, 0, h, 9); const luft = P.map(q => y + q[1] - h(q[0])).filter(v => v > 0.02).length; assert.ok(luft < P.length * 0.1, `${luft} Punkte in der Luft`); });
test('breiter Graben: auf der Sohle; schmaler Graben: klemmt auf den Rändern', () => {
  assert.ok(sitzHoehe(P, 0, 0, x => (Math.abs(x) < 2 ? -2 : 0), 9) < -1.4); const y = sitzHoehe(P, 0, 0, x => (Math.abs(x) < 0.7 ? -2 : 0), 9); assert.ok(y > -0.2 && y < 0.5, `y ${y}`);
});
test('Kabel und Schrott: ein Netz, in beiden Lagen', () => { for (const kopf of [false, true]) { const n = turmInnen(7, { rand: () => 1.4, y0: 0, ring: 1, kopf, boden: () => 0 }); assert.equal(n.name, 'turminnen'); const p = n.geometry.attributes.position; assert.ok(p.count > 3000 && p.count < 12000); for (let i = 0; i < p.count * 3; i++) assert.ok(Number.isFinite(p.array[i])); } });
