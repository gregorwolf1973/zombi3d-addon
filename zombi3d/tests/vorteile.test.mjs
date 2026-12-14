// 14.12. Gregor: Vorteile aus der Ausbildung (gemeinsam/vorteile.mjs) – Bronze Grundwert, Silber und Gold je +10 % des Istwerts; Stufen aus ausbildung.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vtWert, vt, vtZeile } from '../gemeinsam/vorteile.mjs';
import { AusbildungDatei } from '../server/ausbildung.mjs';
import { abzeichenSetzen } from '../server/lehrsaal.mjs';
import { nachladenStarten } from '../server/waffen.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';

const nah = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
test('Werte: Bronze Grundwert, Silber +10 %, Gold +10 % des Istwerts; Zeiten je 10 % kürzer; ohne Ausbildung nichts', () => {
  nah(vtWert('eh', 'heilen', 1), 0.25); nah(vtWert('eh', 'heilen', 2), 0.275); nah(vtWert('eh', 'heilen', 3), 0.3025);
  nah(vtWert('abc', 'maske', 1), 2.5); nah(vtWert('abc', 'maske', 2), 2.25); nah(vtWert('abc', 'maske', 3), 2.025);
  nah(vtWert('schiessen', 'nachladen', 4), 0.1331);   // Meisterschütze
  assert.equal(vtWert('eh', 'heilen', 0), 0); assert.equal(vtWert('abc', 'maske', 0), null); assert.equal(vt(undefined, 'sp', 'wurf'), 0);
  assert.match(vtZeile('eh'), /Heilen \+25 % \(Silber 27,5 %, Gold 30,3 %\)/); assert.match(vtZeile('abc', true), /Mask on in 2.5 s \(silver 2.25 s, gold 2.03 s\)/);
});

test('Stufen aus der Ausbildung: Stationen mit Unterstrich werden gespeichert, Grabenkampf zählt, l.vt und Nachricht an den Client', () => {
  const d = new AusbildungDatei(null);
  assert.equal(d.lektionEintragen('Anna', 'hk_haus'), true, 'früher abgelehnt (Unterstrich)');
  d.lektionEintragen('Anna', 'hk_granate'); d.lektionEintragen('Anna', 'sprengplatz'); d.lektionEintragen('Anna', 'hg25'); d.lektionEintragen('Anna', 'drohne_beob');
  assert.equal(d.eintragen('Anna', 'gk', 2, { zeit: 30, fehler: 0 }) || d.eintragen('Anna', 'gk', 1, { zeit: 30, fehler: 0 }), true, 'Grabenkampf wird gespeichert');
  d.eintragen('Anna', 'gk', 1, { zeit: 30, fehler: 0 });
  const l = { name: 'Anna' }, gesendet = [];
  const raum = { constructor: { ausbildung: d }, state: { spieler: new Map([['s1', { name: 'Anna' }]]) }, lauf: new Map([['s1', l]]), clientSenden: (id, a, m) => gesendet.push([id, a, m]) };
  abzeichenSetzen(raum, 's1');
  assert.deepEqual({ sp: l.vt.sp, hk: l.vt.hk, dr: l.vt.dr, gk: l.vt.gk, eh: l.vt.eh }, { sp: 2, hk: 2, dr: 1, gk: 2, eh: 0 });
  assert.deepEqual(gesendet.at(-1), ['s1', 'vorteile', l.vt]);
});

test('Nachladen: Schießen-Abzeichen kürzt Gewehre, Panzerabwehr kürzt Raketen', () => {
  const lauf = (art, vtS) => ({ vt: vtS, w: { aktiv: 1, nachladenT: 0, plaetze: [{ art, mag: 0 }], munition: { [WAFFEN[art].munition]: 10 } } });
  nah(nachladenStarten(lauf('ak', { schiessen: 3 })), WAFFEN.ak.nachlade * (1 - 0.121));
  nah(nachladenStarten(lauf('ak', null)), WAFFEN.ak.nachlade);
  nah(nachladenStarten(lauf('panzerfaust', { pza: 1, schiessen: 3 })), WAFFEN.panzerfaust.nachlade * 0.8);
});
