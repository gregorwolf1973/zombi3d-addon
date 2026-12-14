// 0.99.152 Paket F: Auftrag „Abschnitt halten“ (server/auftraege.mjs AUFTRAEGE.abschnitt) – Straßenzug 150–250 m lang, höchstens 150 m diesseits der Linie (sonst gerade Linie durch Bebauung), mit Linie für Karte und
// Lichtsäulen (extra.linie), Bots in Stellungen, Wellen an mehreren Stellen mit Marschziel hinter der Linie, Durchbruch (3 Feinde > 20 s dahinter) und Erfolg
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAG_ARTEN, ABSCHNITT, abschnittLage, abschnittPunkt, abschnittBebaut } from '../server/auftraege.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Paket F: Abschnitt halten – Linie, Bots in Stellung, Wellen, Durchbruch, Erfolg', async () => {
  begrenzungZuruecksetzen();
  assert.ok(AUFTRAG_ARTEN.includes('abschnitt'), 'im Wechsel und im Testmenü');
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben, fr = raum.gegner.front; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 1, auftragPause: 10, auftragAbschnitt: 2, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 });
    assert.equal(raum.einst.truppen.auftragAbschnitt, 2, 'Einstellung in der Verwaltung');
    raum.gegner.t = 1e9; const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });
    const bid = raum.bots.neu(), bl = raum.lauf.get(bid); Object.assign(bl, { x: o.x + 3, z: o.z + 2 });
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { f?.(); raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    const neu = art => { A.liste = []; A.pausen = []; const q = A.ziehen(art); assert.ok(q, art + ' gestartet'); return q; };
    const leeren = () => { for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id); };
    const funk = re => bis(() => meldung.some(m => re.test(m)), 2000);

    let q = neu('abschnitt'); const d = q.d;
    assert.ok(d.L >= ABSCHNITT.laenge[0] - 1 && d.L <= ABSCHNITT.laenge[1] + 1, 'Länge 150–250 m: ' + d.L);
    for (const p of [d.a, d.b, q.ort]) assert.ok(jenseits(fr, p) < 0, 'diesseits der Linie: ' + jenseits(fr, p));
    // Gregor 11.12.: höchstens 150 m hinter der Front (die ganze Linie); ohne Straßenzug eine gerade Linie durch bebautes Gebiet (Deckung), nicht über freies Feld
    for (let k = 0; k <= 20; k++) { const j = -jenseits(fr, abschnittPunkt(d, d.L * k / 20)); assert.ok(j > 0 && j <= 150.5, 'höchstens 150 m hinter der Front: ' + j); }
    assert.ok(ABSCHNITT.lage[1] <= 150);
    const hb = raum.welt.innen.haeuser.map(h => h.bbox);
    if (!d.strasse) assert.ok(abschnittBebaut(hb, d.a, d.b) >= ABSCHNITT.bebaut, 'Ersatzlinie durch Häuser: ' + abschnittBebaut(hb, d.a, d.b));
    assert.equal(abschnittBebaut([], d.a, d.b), 0, 'freies Feld: keine Deckung');
    assert.equal(abschnittBebaut([[d.a.x - 5, d.a.z - 5, d.a.x + 5, d.a.z + 5]], d.a, d.b) < 0.3, true, 'ein einzelnes Haus am Ende reicht nicht');
    assert.ok(abschnittLage(d, { x: d.a.x + d.nx * 10, z: d.a.z + d.nz * 10 }).v > 0 && jenseits(fr, abschnittPunkt(d, d.L / 2, 50)) > jenseits(fr, q.ort), 'Normale zeigt zum Feind');
    assert.match(q.text, /^Haltet den Abschnitt Pkt \d{4}–Pkt \d{4} – rückt dorthin vor$/);
    const aus = A.ausgabe().find(x => x.id === q.id);
    assert.equal(aus.linie?.length, 2, 'Linie für Karte und Lichtsäulen'); assert.ok(Math.hypot(aus.linie[0][0] - d.a.x, aus.linie[0][1] - d.a.z) < 0.1);
    assert.ok(await funk(/Neuer Auftrag: Haltet den Abschnitt von Pkt \d{4} bis Pkt \d{4} \(2 min\)/));
    // der Bot bekommt eine Stellung am Abschnitt (wie „Dorthin“), etwas diesseits
    assert.ok(d.bots.has(bid), 'Bot eingeteilt'); const bb = bl.bot.befehl;
    assert.equal(bb?.art, 'dorthin'); const st = abschnittLage(d, bb.ort);
    const fenster = bb.ort.blick != null;   // 13.12. Haus an der Linie: Fensterposten (auch knapp jenseits), Blick zum Feind; sonst diesseits
    if (fenster) assert.ok(st.u > -ABSCHNITT.fensterWeit - 15 && st.u < d.L + ABSCHNITT.fensterWeit + 15 && Math.abs(st.v) < ABSCHNITT.hausQuer + 15 && Math.sin(bb.ort.blick) * d.nx + Math.cos(bb.ort.blick) * d.nz > 0.4, 'Fensterposten zum Feind: ' + JSON.stringify(st));
    else assert.ok(st.u > -1 && st.u < d.L + 1 && st.v < 0 && st.v > -12, 'Stellung entlang des Abschnitts: ' + JSON.stringify(st));

    // Zeit läuft erst am Abschnitt
    const weit = abschnittPunkt(d, d.L / 2, -160); Object.assign(l, weit); A.t = 1; takt(1.2, () => Object.assign(l, weit)); assert.equal(d.phase, 'anfahrt');
    const mitte = abschnittPunkt(d, d.L / 2, -4); Object.assign(l, mitte); l.queue.length = 0; A.t = 1; takt(1.2);
    assert.equal(d.phase, 'halten'); assert.match(q.text, /noch \d:\d\d$/);
    // Welle an zwei Stellen zugleich, Marschziel hinter der Linie
    d.welle = 0.05; A.t = 1; takt(1.2, () => Object.assign(l, mitte));
    assert.ok(d.trupps.length >= 2, 'zwei Trupps: ' + d.trupps.length);
    const ziele = d.trupps.map(t => abschnittLage(d, t.punkt));
    assert.ok(ziele.every(z => z.v < -ABSCHNITT.hinter && z.u > 0 && z.u < d.L), 'Ziele hinter der Linie: ' + JSON.stringify(ziele));
    assert.ok(Math.abs(ziele[0].u - ziele[1].u) > d.L / 4, 'verschiedene Stellen');
    assert.ok(await funk(/Feindmeldung: Angriff auf den Abschnitt an 2 Stellen zugleich/));
    // Durchbruch: drei Feinde 20 s hinter der Linie
    const feinde = raum.gegner.soldaten('n').slice(0, 3); assert.equal(feinde.length, 3);
    const hinten = feinde.map((z, i) => abschnittPunkt(d, d.L * (0.3 + i * 0.2), -25));
    const halt = () => { feinde.forEach((z, i) => Object.assign(z, hinten[i], { lp: 100 })); Object.assign(l, mitte); };
    d.welle = 1e9; A.t = 1; takt(12, halt);
    assert.ok(A.liste.includes(q) && d.durch === 0, 'nach 12 s noch nicht durch');
    takt(10, halt);
    assert.ok(!A.liste.includes(q), 'gescheitert'); assert.ok(await funk(/Auftrag gescheitert: Haltet den Abschnitt.* – Der Feind ist am Abschnitt durchgebrochen/));

    // Erfolg nach der eingestellten Dauer
    leeren(); q = neu('abschnitt'); Object.assign(l, abschnittPunkt(q.d, q.d.L / 2, -4)); A.t = 1; takt(1.2);
    assert.equal(q.d.phase, 'halten'); q.d.welle = 1e9; q.d.t = q.d.soll - 0.2; A.t = 1; takt(1.2, () => Object.assign(l, abschnittPunkt(q.d, q.d.L / 2, -4)));
    assert.ok(q.ok, 'gehalten: erfüllt'); assert.ok(await funk(/Auftrag erfüllt: Haltet den Abschnitt/));
    // niemand hält ihn mehr
    leeren(); q = neu('abschnitt'); Object.assign(l, abschnittPunkt(q.d, q.d.L / 2, -4)); A.t = 1; takt(1.2); q.d.welle = 1e9;
    Object.assign(l, abschnittPunkt(q.d, q.d.L / 2, -300)); for (const [, b] of raum.bots.botListe()) Object.assign(b, abschnittPunkt(q.d, q.d.L / 2, -300));
    A.t = 1; takt(ABSCHNITT.leer + 2, () => { for (const [, b] of raum.bots.botListe()) Object.assign(b, abschnittPunkt(q.d, q.d.L / 2, -300)); });
    assert.ok(!A.liste.includes(q)); assert.ok(await funk(/Niemand hält den Abschnitt mehr/));
    a.leave();
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
