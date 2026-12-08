// 0.99.0 Gregor „Bots sterben nicht so schnell, die N-Soldaten schon“: Treffer von Feindsoldaten wirken auf Spieler-Bots BOT_TREFFER-fach (Menschen unverändert),
// der Bot merkt sich den Beschuss (b.beschossen → Niederhalten in server/botkampf.mjs / botgefecht.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feuern, BOT_TREFFER } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { BOT_KRIEG_FEHLER, BOT_NIEDER } from '../server/botkampf.mjs';

function lauf(ziel) {
  const treffer = [], ctx = { einst: { truppen: { genau: 100, schaden: 100 } }, rnd: () => 0, zeit: 42, schuesse: [], schaden: (id, m) => treffer.push(m),
    kollision: { sichtfrei: () => true, barrikadeZwischen: () => false, autoZwischen: () => false, autos: () => [] }, fahr: null, nebel: null };
  const z = { id: '7', x: 0, z: 0, ebene: 0, ziel: 'p', s: { reak: 0, pause: 0, rest: 1, schussT: 0, druck: 0 } };
  feuern(z, ziel, 20, GEGNER_WAFFEN.ak, ctx, 0.1);
  return treffer;
}

test('Feindtreffer: Bot nimmt BOT_TREFFER-fachen Schaden und gilt als beschossen, Mensch unverändert', () => {
  const mensch = lauf({ x: 0, z: 20, ebene: 0 }), b = {}, bot = lauf({ x: 0, z: 20, ebene: 0, bot: b });
  assert.equal(mensch.length, 1); assert.equal(mensch[0], GEGNER_WAFFEN.ak.schaden);
  assert.equal(bot.length, 1); assert.equal(bot[0], GEGNER_WAFFEN.ak.schaden * BOT_TREFFER);
  assert.equal(b.beschossen, 42);
  assert.ok(BOT_TREFFER >= 2 && BOT_KRIEG_FEHLER >= 1.5 && BOT_NIEDER > 0);
});
