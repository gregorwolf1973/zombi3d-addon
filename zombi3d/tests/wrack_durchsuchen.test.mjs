// 9.12. Gregor: Der Kofferraum eines zerstörten Autos (Wrack: plattgewalzt, gesprengt, ausgebrannt) ist nicht durchsuchbar; ein heiles parkendes Auto schon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, nachfuellzeit: 5 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Kofferraum eines Wracks wird serverseitig nicht geöffnet, vorher schon', async () => {
  const c = new Client(url), a = await c.create('zombi3d', { name: 'Wrack' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); l.schutzT = 99;
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  const b = [...raum.behaelter.liste.values()].find(q => /^a\d+$/.test(q.id) && raum.fahr.liste[Number(q.id.slice(1))] && !raum.fahr.liste[Number(q.id.slice(1))].zivil && !raum.fahr.liste[Number(q.id.slice(1))].platt);
  assert.ok(b, 'es gibt ein heiles Auto mit Kofferraum');
  const f = raum.fahr.liste[Number(b.id.slice(1))];
  l.x = b.x + Math.sin(b.b) * 0.3; l.z = b.z + Math.cos(b.b) * 0.3; l.ebene = b.ebene ?? 0;
  assert.equal(raum.fahr.zivilKofferraum(b.id), false, 'heil: nicht gesperrt');
  f.platt = true;
  assert.equal(raum.fahr.zivilKofferraum(b.id), true, 'Wrack: gesperrt');
  assert.equal(raum.behaelter.oeffnen(a.sessionId, b.id), false, 'Wrack: Server lehnt das Öffnen ab');
  f.platt = false;
  assert.equal(raum.behaelter.oeffnen(a.sessionId, b.id), true, 'zur Kontrolle: heil lässt sich öffnen');
  await a.leave();
});
