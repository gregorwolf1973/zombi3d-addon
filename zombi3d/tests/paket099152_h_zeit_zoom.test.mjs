// 0.99.152 Paket H (Gregor 11.12.): längere Dämmerung (90 statt 45 Spielminuten), kürzere volle Nacht; Zoomstufen im Panzer ×1,5 / ×2 / ×3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zeitCfg, dunkel, DAEMMERUNG, ZEIT_VORGABE } from '../gemeinsam/tageszeit.mjs';
import { FAHR_ZOOM, fahrZoomStufe, fahrZoomFov, blickFaktor, FOV_NORMAL } from '../gemeinsam/waffen.mjs';

test('Dämmerung 90 Spielminuten, Nacht 22:00–5:30, Gesamtzyklus 24 h', () => {
  const C = zeitCfg();
  assert.equal(DAEMMERUNG, 1.5); assert.equal(ZEIT_VORGABE.nachtBeginn, 22); assert.equal(ZEIT_VORGABE.nachtEnde, 5.5);
  assert.equal(dunkel(20.5, C), 0); assert.ok(dunkel(20.6, C) > 0, 'Abenddämmerung ab 20:30'); assert.equal(dunkel(22, C), 1);
  assert.equal(dunkel(5.5, C), 1); assert.ok(dunkel(5.6, C) < 1, 'Morgendämmerung ab 5:30'); assert.equal(dunkel(7, C), 0);
  let daemm = 0, nacht = 0, hell = 0;
  for (let h = 0; h < 24; h += 0.01) { const d = dunkel(h, C); if (d >= 1) nacht++; else if (d > 0) daemm++; else hell++; }
  assert.ok(Math.abs(daemm / 100 - 3) < 0.05, 'zusammen 3 h Dämmerung'); assert.ok(Math.abs(nacht / 100 - 7.5) < 0.05, '7,5 h volle Nacht'); assert.ok(Math.abs((daemm + nacht + hell) / 100 - 24) < 0.05);
});

test('Zoom im Panzer: drei Stufen, Vorgabe ×2, ungültige Werte werden Vorgabe/geklemmt, Vergrößerung stimmt', () => {
  assert.deepEqual(FAHR_ZOOM, [1.5, 2, 3]); assert.equal(fahrZoomStufe(null), 1); assert.equal(fahrZoomStufe('x'), 1); assert.equal(fahrZoomStufe('2'), 2); assert.equal(fahrZoomStufe(9), 2); assert.equal(fahrZoomStufe(-3), 0);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(1 / blickFaktor(fahrZoomFov(i)) - FAHR_ZOOM[i]) < 1e-9, 'Stufe ' + i);
  assert.ok(fahrZoomFov(0) > fahrZoomFov(1) && fahrZoomFov(1) > fahrZoomFov(2) && fahrZoomFov(0) < FOV_NORMAL);
});
