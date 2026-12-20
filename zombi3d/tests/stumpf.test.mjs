// 20.12. Gregor: Baumstümpfe 0,2–2 m hoch, vom Panzer überfahren höchstens 0,5 m (gemeinsam/baeume.mjs stumpfHoehe, gemeinsam/kollision.mjs, server/zerstoerung.mjs walzen).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { stumpfHoehe, STUMPF_H } from '../gemeinsam/baeume.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision;

test('Höhe je Baum fest, 0,2–2 m, gut gestreut; gestaucht höchstens 0,5 m', () => {
  const h = Array.from({ length: 2000 }, (_, i) => stumpfHoehe(i));
  assert.ok(Math.min(...h) >= 0.2 && Math.max(...h) <= 2.0);
  assert.ok(h.filter(v => v < 0.6).length > 300 && h.filter(v => v > 1.6).length > 300, 'gestreut');
  assert.equal(stumpfHoehe(17), stumpfHoehe(17));
  assert.ok(h.every((v, i) => stumpfHoehe(i, true) <= STUMPF_H.platt + 1e-9));
});
test('hoher Stumpf sperrt, niedriger lässt drübersteigen, Panzer staucht', () => {
  const frei = i => k.baumR[i] > 0.12 && !k.baumHasel[i] && !k.baumWeg[i];
  const hoch = k.baeume.findIndex((b, i) => frei(i) && stumpfHoehe(i) > 1.5), tief = k.baeume.findIndex((b, i) => frei(i) && stumpfHoehe(i) < 0.6);
  for (const i of [hoch, tief]) { k.baumWeg[i] = 1; k.baumStumpf[i] = 1; }
  const auf = i => k.baumTrifft(k.baeume[i][0], k.baeume[i][1], 0.3, true);
  assert.equal(auf(hoch), true, 'hoher Stumpf sperrt auch beim Übersteigen');
  assert.equal(auf(tief), false, 'niedriger Stumpf: drübersteigen');
  assert.ok(k.niedrigAn(k.baeume[tief][0], k.baeume[tief][1]), 'langsam (Kletterzone)');
  assert.deepEqual(k.stuempfeBei(k.baeume[hoch][0], k.baeume[hoch][1], 1), [hoch]);
  assert.equal(k.stumpfStauchen(hoch), true); assert.equal(k.stumpfStauchen(hoch), false);
  assert.equal(auf(hoch), false, 'gestaucht: übersteigbar');
  k.baeumeStellen(); assert.equal(k.stumpfPlatt[hoch], 0);
});
