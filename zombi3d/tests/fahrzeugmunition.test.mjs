// Begrenzte Fahrzeugmunition: Regel (gemeinsam/fahrzeugmunition.mjs), Ladestellen und Abzug nur bei Menschen (server/fahrzeugmun.mjs), gegen den echten Server (server/fahren.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { FZMUN, MUN_UMLADEN_S, MUN_AUF_S, MUN_RADIUS, munNeu, munKann, munSchuss, munSchritt, munAnzeige } from '../gemeinsam/fahrzeugmunition.mjs';
import { TURM } from '../gemeinsam/fahrzeuge.mjs';
import { ladestellen, schussPruefen, munTakt } from '../server/fahrzeugmun.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';

test('Regel: Tabelle deckt genau die bedienbaren Turmfahrzeuge, Werte, Abzug', () => {
  assert.deepEqual(Object.keys(FZMUN).sort(), Object.keys(TURM).sort());
  for (const [a, t] of Object.entries(FZMUN)) assert.ok(t.waffe === TURM[a].waffe && t.gesamt >= t.bereit && t.bereit > 0, a);
  assert.deepEqual([FZMUN.leopard.gesamt, FZMUN.leopard.bereit, FZMUN.puma.gesamt, FZMUN.puma.bereit, FZMUN.skyranger.gesamt], [42, 15, 400, 200, 252]);
  assert.equal(munNeu('opel'), null); assert.equal(munKann(null), 'ok');
  const m = munNeu('leopard'); for (let i = 0; i < 15; i++) { assert.equal(munKann(m), 'ok'); munSchuss(m); }
  assert.deepEqual([m.bereit, m.gesamt, munKann(m)], [0, 27, 'umladen']); munSchuss(m); assert.equal(m.gesamt, 27, 'ohne bereite Schuss kein Abzug');
});

test('Regel: Umladen nur im Stand (~20 s, pausiert bei Fahrt), füllt bereit auf; leer bleibt leer', () => {
  const m = munNeu('leopard'); m.bereit = 0; m.gesamt = 20;
  for (let t = 0; t < 10; t += 0.1) munSchritt(m, 'leopard', 0.1, true, false); assert.equal(m.bereit, 0);
  for (let t = 0; t < 30; t += 0.1) munSchritt(m, 'leopard', 0.1, false, false); assert.ok(Math.abs(m.umlad - 10) < 0.2 && m.bereit === 0, 'bei Fahrt pausiert: ' + m.umlad);
  assert.ok(Math.abs(munAnzeige(m, 'leopard')[2] - 10) <= 1);
  for (let t = 0; t < MUN_UMLADEN_S - 10 + 0.2; t += 0.1) munSchritt(m, 'leopard', 0.1, true, false);
  assert.deepEqual([m.bereit, m.gesamt, m.umlad], [15, 20, 0]);
  m.bereit = 0; m.gesamt = 4; for (let t = 0; t < 21; t += 0.1) munSchritt(m, 'leopard', 0.1, true, false); assert.equal(m.bereit, 4, 'nur so viel wie da ist');
  const l = munNeu('leopard'); l.bereit = 0; l.gesamt = 0; for (let t = 0; t < 60; t += 0.1) munSchritt(l, 'leopard', 0.1, true, false); assert.deepEqual([l.bereit, munKann(l)], [0, 'leer']);
});

test('Regel: Aufmunitionieren nur an einer Ladestelle im Stand, ~30 s bis voll, gleichmäßig', () => {
  const m = munNeu('puma'); m.gesamt = 0; m.bereit = 0;
  for (let t = 0; t < 10; t += 0.1) munSchritt(m, 'puma', 0.1, true, false); assert.equal(m.gesamt, 0, 'ohne Ladestelle nichts');
  for (let t = 0; t < 10; t += 0.1) munSchritt(m, 'puma', 0.1, false, true); assert.equal(m.gesamt, 0, 'in Fahrt nichts');
  for (let t = 0; t < 15 - 1e-9; t += 0.1) munSchritt(m, 'puma', 0.1, true, true);
  assert.ok(Math.abs(m.gesamt - 200) <= 2, 'nach der Hälfte die Hälfte: ' + m.gesamt); assert.ok(Math.abs(munAnzeige(m, 'puma')[3] - 50) <= 1);
  for (let t = 0; t < 16; t += 0.1) munSchritt(m, 'puma', 0.1, true, true);
  assert.deepEqual([m.gesamt, m.bereit, m.ladend, munAnzeige(m, 'puma')[3]], [400, 200, false, -1]); assert.equal(MUN_AUF_S, 30);
});

