// 0.72.0 FPV-Drohne und Ziele: Flugschritt, Start/Tempo/Aufprall/Explosion am Server, T-72 zerstören, Nachschub, Abschuss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { DROHNE, drohneSchritt, blickVektor } from '../gemeinsam/drohne.mjs';
import { zielSeite, ZIELARTEN, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { freierPort, offenerPlatz, bis } from './hilfe.mjs';

test('Flugschritt: in Blickrichtung, Reichweite und Höhe begrenzt', () => {
  const boden = () => 0, d = { x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 0 }, e = { yaw: 0, pitch: 0, vor: 1, seit: 0, hoch: 0, schnell: false };
  for (let i = 0; i < 100; i++) drohneSchritt(d, e, 0.05, { x: 0, z: 0 }, boden);
  assert.ok(d.z < -50 && Math.abs(d.x) < 0.1 && Math.abs(d.y - 5) < 0.1, JSON.stringify(d));
  for (let i = 0; i < 2000; i++) drohneSchritt(d, { ...e, hoch: 1, schnell: true }, 0.05, { x: 0, z: 0 }, boden);
  assert.ok(Math.hypot(d.x, d.z) <= DROHNE.reichweite + 0.01 && d.y <= DROHNE.hoehe);
  assert.ok(blickVektor(0, 0.5)[1] < 0, 'pitch positiv = nach unten');
});

test('Server: starten, Tempo begrenzt, Sturzflug zündet, T-72 zerstört, Soldat fällt, Nachschub und Abschuss', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), D = raum.drohnen, o = offenerPlatz(20);
    raum.takten = () => {}; raum.gegner.t = 1e9; l.x = o.x; l.z = o.z; l.ebene = 0;
    D.zieleAufstellen(); const ziele = raum.fahr.liste.filter(f => ZIELARTEN.includes(f.art) && zielSeite(f.art) === 'n' && f.schema);   // 0.89.0 ohne Puma/Skyranger an den Posten
    assert.equal(ziele.length, ZIELARTEN.filter(z => zielSeite(z) === 'n' && zielAktiv(z)).length, 'je ein Ziel der Seite N aufgestellt (0.78.0: zehn)'); assert.ok(ziele.every(f => !f.klasse), 'nicht fahrbar'); assert.equal(raum.fahr.einsteigen(a.sessionId, ziele[0].k), false);
    // Start und Tempobremse
    assert.ok(D.start(a.sessionId)); assert.equal(l.drohnen, DROHNE.jeLeben - 1); assert.ok(!D.start(a.sessionId), 'nur eine');
    const y0 = l.drohne.y; l.drohne.seit = performance.now() - 50; D.bewegung(a.sessionId, [l.x * 100, (y0 + 80) * 100, l.z * 100]);
    assert.ok(l.drohne.y - y0 < 4, 'kein Sprung: ' + (l.drohne.y - y0));
    // Sturzflug auf den T-72
    const t = ziele.find(f => f.art === 't80'), boden = raum.welt.gelaende.terrainAn(t.x, t.z); l.x = t.x + 40; l.z = t.z;
    Object.assign(l.drohne, { x: t.x, y: boden + 12, z: t.z, seit: performance.now() - 1000 });
    D.bewegung(a.sessionId, [t.x * 100, (boden - 1) * 100, t.z * 100]);
    assert.equal(l.drohne, null, 'explodiert'); assert.ok(t.platt, 'T-72 zerstört');
    assert.ok(await bis(() => post.some(([n, m]) => n === 'meldung' && /T-90 zerstört/.test(m))), 'Meldung');
    // Soldat
    l.x = o.x; l.z = o.z - 15; raum.gegner.trupp(raum.gegner.spieler(), 2, 60, false); const z = raum.gegner.soldaten()[0]; z.x = o.x; z.z = o.z + 15;
    assert.ok(D.start(a.sessionId)); const g = raum.welt.gelaende.terrainAn(z.x, z.z); Object.assign(l.drohne, { x: z.x, y: g + 6, z: z.z, seit: performance.now() - 1000 });
    D.bewegung(a.sessionId, [z.x * 100, (g + 1) * 100, z.z * 100]); assert.ok(z.tot, 'Soldat gefallen');
    assert.ok(!D.start(a.sessionId), 'keine mehr');
    // 0.99.196 Abfangdrohne in einen Soldaten am Boden: zerschellt ohne Schaden
    { raum.gegner.trupp(raum.gegner.spieler(), 1, 60, false); const w = raum.gegner.soldaten().find(q => !q.tot); w.x = o.x; w.z = o.z + 15; const hp = w.hp, bum = raum.einschlaege.liste.length;
      l.abfangD = 1; assert.ok(D.start(a.sessionId, 'abfang')); Object.assign(l.drohne, { x: w.x, y: g + 6, z: w.z, seit: performance.now() - 1000 });
      D.bewegung(a.sessionId, [w.x * 100, (g - 1) * 100, w.z * 100]); assert.equal(l.drohne, null, 'zerschellt');   // Sturzflug neben ihm in den Boden (nah: 0)
      assert.ok(!w.tot && w.hp === hp, 'Soldat unverletzt'); assert.equal(raum.einschlaege.liste.length, bum, 'kein Krater');
      assert.ok(await bis(() => post.some(([n, m]) => n === 'dende' && m === 'absturz'))); }
    // Akku leer
    l.drohnen = 1; assert.ok(D.start(a.sessionId)); l.drohne.t = DROHNE.akku; D.schritt(0.05); assert.equal(l.drohne, null);
    // Nachschub am Posten
    const p = raum.welt.grenze.posten[0]; l.x = p.x + 3; l.z = p.z; D.schritt(0.05); assert.equal(l.drohnen, DROHNE.jeLeben);
    // Abschuss
    raum.zombies.neuStart(); l.x = o.x; l.z = o.z - 15; raum.gegner.trupp(raum.gegner.spieler(), 5, 60, false);
    for (const w of raum.gegner.soldaten()) { w.x = o.x; w.z = o.z + 5; }
    assert.ok(D.start(a.sessionId)); Object.assign(l.drohne, { x: o.x, y: raum.welt.gelaende.terrainAn(o.x, o.z) + 8, z: o.z - 10 }); D.rnd = () => 0; D.schritt(0.05);
    assert.equal(l.drohne, null, 'abgeschossen'); assert.ok(await bis(() => post.some(([n, m]) => n === 'dende' && m === 'abgeschossen')));
    D.neuStart(); assert.ok(raum.fahr.liste.filter(f => ZIELARTEN.includes(f.art) && f.nr != null).every(f => !f.schema && f.x > 1e5), 'neues Spiel: Ziele weg');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
