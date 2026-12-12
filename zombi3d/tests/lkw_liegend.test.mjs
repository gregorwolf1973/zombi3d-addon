// 11.12. Liegend unter einem Fahrzeug mit Bodenfreiheit kann man hinausschießen; stehend davor hält das Fahrzeug den Schuss auf
import test from 'node:test';
import assert from 'node:assert/strict';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';

const flach = { hoeheAn: () => 0, terrainAn: () => 0, r: { xw: -100, xe: 100, zn: -100, zs: 100 } };
const kol = { hind: new Hindernisse([{ x: 0, z: 0, w: 0, l: 5.5, b: 2.3, h: 2.8, frei: 0.5, art: 'unimog' }]), baeume: [], strahl: () => 1 };
const schuss = (o, ziel, auge) => { const v = ziel.map((c, i) => c - o[i]), l = Math.hypot(...v); return schiesse({ o, d: v.map(c => c / l), auge, reichweite: 50, kollision: kol, gelaende: flach, spieler: [{ id: 'n', x: 0, z: 12 }] }).art; };

test('liegend unter dem LKW trifft man den Stehenden in 10 m', () => {
  assert.equal(schuss([0, 0.35, 1], [0, 1.1, 12], [0, 1.5, 1]), 'spieler');
});
test('stehend hinter dem LKW hält er den Schuss auf', () => {
  assert.equal(schuss([0, 1.5, -4], [0, 1.1, 12], [0, 1.5, -4]), 'auto');
});
