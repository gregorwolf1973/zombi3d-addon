// Ausbildung 3a: Lehrsaal (Prüfungen aus den Spielfragen) und Abzeichen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lsAngebot, lsPruefungNeu, lsAntworten, lsWeiter, lsAusgabe, abzeichen, abzPacken, abzLesen, noetig, bereichId, lsAufstellung, LEHRSAAL } from '../gemeinsam/lehrsaal.mjs';
import { leseSpielfragen, mischeAntworten } from '../server/quizfragen.mjs';
import { AusbildungDatei } from '../server/ausbildung.mjs';

const fragen = (bereich, stufe, n) => Array.from({ length: n }, (_, i) => ({ id: `${bereich}${stufe}_${i}`, thema: 'T', frage: `${bereich} ${stufe} Frage ${i}?`, richtig: 'ja', falsch: ['nein', 'vielleicht'], seite: 'krisenvorsorge:x', bereich, stufe }));

test('Spielfragen der Repo-Kopie: Bereiche bekannt, offene Prüfungen', () => {
  const { fragen: f } = leseSpielfragen(fs.readFileSync(new URL('../server/spielfragen.txt', import.meta.url), 'utf8'));
  const mit = f.filter(x => x.bereich);
  assert.ok(mit.length > 200);
  for (const x of mit) assert.ok(bereichId(x.bereich), `unbekannter Bereich ${x.bereich}`);
  const liste = lsAngebot(f);
  assert.ok(liste.filter(p => p.frei).length >= 8, 'genug offene Prüfungen');
  for (const p of liste) assert.equal(p.frei, p.anzahl >= LEHRSAAL.mindest);
});

test('Prüfung: 10 Fragen, 8 richtig bestanden; bei 8 Fragen alle, 7 nötig', () => {
  const alle = [...fragen('Vorsorge', 1, 14), ...fragen('Erste Hilfe', 2, 8), ...fragen('Brand und ABC', 2, 5)];
  assert.equal(lsPruefungNeu(alle, 'brand', 2, mischeAntworten), null, 'unter 8 Fragen gesperrt');
  const p = lsPruefungNeu(alle, 'vorsorge', 1, mischeAntworten);
  assert.equal(p.liste.length, 10);
  for (let i = 0; i < 10; i++) {
    const q = p.liste[p.nr], falsch = i < 2;
    assert.ok(lsAntworten(p, falsch ? (q.richtigIndex + 1) % 3 : q.richtigIndex));
    assert.equal(lsAntworten(p, 0), false, 'nur eine Antwort je Frage');
    assert.equal(lsAusgabe(p).letzte.ok, !falsch);
    lsWeiter(p);
  }
  assert.deepEqual({ r: p.ende.richtig, b: p.ende.bestanden, n: p.ende.noetig }, { r: 8, b: true, n: 8 });
  const q = lsPruefungNeu(alle, 'eh', 2, mischeAntworten);
  assert.equal(q.liste.length, 8); assert.equal(noetig(8), 7);
  for (let i = 0; i < 8; i++) { lsAntworten(q, i < 2 ? (q.liste[q.nr].richtigIndex + 1) % 3 : q.liste[q.nr].richtigIndex); lsWeiter(q); }
  assert.equal(q.ende.bestanden, false, '6 von 8 reicht nicht');
});

test('Abzeichen: Stufen und Packen', () => {
  assert.deepEqual(abzeichen(1, 0, 0, 11), { eh: 0, schiessen: 0, ls: 0, abc: 0, pza: 0 });   // Bürger ohne Abzeichen
  assert.deepEqual(abzeichen(4, 4, 11, 11), { eh: 3, schiessen: 4, ls: 3, abc: 0, pza: 0 });
  assert.deepEqual(abzeichen(2, 1, 3, 11), { eh: 1, schiessen: 1, ls: 1, abc: 0, pza: 0 });
  assert.equal(abzeichen(0, 0, 6, 11).ls, 2);
  for (const a of [{ eh: 3, schiessen: 4, ls: 3, abc: 0, pza: 0 }, { eh: 1, schiessen: 0, ls: 2, abc: 2, pza: 1 }, { eh: 0, schiessen: 2, ls: 0, abc: 3, pza: 3 }]) assert.deepEqual(abzLesen(abzPacken(a)), a);
  assert.ok(abzPacken({ eh: 3, schiessen: 4, ls: 3 }) < 256, 'passt in uint8');
});

test('Ausbildungsdatei: Lehrsaal-Ergebnisse speichern und wieder lesen', () => {
  const datei = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-')), 'ausbildung.json');
  const a = new AusbildungDatei(datei);
  assert.ok(a.eintragen('Tobi', 'ls', 'vorsorge1', { zeit: 80, fehler: 1 }));
  assert.equal(a.eintragen('Tobi', 'ls', '../x', { zeit: 80, fehler: 1 }), false);
  assert.equal(a.eintragen('Tobi', 'eh', 'vorsorge1', { zeit: 80, fehler: 1 }), false, 'EH nur Stufe 1–4');
  const b = new AusbildungDatei(datei);
  assert.deepEqual(b.lehrsaal('tobi'), ['vorsorge1']);
});

test('Aufstellung: Tafel und Bänke auf freiem Platz', () => {
  const ls = lsAufstellung({ x: 0, z: 0 }, 0, 1, () => true);
  assert.equal(ls.baenke.length, 4);
  const voll = lsAufstellung({ x: 0, z: 0 }, 0, 1, () => false); assert.equal(voll, null);
});
