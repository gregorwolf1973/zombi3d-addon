// P7.1: Zustand je Haus – Verteilung, fester Zufall, umgekippte/kaputte Möbel (Kollision), Spuren und Fensterbretter, verbarrikadierte Haustüren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { hausZustand, ZUSTAENDE, KIPP_FREI, KIPP_FEST } from '../gemeinsam/innenzustand.mjs';
import { spuren, fensterBretter, raumFarben, hausStil, SPUR, SPUREN_MAX } from '../gemeinsam/innendeko.mjs';
import { moebelStueck } from '../gemeinsam/innenstuecke.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const daten = ladeInnenDaten(WELT_ORDNER);
const alle = p => [...p.moebel, ...(p.og?.moebel ?? [])];

test('Jedes Haus hat einen festen Zustand; alle vier kommen vor, das Safehouse bleibt gepflegt', () => {
  const zahl = {};
  for (const p of daten.haeuser) { zahl[p.zustand] = (zahl[p.zustand] ?? 0) + 1; assert.equal(p.zustand, p.lager ? 'lager' : hausZustand(p.id, p.halle ?? false), p.id); if (p.og) assert.ok(p.og.waende.length); }
  for (const z of ZUSTAENDE) assert.ok(zahl[z] >= 8, `${z}: ${zahl[z]}`);
  assert.equal(zahl.lager, 1);
});

test('Umgekippte und kaputte Möbel passen zum Zustand; Behälter kippen nie, kleine liegende Teile versperren nichts', () => {
  const je = {};
  for (const p of daten.haeuser) for (const m of alle(p)) {
    const e = (je[p.zustand] ??= { n: 0, u: 0, k: 0 }); e.n++; if (m.u) e.u++; if (m.k) e.k++;
    if (m.u) { assert.ok(KIPP_FREI.has(m.art) || KIPP_FEST.has(m.art), m.art); assert.ok(!MOEBEL[m.art].behaelter); assert.equal(moebelStueck(m) === null, KIPP_FREI.has(m.art), m.art); }
  }
  assert.equal(je.lager.u + je.lager.k, 0);
  assert.ok(je.gepluendert.u / je.gepluendert.n > 3 * je.bewohnt.u / je.bewohnt.n, 'geplündert: mehr Umgekipptes');
  assert.ok(je.ausgebrannt.k / je.ausgebrannt.n > 0.3 && je.bewohnt.k === 0);
});

test('Spuren: fester Zufall, liegen im Haus, passen zum Zustand; Bretter nur in verbarrikadierten Häusern, deren Haustür zu ist', () => {
  let brand = 0, brett = 0, gesamt = 0; const aussen = [];
  for (const p of daten.haeuser) {
    const s = spuren(p); assert.deepEqual(s, spuren(p), p.id); assert.ok(s.length <= SPUREN_MAX);
    for (const q of s) { gesamt++; if (!imPolygon(p.ring, q.x, q.z)) aussen.push(p.id); }   // (1,5-km-Karte: wenige verwinkelte Grundrisse)
    const loecher = s.filter(q => q.t === SPUR.brandloch).length;
    if (p.zustand === 'ausgebrannt') brand += loecher; else assert.equal(loecher, 0, p.id);
    const b = fensterBretter(p); if (p.zustand === 'verbarrikadiert') { brett += b.length; assert.equal(welt.innen.tueren.get('t' + p.nr)?.offen ?? false, false, p.id); } else assert.equal(b.length, 0);
    assert.equal(raumFarben(p).length, p.raeume.length); assert.deepEqual(hausStil(p.id), hausStil(p.id));
  }
  assert.ok(aussen.length <= gesamt * 0.003, `Spuren außerhalb des Hauses: ${aussen.length} von ${gesamt} (${[...new Set(aussen)].join(' ')})`);
  assert.ok(brand > 50 && brett > 50, `${brand} Brandlöcher, ${brett} Bretter`);
});
