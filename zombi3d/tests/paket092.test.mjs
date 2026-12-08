// 0.92.0 Zielerfassung (Auswahl), Bot-Modus (Server)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { zielWaehlen, ausgerichtet, ERFASSUNG } from '../client/zielerfassung.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Zielerfassung: Fahrzeug vor Soldat, nur im Kegel und mit Sicht, bisheriges Ziel bleibt', () => {
  const o = { x: 0, z: 0, blick: 0 }, alle = () => true;
  const mann = { id: 's1', x: 2, z: 50, fz: false }, fz = { id: 'f1', x: -20, z: 120, fz: true }, seitlich = { id: 's2', x: 80, z: 10, fz: false };
  assert.equal(zielWaehlen(o, [mann, fz, seitlich], alle).id, 'f1', 'Fahrzeug zuerst');
  assert.equal(zielWaehlen(o, [mann, seitlich], alle).id, 's1');
  assert.equal(zielWaehlen(o, [seitlich], alle), null, 'außerhalb des Kegels');
  assert.equal(zielWaehlen(o, [mann, fz], k => k.id !== 'f1').id, 's1', 'ohne Sicht nicht');
  const nah = { id: 's3', x: 0, z: 47, fz: false };   // kaum besser: kein Springen
  assert.equal(zielWaehlen(o, [mann, nah], alle, 's1').id, 's1', 'hält das alte Ziel');
  assert.equal(zielWaehlen(o, [{ id: 'f', x: 0, z: ERFASSUNG.weitFz + 5, fz: true }], alle), null, 'zu weit');
  assert.ok(ausgerichtet({ turm: 0.5, rohr: 0.1 }, { turm: 0.505, rohr: 0.11 }) && !ausgerichtet({ turm: 0.5, rohr: 0.1 }, { turm: 0.6, rohr: 0.1 }));
});

test('0.92.0 Bot-Modus: an per Nachricht, Eingaben beenden ihn nicht, aus per Nachricht', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 60, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), antwort = [];
    a.onMessage('*', () => {}); a.onMessage('botmodus', v => antwort.push(v));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    a.send('botmodus', 1); await bis(() => antwort.length >= 1, 3000);
    assert.equal(antwort.at(-1), 1); assert.ok(l.botModus && l.afkBot?.modus, 'Bot spielt');
    await bis(() => (raum.state.spieler.get(a.sessionId).flags & 8) !== 0, 2000); assert.ok(raum.state.spieler.get(a.sessionId).flags & 8, 'Flag 8 (🤖)');
    for (let i = 0; i < 5; i++) a.send('e', [100 + i, 1, 0, 1, 0.05, 0.3, 0]);   // Laufen und Blick
    await new Promise(r => setTimeout(r, 400));
    assert.ok(l.afkBot && l.botModus, 'Eingaben beenden den Bot-Modus nicht');
    a.send('botmodus', 0); await bis(() => antwort.length >= 2, 3000);
    assert.equal(antwort.at(-1), 0); assert.ok(!l.afkBot && !l.botModus, 'aus');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
