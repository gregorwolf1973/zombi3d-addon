// 24.12. Gregor: „Beim Landen auf dem Safehouse sehe ich kurz das Innere des Safehouses“
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
globalThis.document ??= { createElement: () => ({ style: {}, append() {} }), body: { append() {} } };

test('Aussteigen aufs Dach: der Sitz gilt, bis die Figur auf dem Dach steht; danach nicht mehr', async () => {
  const { HeliKlient } = await import('../client/hubschrauberklient.mjs'), { DACH_EB } = await import('../gemeinsam/safedach.mjs');
  const H = Object.create(HeliKlient.prototype); Object.assign(H, { netz: { id: 'a', vor: { x: 5, z: 5, ebene: 0 } }, steuerung: {}, gelaende: {}, lage: null, laden() {}, tonAn() {} }); H.modell = {};
  const m = wer => [2, 500, 900, 500, 0, 0, null, wer, [], null, 0]; H.meldung(m(['a'])); assert.ok(H.drin && H.anBord);
  H.meldung(m([])); assert.ok(!H.anBord && H.drin, 'Ort noch in der Maschine: Sitz gilt weiter');
  Object.assign(H.netz.vor, { x: 8.3, ebene: DACH_EB }); assert.ok(!H.drin, 'auf dem Dach');
  Object.assign(H.netz.vor, { x: 5, ebene: 0 }); H.haltBis = performance.now() - 1; assert.ok(!H.drin, 'läuft ab');
});

test('Sprung: ohne „frei“ (Wechsel aufs Dach) steht die Figur sofort oben', async () => {
  const { Sprung } = await import('../client/sprung.mjs'), S = new Sprung(); S.schritt(0.02, 0, true, false);
  assert.ok(S.schritt(0.02, 9, true, false) < 2, 'sonst mit Klettertempo'); S.schritt(0.02, 0, false, false); assert.equal(S.schritt(0.02, 9, false, false), 9);
  // 26.12. versetzt (Einstieg nach dem Tod, Testmenü) gilt der neue Boden sofort, hinauf wie hinunter; zu Fuß bleibt es beim Klettern
  const V = new Sprung(); V.schritt(0.02, 0, true, false, null, 0, 0); assert.ok(V.schritt(0.02, 60, true, false, null, 1, 0) < 1); assert.equal(V.schritt(0.02, 60, true, false, null, 400, 0), 60); assert.equal(V.schritt(0.02, -6, true, false, null, 0, 0), -6); assert.equal(V.luft, false);
});
