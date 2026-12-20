// 20.12. Gregor (Bild: Bots mit Fäusten im Haus): „die soldaten halten kein Gewehr!?“ – leer geschossene Bots holen Munition beim Kameraden (server/botmunition.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function raumMit(fn) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', bots: 2, zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, startwahl: { an: true, neu: true, aus: [] } } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {});
    await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), ich = raum.lauf.get(an.sessionId); ich.suUnsterblich = true;
    raum.gegner.t = 1e9; for (let i = 0; i < 20; i++) raum.schritt(0.05);
    await fn(raum, ich, raum.bots.botListe());
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
const leeren = l => { l.w.plaetze[1].mag = 0; l.w.munition.gewehr = 0; l.w.plaetze[0].mag = 0; l.w.munition.rakete = 0; };

test('leerer Bot holt sich beim Kameraden ein Magazin und nimmt das Gewehr wieder', async () => {
  await raumMit(async (raum, ich, bots) => {
    const [[, a], [, b]] = bots; leeren(a);
    b.x = a.x + 8; b.z = a.z; b.ebene = a.ebene;
    const vorher = b.w.munition.gewehr; assert.ok(vorher >= 60, 'Geber hat Reserve ' + vorher);
    let fauste = 0;
    for (let i = 0; i < 400 && !(a.w.munition.gewehr + a.w.plaetze[1].mag > 0); i++) { raum.schritt(0.05); if (a.w.aktiv === 0) fauste++; }
    assert.ok(a.w.munition.gewehr + a.w.plaetze[1].mag > 0, 'hat wieder Munition');
    assert.ok(b.w.munition.gewehr < vorher, 'der Kamerad hat abgegeben');
    for (let i = 0; i < 100; i++) raum.schritt(0.05);
    assert.equal(a.w.aktiv, 2, 'Gewehr wieder in der Hand');
  });
});
test('ohne Geber bleibt der leere Bot beim Spieler, statt nach vorn zu laufen', async () => {
  await raumMit(async (raum, ich, bots) => {
    for (const [, l] of bots) leeren(l);
    const [[, a]] = bots; a.x = ich.x + 20; a.z = ich.z; a.ebene = ich.ebene;
    for (let i = 0; i < 400; i++) raum.schritt(0.05);
    assert.ok(Math.hypot(a.x - ich.x, a.z - ich.z) < 8, 'beim Spieler: ' + Math.hypot(a.x - ich.x, a.z - ich.z).toFixed(1) + ' m');
    assert.ok(raum.lauf.get([...raum.lauf].find(([, l]) => l === a)[0]).bot.munGemeldet, '„Keine Munition!“ gemeldet');
  });
});
