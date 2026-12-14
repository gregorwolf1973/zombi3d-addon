// 14.12. Kameraden am Boden für die Eckkarte (server/untenliste.mjs): auch außerhalb des Sichtradius, nur die eigene Seite, Bots markiert, leere Liste einmal
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { zuBoden } from '../server/leben.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Liste „unten“: ferne Kameraden, eigene Seite, Bot-Kennung, Ende', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), b = await c.join('zombi3d', { name: 'Bert' }), post = [];
    a.onMessage('*', (typ, m) => { if (typ === 'unten') post.push(m); }); b.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId) && a.state.spieler.has(b.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), A = raum.lauf.get(a.sessionId), B = raum.lauf.get(b.sessionId);
    raum.takten = () => {}; B.seite = A.seite ?? SEITE.BW;
    B.x = A.x + 900; B.z = A.z; zuBoden(B); assert.ok(B.unten);
    const U = raum.untenListe ?? (await bis(() => raum.untenListe), raum.untenListe);
    U.schritt(1.01); await bis(() => post.at(-1)?.length === 1, 3000);
    const [id, x, , name, bot] = post.at(-1)[0];
    assert.equal(id, b.sessionId); assert.equal(name, 'Bert'); assert.equal(bot, 0); assert.ok(Math.abs(x / 100 - B.x) < 0.02, '900 m weit weg, trotzdem gemeldet');
    // Gegner am Boden: nicht in der Liste; dann wieder leer (einmal)
    B.seite = SEITE.N; const n0 = post.length; U.schritt(1.01); await bis(() => post.length > n0, 3000); assert.deepEqual(post.at(-1), [], 'Feind nicht');
    const n1 = post.length; U.schritt(1.01); await new Promise(r => setTimeout(r, 300)); assert.equal(post.length, n1, 'leere Liste nur einmal');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
