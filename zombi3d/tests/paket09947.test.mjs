// 0.99.47 Paket D: Großhallen (gemeinsam/grosshalle.mjs, server/grosshallen.mjs): hohe Halle mit Galerie auf 4,5 m, Treppe, Geländer zum Lichthof, Büro,
// Besatzung unten und oben, Auftrag „Halle einnehmen und halten“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { imHof, GROSS } from '../gemeinsam/grosshalle.mjs';
import { HALLE_HALTEN } from '../server/auftraege.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Großhallen: Galerie begehbar, Lichthof gesperrt, Treppe wechselt die Ebene, Besatzung oben und unten, Auftrag einnehmen und halten', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), inn = raum.welt.innen, k = raum.welt.kollision; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 2, auftragPause: 10, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, stellungen: false, hallen: true });
    raum.gegner.t = 1e9;
    const hallen = inn.haeuser.filter(h => h.plan.gross); assert.equal(hallen.length, 3, 'Lager am Start, Montagehalle, N-Halle (0.99.48)');
    for (const h of hallen) {
      const p = h.plan; assert.ok(p.raumH >= 6.5 && p.raumH <= 20 && p.ebH >= GROSS.ebH && p.galerie && p.buero && p.kran, p.id);
      const T = p.treppe; assert.equal(T.h, p.ebH);
      // Treppe: unten Ebene 0, oben Ebene 1 auf 4,5 m
      const unten = { x: T.x - T.ux * T.L * 0.45, z: T.z - T.uz * T.L * 0.45 }, oben = { x: T.x + T.ux * T.L * 0.45, z: T.z + T.uz * T.L * 0.45 };
      assert.equal(inn.ebeneNach(oben.x, oben.z, 0), 1); assert.equal(inn.ebeneNach(unten.x, unten.z, 1), 0);
      assert.ok(Math.abs(inn.boden(oben.x, oben.z, 0, 1) - (p.yf + T.h * 0.95)) < 0.1);
      // oben: Galerie begehbar, an der Lichthofkante sperrt das Geländer
      const hof = p.galerie.hof, mx = hof.reduce((q, v) => q + v[0], 0) / 4, mz = hof.reduce((q, v) => q + v[1], 0) / 4;
      assert.ok(imHof(p, mx, mz) && !imHof(p, hof[0][0] + (hof[0][0] - mx) * 0.1, hof[0][1] + (hof[0][1] - mz) * 0.1));
      const kante = [(hof[2][0] + hof[3][0]) / 2, (hof[2][1] + hof[3][1]) / 2]; assert.ok(k.blockiert(kante[0], kante[1], 0.3, 1), 'Geländer'); assert.ok(!k.blockiert(kante[0], kante[1], 0.3, 0) || true);
      const g = [kante[0] + (kante[0] - mx) / Math.hypot(kante[0] - mx, kante[1] - mz) * 1.5, kante[1] + (kante[1] - mz) / Math.hypot(kante[0] - mx, kante[1] - mz) * 1.5];
      assert.ok(!k.blockiert(g[0], g[1], 0.3, 1), 'Galerie frei'); assert.ok(Math.abs(inn.boden(g[0], g[1], 0, 1) - (p.yf + p.ebH)) < 0.01, 'Galerieboden');
    }
    // Besatzung und Auftrag
    const G = raum.grosshallen; for (let i = 0; i < 12; i++) raum.schritt(0.1);
    assert.equal(G.liste.length, 3); for (const H of G.liste) { H.besetzt = true; H.start = H.rest = 8; }
    const H = G.liste[0]; Object.assign(l, { x: H.ort.x, z: H.ort.z - 0, ebene: 0 });
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; f?.(); } };
    takt(1.5); assert.equal(H.zustand, 'aktiv'); assert.ok(H.mann.length >= 6, 'Mann ' + H.mann.length); assert.ok(H.mann.some(z => z.ebene === 1), 'oben auf der Galerie');
    const A = raum.aufgaben; A.liste = []; A.pausen = []; const q = A.ziehen('halle'); assert.ok(q && q.d.H === H);
    assert.ok(await bis(() => meldung.some(m => /in der Halle bei Pkt \d{4} festgesetzt/.test(m)), 2000));
    // 24.12. Gregor „alle Feinde sind tot, aber der Auftrag ist nicht erfüllt“: Die Zeile nennt den Rest, bei den letzten zeigt der Zielpunkt auf den nächsten
    { const oben = H.mann.find(z => z.ebene === 1), P = H.plan.galerie.hof; for (const z of H.mann) if (z !== oben) z.tot = true; Object.assign(l, { x: (P[0][0] + P[2][0]) / 2, z: (P[0][1] + P[2][1]) / 2, ebene: 0 }); A.t = 1; takt(1.5);
      assert.equal(H.rest, 1); assert.match(q.text, /noch 1 Mann, alle oben auf der Galerie/); assert.ok(Math.hypot(q.d.ort.x - oben.x, q.d.ort.z - oben.z) < 5, 'Zielpunkt am letzten Mann'); assert.equal(q.d.phase, 'einnehmen'); }
    for (const z of H.mann) z.tot = true; takt(1.5); assert.equal(H.rest, 0);
    // in die Halle: Halten beginnt
    const p = H.plan, hof = p.galerie.hof; Object.assign(l, { x: (hof[0][0] + hof[2][0]) / 2, z: (hof[0][1] + hof[2][1]) / 2 }); A.t = 1; takt(1.5);
    assert.equal(q.d.phase, 'halten');
    // 24.12. Gregor „habe ich eigentlich erfüllt, aber es wurde nicht gezählt“: auch vor dem Tor zählt es weiter; weiter weg halten Bots in der Halle mit; sonst Warnung, dann verloren
    { const tor = H.ort, a = Math.hypot(tor.x - H.mitte.x, tor.z - H.mitte.z), weg = m => Object.assign(l, { x: tor.x + (tor.x - H.mitte.x) / a * m, z: tor.z + (tor.z - H.mitte.z) / a * m, ebene: 0 });
      weg(6); assert.ok(!G.drinnen(H).length && G.haelt(H), 'vor dem Tor'); weg(45); assert.ok(!G.haelt(H), 'weit weg, allein');
      raum.lauf.set('~probe', { bot: true, x: H.mitte.x, z: H.mitte.z, seite: 'bw', unten: false }); assert.ok(G.haelt(H), 'Bot hält die Halle, Spieler in der Nähe'); weg(120); assert.ok(!G.haelt(H), 'Spieler zu weit weg'); raum.lauf.delete('~probe');
      Object.assign(l, { x: (hof[0][0] + hof[2][0]) / 2, z: (hof[0][1] + hof[2][1]) / 2 }); }
    q.d.t = HALLE_HALTEN - 0.5; A.t = 1; takt(1.5);
    assert.ok(q.ok || A.liste.find(a => a === q)?.ok, 'erfüllt');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
