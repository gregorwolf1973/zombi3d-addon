import test from 'node:test';
import assert from 'node:assert/strict';
import { planen } from '../server/botplan.mjs';

test('0.99.128 Bot-Modus: die anderen Bots gehen zum offenen Auftrag statt ins Safehouse', () => {
  const held = { botModus: true, afkBot: { modus: true }, x: 0, z: 0 };
  const bot = { bot: { nr: 1, plan: { auftrag: { art: 'posten', verteidigen: true, x: 0, z: 0 } } }, x: 1, z: 1, inv: { plaetze: [] }, w: { plaetze: [] } };
  const offen = [{ id: 7, ort: { x: 200, z: 100 } }];
  const raum = {
    lauf: new Map([['h', held], ['b', bot]]), aufgaben: { offene: () => offen }, behaelter: { liste: new Map() },
    welt: { kollision: { blockiert: () => false } }, einst: {},
    bots: { zeit: 1, vergeben: new Map(), botListe: () => [['b', bot, bot.bot]], menschen: () => [], sagen() {} },
  };
  planen(raum);
  const a = bot.bot.plan.auftrag;
  assert.equal(a.mission, 7); assert.ok(Math.hypot(a.x - 200, a.z - 100) <= 5.01);
  offen.length = 0; planen(raum);
  assert.deepEqual([bot.bot.plan.auftrag.mission, bot.bot.plan.auftrag.x], ['halt', 1], 'ohne Auftrag bleiben sie, wo sie sind');
});
