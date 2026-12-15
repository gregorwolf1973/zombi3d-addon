// 14.12. Parade auf der B11 (gemeinsam/parade.mjs, server/parade.mjs)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { PARADE, zeitplan, paradeLage, kommandos, wegMessen, wegPunkt, tempo } from '../gemeinsam/parade.mjs';

test('Zeitplan: 200 m hin im Gleichschritt (114/min, 80 cm), 10 Glieder, halt, kehrt, Hauptmann an die neue Spitze, zurück', () => {
  const Z = zeitplan(); assert.ok(Math.abs(tempo() - 1.52) < 0.01 && PARADE.glieder === 10);
  assert.ok(Z.abmarsch < Z.halt1 && Z.halt1 < Z.kehrt && Z.kehrt < Z.kehrtEnde && Z.kehrtEnde < Z.zurueck && Z.zurueck < Z.halt2 && Z.halt2 < Z.ende);
  assert.ok(Math.abs(Z.hin - PARADE.strecke / tempo()) < 1e-9);
  const mitte = paradeLage(Z.abmarsch + Z.hin / 2); assert.equal(mitte.gang, 'marsch'); assert.ok(Math.abs(mitte.spitze - PARADE.strecke / 2) < 0.5);
  assert.equal(mitte.soldaten.length, PARADE.glieder * PARADE.breite); assert.ok(mitte.chef.s > mitte.spitze);
  const oben = paradeLage(Z.halt1 + 1); assert.equal(oben.gang, 'steht'); assert.equal(oben.spitze, PARADE.strecke);
  const dreht = paradeLage(Z.kehrt + PARADE.kehrt / 2); assert.equal(dreht.gang, 'kehrt'); assert.ok(dreht.drehung > 0.3 && dreht.drehung < 0.7);
  const zur = paradeLage(Z.zurueck + 10); assert.equal(zur.gang, 'marsch'); assert.ok(zur.spitze < PARADE.strecke && zur.soldaten.every(s => s.blick === -1)); assert.ok(zur.chef.s < zur.spitze - Z.tiefe);
  const unterwegs = paradeLage((Z.kehrtEnde + Z.zurueck) / 2); assert.ok(unterwegs.chef.quer > PARADE.breite / 2 * PARADE.seit, 'Hauptmann geht seitlich am Block vorbei');
  assert.ok(paradeLage(Z.ende + 1).fertig);
  const K = kommandos(); assert.ok(K.length >= 6 && K.every(([t], i) => i === 0 || t > K[i - 1][0]));
});

test('Weg: Bogenlänge und Punkt', () => {
  const W = wegMessen([0, 0, 0, 10, 10, 10]); assert.equal(W.laenge, 20);
  const p = wegPunkt(W, 15); assert.equal(p.x, 5); assert.equal(p.z, 10); assert.equal(p.rx, 1);
});

let server, st;
after(async () => { await st?.leave().catch(() => {}); await server?.gracefullyShutdown(false).catch(() => {}); });
test('Server: Testmenü „Parade“ am Stand schickt den Weg auf der B11 (≥ 200 m, neben der Bahn), nochmal = beendet', async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'S' }); const n = [];
  st.onMessage('*', (art, d) => n.push([art, d])); await bis(() => st.state?.spieler?.has(st.sessionId));
  const r = matchMaker.getLocalRoomById(st.roomId), M = r.welt.standMitte, B = r.welt.standBahn;
  st.send('su', { befehl: 'parade' }); await bis(() => n.some(([a, d]) => a === 'parade' && d));
  const m = n.find(([a, d]) => a === 'parade' && d)[1], W = wegMessen(m.weg);
  assert.ok(W.laenge >= PARADE.strecke + PARADE.chefVor, 'lang genug: ' + W.laenge);
  const e = (x, z) => (x - M.x) * B.ux + (z - M.z) * B.uz, q = (x, z) => (x - M.x) * B.uz - (z - M.z) * B.ux;
  assert.ok(Math.abs(e(W.p[0][0], W.p[0][1]) - PARADE.start) < 3, 'Start auf Höhe ' + PARADE.start);
  assert.ok(e(...W.p.at(-1)) > e(...W.p[0]), 'nach Norden, die Bahn hinauf');
  for (const p of W.p) assert.ok(q(...p) < -25 && q(...p) > -70, 'rechts neben der Bahn: ' + q(...p));
  const k = n.length; st.send('su', { befehl: 'parade' }); await bis(() => n.slice(k).some(([a, d]) => a === 'parade' && d === null));
});
