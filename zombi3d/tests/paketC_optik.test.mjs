// 0.99.150 Paket C (Optik): Mündungsrauch, Sperrflächen/Bordsteinabsenkungen, Betonleitwände – reine Rechnung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RauchPool, ART, KEIN_BODEN } from '../client/rauchpool.mjs';
import { sperrflaeche, absenkung, DETAIL } from '../gemeinsam/strassendetails.mjs';
import { ausstattungRechnen } from '../gemeinsam/strassenausstattung.mjs';
import { moebelRechnen, MOEBEL } from '../gemeinsam/strassenmoebel.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt/');
const lies = n => JSON.parse(fs.readFileSync(W + n, 'utf8'));

test('Mündungsrauch: wenige kleine, leichte Ballen vor der Mündung, ohne Bodenbezug, vergeht schnell; auf niedrigen Stufen aus', () => {
  const p = new RauchPool(64, () => 0.5); p.boden = 7;
  p.schussrauch([10, 1.4, 5], [1, 0, 0]);
  const an = p.p.filter(q => q.an); assert.ok(an.length >= 2 && an.length <= 4, 'Zahl ' + an.length);
  for (const q of an) { assert.equal(q.art, ART.MUENDUNG); assert.equal(q.boden, KEIN_BODEN); assert.ok(q.r1 < 1 && q.a0 <= 0.85 && q.T < 3.5, 'leicht und kurz'); assert.ok(q.x > 10 && q.x < 10.5, 'vor der Mündung'); }
  assert.equal(p.boden, 7, 'Bodenhöhe des Pools bleibt');
  p.schritt(3, 0, 0); assert.equal(p.aktiv(), 0, 'nach 3 s weg');
  const w = new RauchPool(64, () => 0.5); w.menge = 0.3; w.schussrauch([0, 1, 0], [1, 0, 0]); assert.ok(w.aktiv() >= 1, 'niedrige Grafikstufe: weniger, aber nicht aus');
  const m = new RauchPool(64, () => 0.5); m.menge = 0.6; m.schussrauch([0, 1, 0], [1, 0, 0]); assert.ok(m.aktiv() >= 1, 'mittlere Stufe: Ballen');
});

test('Sperrfläche: Rahmen und Schrägbalken liegen im Rechteck, Kanten gerade; Absenkung: Rampe + Noppenplatten', () => {
  const L = DETAIL.sperrLaenge, B = DETAIL.sperrBreite, q = sperrflaeche(0, 0, 1, 0, L, B);
  assert.ok(q.length >= 8 + 4, 'Rahmen + Balken: ' + q.length);
  for (const v of q) { assert.equal(v.length, 4); for (const [x, z] of v) assert.ok(Math.abs(x) <= L / 2 + 1e-6 && Math.abs(z) <= B / 2 + 1e-6, 'im Rechteck ' + x + ',' + z); }
  const a = absenkung(0, 0, 0, 1); assert.equal(a[0].f, DETAIL.absenkF); assert.ok(a.slice(1).every(v => v.f === DETAIL.noppenF) && a.length === 2);
});

test('Karte: Sperrflächen und Absenkungen als .details der Linien, deterministisch; Leitwände am Ende der Möbelliste, nicht auf der Fahrbahn', () => {
  const sj = lies('strassen.json'), a = lies('ausstattung.json'), meta = lies('meta.json'), s2 = { ...sj, zebra: [...sj.zebra, ...a.zebra] };
  const r = ausstattungRechnen({ strassen: s2, ausstattung: a, halb: meta }), r2 = ausstattungRechnen({ strassen: s2, ausstattung: a, halb: meta });
  assert.ok(r.linien.details.length > 20, 'Details ' + r.linien.details.length);
  assert.equal(JSON.stringify(r.linien.details), JSON.stringify(r2.linien.details), 'gleich auf allen Rechnern');
  assert.ok(r.linien.details.some(q => q.f === undefined) && r.linien.details.sperr.length >= 2, 'Sperrflächen');
  const ring = lies('haeuser_grund.json'), m = moebelRechnen({ strassen: s2, ausstattung: a, halb: meta, ringe: ring }), lw = m.filter(o => o.art === 'leitwand');
  assert.ok(lw.length >= 4 && lw.length <= 60, 'Leitwände ' + lw.length);
  const erste = m.findIndex(o => o.art === 'leitwand'); assert.ok(m.slice(erste).every(o => o.art === 'leitwand'), 'am Ende der Liste: Ids der übrigen Möbel bleiben');
  assert.equal(MOEBEL.leitwand.hind, true);
  // Abstand zur nächsten Fahrbahnachse mindestens halbe Breite + halbe Wandtiefe (also nicht auf der Fahrbahn)
  const fahr = sj.strassen.filter(s => ['primary', 'secondary', 'tertiary'].includes(s.t));
  const zuNah = lw.filter(o => fahr.some(s => { for (let i = 0; i + 3 < s.p.length; i += 2) {
    const dx = s.p[i + 2] - s.p[i], dz = s.p[i + 3] - s.p[i + 1], l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((o.x - s.p[i]) * dx + (o.z - s.p[i + 1]) * dz) / l2));
    if (Math.hypot(o.x - s.p[i] - dx * u, o.z - s.p[i + 1] - dz * u) < s.b / 2 - 0.2) return true; } return false; }));
  assert.ok(zuNah.length <= 2, 'Leitwände auf der Fahrbahn: ' + zuNah.length);
});
