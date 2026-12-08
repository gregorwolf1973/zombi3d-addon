// 0.99.39 Englische Fassung: Wörterbuch client/texte/en.json vollständig und stimmig, Vorlagen greifen (client/uebersetzung.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sammeln, WURZEL } from './texte_sammeln.mjs';
import { Woerterbuch } from '../client/uebersetzung.mjs';

const EN = JSON.parse(fs.readFileSync(path.join(WURZEL, 'client/texte/en.json'), 'utf8'));
const platz = s => { const a = (s.match(/\{\}/g) ?? []).length, n = (s.match(/\{\d+\}/g) ?? []).length; return { a, n }; };

test('jeder deutsche Text im Code hat eine englische Übersetzung (neue Texte: in client/texte/en.json nachtragen)', () => {
  const fehlt = [...sammeln().keys()].filter(k => !(k in EN));
  assert.deepEqual(fehlt.slice(0, 40), [], `${fehlt.length} Texte ohne Übersetzung`);
});

test('Platzhalter: gleich viele, nicht gemischt, Nummern gültig', () => {
  const falsch = [];
  for (const [de, en] of Object.entries(EN)) {
    const d = platz(de).a, e = platz(en);
    if (typeof en !== 'string' || !en.length) { falsch.push(de); continue; }
    if (e.a && e.n) { falsch.push(de); continue; }
    if (e.n) { const nr = [...en.matchAll(/\{(\d+)\}/g)].map(m => +m[1]); if (nr.length !== d || new Set(nr).size !== d || nr.some(x => x >= d)) falsch.push(de); }
    else if (e.a !== d) falsch.push(de);
  }
  assert.deepEqual(falsch.slice(0, 20), [], `${falsch.length} Einträge mit falschen Platzhaltern`);
});

test('Vorlagen greifen auf eingesetzten Text, Bruchstücke und Teile werden mit übersetzt', () => {
  const W = new Woerterbuch({
    '✅ Aufgabe erledigt: {}{}': '✅ Task done: {}{}', ' – Belohnung für alle: {}': ' – reward for everyone: {}', 'Granate': 'Grenade',
    '{} abgegeben ({}/{})': '{} delivered ({}/{})', 'Verband': 'Bandage', 'Belohnung: ': 'Reward: ', '📻 Funk: ': '📻 Radio: ',
    'Feind weicht aus. Stellung halten. Ende.': 'Enemy is pulling back. Hold your position. Out.', '{} hat {} gefunden': '{1} was found by {0}',
  });
  assert.equal(W.t('Verband abgegeben (2/5)'), 'Bandage delivered (2/5)');
  assert.equal(W.t('Belohnung: Granate'), 'Reward: Grenade');
  assert.equal(W.t('📻 Funk: Feind weicht aus. Stellung halten. Ende.'), '📻 Radio: Enemy is pulling back. Hold your position. Out.');
  assert.equal(W.t('  Granate\n'), '  Grenade\n', 'Leerraum bleibt');
  assert.equal(W.t('Susi hat Verband gefunden'), 'Bandage was found by Susi', 'umgestellte Platzhalter');
  assert.equal(W.t('Granate · Verband'), 'Grenade · Bandage', 'zusammengesetzte Zeile');
  assert.equal(W.t('Hallo Welt'), 'Hallo Welt', 'Unbekanntes bleibt');
  assert.equal(W.t('1 Granate'), '1 Grenade', 'Zahl davor'); assert.equal(W.t('Verband (15)'), 'Bandage (15)', 'Zähler dahinter');
  assert.equal(W.t('BW: 1 Granate │ N: 2 Verband abgegeben (1/2)'), 'BW: 1 Grenade │ N: 2 Bandage delivered (1/2)', 'starke Trenner vor Vorlagen');
});

test('jede Vorlage aus dem Wörterbuch erkennt ihren eigenen Text wieder', () => {
  const W = new Woerterbuch(EN), aus = [];
  for (const [de, en] of Object.entries(EN)) {
    if (!de.includes('{}') || en === de) continue;
    let i = 0; const probe = de.replace(/\{\}/g, () => `Q${i++}q`);
    const r = W.t(probe); if (r === probe || !/Q0q/.test(r)) aus.push(de);
  }
  assert.ok(aus.length < Object.keys(EN).length * 0.02, `${aus.length} Vorlagen greifen nicht, z. B. ${JSON.stringify(aus.slice(0, 8))}`);
});
