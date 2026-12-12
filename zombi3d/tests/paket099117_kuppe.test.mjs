// 0.99.117 Gregor: „Ich lag auf einem Hügel und war nicht zu sehen, trotzdem hat er mich getroffen.“ Das Gelände verdeckt Sicht und Schüsse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { siehtZiel } from '../server/gegner_ki.mjs';
import { lage } from '../server/botkampf.mjs';

// Gelände nur aus der Höhenfunktion h(z) (die Methoden sind die echten)
const gel = h => Object.assign(Object.create(Gelaende.prototype), { raster: 2, terrainAn: (x, z) => h(z), hoeheAn(x, z) { return h(z); } });
const kollision = { sichtfrei: () => true, durchsicht: () => true, deckungZwischen: () => false, buschZwischen: () => false };
// Kuppe bei z = -5 (2 m hoch), dahinter 1 m tiefer liegt das Ziel
const kuppe = z => (Math.abs(z + 5) < 3 ? 2 : 0);

test('Kuppe verdeckt: Feindsoldat sieht den Liegenden dahinter nicht, auf ebenem Boden schon', () => {
  const z = { x: 0, z: -40, ebene: 0 }, p = { x: 0, z: 0, ebene: 0, hingelegt: true };
  assert.equal(siehtZiel(z, p, { kollision, gelaende: gel(kuppe) }), false);
  assert.equal(siehtZiel(z, p, { kollision, gelaende: gel(() => 0) }), true);
  assert.equal(siehtZiel(z, { ...p, hingelegt: false }, { kollision, gelaende: gel(() => 0) }), true);
});

test('Oben auf dem Hang ist man von unten zu sehen, solange nichts darüber liegt', () => {
  const hang = z => Math.max(0, z + 20) * 0.3;   // gleichmäßig ansteigend bis zum Ziel
  assert.equal(siehtZiel({ x: 0, z: -40, ebene: 0 }, { x: 0, z: 0, ebene: 0 }, { kollision, gelaende: gel(hang) }), true);
});

test('Bots sehen auch nicht durch den Hügel', () => {
  const soldat = { id: 'n', x: 0, z: -40, ebene: 0, soldat: 'schuetze', seite: 'n' };
  const raum = g => ({ einst: { spielart: 'gefecht' }, lauf: new Map(), welt: { kollision, gelaende: g, innen: null }, zombies: { liste: new Map([['n', soldat]]) } });
  const l = { x: 0, z: 0, ebene: 0, seite: 'bw' };
  assert.equal(lage(raum(gel(kuppe)), l)[0].sicht, false);
  assert.equal(lage(raum(gel(() => 0)), l)[0].sicht, true);
});
