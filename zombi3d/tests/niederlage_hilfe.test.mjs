// 0.99.183 Gregor: „ich sterbe … werde wiederbelebt … kämpfe weiter und erscheine plötzlich wieder in der Kirche“ – die Niederlage (server/einsatz.mjs)
// darf nicht feststehen, solange ein Bot oder Mitspieler mit großem Medikit helfen kann; während des Wiederbelebens ruht die Uhr.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EinsatzSystem, NIEDERLAGE } from '../server/einsatz.mjs';
import { lebenSchritt } from '../server/leben.mjs';
import { HELFEN_DAUER } from '../gemeinsam/regeln.mjs';

function aufbau(medikit) {
  const ich = { name: 'Gregor', unten: true, lp: 0, untenSek: 0, hilfe: 0, x: 0, z: 0, inv: { zaehle: () => 0, entferne() {} }, queue: [] };
  const bot = { name: 'Sepp', bot: {}, unten: false, lp: 100, x: 30, z: 0, helfenT: 0, inv: { m: medikit, zaehle(id) { return id === 'medikit' ? this.m : 0; }, entferne() { this.m--; } }, queue: [] };
  for (const l of [ich, bot]) Object.assign(l, { schutzT: 0, klingT: 0, schlagT: 0, treffT: 0, aufT: 0, frage: 0, rest: 0 });
  const raum = { lauf: new Map([['ich', ich], ['bot', bot]]), einst: { spielart: 'gefecht', truppen: { siegRunden: 3, auftraege: true, siegNeu: 30 } }, aufgaben: { proRunde: 1 }, clients: [], broadcast() {}, punkte: null };
  const E = new EinsatzSystem(raum), team = { alle: 0 };
  const takt = (sek, f) => { for (let i = 0; i < Math.round(sek * 10); i++) { f?.(); lebenSchritt(raum.lauf, 0.1, team, () => null); E.schritt(0.1); } };
  return { ich, bot, E, takt };
}

test('Niederlage: steht ein Bot mit großem Medikit, wartet sie auf die Hilfe; wer wiederbelebt wird, kämpft weiter (kein neues Spiel)', () => {
  const { ich, bot, E, takt } = aufbau(1);
  assert.ok(E.an, 'Einsatzende an');
  takt(25);   // früher: hier stand die Niederlage schon fest
  assert.equal(E.phase, 'laeuft', 'nach 25 s noch keine Niederlage, der Bot kann helfen');
  // der Bot kommt an und belebt wieder (E halten, 4 s)
  Object.assign(bot, { x: 1 });
  takt(HELFEN_DAUER + 0.5, () => { bot.helfenT = 0.5; });
  assert.equal(ich.unten, false, 'wiederbelebt'); assert.equal(E.phase, 'laeuft');
  takt(NIEDERLAGE.hilfe + 5);
  assert.equal(E.phase, 'laeuft', 'weiterkämpfen: kein Abschluss, kein neues Spiel');
});

test('Niederlage: während des Wiederbelebens ruht die Uhr, auch kurz vor Ablauf', () => {
  const { ich, bot, E, takt } = aufbau(1);
  takt(NIEDERLAGE.hilfe - 1);
  Object.assign(bot, { x: 1 });
  takt(HELFEN_DAUER + 0.5, () => { bot.helfenT = 0.5; });
  assert.equal(ich.unten, false); assert.equal(E.phase, 'laeuft');
});

test('Niederlage: ohne Medikit kann niemand helfen – nach wenigen Sekunden wie bisher', () => {
  const { E, takt } = aufbau(0);
  takt(NIEDERLAGE.allein - 0.5); assert.equal(E.phase, 'laeuft');
  takt(1); assert.equal(E.phase, 'niederlage');
});
