import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { TEMPO_GEHEN, TEMPO_RENNEN, TEMPO_KRIECHEN } from '../gemeinsam/regeln.mjs';
import { Lauf } from '../server/spieler.mjs';

const frei = new Kollision([], 1000);
test('Gehen und Rennen mit den Regel-Tempi', () => {
  const g = { x: 0, z: 0, blick: 0, anim: '' };
  bewegeSpieler(g, { dx: 1, dz: 0, s: 0, d: 0.1, b: 1 }, frei);
  assert.ok(Math.abs(g.x - TEMPO_GEHEN * 0.1) < 1e-9); assert.equal(g.anim, 'gehen'); assert.equal(g.blick, 1);
  const r = { x: 0, z: 0, blick: 0, anim: '' };
  bewegeSpieler(r, { dx: 0, dz: -1, s: 1, d: 0.1, b: 0 }, frei);
  assert.ok(Math.abs(r.z + TEMPO_RENNEN * 0.1) < 1e-9); assert.equal(r.anim, 'rennen');
});
test('Diagonale ist nicht schneller', () => {
  const g = { x: 0, z: 0 };
  bewegeSpieler(g, { dx: 1, dz: 1, s: 1, d: 0.1, b: 0 }, frei);
  assert.ok(Math.abs(Math.hypot(g.x, g.z) - TEMPO_RENNEN * 0.1) < 1e-9);
});
test('zu lange Eingabe wird gekürzt, ohne Richtung = stehen', () => {
  const g = { x: 0, z: 0 };
  bewegeSpieler(g, { dx: 1, dz: 0, s: 0, d: 5, b: 0 }, frei);
  assert.ok(g.x <= TEMPO_GEHEN * 0.1 + 1e-9);
  bewegeSpieler(g, { dx: 0, dz: 0, s: 1, d: 0.1, b: 0 }, frei); assert.equal(g.anim, 'stehen');
});
test('Warteschlange: Zeitguthaben begrenzt die Verarbeitung (kein Schnelllaufen)', () => {
  const l = new Lauf({ x: 0, z: 0, blick: 0 });
  for (let n = 1; n <= 40; n++) l.annehmen([n, 1, 0, 0, 0.1, 0], 0);   // 4 s Eingaben auf einmal
  const seq = l.abarbeiten(0.05, frei, 0);
  assert.ok(seq <= 1 && l.x <= TEMPO_GEHEN * 0.2, 'nach 50 ms höchstens ein Stück');
  l.abarbeiten(10, frei, 0);   // lange Pause: Guthaben ist auf 0,5 s begrenzt
  assert.ok(l.x <= TEMPO_GEHEN * 0.7 + 1e-6, 'x=' + l.x);
});
test('ungültige Eingaben werden abgelehnt', () => {
  const l = new Lauf({ x: 0, z: 0, blick: 0 });
  assert.equal(l.annehmen('x', 0), false); assert.equal(l.annehmen([1, NaN, 0, 0, 0.1, 0], 0), false); assert.equal(l.queue.length, 0);
});

test('0.75.0 hingelegt: kriecht langsam, liegt still, Rennen bleibt Rennen', () => {
  const g = { x: 0, z: 0, blick: 0, anim: 'stehen' };
  bewegeSpieler(g, { dx: 1, dz: 0, s: 2, d: 0.1, b: 0 }, frei);
  assert.ok(Math.abs(g.x - TEMPO_KRIECHEN * 0.1) < 1e-6 && g.anim === 'kriechen' && g.hingelegt === true, JSON.stringify(g));
  bewegeSpieler(g, { dx: 0, dz: 0, s: 2, d: 0.1, b: 0 }, frei); assert.equal(g.anim, 'liegen');
  bewegeSpieler(g, { dx: 1, dz: 0, s: true, d: 0.1, b: 0 }, frei); assert.equal(g.anim, 'rennen'); assert.equal(g.hingelegt, false);
});
