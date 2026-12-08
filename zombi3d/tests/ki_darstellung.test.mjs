// Darstellung der neuen Zustände (P6): Clipwahl, prozedurale Haltung, Netzfeld `merkmal`, Puffer im Client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zombieClip } from '../client/animwahl.mjs';
import { haltungSoll, rollenGroesse } from '../client/zombiehaltung.mjs';
import { ZombiePuffer } from '../client/zombiepuffer.mjs';
import { Zombie } from '../server/zombieschema.mjs';
import { zombieKopieren } from '../server/netzfeld.mjs';
import { ZOMBIE_ANIM, ZA, ROLLE, MERKMAL_KRIECHT, MERKMAL_GEDUCKT } from '../gemeinsam/regeln.mjs';

test('Alte Animationsindizes unverändert; jede neue hat einen Clip aus dem vorhandenen Satz', () => {
  assert.deepEqual(ZOMBIE_ANIM.slice(0, 6), ['stehen', 'gehen', 'rennen', 'angreifen', 'sterben', 'treffer']);
  const satz = new Set(['Idle', 'Walk', 'Run', 'Idle_Attack', 'HitReact', 'Death']);
  for (let i = 0; i < ZOMBIE_ANIM.length; i++) assert.ok(satz.has(zombieClip(i, n => satz.has(n))), ZOMBIE_ANIM[i]);
  assert.equal(zombieClip(ZA.schrei, n => satz.has(n) || n === 'Eigen_Schrei'), 'Eigen_Schrei');
});

test('Haltung: Ansatz tief geduckt, Sprung im Bogen, Kriecher flach, geduckt vorgebeugt, normal aufrecht', () => {
  assert.equal(haltungSoll(ZA.rennen).neigung, 0);
  assert.ok(haltungSoll(ZA.ansatz).stauch < 0.8 && haltungSoll(ZA.ansatz).neigung > 0.4);
  assert.ok(haltungSoll(ZA.sprung, 0, 0, 0.22).hoch > 0.4 && haltungSoll(ZA.sprung, 0, 0, 0.45).hoch < 0.05);
  assert.ok(haltungSoll(ZA.gehen, MERKMAL_KRIECHT, 7).neigung > 1.2); assert.equal(haltungSoll(ZA.liegen, MERKMAL_KRIECHT, 7).neigung, 0, 'beim Sturz zeigt der Clip selbst das Liegen');
  assert.ok(haltungSoll(ZA.rennen, MERKMAL_GEDUCKT).neigung > 0.3);
  assert.ok(haltungSoll(ZA.liegen, ROLLE.lauerer, 0, 0.8).stauch > 1.01, 'Lauerer atmet'); assert.equal(haltungSoll(ZA.liegen, 0, 0, 0.8).stauch, 1);
  assert.ok(rollenGroesse(ROLLE.brecher) > 1.1); assert.equal(rollenGroesse(0), 1);
});

test('Netz: merkmal geht über Schema und Puffer zum Client', () => {
  const sz = new Zombie(); zombieKopieren(sz, { x: 1, z: 2, blick: 0, anim: ZA.liegen, lp: 50, lpMax: 100, ebene: 0, rolle: ROLLE.lauerer, kriecht: false, geduckt: false });
  assert.equal(sz.merkmal, ROLLE.lauerer); assert.equal(sz.anim, 6);
  const p = new ZombiePuffer(); p.aufnehmen(new Map([['1', sz]]), 100); assert.equal(p.liste(100)[0].merkmal, ROLLE.lauerer);
});