test('Ladestellen: Stützpunkt, Posten (ohne gefallene), Nachschub-Lkw nur wenn er steht, N nur Sammelpunkt', () => {
  const raum = {
    stuetzpunkt: { aufgebaut: true, lager: { kisten: [{ art: 'mun', x: 10, z: 20 }, { art: 'pal', x: 99, z: 99 }] }, fz: [{ rolle: 'lkw', k: 0 }, { rolle: 'pzh', k: 1 }] },
    fahr: { liste: [{ x: 30, z: 40, platt: false }, { x: 7, z: 7 }] }, welt: { grenze: { posten: [{ x: 100, z: 100 }, { x: 200, z: 200 }] } }, militaer: { gefallen: new Set([1]) },
    aufgaben: { liste: [{ art: 'halten', d: { entladen: true, lkw: { f: { x: 500, z: 500, v: 0, platt: false, kolonne: null } } } }, { art: 'halten', d: { entladen: true, lkw: { f: { x: 600, z: 600, v: 5, platt: false } } } }] },
    gegner: { an: true, startN: () => ({ x: -300, z: -300 }) },
  };
  const bw = ladestellen(raum, 'bw').map(s => [s.name, s.x, s.z, s.r]);
  assert.deepEqual(bw, [['Stützpunkt', 10, 20, MUN_RADIUS], ['Stützpunkt', 30, 40, MUN_RADIUS], ['Posten', 100, 100, MUN_RADIUS], ['Nachschub', 500, 500, MUN_RADIUS]]);
  assert.deepEqual(ladestellen(raum, 'n').map(s => [s.name, s.x, s.z]), [['Sammelpunkt', -300, -300]]);
  raum.gegner.an = false; assert.deepEqual(ladestellen(raum, 'n'), []);
});

