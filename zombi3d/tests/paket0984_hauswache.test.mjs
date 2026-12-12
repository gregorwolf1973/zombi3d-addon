// 0.99.84 (Gregor 10.12.): Hausbesatzung schaut aus wechselnden Fenstern, nach Schüssen draußen 3 min wachsam, dann Feuer ab Reichweite
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits, NORDOST } from '../gemeinsam/front.mjs';
import { FEINDHAUS } from '../server/feindhaeuser.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { WACH } from '../server/gegner_ki.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Hausbesatzung: rausschauen, nach einem Knall wachsam, Feuer ab Reichweite', async () => {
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
    const takt = (sek, q, je) => { for (let i = 0; i < sek * 20; i++) { stellen(q); raum.schritt(0.05); je?.(); } };
    const H = fall.H; for (const o of L) if (o !== H) o.stand = 'geraeumt';
    takt(1, fall.weit); assert.equal(H.stand, 'besetzt');
    FH.t = 1e9;   // nicht abziehen, solange Anna unsichtbar ist
    const mann = () => [...raum.zombies.liste.values()].filter(z => z.trupp === H.trupp && !z.tot);
    const ort = z => z.stellung.akt ?? z.stellung.posten[z.stellung.i % z.stellung.posten.length];
    // unsichtbar: niemand hat ein Ziel; sie wechseln die Fenster und stehen dabei
    l.suUnsichtbar = true; for (const z of mann()) { z.ziel = null; z.zuletzt = null; z.s.druck = 0; }
    const besucht = new Map(), stehend = new Set();
    takt(40, fall.weit, () => { for (const z of mann()) { (besucht.get(z) ?? besucht.set(z, new Set()).get(z)).add(ort(z)); if (!z.geduckt && Math.hypot(z.x - ort(z).x, z.z - ort(z).z) < 0.5) stehend.add(z); } });
    assert.ok(mann().every(z => !z.ziel), 'kein Ziel');
    assert.ok([...besucht.values()].some(s => s.size >= 3), 'Fensterwechsel: ' + [...besucht.values()].map(s => s.size));
    assert.ok(stehend.size >= 1, 'stehen am Fenster');
    assert.ok(mann().every(z => !((z.wachBis ?? -1) > raum.zombies.zeit)), 'noch nicht wachsam');
    // Knall auf der anderen Seite des Hauses: wachsam, ans Fenster dorthin
    const hinten = { x: H.c.x + NORDOST.x * 70, z: H.c.z + NORDOST.z * 70 }, blickt = w => (Math.sin(w.blick) * (hinten.x - w.fx) + Math.cos(w.blick) * (hinten.z - w.fz)) / Math.hypot(hinten.x - w.fx, hinten.z - w.fz);
    raum.menschen.schuss(hinten.x, hinten.z, 100); raum.schritt(0.05);
    for (const z of mann()) assert.ok(z.wachBis - raum.zombies.zeit > WACH.dauer - 2, 'wachsam 3 min');
    const geht = mann().filter(z => z.stellung.alle.some(w => blickt(w) > 0.2));
    if (geht.length) { let da = false; takt(15, fall.weit, () => { da ||= geht.some(z => blickt(ort(z)) > 0.2 && Math.hypot(z.x - ort(z).x, z.z - ort(z).z) < 0.6); }); assert.ok(da, 'Fenster zum Knall: ' + JSON.stringify(geht.map(z => ({ e: z.ebene, ziel: !!z.ziel, druck: z.s.druck, akt: z.stellung.akt ? Math.round(blickt(z.stellung.akt) * 100) / 100 : null, an: Math.round(Math.hypot(z.x - ort(z).x, z.z - ort(z).z) * 10) / 10, fenster: z.stellung.alle.map(w => Math.round(blickt(w) * 100) / 100), weg: z.stellung.weg?.size ?? 0, schauT: z.stellung.schauT, deckT: z.stellung.deckT, alarm: !!z.stellung.alarm })))); }
    // wachsam: auf 52 m sofort Feuer (ruhig erst ab 50 m)
    raum.einst.truppen.sichtTag = raum.einst.truppen.sichtNacht = 90;   // unabhängig von der Tageszeit
    const mitte = { x: fall.nah.x + (fall.weit.x - fall.nah.x) * 17 / 45, z: fall.nah.z + (fall.weit.z - fall.nah.z) * 17 / 45 };   // 52 m vor dem Fenster: in Reichweite (55 m), über feuerAb (50 m)
    raum.menschen.schuss(mitte.x, mitte.z, 100);   // es knallt vorne (dort schießen Bots): sie schauen dorthin
    l.suUnsichtbar = false; let offen = false, kann = 0, lauert = 0;
    const reich = z => GEGNER_WAFFEN[GEGNER[z.soldat].waffe].reich;
    takt(15, mitte, () => { for (const z of mann()) { const d = Math.hypot(z.x - l.x, z.z - l.z); if (z.s.sieht && z.s.reak <= 0 && d > FEINDHAUS.feuerAb && d <= reich(z) - 0.5) { kann++; if (z.geduckt && !z.stellung.offen && !(z.stellung.deckT > 0)) lauert++; } offen ||= z.stellung.offen; } });
    assert.ok(offen || !kann, 'Feuer zwischen 50 m und Reichweite, weil wachsam');
    assert.ok(lauert <= kann * 0.2, `wachsam lauert keiner: ${lauert} von ${kann}`);
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
