// 0.99.80 Gregor: Schleichen (Alt halten, Stick wenig ausgelenkt) – halbes Gehtempo; Soldaten bemerken einen auf 70 % der Entfernung, Zombies wie bei Stillstand
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { TEMPO_GEHEN, TEMPO_SCHLEICHEN } from '../gemeinsam/regeln.mjs';
import { sichtweite, SCHLEICH_SICHT, LIEGT_SICHT } from '../server/gegner_ki.mjs';
import { bemerkt } from '../server/zombie_ki.mjs';
import { Lauf } from '../server/spieler.mjs';

const frei = { bewege: (x0, z0, tx, tz) => [tx, tz] };
test('Tempo: schleichen halb so schnell wie gehen, Animation „gehen“, Zustand schleicht', () => {
  const a = bewegeSpieler({ x: 0, z: 0 }, { dx: 1, dz: 0, s: 0, d: 0.1 }, frei), b = bewegeSpieler({ x: 0, z: 0 }, { dx: 1, dz: 0, s: 3, d: 0.1 }, frei);
  assert.ok(Math.abs(a.x - TEMPO_GEHEN * 0.1) < 1e-6 && Math.abs(b.x - TEMPO_SCHLEICHEN * 0.1) < 1e-6);
  assert.equal(b.anim, 'gehen'); assert.equal(b.schleicht, true); assert.equal(a.schleicht, false);
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2, 8); l.annehmen([1, 1, 0, 3, 0.05, 0], 0); assert.equal(l.queue[0].s, 3, 'Server nimmt s = 3 an');
});
test('Soldaten: schleichend auf 70 %, robbend 60 %, stillliegend 48 %', () => {
  const ctx = { einst: { truppen: { sichtTag: 90, sichtNacht: 35 } }, zeit: 0, tageszeit: { dunkel: () => 0 } };
  assert.equal(sichtweite({}, ctx), 90); assert.equal(sichtweite({ schleicht: true }, ctx), 90 * SCHLEICH_SICHT); assert.equal(sichtweite({ schleicht: true, hingelegt: true, anim: 'kriechen' }, ctx), 90 * LIEGT_SICHT);
  assert.ok(Math.abs(sichtweite({ hingelegt: true, anim: 'liegen' }, ctx) - 90 * LIEGT_SICHT * 0.8) < 1e-9, '12.12. 3c: stillliegen noch besser (gemeinsam/tarnung.mjs)');
});
test('Zombies: schleichend leise wie stehend', () => {
  const ctx = { einst: { zombieSichtM: 21 }, kollision: { sichtfrei: () => true }, spieler: new Map() }, z = { x: 0, z: 0, blick: 0 };
  assert.equal(bemerkt(z, { x: 0, z: 16, anim: 'gehen' }, ctx), true, 'gehend auf 16 m gesehen');
  assert.equal(bemerkt(z, { x: 0, z: 16, anim: 'gehen', schleicht: true }, ctx), false, 'schleichend auf 16 m nicht');
});
