// 11.12. Schießstand (server/schiessstand.mjs): eigener Raum mit eigener Welt, unerschöpfliche Kiste, Stand-Menü ohne Anmeldung, Grenze, nichts gespeichert.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { STAND_RADIUS, STAND_GRENZE, STAND_WIND, standInhalt, standWindVektor, standMunition } from '../server/schiessstand.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { nebelMitte, NEBEL } from '../gemeinsam/nebel.mjs';
import { spielstandDa } from '../server/spielstand.mjs';
import { freierPort, bis } from './hilfe.mjs';

let server, port, st, sr, nachrichten = [], spiel, spr;
before(async () => {
  port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 6, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Schütze' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await spiel?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const lauf = () => sr.lauf.get(st.sessionId);
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const su = async (m, art = 'meldung') => { const n = nachrichten.length; st.send('su', m); await bis(() => nachrichten.slice(n).some(([a]) => a === 'su')); return nachrichten.slice(n).filter(([a]) => a === art).map(([, d]) => d); };

test('/info meldet den Stand; eigener Raum mit eigener Welt, Start am Stand', async () => {
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.equal(info.schiessstand, true);
  assert.equal(sr.stand, true); assert.ok(SpielRaum.staende.has(sr) && !SpielRaum.alle.has(sr), 'Vorratsraum und Verwaltung sehen den Stand nicht');
  assert.notEqual(sr.welt, SpielRaum.welt, 'Schäden im Stand bleiben in seiner Kopie');
  const m = sr.welt.standMitte, l = lauf();
  assert.ok(Math.hypot(l.x - m.x, l.z - m.z) < 15, 'startet in der Mitte des Stands');
  assert.ok(Math.hypot(sr.kiste.x - m.x, sr.kiste.z - m.z) < 20, 'Kiste am Start');
  const B = sr.welt.standBahn, st = sr.welt.start[0];
  assert.ok(Math.sin(st.blick) * B.ux + Math.cos(st.blick) * B.uz > 0.99, 'Figur blickt (sin, cos) die Bahn hinauf');
  await bis(() => letzte('stand') && letzte('su'));
  assert.equal(letzte('stand').r, STAND_RADIUS); assert.equal(letzte('su').stand, true, 'Menü ohne Anmeldung');
});

test('Abgeschaltet: Passanten, Bots, Trupps von selbst; nichts wird gespeichert', () => {
  assert.equal(sr.menschen.liste.size, 0, 'keine Passanten trotz menschen: 6');
  assert.equal(sr.gegner.t, Infinity);
  assert.equal([...sr.lauf.values()].filter(l => l.bot).length, 0);
  assert.equal(sr.verwerfen, true);
});

test('13.12. Gregor: keine Baumstümpfe auf der Bahn (gefällte Bahnbäume liegen ganz)', () => {
  const kol = sr.welt.kollision, liste = sr.welt.standBaeume ?? [];
  assert.ok(liste.length > 0 && typeof kol.stumpfFrei === 'function');
  const stuempfe = liste.filter(([k]) => kol.baumStumpf[k]);
  assert.equal(stuempfe.length, 0, 'Stümpfe auf der Bahn: ' + stuempfe.length);
});

test('Unerschöpfliche Kiste: nach dem Nehmen wieder voll', async () => {
  const l = lauf(); Object.assign(l, { x: sr.kiste.x + 1, z: sr.kiste.z, ebene: 0 }); l.queue.length = 0;
  const n0 = nachrichten.length; st.send('oeffne', 'safe');
  await bis(() => nachrichten.slice(n0).some(([a]) => a === 'fund'));
  const fund = letzte('fund'), i = fund.inhalt.findIndex(([id]) => id === 'gewehr');
  assert.ok(i >= 0, 'Sturmgewehr liegt drin'); assert.equal(fund.inhalt.length, standInhalt(sr.einst.spielart).length);
  const n1 = nachrichten.length; st.send('nimm', ['safe', i, 'gewehr']);
  await bis(() => nachrichten.slice(n1).some(([a]) => a === 'fund'));
  assert.ok(l.inv.zaehle('gewehr') >= 1 || l.w.plaetze.some(p => p?.art === 'gewehr'), 'im Inventar oder schon auf dem Waffenplatz');   // das Spiel legt die Waffe gleich auf einen freien Platz (Meldung „G95 auf Platz 2“)
  assert.ok(sr.behaelter.liste.get('safe').inhalt.some(p => p.id === 'gewehr'), 'und noch in der Kiste');
});

test('Neben der Kiste Abgelegtes geht zurück in die Kiste, weiter weg bleibt es liegen', () => {
  const n = sr.boden.liste.size;
  sr.boden.legeHin({ id: 'gewehr', n: 1 }, sr.kiste.x + 1.5, sr.kiste.z, 0).keinAuto = true;
  assert.equal(sr.boden.liste.size, n, 'an der Kiste: nichts auf dem Boden');
  const b = sr.boden.legeHin({ id: 'gewehr', n: 1 }, sr.kiste.x + 8, sr.kiste.z, 0);
  assert.equal(sr.boden.liste.size, n + 1, '8 m weg: liegt'); sr.boden.entferne(b.id);
});

test('Stand-Menü: Horde rufen, aufräumen; Springen gibt es nicht; Obergrenze', async () => {
  assert.match((await su({ befehl: 'springen', art: 'wald' }))[0], /nicht/);
  await su({ befehl: 'horde', groesse: 10 });
  await bis(() => sr.zombies.liste.size > 0);
  assert.match((await su({ befehl: 'aufraeumen' }))[0], /entfernt/); assert.equal(sr.zombies.liste.size, 0);
  for (let i = 0; i < STAND_GRENZE.zombies; i++) sr.zombies.liste.set('t' + i, { id: 't' + i, x: 0, z: 0 });
  assert.match((await su({ befehl: 'horde', groesse: 10 }))[0], /erst aufräumen/);
  sr.zombies.liste.clear();
});

test('Wind des Stands (11.12. Gregor: Rauch zog teils nach rechts, teils nach links): Server stellt ihn ein, Nebelsperre zieht mit', async () => {
  assert.equal(letzte('stand').wind, STAND_WIND);
  assert.match((await su({ befehl: 'standwind', wert: 6 }))[0], /6 m\/s/);
  await bis(() => letzte('stand')?.wind === 6);
  const B = sr.welt.standBahn, [wx, wz] = standWindVektor(sr);
  assert.ok(Math.abs(Math.hypot(wx, wz) - 6) < 1e-9 && Math.abs(wx * B.ux + wz * B.uz) < 1e-9, 'quer zur Bahn');
  sr.granaten.liste.length = 0; sr.granaten.nebel.length = 0;
  const m = sr.welt.standMitte;
  sr.granaten.liste.push({ id: 99, art: 'rauch', x: m.x, y: 50, z: m.z, vx: 0, vy: 0, vz: 0, t: 100, liegt: true, ebene: 0 });
  sr.granaten.schritt(0.05);
  const n = sr.granaten.nebel.find(q => q.id === 99); assert.ok(n, 'Nebel gezündet');
  const [mx, mz] = nebelMitte({ ...n, t: 10 });
  assert.ok(Math.abs(mx - n.x - wx * NEBEL.drift * 10) < 1e-9 && Math.abs(mz - n.z - wz * NEBEL.drift * 10) < 1e-9, 'Mitte zieht mit dem Stand-Wind');
  assert.match((await su({ befehl: 'standwind', wert: 7 }))[0], /Unbekannt/);
  await su({ befehl: 'standwind', wert: STAND_WIND }); sr.granaten.nebel.length = 0;
});

test('14.12. Gregor: Munition geht nie aus – „standMunition“ füllt Magazin und Vorrat, nicht in der Panzerabwehr-Übung', async () => {
  const l = lauf(); await su({ befehl: 'waffe', art: 'ak' });
  const p = l.w.plaetze.find(x => x?.art === 'ak'); assert.ok(p, 'AK erhalten');
  p.mag = 0; l.w.munition[WAFFEN.ak.munition] = 0;
  st.send('standMunition'); await bis(() => p.mag > 0);
  assert.equal(p.mag, WAFFEN.ak.magazin); assert.ok(l.w.munition[WAFFEN.ak.munition] > 0, 'Vorrat wieder da');
  p.mag = 0; sr.pza.u.set(st.sessionId, { phase: 'drill' });
  assert.equal(standMunition(sr, st.sessionId), false); assert.equal(p.mag, 0, 'Panzerabwehr-Übung: Schuss bleiben abgezählt');
  sr.pza.u.delete(st.sessionId); assert.equal(standMunition(sr, st.sessionId), true);
});

test('Grenze: wer den Stand verlässt, steht wieder am Start', async () => {
  const l = lauf(), m = sr.welt.standMitte; Object.assign(l, { x: m.x + STAND_RADIUS + 30, z: m.z }); l.queue.length = 0;
  await bis(() => Math.hypot(l.x - m.x, l.z - m.z) < 20, 4000);
});

test('Spiel und Stand laufen getrennt; aus dem Stand wird nichts gesichert', async () => {
  spiel = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Spieler' }); spiel.onMessage('*', () => {});
  await bis(() => spiel.state?.spieler?.has(spiel.sessionId));
  spr = matchMaker.getLocalRoomById(spiel.roomId);
  assert.notEqual(spr, sr); assert.equal(spr.stand, false); assert.equal(spr.welt, SpielRaum.welt);
  await st.leave(); st = null;
  await bis(() => !SpielRaum.staende.has(sr));
  assert.equal(spielstandDa('Schütze'), false, 'Waffen aus dem Stand kommen nicht ins Spiel');
});
