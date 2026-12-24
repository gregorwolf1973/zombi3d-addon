// P7.2: Abwechslung – viele Möbelarten und Varianten, alle Modelle vorhanden (ein Netz mit Eckfarben), Kleinkram ohne Kollision, Behälter unverändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOEBEL, MODELLE } from '../gemeinsam/moebelkatalog.mjs';
import { moebelStueck } from '../gemeinsam/innenstuecke.mjs';
import { WELT_ORDNER } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const daten = ladeInnenDaten(WELT_ORDNER);
const alle = daten.haeuser.flatMap(p => [...p.moebel, ...(p.og?.moebel ?? [])].map(m => ({ ...m, haus: p.id })));
const glb = n => { const d = fs.readFileSync(path.join(WELT_ORDNER, '..', 'modelle', 'innen', n + '.glb')); return JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString()); };

test('Jedes Modell des Katalogs liegt bei und braucht nur einen Zeichenaufruf', () => {
  assert.ok(MODELLE.length >= 70, MODELLE.length + ' Modelle');
  let kb = 0;
  for (const n of MODELLE) {
    const j = glb(n); kb += fs.statSync(path.join(WELT_ORDNER, '..', 'modelle', 'innen', n + '.glb')).size / 1024;
    assert.ok(j.meshes.reduce((s, m) => s + m.primitives.length, 0) <= (['feldbett', 'schlafsack'].includes(n) ? 3 : 1), n);   // Lager-Modelle mit Textur: wie bisher
  }
  assert.ok(kb < 2000, kb.toFixed(0) + ' KB');
});

test('Viele Arten und Varianten in den Häusern; je Haus und Art ein Stil; Kleinkram versperrt nichts', () => {
  const arten = new Set(alle.map(m => m.art)), modelle = new Set(alle.map(m => m.v ?? MOEBEL[m.art].modell));
  assert.ok(arten.size >= 45, [...arten].join());
  assert.ok(modelle.size >= 60, modelle.size + ' Modelle verbaut');
  const stil = new Map(), hallen = new Set(daten.haeuser.filter(p => p.halle === 'gewerbe').map(p => p.id));
  assert.ok(hallen.size < 30, 'nur die wenigen Gewerbehallen: ' + hallen.size);
  for (const m of alle) {
    if (m.v) assert.ok(MOEBEL[m.art].varianten.includes(m.v), m.art + ' ' + m.v);
    const k = m.haus + m.art, v = m.v ?? '';   // 8.12. (gemeinsam/grosshalle.mjs): die Instandsetzungshallen mischen ihre Stahlregale absichtlich
    if (!(m.art === 'stahlregal' && hallen.has(m.haus))) { if (stil.has(k)) assert.equal(v, stil.get(k), k); else stil.set(k, v); }
    if (MOEBEL[m.art].deko) assert.equal(moebelStueck(m), null, m.art);
  }
  for (const art of ['schreibtisch', 'stehlampe', 'tischlampe', 'teddy', 'werkbank', 'dusche', 'bretter']) assert.ok(alle.filter(m => m.art === art).length >= 5, art);
});
