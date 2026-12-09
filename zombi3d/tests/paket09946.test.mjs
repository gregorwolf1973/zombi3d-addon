// 0.99.46 Paket C: Bundeswehr-Stellungen an Kreuzungen (server/stellungen.mjs): Plätze im eigenen Gebiet, Abstand, Sandsackwälle als Kollision, Besatzung mit MG,
// Ruhe ohne Spieler in der Nähe, Puma nur an großen Kreuzungen, Nachricht an den Client
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { STG } from '../server/stellungen.mjs';
import { waelleAus } from '../gemeinsam/stellungen.mjs';
import { jenseits, SEITE } from '../gemeinsam/front.mjs';
import { GEGNER, SEITEN_WAFFEN } from '../gemeinsam/gegner.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Stellungen: bis 16 an Kreuzungen im eigenen Gebiet, Sandsäcke, Besatzung nur in Spielernähe, Puma an großen Kreuzungen', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); let stg = null, funk = []; a.onMessage('stg', m => { stg = m; }); a.onMessage('meldung', m => funk.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), S = raum.stellungen; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { stellungen: true, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, auftraege: false });
    raum.gegner.t = 1e9; const weit = { x: raum.welt.start[0].x, z: raum.welt.start[0].z };
    l.x = 1e4; l.z = 1e4;   // erst weit weg: alles ruht
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; f?.(); } };
    takt(1.5);
    const f = raum.gegner.front, L = S.liste;
    assert.ok(L.length >= 6 && L.length <= STG.anzahl, 'Zahl: ' + L.length);
    for (const st of L) {
      const t = -jenseits(f, st.knoten); assert.ok(t >= STG.tiefe[0] && t <= STG.tiefe[1], 'eigenes Gebiet: ' + t.toFixed(0));
      for (const o of L) if (o !== st) assert.ok(Math.hypot(o.knoten.x - st.knoten.x, o.knoten.z - st.knoten.z) >= STG.abstand);
      assert.equal(st.waelle.length, 5); assert.equal(st.waelle[0][4], 0.6, 'MG-Abschnitt niedrig'); assert.ok(st.waelle.slice(1).every(q => q[4] === 1), 'Rest brusthoch'); assert.equal(st.zustand, 'ruht');
      const [x, z] = st.waelle[0]; assert.ok(raum.welt.kollision.blockiert(x, z, 0.2), 'Wall sperrt');
      assert.ok((st.waelle[0][0] - st.c.x) * Math.sin(st.blick) + (st.waelle[0][1] - st.c.z) * Math.cos(st.blick) > 0.5, 'Vorderwall liegt zum Feind');   // Blickrichtung statt Frontabstand: an Knicken der Linie weicht die lokale Richtung ab
    }
    // Schussfeld (9.12.): vor jeder Stellung 20 m in Feindrichtung kein Haus, keine Wand, kein Hang über 0,5 m + 4 %
    const T = (x, z) => raum.welt.gelaende.terrainAn(x, z);
    for (const st of L) for (let d = 3; d <= 20; d += 2.5) {
      const x = st.c.x + Math.sin(st.blick) * d, z = st.c.z + Math.cos(st.blick) * d;
      assert.ok(raum.welt.innen.hausAn(x, z) < 0 && !raum.welt.kollision.blockiert(x, z, 0.3), `Stellung ${st.nr}: frei bei ${d} m`);
      assert.ok(T(x, z) - T(st.c.x, st.c.z) <= 0.5 + 0.04 * d + 1e-6, `Stellung ${st.nr}: kein Hang bei ${d} m`);
    }
    console.log('Stellungen mit Draht:', L.filter(q => q.draht.length).length, 'von', L.length); assert.ok(await bis(() => stg && waelleAus(stg).length === L.length * 5, 2000), 'Client bekommt die Wälle');
    // Puma nur an großen Kreuzungen
    for (const st of L) if (st.puma) { assert.ok(st.gross); assert.equal(st.puma.art, 'puma'); assert.ok(Math.hypot(st.puma.x - st.knoten.x, st.puma.z - st.knoten.z) < 15); }
    assert.ok(L.filter(q => q.puma).length <= STG.puma);
    // Spieler kommt näher: Besatzung 2–3 Mann, einer mit MG, an ihren Plätzen
    const st = L[0]; Object.assign(l, { x: st.c.x - Math.sin(st.blick) * 150, z: st.c.z - Math.cos(st.blick) * 150 }); takt(1.5);
    assert.equal(st.zustand, 'aktiv'); assert.ok(st.mann.length >= 2 && st.mann.length <= 3, 'Mann: ' + st.mann.length);
    assert.ok(st.mann.every(z => z.seite === SEITE.BW && Math.hypot(z.x - st.c.x, z.z - st.c.z) < 3));
    assert.ok(SEITEN_WAFFEN[SEITE.BW].mg.includes(GEGNER[st.mann[0].soldat].waffe), 'MG: ' + GEGNER[st.mann[0].soldat].waffe);
    takt(5); assert.ok(st.mann.every(z => Math.hypot(z.x - st.c.x, z.z - st.c.z) < 3), 'bleiben in der Stellung');
    // gefallen: Ersatz erst später; weg: ruht
    for (const z of st.mann) z.tot = true; takt(1.5); assert.equal(st.zustand, 'ersatz');
    st.ersatzT = 0; l.x = 1e4; l.z = 1e4; takt(1.5); assert.equal(st.zustand, 'ruht');
    const zwei = L[1]; Object.assign(l, { x: zwei.c.x - Math.sin(zwei.blick) * 150, z: zwei.c.z - Math.cos(zwei.blick) * 150 }); takt(1.5); assert.equal(zwei.zustand, 'aktiv');
    l.x = 1e4; l.z = 1e4; takt(1.5); assert.equal(zwei.zustand, 'ruht'); assert.equal(zwei.mann.length, 0);
    // Schalter aus: Wälle weg
    raum.einst.truppen.stellungen = false; takt(1.5); assert.equal(S.liste.length, 0); assert.equal(raum.welt.kollision.zus, null);
    void weit; void funk;
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
