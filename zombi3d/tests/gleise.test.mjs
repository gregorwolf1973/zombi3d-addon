// 13.12. Industriegleis (ausstattung.json „gleise“, tools/gleise_bauen.py): Bahnübergänge aus den Schnittpunkten, Andreaskreuz/151 nach Regeln
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ausstattungRechnen, bahnuebergaenge, BUE } from '../gemeinsam/strassenausstattung.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt/');
const lies = n => JSON.parse(fs.readFileSync(W + n, 'utf8'));
const sj = lies('strassen.json'), a = lies('ausstattung.json'), meta = lies('meta.json');

test('Gleise: Linien im Weltausschnitt, Bahnübergänge wie die OSM-Punkte, ein Kreuz je Richtung', () => {
  assert.ok(a.gleise?.length >= 3, 'Gleislinien in ausstattung.json');
  const r = ausstattungRechnen({ strassen: { ...sj, zebra: [...sj.zebra, ...a.zebra] }, ausstattung: a, halb: meta });
  assert.ok(r.bue.length >= 8, 'Bahnübergänge: ' + r.bue.length);
  for (const [x, z] of [[-400, -103], [-373, -103], [-671, -237], [-152, -175]]) assert.ok(r.bue.some(b => Math.hypot(b.x - x, b.z - z) < 3), `Übergang bei ${x}/${z}`);   // OSM level_crossing
  const kreuze = r.schilder.filter(s => s.typ[0] === '201'), warn = r.schilder.filter(s => s.typ[0] === '151');
  assert.ok(kreuze.length >= 12 && warn.length >= 1, JSON.stringify({ kreuze: kreuze.length, warn: warn.length }));
  for (const k of kreuze) { const b = r.bue.reduce((m, q) => Math.hypot(q.x - k.x, q.z - k.z) < Math.hypot(m.x - k.x, m.z - k.z) ? q : m); const d = Math.hypot(b.x - k.x, b.z - k.z); assert.ok(d > BUE.gleisB / 2 + 0.5 && d < BUE.kreuzVor + b.b, 'Kreuz ' + d.toFixed(1) + ' m vor dem Gleis'); }
  assert.deepEqual(ausstattungRechnen({ strassen: { ...sj, zebra: [...sj.zebra, ...a.zebra] }, ausstattung: a, halb: meta }).bue, r.bue, 'auf allen Rechnern gleich');
});

test('Gleise: Schnitt einer Straße mit einem Gleis, Fußweg ohne Schilder', () => {
  const strasse = { t: 'residential', b: 6, gl: 2, gr: 2, p: [0, -50, 0, 50] }, weg = { t: 'footway', b: 2, gl: 0, gr: 0, p: [20, -50, 20, 50] };
  const bue = bahnuebergaenge([strasse, weg], [[-100, 0, 100, 0]]);
  assert.equal(bue.length, 2); assert.ok(Math.hypot(bue[0].x, bue[0].z) < 0.01); assert.equal(bue[1].fuss, true);
  const r = ausstattungRechnen({ strassen: { strassen: [strasse, weg], zebra: [] }, ausstattung: { gleise: [[-100, 0, 100, 0]] } });
  assert.equal(r.schilder.filter(s => s.typ[0] === '201').length, 2, 'je Richtung ein Andreaskreuz');
  assert.equal(r.schilder.filter(s => s.typ[0] === '151').length, 2, 'je Richtung „Unbeschrankter Bahnübergang“');
  for (const s of r.schilder) assert.ok(Math.abs(s.x) > 3 && Math.abs(s.x) < 6, 'rechts neben der Fahrbahn: ' + s.x);
});
