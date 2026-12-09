// 9.12. Gregor „Spiel starten dauert lange“: der Server legt einen Raum auf Vorrat an; der erste Spieler tritt ohne Raumanlage bei, danach gibt es nie zwei Räume
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Vorratsraum: liegt bereit, rechnet nicht, wird zum Spielraum, danach ein neuer', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    assert.equal(SpielRaum.alle.size, 1, 'ein Raum liegt bereit');
    const vorrat = [...SpielRaum.alle][0]; assert.equal(vorrat.vorrat, true);
    let gerechnet = 0; const alt = vorrat.schritt.bind(vorrat); vorrat.schritt = dt => { gerechnet++; alt(dt); };
    await new Promise(r => setTimeout(r, 400)); assert.equal(gerechnet, 0, 'steht still ohne Spieler');
    const t0 = performance.now(), c = new Client(`http://127.0.0.1:${port}`), a = await c.joinOrCreate('zombi3d', { name: 'Anna' }); const ms = performance.now() - t0;
    assert.equal(a.roomId, vorrat.roomId, 'tritt dem Vorratsraum bei'); assert.equal(vorrat.vorrat, false);
    await bis(() => gerechnet > 0, 3000);
    const b = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Ben' });
    assert.equal(b.roomId, vorrat.roomId, 'zweiter Spieler im selben Raum'); assert.equal(SpielRaum.alle.size, 1, 'kein zweiter Vorratsraum neben dem Spiel');
    await a.leave(); await b.leave();
    await bis(() => SpielRaum.alle.size === 1 && [...SpielRaum.alle][0] !== vorrat && [...SpielRaum.alle][0].vorrat, 8000);
    console.log(`Beitritt in den Vorratsraum: ${ms | 0} ms`);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Ohne Vorrat (Tests, leise): kein Raum beim Start', async () => {
  const port = await freierPort(), s = await starte({ port, leise: true });
  try { assert.equal([...SpielRaum.alle].filter(r => r.vorrat).length, 0); } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
