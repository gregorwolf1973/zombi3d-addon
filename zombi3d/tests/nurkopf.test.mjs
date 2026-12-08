// „Kopfschuss tötet sofort, Körpertreffer zählen weniger“ (0.48.0, seit 0.51.2 mit Teiler): Vorgabe ja, Teiler 3; Kopfschuss tötet sofort, Kugeln in Rumpf/Bein machen 1/3 Schaden
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem } from '../server/zombies.mjs';
import { bereinige, GRUPPEN } from '../server/einstellungen.mjs';

test('Vorgabe in der Verwaltung: ja', () => {
  const k = GRUPPEN.find(g => g.id === 'kampf').felder;
  assert.equal(k.find(f => f.k === 'nurKopf').vor, true); assert.equal(k.find(f => f.k === 'rumpfTeiler').vor, 3);
});

const ruf = (nurKopf, lp, schaden, opt, rumpfTeiler = 3) => {
  const z = { id: 1, x: 0, z: 0, lp, lpMax: 100, liegt: null, rolle: 0, tot: false };
  const welt = { kollision: { bewege: (a, b, x, y) => [x, y], ebeneNach: () => 0 } };
  const das = { einst: { nurKopf, rumpfTeiler, ki: {}, leicheS: 10 }, welt, leichenBegrenzen() {} };
  return [ZombieSystem.prototype.treffer.call(das, z, schaden, 1, 1, null, opt), z.lp];
};
test('Kopfschuss tötet sofort, Rumpfschuss macht ein Drittel und kann töten, Nahkampf wie bisher', () => {
  assert.deepEqual(ruf(true, 100, 30, { schuss: true }), [false, 90]);
  assert.deepEqual(ruf(true, 100, 30, { schuss: true, kopf: true }), [true, 0], 'Kopfschuss tötet auch mit wenig Schaden');
  assert.deepEqual(ruf(true, 10, 30, { schuss: true }), [true, 0], 'Rumpftreffer töten, nur langsamer');
  assert.deepEqual(ruf(true, 100, 300, { schuss: true }, 100), [false, 97], 'Teiler 100: praktisch nur Kopfschuss');
  assert.deepEqual(ruf(true, 20, 25, {}), [true, 0], 'Nahkampf voll');
  assert.deepEqual(ruf(false, 20, 25, { schuss: true }), [true, 0], 'Schalter aus: jeder Treffer voll');
  assert.deepEqual(ruf(false, 100, 30, { schuss: true, kopf: true }), [false, 70]);
  // Pistole (34 Schaden) auf einen Zombie mit 100 LP: 9 Körpertreffer
  let lp = 100, n = 0; while (lp > 0) { lp = ruf(true, lp, 34, { schuss: true })[1]; n++; } assert.equal(n, 9);
});
