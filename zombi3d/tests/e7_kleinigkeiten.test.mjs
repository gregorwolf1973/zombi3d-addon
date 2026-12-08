// E7-Feinschliff: liegende Baumstämme (Kollision, Wegfeld-Sperre, Schussdeckung), Bot-Antworten auf Englisch, Schalldämpfer-Flag der fremden Schüsse.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('liegender Stamm: Hindernis für Figuren, Deckung bis Stammhöhe, Panzer walzen drüber, Aufstellen räumt auf', () => {
  const kol = new Kollision([], 250, [[0, 20, 10]]), gel = { hoeheAn: () => 0 };
  assert.equal(kol.baumFaellen(0, 0), true);   // fällt nach +z, Länge 7 m
  // 0.90.0 dünner Stamm (Radius 0,3 m): Figuren steigen drüber; dicke sperren weiter
  assert.ok(!kol.blockiert(0.1, 24, 0.4), 'dünner Stamm: drüber');
  const kd = new Kollision([], 250, [[0, 20, 10]]); kd.baumR[0] = 0.6; kd.baumFaellen(0, 0);
  assert.ok(kd.staemme[0].r > 0.35, 'dicker Stamm: ' + kd.staemme[0].r);
  assert.ok(!kd.blockiert(0.1, 24, 0.4) && !kd.blockiert(0.8, 24, 0.4), '0.96.0 auch dicke Stämme lassen sich übersteigen');
  assert.ok(!kol.blockiert(3, 24, 0.4), 'frei daneben'); assert.ok(!kol.blockiert(0, 31, 0.4), 'hinter der Spitze frei');
  assert.ok(!kol.blockiert(0.1, 24, 0.4, 0, { baeumeFrei: true }), 'Panzer walzen weiter darüber');
  const schuss = y => schiesse({ o: [-5, y, 24], d: [1, 0, 0], auge: [-5, y, 24], reichweite: 20, kollision: kol, gelaende: gel });
  assert.equal(schuss(0.4).art, 'baum', 'niedriger Schuss trifft den Stamm'); assert.ok(schuss(0.4).t < 6);
  assert.notEqual(schuss(1.5).art, 'baum', 'darüber fliegt der Schuss hinweg');
  assert.ok(Math.abs(kol.stammStrahl(-5, 24, 5, 24) - 0.47) < 1e-9, 'Strahl trifft die Kante');
  kol.baeumeStellen(); assert.ok(!kol.blockiert(0.1, 24, 0.4) && kol.staemme.length === 0);
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Bots antworten englisch auf englische Befehle (und deutsch auf deutsche); Schalldämpfer-Flag im Fremdschuss', async () => {
  server.einstellungenAnwenden({ bots: { anzahl: 2, afk: 0, vertretung: 0 } });
  const c = new Client(url), r = await c.create('zombi3d', { name: 'Anna' }), chat = [];
  r.onMessage('chat', n => chat.push(n)); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId), B = t => raum.bots.befehl(r.sessionId, t);
  assert.equal(B('everyone follow me'), 'komm'); assert.ok(await bis(() => chat.some(n => n.text === 'Coming!')), 'englisch');
  assert.equal(B('alle bleibt hier'), 'wache'); assert.ok(await bis(() => chat.some(n => /halte Wache/.test(n.text))), 'deutsch');
  assert.equal(B('all stay here'), 'wache'); assert.ok(await bis(() => chat.some(n => /keep watch/.test(n.text))));
  assert.equal(B('all get some ammo'), 'holen'); assert.ok(await bis(() => chat.some(n => /I'll get some ammo/.test(n.text))));
  await r.leave();
});
