// 0.99.150: Beobachtungsdrohne-Marke endet mit der Drohne, Maschinenkanone gegen Autos, Headset in der Startwahl, Sprache der Gegenseite
import test from 'node:test';
import assert from 'node:assert/strict';
import { startHindernis, startAngebot, startPruefen, startDinge } from '../gemeinsam/startausruestung.mjs';
import { DrohnenSystem } from '../server/drohne.mjs';
import { FahrSystem } from '../server/fahren.mjs';

test('Startwahl: Kampf-Headset im Angebot, Headset ODER Funkgerät', () => {
  assert.ok(startAngebot('bw').some(e => e.id === 'kampfheadset') && startAngebot('n').some(e => e.id === 'kampfheadset'));
  assert.equal(startHindernis(['helm'], 'kampfheadset', 'bw'), '');
  assert.match(startHindernis(['kampfheadset'], 'funkgeraet', 'bw'), /Headset oder Funkgerät/);
  assert.match(startHindernis(['funkgeraet'], 'kampfheadset', 'n'), /Headset oder Funkgerät/);
  assert.deepEqual(startPruefen(['funkgeraet', 'kampfheadset', 'helm'], 'bw'), ['funkgeraet', 'helm']);
  assert.deepEqual(startDinge(['kampfheadset']), [{ id: 'kampfheadset', n: 1 }]);
});

test('Drohnen-Marken enden mit der Beobachtungsdrohne', () => {
  const ref = { x: 5, z: 5 };
  const raum = { lauf: new Map([['s', { drohne: { art: 'beob' } }]]), zombies: { liste: new Map() }, clients: [] };
  const d = Object.create(DrohnenSystem.prototype); Object.assign(d, { raum, marken: new Map([['a', { seite: 'bw', ref, typ: 2, bis: 30, von: 's' }]]), mkT: 5 });
  d.markenSchritt(0.1); assert.equal(d.marken.size, 1, 'Drohne fliegt: Marke bleibt');
  raum.lauf.get('s').drohne = null; d.markenSchritt(0.1); assert.equal(d.marken.size, 0, 'Drohne weg: Marke weg');
});

test('Maschinenkanone auf ein Auto: nach 6–8 Treffern brennt es', () => {
  const g = { art: 'bus', x: 0, z: 0, w: 0, l: 10, b: 2.5, platt: false }, kaputt = [];
  const fs = Object.create(FahrSystem.prototype); fs.liste = [g]; fs.plattmachen = (q, art, einzeln) => { kaputt.push([art, einzeln]); q.platt = true; return true; };
  fs.aktivieren = () => {}; let n = 0; while (!g.platt && n < 20) { fs.mkAufAuto({ art: 'puma' }, 0, 0); n++; }
  assert.ok(n >= 6 && n <= 8, 'Treffer bis zum Brand: ' + n); assert.deepEqual(kaputt, [[2, true]]);
});
