// Paket 4 (Gregor 7.12.): jedes 7. Haus im Feindgebiet mit 2–4 Mann besetzt, Fenster oben und unten, Feuer erst ab 50 m, danach Deckung oder Fensterwechsel
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits, NORDOST } from '../gemeinsam/front.mjs';
import { FEINDHAUS } from '../server/feindhaeuser.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Feindhäuser: fest gewählt, beim Annähern besetzt, lauern über 50 m, feuern darunter, ziehen ab', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision, FH = raum.feindhaeuser;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.feindhaeuser = true; raum.einst.truppen.haeuser = 5; FH.t = 0;
    assert.ok(FH.an, 'an');
    const L = FH.haeuser(), alle = raum.welt.innen.haeuser.filter(h => h.plan && !h.plan.halle && !h.plan.lager && h.plan.ring?.length >= 3 && jenseits(f, { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }) >= FEINDHAUS.tief);
    assert.ok(L.length >= 5 && Math.abs(L.length - alle.length / 7) <= 1, `jedes 7.: ${L.length} von ${alle.length}`);
    assert.deepEqual(FH.haeuser().map(H => H.h.nr), L.map(H => H.h.nr), 'fest');
    // ein Feindhaus mit Fenster zum Feind, vor dem 80 m und 35 m frei und in Sicht liegen
    let fall = null;
    for (const H of L) {
      const og = H.h.plan.og ? stellungsPosten(raum.welt.innen, H.h, 1, k, 'n') : [], P = [og[0] ?? stellungsPosten(raum.welt.innen, H.h, 0, k, 'n')[0]].filter(Boolean);   // das Fenster des ersten Mannes
      for (const p of P) {
        const ox = Math.sin(p.blick), oz = Math.cos(p.blick), weit = { x: p.fx + ox * 80, z: p.fz + oz * 80 }, nah = { x: p.fx + ox * 35, z: p.fz + oz * 35 };
        if ([weit, nah].every(q => !k.blockiert(q.x, q.z, 0.6) && (raum.welt.innen.hausAn(q.x, q.z) ?? -1) < 0 && k.sichtfrei(q.x, q.z, p.fx + ox * 0.6, p.fz + oz * 0.6, 0, 0))) { fall = { H, weit, nah }; break; }
      }
      if (fall) break;
    }
    assert.ok(fall, 'Prüfhaus gefunden');
    const stellen = q => { l.x = q.x; l.z = q.z; l.ebene = 0; l.queue.length = 0; l.lp = 100; l.unten = false; l.schutzT = 0; };
    const takt = (sek, q) => { for (let i = 0; i < sek * 20; i++) { stellen(q); raum.schritt(0.05); } };
    // vorher weit weg: nichts besetzt; dann 80 m vor dem Fenster
    const H = fall.H; for (const o of L) if (o !== H) o.stand = 'geraeumt';   // nur das Prüfhaus
    takt(1, fall.weit); assert.equal(H.stand, 'besetzt', 'besetzt beim Annähern');
    const mann = () => [...raum.zombies.liste.values()].filter(z => z.trupp === H.trupp && !z.tot);
    assert.ok(mann().length >= 2 && mann().length <= 4, 'Besatzung ' + mann().length);
    if (H.h.plan.og) assert.ok(new Set(mann().map(z => z.ebene ?? 0)).size === 2 || mann().length < 2, 'oben und unten');
    takt(10, fall.weit); assert.ok(mann().every(z => !z.stellung.offen), 'lauern auf 80 m');
    takt(12, fall.nah); assert.ok(mann().some(z => z.stellung.offen), 'Feuer auf 35 m: ' + JSON.stringify(mann().map(z => ({ e: z.ebene, ziel: !!z.ziel, sieht: z.s?.sieht, d: Math.round(Math.hypot(z.x - l.x, z.z - l.z)), i: z.stellung.i, dt: z.stellung.deckT, wegT: z.stellung.wegT }))));
    assert.ok(mann().some(z => z.stellung.stoesse > 0 || z.stellung.deck || z.stellung.i > 0 || z.stellung.akt), 'Feuerstöße, Deckung oder Fensterwechsel');
    // weit weg: abziehen, Zahl gemerkt; wiederkommen: wieder besetzt
    const zahl = mann().length; l.lp = 100;
    for (let i = 0; i < 20 * 20; i++) { stellen({ x: H.c.x - NORDOST.x * 400, z: H.c.z - NORDOST.z * 400 }); for (const z of mann()) { z.ziel = null; z.s.druck = 0; } raum.schritt(0.05); if (H.stand !== 'besetzt') break; }
    assert.equal(H.stand, 'leer', 'abgezogen'); assert.equal(H.zahl, zahl);
    takt(3, fall.weit); assert.equal(H.stand, 'besetzt'); assert.equal(mann().length, zahl, 'mit den Überlebenden');
    // zufällige Häuser gibt es daneben nicht
    assert.equal(raum.gegner.besatzung(raum.gegner.spieler('n')), 0, 'keine zufällige Besatzung');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
