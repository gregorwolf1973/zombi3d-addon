// 9.12. Gregor: „Durch ein Fenster geklettert, der Boden war dann auf der Unterkante des Fensters, ich komme nicht mehr aus dem Haus“ – 466 Landeplätze lagen auf
// der Treppe oder außerhalb des Grundrisses. Jetzt: jeder Landeplatz drinnen liegt auf dem Hausboden (server/fensterklettern.mjs freiFuer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { kletterFenster, fensterZiel } from '../gemeinsam/kletterfenster.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Kletterfenster: Landeplatz drinnen immer auf dem Hausboden, die meisten Fenster haben einen', async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'A' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), w = raum.welt, FK = raum.fensterKlettern;
    let n = 0, mit = 0;
    for (const l of kletterFenster(w.innen).values()) for (const f of l) {
      n++; const p = fensterZiel(f, f.x - f.nx, f.z - f.nz, FK.freiFuer(f)); if (!p) continue; mit++;
      assert.ok(Math.abs(w.gelaende.hoeheAn(p.x, p.z, 0) - f.yf) < 0.05, `${f.id}: Landeplatz nicht auf dem Hausboden`);
      assert.equal(w.innen.hausAn(p.x, p.z), f.hk);
    }
    assert.ok(mit / n > 0.85, `nur ${mit} von ${n} Fenstern mit Landeplatz`);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
