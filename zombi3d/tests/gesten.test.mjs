// 0.99.101 Gesten (client/geste.mjs): Daten vollständig, Server zeigt Verbinden und Klettern allen, Abbruch wird gemeldet
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { aktionStarten, aktionAbbrechen } from '../server/aktionen.mjs';

const d = JSON.parse(fs.readFileSync(new URL('../client/daten/bewegung_ual.json', import.meta.url)));

test('Bewegungsdaten: vier Clips, je Bild alle Knochen und die Hüfte', () => {
  assert.deepEqual(Object.keys(d.clips).sort(), ['klettern', 'knien', 'umgeworfen', 'werfen']);
  for (const c of Object.values(d.clips)) { assert.equal(c.q.length, c.bilder * d.knochen.length * 4); assert.equal(c.h.length, c.bilder * 3); }
  assert.ok(d.clips.werfen.abwurf > 0.15 && d.clips.werfen.abwurf < 0.8, 'Abwurf kurz nach Beginn');
});

test("'geste' an alle: Klettern mit Ziel, Abbruch ohne Art; Durchsuchen bleibt still", () => {
  const alle = [], l = { x: 0, z: 0 };
  const raum = { lauf: new Map([['a', l]]), clientSenden: () => {}, broadcast: (n, m) => alle.push([n, m]) };
  assert.ok(aktionStarten(raum, 'a', 'klettern', 0.9, { nach: { x: 1.5, z: -2 } }));
  aktionAbbrechen(raum, 'a');
  assert.ok(aktionStarten(raum, 'a', 'durchsuchen', 3)); aktionAbbrechen(raum, 'a');
  assert.deepEqual(alle, [['geste', ['a', 'klettern', 0.9, 150, -200]], ['geste', ['a', null]]]);
});
