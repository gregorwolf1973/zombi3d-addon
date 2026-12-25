// LVL3 Kertsch (24.12.): Endkampf am Frachter (server/schiff.mjs) – Sprengladungen, Beschuss, Auslaufen, neues Spiel; Front rückt beim Vorrücken zum Feind
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { meerEinbauen } from '../gemeinsam/meer.mjs';
import { hafenEinbauen, schiffPunkt, schiffLage, amSchiff, LADUNGEN, SCHIFF as S } from '../gemeinsam/hafen.mjs';
import { SchiffSystem, VERSENKEN } from '../server/schiff.mjs';
import { EinsatzSystem } from '../server/einsatz.mjs';
import { frontVor, feldzugText } from '../gemeinsam/feldzug.mjs';

const nh = 151, h = new Float32Array(nh * nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nh; i++) h[j * nh + i] = -150 + i * 2 < -1 ? 1.6 : -6;
const meta = { groesse: 300, raster: 2, nh, zref: 0, meer: { y: 0 } }, lage = { x: S.breit / 2 + 1.2, z: 0, w: Math.PI };
function raumBauen(ohneSchiff = false) {
  const g = new Gelaende(h, meta), k = new Kollision([], rahmen(meta)); hafenEinbauen(g, k, { kai: [[[0, 140], [0, -140]]], kraene: [], ...(ohneSchiff ? {} : { schiff: lage }) }); meerEinbauen(k, g);
  const log = [], r = { welt: { gelaende: g, kollision: k, meta }, einst: { spielart: 'gefecht', level: 'kertsch', truppen: { siegRunden: 3, auftraege: true, schiffMin: 10 } }, lauf: new Map(), clients: [], log,
    zombies: { liste: new Map(), treffer: (z, s) => { z.lp -= s; z.tot = z.lp <= 0; } }, gegner: { soldaten: () => [...r.zombies.liste.values()], trupps: [], spieler: () => new Map(), trupp: () => 0 }, broadcast: (a, d) => log.push([a, d]), clientSenden: (id, a, d) => log.push([a, d, id]),
    einschlaege: { ausloesen: (...a) => log.push(['knall', a]), sprengen: (x, z) => log.push(['sprengen', [x, z]]) }, aufgaben: { rnd: () => 0.5, proRunde: 5, runde: 3, erfuellt: 15, geaendert: false }, punkte: null, neuesSpiel: () => log.push(['neu']) };
  r.aufgaben.raum = r; r.schiff = new SchiffSystem(r); r.schiff.verstaerkung = () => log.push(['welle']); r.einsatz = new EinsatzSystem(r); return r;
}
const spieler = (r, id, u, v, mehr = {}) => { const [x, z] = schiffPunkt(lage, u, v); const l = { x, z, ebene: 0, seite: 'bw', lp: 100, queue: [], ...mehr }; r.lauf.set(id, l); return l; };

test('Schiffslage: hin und zurück, an Bord nur innerhalb der Reling', () => {
  for (const [u, v] of [[0, 0], [30, -5], [-44, 7]]) { const [a, b] = schiffLage(lage, ...schiffPunkt(lage, u, v)); assert.ok(Math.abs(a - u) < 1e-9 && Math.abs(b - v) < 1e-9); }
  assert.equal(amSchiff(lage, ...schiffPunkt(lage, 40, 0)), true); assert.equal(amSchiff(lage, ...schiffPunkt(lage, 0, 11)), false);
});

