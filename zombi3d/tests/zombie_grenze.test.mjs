// Obergrenze gleichzeitig lebender Zombies: gilt für Nachschub, Horden, Wellen (Evakuierung) und die Superuser-Horde; Überzählige verschwinden nur außer Sicht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ausOptionen, bereinige, laufzeit, grundwerte, LEVEL_FELDER } from '../server/einstellungen.mjs';
import { befehl } from '../server/superuser.mjs';
import { EvakSystem } from '../server/evakuierung.mjs';
import { sys, spieler, lauf, entf, offenerPlatz, welt } from './ki_hilfe.mjs';

const o = offenerPlatz(14);
const ein = (max, opt = {}, gegner = {}) => sys(gegner, 3, { zombies_hoechstens: max, ...opt });
const sp = () => spieler({ x: o.x, z: o.z });
const sichtbar = (s, z, p) => !s.unsichtbar(z, [...p.values()]);
// freie Punkte außer Sicht (Nachschub-Ring), nach Abstand sortiert
function ferne(s, p, n) { const aus = []; for (let i = 0; i < n; i++) { const q = s.spawnPunkt(p); assert.ok(q); aus.push(s.spawn(q.x, q.z)); } return aus.sort((a, b) => entf(b, o) - entf(a, o)); }
const nahe = (s, n) => Array.from({ length: n }, (_, i) => s.spawn(o.x + Math.sin(i) * 6, o.z + Math.cos(i) * 6));

test('Verwaltung: je Level, Vorgabe 40, 10–150; alte Dateien bekommen 40', () => {
  const f = LEVEL_FELDER.find(q => q.k === 'hoechstens'); assert.deepEqual([f.vor, f.min, f.max], [40, 10, 150]);
  const L = grundwerte().level, alt = grundwerte(); for (const l of Object.values(alt.zombies.level)) delete l.hoechstens;
  assert.equal(laufzeit(bereinige(alt)).zombiesMax, 40);
  const mit = v => laufzeit(bereinige({ zombies: { level: { [L]: { hoechstens: v } } } })).zombiesMax;
  assert.deepEqual([mit(5), mit(60), mit(999)], [10, 60, 150]);
  assert.equal(ausOptionen({}).zombiesMax, 40);
});

test('Nachschub hält die Grenze ein, Horden-Zombies zählen mit, Leichen nicht', () => {
  const s = ein(15, { zombies_grund: 60 }), p = sp(); s.nachschubAn = true;
  s.nachschub(0.05, p); assert.equal(s.lebend, 15);
  const z = [...s.liste.values()][0]; s.treffer(z, 1e6, 0, 0); assert.equal(s.lebend, 14);
  s.nachspawn = 0; s.nachschub(0.05, p); assert.equal(s.lebend, 15);
  [...s.liste.values()].filter(q => !q.tot).forEach(q => { q.horde = { bis: 1e9, ziel: o, v: 1 }; });
  s.nachspawn = 0; s.nachschub(0.05, p); assert.equal(s.lebend, 15);
});

test('Horde: ferne Untätige machen Platz, nahe bleiben; die Grenze wird nie überschritten', () => {
  const s = ein(20), p = sp(), hier = nahe(s, 4), weit = ferne(s, p, 16);
  const k = s.horde(p, 10, true); assert.ok(k >= 4); assert.equal(s.lebend, 20); assert.ok(!s.gedeckelt); assert.equal(s.meldung, 'Eine Horde nähert sich!');
  assert.ok(hier.every(z => s.liste.has(z.id)), 'in Sicht verschwindet nichts');
  const weg = weit.filter(z => !s.liste.has(z.id)); assert.equal(weg.length, k, 'genau so viele wie nötig');
});

test('Horde bei voller Grenze (alle nah oder jagend): keine Meldung, nichts verschwindet, die Uhr versucht es bald wieder', () => {
  for (const regie of [false, true]) {
    const s = ein(10, { horde_je_spieler: 8, horde_start: 1, horde_abstand: 300 }, { regie }), p = sp();
    nahe(s, 5); for (const z of ferne(s, p, 5)) z.ziel = 's0';
    const ids = [...s.liste.keys()];
    assert.equal(s.horde(p), 0); assert.ok(s.gedeckelt); assert.equal(s.meldung, null); assert.deepEqual([...s.liste.keys()], ids);
    s.hordeT = 0; s.seitHorde = 1e4; s.hordenSchritt(0.05, p);
    assert.equal(s.hordeT, 20, regie ? 'mit Regie' : 'ohne Regie'); assert.equal(s.meldung, null);
  }
});

