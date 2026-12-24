// 0.79.0 Gefechtstaktik: Nebelwand (Rauchgranate) sperrt die Sicht, Niederhalten, Rückzug eines Trupps nach schweren Verlusten (mit Nebel, danach Hinterhalt)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { NEBEL, nebelRadius, nebelSperrt, nebelMitte } from '../gemeinsam/nebel.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { RUECKZUG_S } from '../server/gegner.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Nebelwand: wächst, sperrt quer, nicht daneben und nicht auf kurze Entfernung im selben Nebel, vergeht', () => {
  assert.ok(nebelRadius(0) < nebelRadius(NEBEL.aufbau) && nebelRadius(NEBEL.aufbau) === NEBEL.radius);
  assert.equal(nebelRadius(NEBEL.dauer), 0); assert.ok(nebelRadius(NEBEL.dauer - 1) < NEBEL.radius);
  const l = [{ x: 0, z: 0, t: 10 }];
  assert.ok(nebelSperrt(l, -20, 0, 20, 0), 'quer hindurch');
  assert.ok(!nebelSperrt(l, -20, 12, 20, 12), 'daneben vorbei');   // 0.83.0 Radius 9 m, Wolke treibt etwas mit dem Wind
  const [mx, mz] = nebelMitte(l[0]); assert.ok(mx > 0 && mz > 0, 'treibt mit dem Wind'); assert.ok(nebelSperrt(l, mx - 20, mz + 6, mx + 20, mz + 6) && !nebelSperrt(l, mx - 20, -mz - 6.5, mx + 20, -mz - 6.5), 'Sperre zieht mit');
  assert.ok(!nebelSperrt(l, -1, 0, 1, 0), 'zwei Meter im Nebel');
  assert.ok(nebelSperrt(l, 0, 0, 30, 0), 'aus dem Nebel heraus');
  assert.ok(!nebelSperrt([{ x: 0, z: 0, t: NEBEL.dauer + 1 }], -20, 0, 20, 0), 'verweht');
  assert.ok(!nebelSperrt([], -20, 0, 20, 0));
});

test('Gefecht: Nebel nimmt die Sicht, Rückzug nach 40 % Verlust mit Nebel, Feuer im Zurückgehen, dann lauern sie', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('funk', m => meldung.push(m[0])); /* 0.99.23 Funk mit Ort */ a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), zs = raum.zombies, f = raum.gegner.front;
    raum.takten = () => {};
    let schuesse = 0; const bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'gs') schuesse += m.length; return bc(n, m, ...r); };
    const o = offenerPlatz(15), stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; l.hingelegt = false; l.geduckt = false; };
    const takt = (sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); jeTakt?.(); } };
    stellen(); raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0; raum.einst.einschlag = 0; raum.einst.truppen.einschlag = 0;
    // Sicht: ein Schütze 28 m vor ihr im freien Feld schießt – mit Nebelwand dazwischen nicht
    const schuetze = () => {
      zs.neuStart(); raum.gegner.neuStart(); raum.gegner.t = 1e9; raum.granaten.nebel = [];
      assert.ok(raum.gegner.trupp(raum.gegner.spieler(), 1, 28) >= 1); const z = raum.gegner.soldaten()[0];
      z.x = o.x + 14; z.z = o.z; z.ebene = 0; z.trupp.art = 'hinterhalt'; z.trupp.seit = zs.zeit + 1e6; z.s.druck = 3; return z;   // lauert und bleibt stehen
    };
    let z = schuetze(); z.trupp.art = 'angriff'; schuesse = 0; takt(4); assert.ok(schuesse > 0, 'ohne Nebel schießt er');
    z = schuetze(); z.trupp.art = 'angriff'; raum.granaten.nebel = [{ id: 1, x: o.x + 7, y: 0, z: o.z, ebene: 0, t: NEBEL.aufbau }]; schuesse = 0;
    takt(3, () => { z.x = o.x + 14; z.z = o.z; }); assert.equal(schuesse, 0, 'durch den Nebel nicht'); assert.equal(z.s.sieht, false);
    // Rückzug: Trupp aus 5 Mann im Gefecht, zwei fallen
    zs.neuStart(); raum.gegner.neuStart(); raum.gegner.t = 1e9; raum.granaten.nebel = []; raum.granaten.liste = [];
    assert.equal(raum.gegner.trupp(raum.gegner.spieler(), 5, 50), 5); const t = raum.gegner.soldaten(); const tr = t[0].trupp; tr.nebel = 1;   // dieser Trupp hat eine Rauchgranate
    t.forEach(q => { q.ziel = a.sessionId; q.zuletzt = { x: l.x, z: l.z, e: 0 }; });
    takt(12); assert.equal(tr.art, 'angriff'); assert.equal(tr.start, 5);
    for (const q of t.slice(0, 2)) zs.treffer(q, 1e6, q.x, q.z, null, {});
    takt(0.5); assert.equal(tr.art, 'rueckzug'); assert.ok(jenseits(f, tr.ziel) > jenseits(f, l) + 50, 'Sammelpunkt tief auf der eigenen Seite');
    const leben = t.filter(q => !q.tot), vorher = leben.map(q => jenseits(f, q));
    let geworfen = false, feuerZurueck = 0; schuesse = 0;
    takt(30, () => { if (raum.granaten.liste.some(g => g.art === 'rauch') || raum.granaten.nebel.length) geworfen = true; });
    feuerZurueck = schuesse;
    assert.ok(!geworfen, 'N wirft keinen Nebel (Gregor 23.12.), auch wenn der Trupp eine Rauchgranate hätte');
    await bis(() => meldung.some(m => /Feind weicht aus/.test(m)), 2000); assert.ok(meldung.some(m => /Feind weicht aus/.test(m)), 'Funk: ' + meldung.join(' | '));
    const nachher = leben.map(q => jenseits(f, q)), weg = nachher.map((n, i) => n - vorher[i]);
    assert.ok(weg.filter(w => w > 25).length >= 2, 'sie laufen zurück: ' + weg.map(Math.round));
    // am Sammelpunkt (oder spätestens nach RUECKZUG_S) lauern sie wieder
    takt(RUECKZUG_S - 25); assert.equal(tr.art, 'hinterhalt'); assert.equal(tr.start, leben.filter(q => !q.tot).length);
    console.log('   Rückzug: zurück', weg.map(Math.round).join(' '), 'm, Schüsse dabei', feuerZurueck);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
