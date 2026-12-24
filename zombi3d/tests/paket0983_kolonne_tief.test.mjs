// 0.99.83 (Gregor 9.12.): Spieler tief im Feindesland → Kolonnen kommen aus dem Hinterland (tiefer als das Ziel), nicht über eine Einfallstraße von hinten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { KOLONNE, wegeZu } from '../server/kolonne.mjs';
import { fahrNetz, naechsterKnoten } from '../server/strassennetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Kolonne auf Spieler tief im Feindesland startet tiefer als er', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    // 23.12.: der Platz muss am zusammenhängenden Straßennetz liegen – neben einer abgehängten Straßeninsel (74 Knoten) gibt es keine Zufahrt aus dem Hinterland
    const netz = fahrNetz(raum.welt), amNetz = q => wegeZu(netz, naechsterKnoten(netz, q.x, q.z)).dist.filter(Number.isFinite).length > netz.knoten.length / 2;
    let o = null;
    for (let t = 0; t < 600 && !o; t += 20) for (const sg of [1, -1]) { const q = frontPunkt(f, linieAn(f, sg * t) + 320, sg * t); if (!k.blockiert(q.x, q.z, 0.6) && (raum.welt.innen?.hausAn(q.x, q.z) ?? -1) < 0 && amNetz(q)) { o = q; break; } }
    assert.ok(o, 'Platz tief im Feindesland');
    l.x = o.x; l.z = o.z; l.queue.length = 0;
    const tiefe = jenseits(f, l); assert.ok(tiefe > KOLONNE.tief, 'tief: ' + tiefe.toFixed(0));
    let n = 0;
    for (let i = 0; i < 4; i++) {
      raum.kolonnen.neuStart(); raum.kolonnen.einfallLetzt = {};
      const K = raum.kolonnen.starten('n', l); if (!K) continue; n++;
      const s0 = raum.kolonnen.pose({ ...K, s: 0 }, 0);
      assert.ok(jenseits(f, s0) > tiefe + KOLONNE.dahinter - 1, `Start ${jenseits(f, s0).toFixed(0)} m, Ziel ${tiefe.toFixed(0)} m`);
      assert.ok(!raum.kolonnen.einfallLetzt.n, 'keine Einfallstraße');
    }
    assert.ok(n >= 2, 'Kolonnen gestartet: ' + n);
    // nah an der Linie: weiter über Einfallstraßen
    const st = raum.welt.start[0]; l.x = st.x; l.z = st.z; raum.kolonnen.neuStart();
    assert.ok(raum.kolonnen.starten('n', l, [250, 550]) && raum.kolonnen.einfallLetzt.n, 'diesseits: Einfallstraße');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