test('Gesenkte Grenze: erst die fernsten Untätigen, Jäger zuletzt, nichts in Sicht; wirkt im laufenden Takt', () => {
  const s = ein(40), p = sp(), hier = nahe(s, 14), weit = ferne(s, p, 12);
  const jaeger = weit[0], laeuft = weit[1]; jaeger.ziel = 's0'; laeuft.horde = { bis: 1e9, ziel: o, v: 1 };
  assert.deepEqual(s.entbehrlich(p, 3).map(z => z.id), weit.slice(2, 5).map(z => z.id), 'die fernsten Untätigen');
  s.einst.zombiesMax = 16; s.deckelSchritt(1, p);
  assert.equal(s.lebend, 16); assert.ok(s.liste.has(jaeger.id) && s.liste.has(laeuft.id));
  s.einst.zombiesMax = 10; lauf(s, p, 1.1);
  assert.ok(hier.every(z => s.liste.has(z.id)), 'in Sicht bleibt alles, auch über der Grenze');
  assert.ok([...s.liste.values()].every(z => hier.includes(z) || sichtbar(s, z, p)), 'alles außer Sicht ist weg');
  assert.ok(!s.liste.has(jaeger.id) || sichtbar(s, jaeger, p));
});

test('Sicht: auch Liegende (Gruppe) schützen; freie Sichtlinie unter 95 m zählt, 45 m Mindestabstand', () => {
  const s = ein(10), z = s.spawn(o.x + 200, o.z);
  assert.ok(s.unsichtbar(z, [{ x: o.x, z: o.z }]));
  s.gruppe = () => [{ x: z.x + 20, z: z.z, unten: true }];
  s.einst.zombiesMax = 0; s.deckelSchritt(1, sp()); assert.ok(s.liste.has(z.id));
  const orig = welt.kollision.sichtfrei; welt.kollision.sichtfrei = () => true;
  try { assert.ok(!s.unsichtbar(z, [{ x: z.x + 70, z: z.z }])); assert.ok(s.unsichtbar(z, [{ x: z.x + 100, z: z.z }])); } finally { welt.kollision.sichtfrei = orig; }
});

const raumMit = s => ({ einst: { spielart: 'zombies' }, zombies: s, lauf: new Map([['s0', { su: true, x: o.x, z: o.z, ebene: 0 }]]) });
test('Superuser-Horde meldet die Grenze', () => {
  const s = ein(12), r = raumMit(s), c = { sessionId: 's0' }, horde = () => befehl(r, c, { befehl: 'horde', groesse: 50 });
  assert.match(horde(), /^Horde mit \d+ Zombies gestartet – Obergrenze von 12 Zombies erreicht$/); assert.ok(s.lebend <= 12);
  for (const z of s.liste.values()) z.ziel = 's0';
  while (s.lebend < 12) s.spawn(o.x + 5, o.z);
  assert.equal(horde(), 'Keine Horde – Obergrenze von 12 Zombies erreicht'); assert.equal(s.lebend, 12);
});

test('Evakuierungswelle: ferne Untätige weichen; bei voller Grenze bald neuer Versuch ohne Meldung', () => {
  const s = ein(20), p = sp(), l = p.get('s0'); ferne(s, p, 20);
  const evak = Object.assign(Object.create(EvakSystem.prototype), { raum: { einst: { evak: { welle: 45, staerke: 100 } }, zombies: s, lauf: new Map([['s0', l]]) }, welleT: 0, fahrt: null, ort: null });
  evak.welle(0.05); assert.equal(s.lebend, 20); assert.ok([...s.liste.values()].filter(z => z.horde).length >= 4, 'Welle kommt'); assert.equal(evak.welleT, 45);
  for (const z of s.liste.values()) z.ziel = 's0';
  s.meldung = null; evak.welleT = 0; evak.welle(0.05); assert.equal(s.lebend, 20); assert.equal(s.meldung, null); assert.equal(evak.welleT, 10);
});