test('Abzug und Hinweis (Fake-Raum): Bots und KI unbegrenzt, Mensch zählt, leer = ein Hinweis', () => {
  const raum = { einst: { spielart: 'gefecht' }, lauf: new Map([['m', { seite: 'bw' }], ['b', { bot: {} }]]) }, f = { art: 'leopard', mun: munNeu('leopard') }, meldungen = [], melde = (s, t) => meldungen.push(t);
  for (let i = 0; i < 100; i++) assert.ok(schussPruefen(raum, f, 'b', melde)); assert.deepEqual([f.mun.bereit, f.mun.gesamt], [15, 42], 'Bot: unbegrenzt');
  assert.ok(schussPruefen(raum, { art: 'leopard' }, 'm', melde), 'Fahrzeug ohne Vorrat (KI-Kolonne): frei');
  for (let i = 0; i < 15; i++) assert.ok(schussPruefen(raum, f, 'm', melde)); assert.equal(f.mun.gesamt, 27);
  assert.ok(!schussPruefen(raum, f, 'm', melde) && meldungen.length === 0, 'Umladen: gesperrt, kein Hinweis');
  f.mun.gesamt = 0; assert.ok(!schussPruefen(raum, f, 'm', melde)); assert.ok(!schussPruefen(raum, f, 'm', melde)); assert.equal(meldungen.length, 1, 'kein Spam'); assert.match(meldungen[0], /Munition leer.*Taste 6.*Munitions-Lkw/);
  const gesendet = []; f.insassen = ['m', 'b']; f.v = 0; f.x = 0; f.z = 0; f.k = 3; raum.clientSenden = (s, a, d) => gesendet.push([s, a, d]); raum.stuetzpunkt = null; raum.welt = {}; raum.aufgaben = null;
  munTakt(raum, f, 0.1); assert.ok(gesendet.every(g => g[0] === 'm'), 'nur an den Menschen'); assert.deepEqual(gesendet.map(g => g[1]).sort(), ['fzlade', 'fzmun', 'meldung'], '25.12.: dazu die Ladestellen und der Hinweis, dass die Munition knapp ist'); const vorher = gesendet.length; munTakt(raum, f, 0.1); assert.equal(gesendet.length, vorher, 'nur bei Änderung');
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 1 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Server: Spieler im Leopard – Abzug, Umladen im Stand, Aufmunitionieren an der Ladestelle, Übertragung, Hinweis; KI-Schuss unbegrenzt', async () => {
  const c = new Client(url), raum = await c.create('zombi3d', { name: 'Schuetze' }), nachr = { fzmun: [], meldung: [] };
  for (const k of Object.keys(nachr)) raum.onMessage(k, m => nachr[k].push(m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  const sr = matchMaker.getLocalRoomById(raum.roomId), l = sr.lauf.get(raum.sessionId), o = offenerPlatz(15);
  const leo = sr.fahr.liste.find(f => f.art === 'leopard' && !f.nr); sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  Object.assign(leo, { x: o.x, z: o.z - 11, w: 0, turm: 0, v: 0, platt: false }); sr.welt.kollision.hind.versetze(leo.k, leo.x, leo.z, 0); sr.fahr.aktivieren(leo);
  const p = sr.fahr.platzNeben(leo); l.x = p.x; l.z = p.z; l.schutzT = 99; raum.send('einsteigen', leo.k); assert.ok(await bis(() => l.fz === leo.k));
  assert.ok(await bis(() => nachr.fzmun.length), 'Stand beim Einsteigen'); assert.deepEqual(nachr.fzmun.at(-1), [leo.k, 15, 42, 0, -1, 4750, 4750, 0], '25.12. mit Bord-MG: Kasten, gesamt, Wechsel');
  const sp0 = sr.stuetzpunkt, stub = o => Object.assign(Object.create(sp0), o); sr.stuetzpunkt = stub({ aufgebaut: false, schritt() {} }); sr.aufgaben.liste = []; if (sr.welt.grenze) sr.welt.grenze = { ...sr.welt.grenze, posten: [] };
  // Schuss: Abzug
  leo.kuehl = 0; assert.ok(sr.fahr.feuern(raum.sessionId)); assert.deepEqual([leo.mun.bereit, leo.mun.gesamt], [14, 41]);
  // KI-Schuss (Bot) zieht nichts ab
  l.bot = {}; leo.kuehl = 0; assert.ok(sr.fahr.feuern(raum.sessionId)); assert.deepEqual([leo.mun.bereit, leo.mun.gesamt], [14, 41], 'Bot: kein Abzug'); delete l.bot;
  // bereit leer → kein Schuss, Umladen im Stand
  leo.mun.bereit = 0; leo.kuehl = 0; assert.equal(sr.fahr.feuern(raum.sessionId), null);
  leo.mun.umlad = MUN_UMLADEN_S - 0.2; assert.ok(await bis(() => leo.mun.bereit === 15, 4000), 'umgeladen'); assert.equal(leo.mun.gesamt, 41);
  assert.ok(await bis(() => nachr.fzmun.some(m => m[1] === 15 && m[2] === 41)), 'Änderung übertragen');
  // leer: Hinweis (einmal)
  leo.mun.bereit = 0; leo.mun.gesamt = 0; leo.kuehl = 0; const n0 = nachr.meldung.length; sr.fahr.feuern(raum.sessionId); sr.fahr.feuern(raum.sessionId);
  assert.ok(await bis(() => nachr.meldung.length > n0)); assert.equal(nachr.meldung.filter(m => /Munition leer/.test(m)).length, 1);
  // ohne Ladestelle bleibt es leer; mit Ladestelle am Standort steigt es
  await warte(600); assert.equal(leo.mun.gesamt, 0, 'ohne Ladestelle nichts');
  sr.stuetzpunkt = stub({ aufgebaut: true, lager: { kisten: [{ art: 'mun', x: leo.x + 3, z: leo.z }] }, fz: [], schritt() {} });
  assert.ok(await bis(() => leo.mun.gesamt >= 2, 4000), 'Aufmunitionieren steigt'); assert.ok(nachr.fzmun.some(m => m[4] >= 0), 'Fortschritt übertragen');
  raum.send('aussteigen'); await bis(() => l.fz === null); await raum.leave();
});
