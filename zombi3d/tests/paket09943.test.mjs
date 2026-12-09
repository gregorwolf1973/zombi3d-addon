// 0.99.43 Straßenausstattung (Punkte 1–18): Verkehrszeichen und Linien nach Regeln, Ampeln, Gullys, Flicken, Randlinien, Straßenmöbel als Hindernisse
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ausstattungRechnen, einmuendungen, vomEnde } from '../gemeinsam/strassenausstattung.mjs';
import { moebelRechnen, hindernisse, MOEBEL } from '../gemeinsam/strassenmoebel.mjs';
import { markierungen, RAND_EIN } from '../gemeinsam/bodenkarte.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt/');
const lies = n => JSON.parse(fs.readFileSync(W + n, 'utf8'));
const sj = lies('strassen.json'), a = lies('ausstattung.json'), meta = lies('meta.json');

test('Ausstattung der Karte: Zeichen nach Regeln, ohne Doppel, Ampeln, Linien, Gullys', () => {
  const s2 = { ...sj, zebra: [...sj.zebra, ...a.zebra] }, r = ausstattungRechnen({ strassen: s2, ausstattung: a, halb: meta });
  const typen = new Set(r.schilder.flatMap(s => s.typ));
  for (const t of ['205', '306', '350', '274.1', '274.2', '224', '310', '220', '267']) assert.ok(typen.has(t), 'Zeichen ' + t);
  assert.ok(r.schilder.length > 100 && r.ampeln.length > 10 && r.linien.length > 50 && r.gullys.length > 500 && r.deckel.length > 100 && r.flicken.length > 100, JSON.stringify({ s: r.schilder.length, a: r.ampeln.length, l: r.linien.length }));
  const doppelt = r.schilder.filter((s, i) => r.schilder.some((q, j) => j < i && q.typ[0] === s.typ[0] && Math.hypot(q.x - s.x, q.z - s.z) < 6 && Math.cos(q.w - s.w) > 0.7));
  assert.deepEqual(doppelt, [], 'kein Zeichen doppelt für dieselbe Richtung');
  // jedes Zeichen steht neben der Fahrbahn, nicht darauf
  const fahr = sj.strassen.filter(s => ['primary', 'tertiary', 'residential', 'living_street', 'unclassified'].includes(s.t));
  const auf = r.schilder.filter(s => fahr.some(f => { for (let i = 0; i + 3 < f.p.length; i += 2) { const dx = f.p[i + 2] - f.p[i], dz = f.p[i + 3] - f.p[i + 1], l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((s.x - f.p[i]) * dx + (s.z - f.p[i + 1]) * dz) / l2)); if (Math.hypot(s.x - f.p[i] - dx * u, s.z - f.p[i + 1] - dz * u) < f.b / 2 - 0.6) return true; } return false; }));
  assert.ok(auf.length <= r.schilder.length * 0.03, `${auf.length} Zeichen auf der Fahrbahn`);
  // gleich auf allen Rechnern
  assert.deepEqual(ausstattungRechnen({ strassen: s2, ausstattung: a, halb: meta }).gullys.slice(0, 20), r.gullys.slice(0, 20));
});

test('Einmündung: Wartelinie und Vorfahrt achten rechts vor der Hauptstraße, Zone 30 in die Wohnstraße hinein', () => {
  const haupt = { t: 'primary', b: 8, gl: 2, gr: 2, p: [-60, 0, 60, 0] }, neben = { t: 'residential', b: 5, gl: 2, gr: 2, p: [0, 60, 0, 30, 0, 0] };
  const e = einmuendungen([haupt, neben]); assert.equal(e.length, 1); assert.equal(e[0].h, haupt);
  const r = ausstattungRechnen({ strassen: { strassen: [haupt, neben], zebra: [] }, ausstattung: {} });
  const vf = r.schilder.find(s => s.typ[0] === '205'); assert.ok(vf, 'Vorfahrt achten');
  assert.ok(vf.x > 0 && vf.z > 4, 'rechts der Fahrt nach Norden (−z): auf der Ostseite (+x), vor der Hauptstraße ' + JSON.stringify(vf));
  assert.ok(Math.abs(Math.atan2(Math.sin(vf.w), Math.cos(vf.w))) < 0.1, 'Vorderseite zum Fahrer (nach +z)');
  assert.ok(r.schilder.some(s => s.typ[0] === '274.1' && s.x < 0), 'Zone 30 für die Einfahrt, auf der anderen Seite');
  assert.ok(r.schilder.some(s => s.typ[0] === '306'), 'Vorfahrtstraße auf der Hauptstraße');
  assert.ok(r.linien.length >= 3 && r.linien.every(q => q.every(([x, z]) => x >= -0.1 && z > 4 && z < 6)), 'Wartelinie über die rechte Hälfte');
  const q = vomEnde(neben.p, 1, 10); assert.deepEqual([q.x, q.z, q.tx + 0, q.tz], [0, 10, 0, -1]);
});

test('Randlinien an Hauptstraßen, nicht an Wohnstraßen', () => {
  const m = markierungen({ strassen: [{ t: 'primary', b: 8, p: [0, 0, 30, 0] }], zebra: [] });
  const rand = m.filter(q => Math.abs(Math.abs((q[0][1] + q[2][1]) / 2) - (4 - RAND_EIN)) < 0.05);
  assert.ok(rand.length >= 70, 'beide Seiten durchgezogen: ' + rand.length);
  assert.equal(markierungen({ strassen: [{ t: 'residential', b: 5, p: [0, 0, 30, 0] }], zebra: [] }).length, 0);
});

test('Straßenmöbel: OSM-Punkte und Regeln, Hindernisse in der richtigen Lage', () => {
  const m = moebelRechnen({ strassen: sj, ausstattung: a, halb: meta, ringe: lies('haeuser_grund.json') });
  const z = {}; for (const o of m) z[o.art] = (z[o.art] ?? 0) + 1;
  for (const art of ['hydrant', 'bank', 'muelleimer', 'haltestelle', 'altglas', 'schaukel', 'streugut', 'verteilerkasten', 'litfass', 'telefonzelle', 'muellhaus', 'strommast', 'fahrradstaender', 'briefkasten']) assert.ok(z[art] > 0, art);
  assert.ok(m.every(o => MOEBEL[o.art] && Number.isFinite(o.x + o.z + o.w)));
  // Hindernis: Länge längs der lokalen x-Achse (Kollision erwartet sie längs (sin w, cos w))
  const o = { art: 'haltestelle', x: 0, z: 0, w: 0.4 }, H = new Hindernisse(hindernisse([o])), c = Math.cos(o.w), s = Math.sin(o.w);
  assert.ok(H.trifft(1.8 * c, -1.8 * s, 0.05), 'am Ende der langen Seite');
  assert.ok(!H.trifft(1.2 * s, 1.2 * c, 0.05), 'vor der Vorderseite frei');
});
