// 0.83.0 Zerschossene Fenster: Schuss durch die Scheibe bricht sie (und nur sie), Druckwelle im Umkreis, Server merkt und verteilt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { ScheibenBruch, DRUCK_R, GANZ, ART, BRETT_TREFFER, zustandCode, zustandLesen } from '../client/scheibenbruch.mjs';
import { Scheiben } from '../server/scheiben.mjs';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

// zwei Fenster in einer Wand bei z = 0 (Blick nach +z), 1,2 × 1,4 m, Unterkante 0,8 m (Mitte 1,5 m, wie client/haeuser.mjs: y = Unterkante); ein drittes um die Ecke
const haus = () => {
  const fenster = [{ x: 0, y: 0.8, z: 0, yaw: 0, sx: 1.2, sy: 1.4 }, { x: 3, y: 0.8, z: 0, yaw: 0, sx: 1.2, sy: 1.4 }, { x: 20, y: 0.8, z: 5, yaw: Math.PI / 2, sx: 1.2, sy: 1.4 }];
  return { fenster, kaputt: new Float32Array(3), loch: new Float32Array(12).fill(-1), n: 0, lichtGeaendert() { this.n++; } };
};

test('Schuss durch die Scheibe: Einschussloch an der Trefferstelle, 2. Loch, 3. Treffer stürzt ein; gemeldet', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h, zufall: () => 0.99 });
  assert.equal(s.schuss([0.3, 1.2, 10], [0.3, 1.2, -5]), 1); assert.ok(h.kaputt[0] >= 1 && h.kaputt[0] < 1.5, 'Einschüsse'); assert.equal(h.kaputt[1], 0);
  assert.ok(Math.abs(h.loch[0] - (0.5 + 0.3 / (1.2 / 1.1))) < 0.01 && Math.abs(h.loch[1] - (0.4 - 0.052) / 1.296) < 0.01, 'Loch an der Trefferstelle: ' + [...h.loch.slice(0, 2)]); assert.equal(h.loch[2], -1);
  assert.equal(s.schuss([-0.4, 1.9, 10], [-0.4, 1.9, -5]), 1); assert.ok(h.loch[2] < 0.2 && h.loch[3] > 0.7, 'zweites Loch'); assert.ok(!s.kaputt.has(0));
  assert.equal(s.schuss([0, 1.5, 10], [0, 1.5, -5]), 1); assert.ok(h.kaputt[0] >= 2 && h.kaputt[0] < 3 && s.kaputt.has(0), 'dritter Treffer: eingestürzt');
  assert.equal(s.schuss([0, 1.5, 10], [0, 1.5, -5]), 0, 'offen: nichts mehr zu treffen');
  assert.equal(s.schuss([1.5, 1.5, 10], [1.5, 1.5, -5]), 0, 'zwischen den Fenstern (Wand)');
  assert.equal(s.schuss([3, 2.4, 10], [3, 2.4, -5]), 0, 'über dem Fenster');
  assert.equal(s.schuss([3, 0.6, 10], [3, 0.6, -5]), 0, 'unter dem Fenster (Brüstung)');
  assert.equal(s.schuss([3, 2.1, 10], [3, 2.1, -5]), 1, 'oberer Teil der Scheibe zählt');
  assert.equal(s.schuss([3, 1.5, 10], [3, 1.5, 4]), 0, 'endet vor der Scheibe');
  assert.equal(s.schuss([15, 1.5, 5.3], [30, 1.5, 4.8]), 1, 'um die Ecke (gedreht)');
  const z = s.gemeldet.map(c => [c % GANZ, zustandLesen(Math.floor(c / GANZ))]);
  assert.deepEqual(z.map(([i, x]) => [i, x.art, x.loecher.length]), [[0, 'loch', 1], [0, 'loch', 2], [0, 'sturz', 0], [1, 'loch', 1], [2, 'ganz', 0]], 'um die Ecke kam der Schuss von innen');
  s.aktualisieren(); assert.equal(h.n, 1, 'einmal je Bild übertragen');
  h.kaputt.fill(0); h.loch.fill(-1); s.anwenden(); assert.ok(h.kaputt[0] >= 2 && h.kaputt[1] >= 1 && h.kaputt[1] < 1.5 && h.kaputt[2] >= 3 && h.loch[5] > 0.9, 'nach neuer Linie wieder eingetragen');
});

test('Sturz-Zufall: 1. Treffer kann die Scheibe gleich einstürzen lassen; Zustandscode hin und zurück', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h, zufall: () => 0.2 });
  assert.equal(s.schuss([0, 1.5, 10], [0, 1.5, -5]), 1); assert.ok(h.kaputt[0] >= 2 && h.kaputt[0] < 3, '0,2 < 35 %: eingestürzt');
  const c = zustandCode(ART.loch, [[0.25, 0.5], [1, 0]]), l = zustandLesen(c);
  assert.equal(l.art, 'loch'); assert.ok(Math.abs(l.loecher[0][0] - 0.25) < 0.01 && Math.abs(l.loecher[0][1] - 0.5) < 0.01 && l.loecher[1][0] === 1 && l.loecher[1][1] === 0);
  assert.equal(zustandLesen(zustandCode(ART.ganz)).art, 'ganz'); assert.equal(zustandLesen(zustandCode(ART.sturz)).art, 'sturz');
  const e = new ScheibenBruch({ haus: haus(), netz: { ereignis: {} } }); e.netz.ereignis.fb([1 + GANZ * c]); assert.ok(e.haus.kaputt[1] >= 1 && Math.abs(e.haus.loch[4] - 0.25) < 0.01 && e.haus.loch[6] === 1, 'Empfang mit Löchern');
  e.netz.ereignis.fba([]); assert.equal(e.haus.loch[4], -1, 'Welt neu: Löcher weg');
});

