// Kriecher: eigene Trefferzonen (~0,5 m hoch) und viel langsamer als ein Schlurfer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zielTreffer } from '../gemeinsam/schuss.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_ART, zombieTempoFaktor } from '../gemeinsam/regeln.mjs';
import { neuerZombieZustand } from '../server/zombie_ki.mjs';

const KR = ZOMBIE_TYPEN.indexOf('zc_kriecher');
test('Kriecher: Schuss auf 1,6 m Höhe (Kopfhöhe eines Stehenden) geht darüber hinweg, Schuss auf 0,6 m trifft den Kopf', () => {
  const ziel = typ => ({ x: 0, z: 5, y: 0, typ });
  assert.equal(zielTreffer([0, 1.62, 0], [0, 0, 1], ziel(KR), 0, 20), null, 'über der Kriecher');
  assert.equal(zielTreffer([0, 1.62, 0], [0, 0, 1], ziel(0), 0, 20)?.zone, 'kopf', 'bei einem Schlurfer dagegen Kopftreffer');
  assert.equal(zielTreffer([0, 0.6, 0], [0, 0, 1], ziel(KR), 0, 20)?.zone, 'kopf');
  assert.equal(zielTreffer([0, 0.3, 0], [0, 0, 1], ziel(KR), 0, 20)?.zone, 'rumpf');
  assert.equal(zielTreffer([0, 0.05, 0], [0, 0, 1], ziel(KR), 0, 20)?.zone, 'bein');
  assert.ok(ZOMBIE_ART[KR].koerper.rumpfOben < 0.8);
});
test('Kriecher: Tempo 35–45 % eines Schlurfers', () => {
  assert.ok(zombieTempoFaktor(KR) >= 0.35 && zombieTempoFaktor(KR) <= 0.45);
  assert.equal(zombieTempoFaktor(0), 1);
  const rnd = () => 0.5, a = neuerZombieZustand(rnd, KR).tempoF, b = neuerZombieZustand(rnd, 0).tempoF;
  assert.ok(Math.abs(a / b - zombieTempoFaktor(KR)) < 1e-9, 'tempoF des Servers skaliert');
});
