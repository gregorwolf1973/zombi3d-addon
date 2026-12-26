// 14.12. Gregor: Vorteile aus der Ausbildung (gemeinsam/vorteile.mjs) – Bronze Grundwert, Silber und Gold je +10 % des Istwerts; Stufen aus ausbildung.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vtWert, vt, vtZeile, grabenSchutz, feuerSchutz } from '../gemeinsam/vorteile.mjs';
import { AusbildungDatei } from '../server/ausbildung.mjs';
import { abzeichenSetzen, GAST_ABZEICHEN } from '../server/lehrsaal.mjs';
import { GranatSystem } from '../server/granaten.mjs';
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

test('26.12. Grabenkampf: Splitterschutz im Liegen, im Übungsgraben und in den Gräben der Karte; auch bei Handgranaten', () => {
  const gel = { erdwerke: { drin: (x, z) => x < 0 } }, gk = { gk: 1 };
  nah(grabenSchutz({ vt: gk, x: -1, z: 0 }, gel), 0.8); nah(grabenSchutz({ vt: gk, x: 1, z: 0 }, gel), 1); nah(grabenSchutz({ vt: gk, x: 1, z: 0, hingelegt: true }, gel), 0.8);
  nah(grabenSchutz({ vt: gk, x: -1, z: 0, ebene: 1 }, gel), 1); nah(grabenSchutz({ vt: null, x: -1, z: 0, hingelegt: true }, gel), 1); nah(grabenSchutz({ vt: { gk: 3 }, x: 1, z: 0 }, { graben: { drin: () => true } }), 1 - 0.242);
  const treffer = {}, raum = { lauf: new Map([['mit', { x: 1, z: 0, ebene: 1, hingelegt: true, vt: { gk: 1, abc: 1 } }], ['ohne', { x: 1, z: 0, ebene: 1, hingelegt: true }]]), zombies: { liste: new Map() },
    welt: { gelaende: { erdwerke: null }, kollision: { sichtfrei: () => true } }, spielerGetroffen: (id, n) => { treffer[id] = n; }, broadcast() {} };
  const wirf = folge => GranatSystem.prototype.flaeche.call({ raum }, { x: 0, z: 0, y: 0, ebene: 1, von: null }, 5, () => 0, () => 40, folge);
  wirf({ rueck: 1.5, taumel: 0 }); nah(treffer.ohne, 40); nah(treffer.mit, 32);
  wirf({ rueck: 0, taumel: 0 }); nah(treffer.ohne, 40); nah(treffer.mit, 30);   // Feuer: das ABC-Abzeichen, nicht der Graben
});

test('26.12. ABC: weniger Schaden durch Feuer und im zerstörten Fahrzeug, Text auf der Tafel', () => {
  nah(feuerSchutz({ vt: { abc: 1 } }), 0.75); nah(feuerSchutz({ vt: { abc: 3 } }), 1 - 0.3025); nah(feuerSchutz({}), 1); nah(feuerSchutz(undefined), 1);
  assert.match(vtZeile('abc'), /Schaden durch Feuer und im zerstörten Fahrzeug −25 % \(Silber 27,5 %, Gold 30,3 %\)/);
});

test('26.12. Gäste: beim ersten neuen Abzeichen einmal der Hinweis auf das Konto; nicht beim Betreten, nicht mit Konto, nicht in der PC-Fassung', () => {
  const lauf = darf => {
    const d = new AusbildungDatei(null, darf), l = {}, texte = [], raum = { constructor: { ausbildung: d }, state: { spieler: new Map([['s', { name: 'Gustl' }]]) }, lauf: new Map([['s', l]]), clientSenden: (id, a, m) => { if (a === 'meldung') texte.push(m); } };
    abzeichenSetzen(raum, 's'); assert.equal(texte.length, 0, 'beim Betreten still');
    d.eintragen('Gustl', 'gk', 1, { zeit: 30, fehler: 0 }); abzeichenSetzen(raum, 's'); d.eintragen('Gustl', 'gk', 2, { zeit: 30, fehler: 0 }); abzeichenSetzen(raum, 's'); return texte;
  };
  assert.deepEqual(lauf(() => false), [GAST_ABZEICHEN]); assert.deepEqual(lauf(() => true), []); assert.deepEqual(lauf(null), []);
});
