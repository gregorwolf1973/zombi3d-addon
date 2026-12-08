// Aufschnitt-Höhe (0.48.0): Ego-Sicht lässt im Erdgeschoss das Obergeschoss stehen und schneidet nie unter Augenhöhe + 0,4 m
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schnittHoehe, EGO_SCHNITT_UEBER } from '../gemeinsam/schnitthoehe.mjs';

test('Third-Person: unverändert (Plafond der Ebene)', () => {
  assert.equal(schnittHoehe(100, 0), 102.75);
  assert.ok(Math.abs(schnittHoehe(100, 1) - 105.55) < 1e-9);
  assert.equal(schnittHoehe(100, 0, null), 102.75);
});
test('Ego im Haus und auf der Treppe: Obergeschoss bleibt stehen (sonst Himmel durchs Treppenloch)', () => {
  for (const auge of [101.6, 102.9]) assert.ok(Math.abs(schnittHoehe(100, 0, auge) - 105.55) < 1e-9);
  assert.ok(Math.abs(schnittHoehe(100, 1, 104.4) - 105.55) < 1e-9);
});
test('Ego: nie unter dem Auge', () => {
  assert.ok(Math.abs(schnittHoehe(100, 0, 106) - (106 + EGO_SCHNITT_UEBER)) < 1e-9);
});
