// Feuerüberfall: Verteidiger halten das Feuer bis 50–70 m oder bis sie beschossen werden, dann alle zugleich; Trefferchance und Reichweite
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haeltZurueck, trefferGrund, unterBeschuss, neuerSoldatZustand } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { truppenUmstellen } from '../server/einstellungen.mjs';

const mann = trupp => ({ trupp, stellung: {}, s: neuerSoldatZustand(() => 0.5) });
test('lauern, auslösen durch Nähe: alle zugleich', () => {
  const t = { art: 'angriff' }, a = mann(t), b = mann(t), ctx = { zeit: 10, rnd: () => 0.5 };
  assert.equal(haeltZurueck(a, 90, ctx), true); assert.equal(t.ueAb, 60);
  b.s.reak = 1.4; assert.equal(haeltZurueck(a, 59, ctx), false); assert.equal(haeltZurueck(b, 90, ctx), false); assert.ok(b.s.reak <= 0.3);
  ctx.zeit = 40; assert.equal(haeltZurueck(b, 90, ctx), true, 'nach 20 s Ruhe wieder lauern');
});
test('beschossen: sofort; Angreifer lauern nie', () => {
  const a = mann({}), ctx = { zeit: 5, rnd: () => 0.5 }; unterBeschuss(a); assert.equal(haeltZurueck(a, 99, ctx), false);
  assert.equal(haeltZurueck({ trupp: { art: 'angriff' }, s: neuerSoldatZustand(() => 0.5) }, 99, ctx), false);
});
test('Reichweite 100 m, Trefferchance fern halbiert, Sichtweite umgestellt', () => {
  for (const w of ['ak', 'pkm', 'gewehr', 'mg3']) assert.equal(GEGNER_WAFFEN[w].reich, 120);   // 12.12. Gregor: 120 m
  const W = GEGNER_WAFFEN.ak; assert.ok(Math.abs(trefferGrund(W, 55) - W.fern) < 1e-9); assert.ok(Math.abs(trefferGrund(W, 100) - W.fern / 2) < 1e-9); assert.ok(Math.abs(trefferGrund(W, 120) - W.fern / 2) < 1e-9);
  assert.equal(truppenUmstellen({ truppen: { sichtTag: 90 }, truppenStand: 1 }).truppen.sichtTag, 150);
  assert.equal(truppenUmstellen({ truppen: { sichtTag: 120 }, truppenStand: 1 }).truppen.sichtTag, 120);
});
