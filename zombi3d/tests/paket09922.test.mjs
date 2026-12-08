// 0.99.22 Paket 2 (Gregor): Paletten übersteigen, Puma fällt Bäume, keine Baseballschläger im Gefecht, Aufgesessene sitzen später ab
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { PALETTE } from '../gemeinsam/kisten.mjs';
import { munitionWahl } from '../gemeinsam/luftzuendung.mjs';
import { GEFECHT_OHNE } from '../gemeinsam/gegenstaende.mjs';

const palettenWelt = n => { const k = new Kollision([], 500); k.setzeAutos([], [{ x: 0, z: 0, w: 0, l: PALETTE.l, b: PALETTE.b, h: n * PALETTE.h, kiste: true }]); return k; };
const laufe = (k, s = 0) => { const p = { x: 0, z: -4, blick: 0, ebene: 0, anim: 'stehen' }; let hub = 0; for (let i = 0; i < 300; i++) { bewegeSpieler(p, { dx: 0, dz: 1, s, b: 0, d: 0.05 }, k); hub = Math.max(hub, k.niedrigHub(p.x, p.z)); } return { z: p.z, hub }; };

test('Über 2 und 3 Paletten steigt man (langsamer, oben stehend), 4 Paletten sperren weiter', () => {
  for (const n of [2, 3]) { const r = laufe(palettenWelt(n)); assert.ok(r.z > 3, `${n} Paletten: drüber (${r.z.toFixed(1)})`); assert.ok(Math.abs(r.hub - n * PALETTE.h) < 0.02, `${n} Paletten: oben ${r.hub.toFixed(2)} m`); }
  assert.ok(laufe(palettenWelt(2), 1).z > 3, 'auch rennend');
  assert.ok(laufe(palettenWelt(4)).z < 0, '4 Paletten (0,68 m): gesperrt');
  const k = palettenWelt(2); assert.ok(k.blockiert(0, 0, 0.3), 'für Wegesuche/KI ohne nied weiter ein Hindernis');
});

test('Puma schießt auf Bäume mit Wuchtgeschoss (fällt sie wie der Marder), sonst Airburst', () => {
  assert.equal(munitionWahl('puma', 'baum'), 'wucht'); assert.equal(munitionWahl('puma', 'zombie'), 'luft'); assert.equal(munitionWahl('skyranger', 'baum'), 'luft');
});

test('Im Gefecht gibt es keine Baseballschläger zu finden, Messer schon', () => {
  assert.ok(GEFECHT_OHNE.has('schlaeger')); assert.ok(!GEFECHT_OHNE.has('messer'));
});
