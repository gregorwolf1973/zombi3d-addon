// Ein Fehler im Spieltakt beendet den Server nicht; er wird protokolliert, aber nicht bei jedem Takt neu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SpielRaum } from '../server/raum.mjs';

test('Spieltakt: Fehler werden abgefangen und je Meldung nur einmal pro Minute protokolliert', t => {
  const log = t.mock.method(console, 'error', () => {});
  let n = 0, text = 'kaputt';
  const raum = { takten: SpielRaum.prototype.takten, pausePruefen: () => false /* 0.99.77 Pause ohne Spieler */, schritt() { n++; throw new TypeError(text); } };
  for (let i = 0; i < 100; i++) raum.takten(0.05);
  assert.equal(n, 100, 'es wird weitergespielt'); assert.equal(log.mock.callCount(), 1);
  text = 'anderer Fehler'; raum.takten(0.05); assert.equal(log.mock.callCount(), 2, 'neue Meldung sofort');
});
