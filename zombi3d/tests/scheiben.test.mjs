// 0.83.0 Zerschossene Fenster: Schuss durch die Scheibe bricht sie (und nur sie), Druckwelle im Umkreis, Server merkt und verteilt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { ScheibenBruch, DRUCK_R, GANZ } from '../client/scheibenbruch.mjs';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

// zwei Fenster in einer Wand bei z = 0 (Blick nach +z), 1,2 × 1,4 m, Mitte 1,5 m hoch; ein drittes um die Ecke
const haus = () => {
  const fenster = [{ x: 0, y: 1.5, z: 0, yaw: 0, sx: 1.2, sy: 1.4 }, { x: 3, y: 1.5, z: 0, yaw: 0, sx: 1.2, sy: 1.4 }, { x: 20, y: 1.5, z: 5, yaw: Math.PI / 2, sx: 1.2, sy: 1.4 }];
  return { fenster, kaputt: new Float32Array(3), n: 0, lichtGeaendert() { this.n++; } };
};

test('Schuss durch die Scheibe: nur diese zerspringt, bleibt kaputt, wird gemeldet', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h });
  assert.equal(s.schuss([0.2, 1.6, 10], [0.1, 1.4, -5]), 1); assert.ok(h.kaputt[0] >= 1); assert.equal(h.kaputt[1], 0);
  assert.equal(s.schuss([0.2, 1.6, 10], [0.1, 1.4, -5]), 0, 'schon kaputt');
  assert.equal(s.schuss([1.5, 1.5, 10], [1.5, 1.5, -5]), 0, 'zwischen den Fenstern (Wand)');
  assert.equal(s.schuss([3, 2.4, 10], [3, 2.4, -5]), 0, 'über dem Fenster');
  assert.equal(s.schuss([3, 1.5, 10], [3, 1.5, 4]), 0, 'endet vor der Scheibe');
  assert.equal(s.schuss([15, 1.5, 5.3], [30, 1.5, 4.8]), 1, 'um die Ecke (gedreht)');
  assert.deepEqual(s.gemeldet, [0, 2 + GANZ], 'um die Ecke kam der Schuss von innen'); s.aktualisieren(); assert.equal(h.n, 1, 'einmal je Bild übertragen');
  h.kaputt.fill(0); s.anwenden(); assert.ok(h.kaputt[0] >= 1 && h.kaputt[2] >= 1 && !h.kaputt[1], 'nach neuer Linie wieder eingetragen');
});

test('Paket 3: Schuss von innen – Glas ganz heraus, wird so gemeldet und empfangen', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h });
  assert.equal(s.schuss([0.1, 1.5, -4], [0.2, 1.6, 8]), 1); assert.ok(h.kaputt[0] >= 3, 'von innen: ganz'); assert.deepEqual(s.gemeldet, [GANZ]);
  s.schuss([3, 1.5, 8], [3, 1.5, -4]); assert.ok(h.kaputt[1] >= 1 && h.kaputt[1] < 3, 'von außen: nur Loch');
  h.kaputt.fill(0); s.anwenden(); assert.ok(h.kaputt[0] >= 3 && h.kaputt[1] < 3, 'bleibt ganz nach neuer Linie');
  const h2 = haus(), e = new ScheibenBruch({ haus: h2, netz: { ereignis: {} } }); e.netz.ereignis.fb([2 + GANZ, 1]); assert.ok(h2.kaputt[2] >= 3 && h2.kaputt[1] < 3, 'Empfang');
});

test('Druckwelle: nah alle, weit keine, für alle gleich', () => {
  const a = new ScheibenBruch({ haus: haus() }), b = new ScheibenBruch({ haus: haus() });
  assert.equal(a.druck([1.5, 1, 2], 3), b.druck([1.5, 1, 2], 3)); assert.deepEqual([...a.kaputt], [...b.kaputt]);
  assert.ok(a.kaputt.has(0) && a.kaputt.has(1), 'direkt davor: beide');
  const c = new ScheibenBruch({ haus: haus() }); assert.equal(c.druck([1.5, 1, DRUCK_R[0] + 3], 1), 0, 'außerhalb');
});

test('Server: gemeldete Scheiben gehen an die anderen und an Beitretende', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), fa = [], fb = []; a.onMessage('*', () => {}); a.onMessage('fb', m => fa.push(m));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const b = await c.joinById(a.roomId, { name: 'Ben' }); b.onMessage('*', () => {}); b.onMessage('fb', m => fb.push(m));
    a.send('fb', [5, 9 + (1 << 24), 9, -1, 'x', 2.5]); await bis(() => fb.length);
    assert.deepEqual(fb[0], [5, 9 + (1 << 24)], 'nur gültige, ohne doppelte'); await new Promise(r => setTimeout(r, 100)); assert.equal(fa.length, 0, 'nicht zurück an den Melder');
    const raum = matchMaker.getLocalRoomById(a.roomId); assert.deepEqual([...raum.scheiben.kaputt.keys()], [5, 9]);
    const alle = []; const d = await c.joinById(a.roomId, { name: 'Dora' }); d.onMessage('*', () => {}); d.onMessage('fba', m => alle.push(m));
    await bis(() => alle.length); assert.deepEqual(alle[0], [5, 9 + (1 << 24)]);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
