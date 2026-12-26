// 26.12. Handgranaten hinterlassen im weichen Boden eine kleine, bleibende Mulde (server/einschlag.mjs mulde, gemeinsam/mulde.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EinschlagSystem, GEFANGENE } from '../server/einschlag.mjs';
import { MULDE } from '../gemeinsam/mulde.mjs';

function raum({ boden = 'gras', haus = false, graben = false, block = false } = {}) {
  const gesendet = [];
  return { gesendet, einst: { spielart: 'gefecht', truppen: {} }, broadcast: (a, m) => gesendet.push([a, m]), welt: {
    boden: { bei: () => boden }, innen: { hausAn: () => (haus ? 3 : -1) }, gelaende: { terrainAn: () => 5, hoeheAn: () => 5 },
    kollision: { blockiert: () => block, erdwerke: { drin: () => graben, trichterBei: () => null, kraterDazu: (x, z, r, t) => ({ x, z, r, t }), frischWeg: () => {} } } } };
}
test('Mulde nur im weichen Boden im Freien', () => {
  const setze = o => new EinschlagSystem(raum(o)).mulde(10, 5.1, 20);
  assert.ok(setze({})); assert.ok(setze({ boden: 'wald' }));
  for (const o of [{ boden: 'asphalt' }, { boden: 'beton' }, { haus: true }, { graben: true }, { block: true }]) assert.equal(setze(o), null, JSON.stringify(o));
  assert.equal(new EinschlagSystem(raum()).mulde(10, 9, 20), null, 'in der Luft');
});
test('Mulde wird gemeldet, gemerkt und mit dem neuen Spiel vergessen', () => {
  const r = raum(), E = new EinschlagSystem(r); assert.ok(E.mulde(10, 5, 20)); assert.deepEqual(r.gesendet[0][1].m[0].slice(0, 2), [1000, 2000]);
  assert.equal(E.mulde(10.2, 5, 20), null, 'nicht zwei an derselben Stelle'); assert.ok(E.mulde(11, 5, 20));
  const neu = []; E.beitritt({ send: (a, m) => neu.push([a, m]) }); assert.equal(neu.find(([a, m]) => a === 'bum' && m.m)[1].m.length, 2);
  const F = new EinschlagSystem(raum()); F.laden([], E.mulden); assert.equal(F.mulden.length, 2); F.laden(undefined, undefined); assert.equal(F.mulden.length, 0, 'alter Spielstand ohne Mulden');
  E.neuStart(); assert.equal(E.mulden.length, 0);
});
test('höchstens MULDE.max; ein Trichter verschluckt Mulden', () => {
  const E = new EinschlagSystem(raum()); for (let i = 0; i < MULDE.max + 5; i++) assert.ok(E.mulde(i, 5, 0)); assert.equal(E.mulden.length, MULDE.max);
  const v = E.mulden.length; E.trichterSetzen([6000, 500, 0, 3, 1, 0, 1]); assert.ok(E.mulden.length < v); assert.ok(E.mulden.every(m => Math.hypot(m[0] - 6000, m[1]) > 400));
});
test('Explosionen des Feindes: Gefesselte verschont, Befreite ein Drittel', () => { assert.equal(GEFANGENE({ gefangen: true }), 0); assert.ok(Math.abs(GEFANGENE({ trupp: { begleit: 'a' } }) - 1 / 3) < 1e-9); assert.equal(GEFANGENE({ trupp: {} }), 1); });
