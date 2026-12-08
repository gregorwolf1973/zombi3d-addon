// Text-Chat zwischen zwei Clients gegen den echten Server: Zustellung an alle, Verlauf beim Beitritt, Säubern, Längen- und Mengengrenze.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';
import { CHAT_MAX, CHAT_ANZAHL } from '../server/chat.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  const s = { chat: [], verlauf: null, meldung: [] };
  raum.onMessage('chat', n => s.chat.push(n)); raum.onMessage('chatVerlauf', m => { s.verlauf = m.nachrichten; }); raum.onMessage('meldung', m => s.meldung.push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return [raum, s];
}

test('Chat: Nachricht geht an beide, mit Name, Absender, Ort und Zeit; Verlauf für Nachzügler', async () => {
  const [a, sa] = await eintreten('Anna'), [b, sb] = await eintreten('Bernd', a);
  assert.ok(await bis(() => sa.verlauf && sb.verlauf), 'Verlauf kommt beim Beitritt'); assert.equal(sb.verlauf.length, 0);
  a.send('chat', { text: '  Hallo\u0007 <b>Bernd</b>\n zweite Zeile ' });
  assert.ok(await bis(() => sa.chat.length === 1 && sb.chat.length === 1), 'beide bekommen die Nachricht');
  const n = sb.chat[0];
  assert.equal(n.text, 'Hallo <b>Bernd</b> zweite Zeile', 'Steuerzeichen werden zu Leerzeichen, Text bleibt Text (der Client zeigt ihn als textContent)');
  assert.equal(n.name, 'Anna'); assert.equal(n.von, a.sessionId); assert.equal(n.ort, 'im Safehouse'); assert.ok(Math.abs(n.zeit - Date.now()) < 5000);
  b.send('chat', { text: 'x'.repeat(CHAT_MAX + 50) }); b.send('chat', { text: '   ' }); b.send('chat', null);
  assert.ok(await bis(() => sa.chat.length === 2)); await warte(150);
  assert.equal(sa.chat.length, 2, 'leere Nachrichten werden verworfen'); assert.equal(sa.chat[1].text.length, CHAT_MAX, 'Länge begrenzt');
  // draußen: Ortsangabe wechselt
  const raum = matchMaker.getLocalRoomById(a.roomId); raum.lauf.get(b.sessionId).x = 200; raum.lauf.get(b.sessionId).z = 200;
  b.send('chat', { text: 'bin weg' }); assert.ok(await bis(() => sa.chat.length === 3)); assert.notEqual(sa.chat[2].ort, 'im Safehouse');
  const [c, sc] = await eintreten('Clara', a);
  assert.ok(await bis(() => sc.verlauf?.length === 3), 'Nachzügler sieht den Verlauf'); assert.equal(sc.verlauf[0].text, 'Hallo <b>Bernd</b> zweite Zeile');
  await a.leave(); await b.leave(); await c.leave();
});

test('Chat: höchstens 5 Nachrichten in 10 s je Spieler, danach Hinweis', async () => {
  const [a, sa] = await eintreten('Viel'), [b, sb] = await eintreten('Leser', a);
  for (let i = 0; i < CHAT_ANZAHL + 3; i++) a.send('chat', { text: 'Nr. ' + i });
  assert.ok(await bis(() => sa.meldung.length >= 3)); await warte(150);
  assert.equal(sb.chat.length, CHAT_ANZAHL); assert.match(sa.meldung[0], /schnell/);
  b.send('chat', { text: 'ich darf noch' }); assert.ok(await bis(() => sa.chat.length === CHAT_ANZAHL + 1), 'die Grenze gilt je Spieler');
  await a.leave(); await b.leave();
});
