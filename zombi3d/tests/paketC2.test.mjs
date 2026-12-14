// 13.12. Paket C2/C3: Spielstraßen (Pflaster, Kübel, Kreidebilder) und neue Schilder (357, 260 + Anlieger frei, 136, 314)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kreideOrte, KREIDE } from '../gemeinsam/kreide.mjs';
import { moebelRechnen } from '../gemeinsam/strassenmoebel.mjs';
import { ausstattungRechnen } from '../gemeinsam/strassenausstattung.mjs';
import { wegeKarte, abstandBei, K_PFLASTER, K_ASPHALT } from '../gemeinsam/bodenkarte.mjs';
const lies = n => JSON.parse(fs.readFileSync(new URL('../client/welt/' + n, import.meta.url)));
const sj = lies('strassen.json'), a = lies('ausstattung.json');
const spiel = sj.strassen.filter(s => s.t === 'living_street');

test('Spielstraßen: Kreidebilder auf der Fahrbahn, Kübel am Rand', () => {
  const k = kreideOrte(sj); assert.ok(k.length >= 12, 'Kreidebilder: ' + k.length);
  assert.ok(k.every(o => o.m >= 0 && o.m < KREIDE.motive)); assert.ok(new Set(k.map(o => o.m)).size >= 5, 'verschiedene Motive');
  const m = moebelRechnen({ strassen: sj, ausstattung: a }).filter(o => o.art === 'pflanzkuebel');
  const inSpiel = m.filter(o => spiel.some(s => { for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], dx = s.p[i + 2] - ax, dz = s.p[i + 3] - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / l2)); if (Math.hypot(o.x - ax - dx * u, o.z - az - dz * u) < s.b / 2) return true; } return false; }));
  assert.ok(inSpiel.length >= 15, 'Kübel in Spielstraßen: ' + inSpiel.length);
  for (const o of k) for (const q of inSpiel) assert.ok(Math.hypot(o.x - q.x, o.z - q.z) > 2, 'Kreide nicht unter einem Kübel');
});

test('Spielstraße als Pflaster (kein Asphalt)', () => {
  const s = { t: 'living_street', b: 4, p: [0, -20, 0, 20] }, k = wegeKarte({ strassen: [s] }, 50);
  assert.ok(abstandBei(k, 50, 0, 0, K_PFLASTER) < 0); assert.ok(abstandBei(k, 50, 0, 0, K_ASPHALT) > 0);
});

test('Schilder: Sackgasse, Anlieger frei, Kinder, Parkplatz', () => {
  const r = ausstattungRechnen({ strassen: sj, ausstattung: a }), n = t => r.schilder.filter(q => q.typ.includes(t)).length;
  assert.ok(n('357') >= 1 && n('136') >= 4 && n('314') >= 5, JSON.stringify({ s: n('357'), k: n('136'), p: n('314') }));
  assert.ok(r.schilder.filter(q => q.typ.includes('1020-30')).every(q => q.typ[0] === '260'), 'Zusatz nur unter 260');
});

test('Paket C3: schräge Autos (gleich auf Server und Client), Koffer, Slalom-Sperren', async () => {
  const { mitSchraegenAutos, koffer } = await import('../gemeinsam/strassenchaos.mjs');
  const { parkbuchtenRechnen, mitParkAutos } = await import('../gemeinsam/parkbuchten.mjs');
  const ringe = lies('haeuser_grund.json'), pb = parkbuchtenRechnen({ strassen: sj, ringe, halb: lies('meta.json') });
  const { mitVerlassenenBussen } = await import('../gemeinsam/verlassenebusse.mjs'), { mitAnhaengern } = await import('../gemeinsam/anhaenger.mjs');
  const neu = () => mitSchraegenAutos(mitAnhaengern(mitVerlassenenBussen(mitParkAutos(lies('behaelter.json').autos, pb, sj))), sj, ringe);
  const A = neu(), B = neu(), s = A.filter(a => a.schraeg);
  
  assert.deepEqual(A.map(a => [a.x, a.z, a.w]), B.map(a => [a.x, a.z, a.w]), 'zweimal gleich');
  assert.ok(s.length >= 20 && !s.some(a => a.bucht), 'schräge Autos: ' + s.length); assert.ok(koffer(A).length >= 8);
  const m = moebelRechnen({ strassen: sj, ausstattung: a }).filter(o => o.art === 'pflanzkuebel');
  assert.ok(m.length >= 60, 'Kübel mit Sperren: ' + m.length);
});