test('Drei Sprengladungen, Zünder, Schiff sinkt: Sieg; wer noch an Bord ist, landet am Kai; danach liegt es im neuen Spiel wieder da', () => {
  const r = raumBauen(), V = r.schiff, l = spieler(r, 'a', 0, 8.2); assert.equal(V.da, true); r.einsatz.phase = 'endkampf';
  assert.equal(V.ladungStart('a', 0), false, 'vor dem Endkampf nicht'); r.einsatz.schritt(0.1); assert.equal(V.phase, 'kampf'); assert.match(r.einsatz.eintrag(r.aufgaben).text, /Versenkt das Schiff.*läuft aus in 10:00 min/);
  assert.equal(V.ladungStart('a', 0), false, 'zu weit weg');
  LADUNGEN.forEach((q, i) => { [l.x, l.z] = schiffPunkt(lage, q.u, q.v); assert.equal(r.welt.kollision.blockiert(l.x, l.z, 0.3), false, 'Stelle erreichbar: ' + q.name); assert.equal(V.ladungStart('a', i), true); assert.equal(l.aktion.dauer, VERSENKEN.laden); l.aktion = null; V.ladungFertig('a', i); assert.equal(V.ladungStart('a', i), false, 'nur einmal'); });
  assert.equal(V.phase, 'zuender'); assert.match(r.einsatz.eintrag(r.aufgaben).text, /Runter vom Schiff/);
  const m = { x: schiffPunkt(lage, 5, 8.2)[0], z: schiffPunkt(lage, 5, 8.2)[1], lp: 100, soldat: true }; r.zombies.liste.set('1', m);
  for (let t = 0; t < VERSENKEN.zuender + 1; t++) r.einsatz.schritt(1); assert.equal(V.phase, 'sinkt'); assert.equal(r.log.filter(e => e[0] === 'knall').length, 3); assert.equal(m.tot, true);
  assert.equal(amSchiff(lage, l.x, l.z), false); assert.equal(r.welt.kollision.blockiert(l.x, l.z, 0.3), false, 'steht auf dem Kai'); assert.equal(r.welt.kollision.blockiert(...schiffPunkt(lage, 0, 8.2), 0.3), true, 'dort ist jetzt Wasser');
  for (let t = 0; t < VERSENKEN.sinkt + 1; t++) r.einsatz.schritt(1); assert.equal(r.einsatz.phase, 'sieg'); assert.equal(r.einsatz.ergebnis.titel, feldzugText('kertsch').sieg.titel);
  V.neuStart(); assert.equal(V.phase, 'liegt'); assert.equal(r.welt.kollision.blockiert(...schiffPunkt(lage, 0, 8.2), 0.3), false, 'Deck wieder begehbar');
});

test('Beschuss: nur Treffer von Spielern am Rumpf; reicht allein zum Versenken', () => {
  const r = raumBauen(), V = r.schiff; spieler(r, 'a', 0, 30); r.einsatz.phase = 'endkampf'; const [x, z] = schiffPunkt(lage, 10, 9.5);
  assert.equal(V.treffer(x, 2, z, 'kanone', 'a'), false, 'vor dem Endkampf ohne Wirkung'); r.einsatz.schritt(0.1);
  assert.equal(V.treffer(x, 2, z, 'kanone', null), false, 'Treffer der KI zählen nicht'); assert.equal(V.treffer(-40, 2, z, 'kanone', 'a'), false, 'daneben'); assert.equal(V.rumpf, 100);
  let n = 0; while (V.phase === 'kampf' && n < 50) { V.treffer(x, 2, z, 'rakete', 'a'); n++; } assert.equal(n, Math.ceil(100 / VERSENKEN.treffer.rakete));
  for (let t = 0; t < 30 && r.einsatz.phase === 'endkampf'; t++) r.einsatz.schritt(1); assert.equal(r.einsatz.phase, 'sieg');
});

test('Zeit abgelaufen: Schiff läuft aus, Niederlage; ohne Schiff bleibt der Großangriff der Endkampf', () => {
  const r = raumBauen(); spieler(r, 'a', 0, 8.2); r.einsatz.phase = 'endkampf'; for (let t = 0; t < 602 && r.einsatz.phase === 'endkampf'; t++) r.einsatz.schritt(1);
  assert.equal(r.einsatz.phase, 'niederlage'); assert.match(r.einsatz.ergebnis.grund, /ausgelaufen/); assert.ok(r.log.filter(e => e[0] === 'welle').length >= 6, 'Verstärkung kommt laufend'); assert.equal(r.schiff.phase, 'ausgelaufen');
  const o = raumBauen(true); let gross = 0; o.grossangriff = { lauf: null, starten: () => { gross++; return 0; } }; spieler(o, 'a', 0, 30); o.einsatz.phase = 'endkampf'; o.einsatz.schritt(0.1); assert.equal(o.schiff.da, false); assert.equal(gross, 1);
});

test('Vorrücken: Die Linie wandert von der Vorgabe in der ersten bis zum Hafen in der letzten Runde', () => {
  assert.deepEqual([1, 2, 3].map(r => frontVor(120, r, 3, 760)), [120, 440, 760]); assert.equal(frontVor(120, 1, 1, 760), 760); assert.equal(frontVor(800, 1, 3, 760), 800);
});
