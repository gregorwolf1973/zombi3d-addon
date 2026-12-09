// 9.12. Gregor „Fahrzeuge und Transporter stehen in Hecken“: Aufstellplätze (stehen = true) zählen Hecken/Zäune auch für Panzer und Lkw; beim Fahren bleiben sie durchlässig
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';

test('Aufstellplatz in einer Hecke ist nicht frei, Fahren hindurch bleibt erlaubt', () => {
  const kol = { blockiert: () => false, zaeune: { blockiert: () => true } };
  for (const art of ['leopard', 'boxer', 't80']) {
    assert.equal(fahrzeugFrei(kol, art, -1, 0, 0, 0), true, art + ': Fahren durch die Hecke');
    assert.equal(fahrzeugFrei(kol, art, -1, 0, 0, 0, false, 0, true), false, art + ': nicht in die Hecke stellen');
  }
  assert.equal(fahrzeugFrei({ blockiert: () => false, zaeune: { blockiert: () => false } }, 'boxer', -1, 0, 0, 0, false, 0, true), true);
});