test('Server: Einschüsse dürfen nachkommen, offene Scheiben bleiben offen', () => {
  const gesendet = [], sc = new Scheiben({ broadcast: (t, l) => gesendet.push(...l) });
  const l1 = 4 + GANZ * zustandCode(ART.loch, [[0.2, 0.2]]), l2 = 4 + GANZ * zustandCode(ART.loch, [[0.2, 0.2], [0.7, 0.6]]), st = 4 + GANZ * zustandCode(ART.sturz);
  sc.melden(null, [l1]); sc.melden(null, [l1]); sc.melden(null, [l2]); sc.melden(null, [st]); sc.melden(null, [l1, 4]);
  assert.deepEqual(gesendet, [l1, l2, st]); assert.equal(sc.kaputt.get(4), st);
});

test('Paket 3: Schuss von innen – Glas ganz heraus, wird so gemeldet und empfangen', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h, zufall: () => 0.9 });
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

// 24.12. Gregor: „Fenster mit Zeitungen kann ich durchklettern, aber nicht runterschießen“
const verhangen = (h, i, papier) => { const o = { f: i, papier, weg: 0, nach: null, still: null, l: null, wegnehmen(nach, still) { this.weg++; this.nach = nach; this.still = still; h.verhaengt.delete(i); }, loecher(l) { this.l = l; } }; (h.verhaengt ??= new Map()).set(i, o); return o; };

test('Zeitung: erster Treffer reißt ein Loch, der zweite holt sie samt Scheibe herunter; auch bei schon zerbrochener Scheibe', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h, zufall: () => 0.99 }), o = verhangen(h, 0, true);
  s.schuss([0.3, 1.2, 10], [0.3, 1.2, -5]); assert.equal(o.weg, 0); assert.equal(o.l.length, 1, 'Loch im Papier');
  s.schuss([0, 1.5, 10], [0, 1.5, -5]); assert.equal(o.weg, 1, 'zweiter Treffer: Papier fällt'); assert.ok(s.kaputt.has(0)); assert.deepEqual(o.nach.map(Math.round).map(x => x + 0), [0, -1], 'in Schussrichtung'); assert.ok(!o.still);
  const h2 = haus(), t = new ScheibenBruch({ haus: h2, zufall: () => 0.99 }), p = verhangen(h2, 0, true); h2.kaputt[0] = 2.2;   // Kriegsschaden: Scheibe längst zerbrochen
  t.schuss([0, 1.5, 10], [0, 1.5, -5]); t.schuss([0, 1.5, 10], [0, 1.5, -5]); assert.equal(p.weg, 1);
  const h3 = haus(), e = new ScheibenBruch({ haus: h3, netz: { ereignis: {} } }), q = verhangen(h3, 0, true); e.netz.ereignis.fb(s.gemeldet); assert.equal(q.weg, 1, 'beim Mitspieler ebenso');
  const r = verhangen(h, 0, true); s.anwenden(); assert.equal(r.weg, 1); assert.ok(r.still, 'nach neuer Linie: still weg, ohne noch einmal zu fallen');
  const v = verhangen(h, 1, true); s.schuss([3, 1.5, -4], [3, 1.5, 8]); assert.equal(v.weg, 1, 'von innen: gleich ganz heraus');
});

test('Bretter: halten einige Schüsse, brechen dann weg; Durchklettern macht das Fenster frei; Server nimmt „frei“ noch an', () => {
  const h = haus(), s = new ScheibenBruch({ haus: h, zufall: () => 0.99 }), o = verhangen(h, 0, false), schuss = () => s.schuss([0, 1.5, 10], [0, 1.5, -5]);
  for (let k = 1; k < BRETT_TREFFER; k++) schuss(); assert.equal(o.weg, 0); assert.ok(s.kaputt.has(0), 'die Scheibe dahinter ist längst hin');
  schuss(); assert.equal(o.weg, 1); assert.equal(zustandLesen(Math.floor(s.gemeldet.at(-1) / GANZ)).art, 'frei'); assert.equal(schuss(), 0, 'danach nichts mehr zu treffen');
  const sc = new Scheiben({ broadcast: () => {} }); sc.melden(null, s.gemeldet); assert.equal(sc.kaputt.get(0), s.gemeldet.at(-1)); sc.melden(null, [GANZ]); assert.equal(sc.kaputt.get(0), s.gemeldet.at(-1), 'frei bleibt frei');
  const h2 = haus(), e = new ScheibenBruch({ haus: h2, netz: { ereignis: {} } }), p = verhangen(h2, 0, false); e.netz.ereignis.fba([...sc.kaputt.values()]); assert.equal(p.weg, 1, 'Beitritt'); assert.ok(p.still);
  const b = verhangen(h, 1, false); s.freimachen(1, true, true, [0, -1]); assert.equal(b.weg, 1); assert.ok(h.kaputt[1] >= 3);
});
