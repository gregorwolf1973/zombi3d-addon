// 0.96.1 Feinschliff: Testmenü „Springen zu“ Wald (Ausweichstellung), Todesursache bei Spielertod
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, SPRUNG_ARTEN } from '../server/superuser.mjs';
import { freierPort } from './hilfe.mjs';
const warte = ms => new Promise(r => setTimeout(r, ms));
const bis = async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await warte(25); } return false; };

test('0.96.1 Springen zu Wald (Pkt 0504) und Todesursache', async () => {
  begrenzungZuruecksetzen(); assert.ok(SPRUNG_ARTEN.includes('wald') && SPRUNG_ARTEN.includes('stuetzpunkt'));
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), n = { meldung: [], ursache: [] };
    a.onMessage('meldung', t => n.meldung.push(t)); a.onMessage('ursache', t => n.ursache.push(t)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), x0 = l.x;
    a.send('su', { befehl: 'springen', art: 'wald' }); assert.ok(await bis(() => Math.abs(l.x - x0) > 5, 3000), 'Sprung in den Wald');
    assert.ok(n.meldung.some(t => /Wald \(Ausweichstellung Pkt 0504\)/.test(t)), JSON.stringify(n.meldung));
    l.suUnsterblich = false; l.schutzT = 0; l.unten = false; l.lp = 10; l.fz = null; l.anBord = false; l.versteckt = false;
    raum.spielerGetroffen(a.sessionId, 500, false, 'splitter', 'rumpf', 'Panzerkanone Leopard (BW)');
    assert.ok(await bis(() => n.ursache.length === 1, 2000), 'Ursache beim Client'); assert.equal(n.ursache[0], 'Panzerkanone Leopard (BW)');
    assert.ok(n.meldung.some(t => /liegt am Boden! \(Panzerkanone Leopard \(BW\)\)/.test(t)), JSON.stringify(n.meldung));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
