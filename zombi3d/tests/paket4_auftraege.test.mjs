// Paket 4: zwei neue Aufträge der Bundeswehr (server/auftraege.mjs) – PzH beschützen (Wellen mit Panzerabwehr, Panzerung in %, Restzeit) und
// Konvoi begleiten (Lkw fährt nur mit Begleitung, Hinterhalte, Nachschub am Ziel); je Art Start, Erfolg und Scheitern mit echtem Server
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAG_ARTEN, BESCHUETZEN, KONVOI } from '../server/auftraege.mjs';
import { AUFTRAG_KANONE } from '../server/kriegswaffen.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Paket 4: PzH beschützen und Konvoi begleiten – Start, Erfolg, Scheitern', async () => {
  begrenzungZuruecksetzen();
  assert.ok(AUFTRAG_ARTEN.includes('beschuetzen') && AUFTRAG_ARTEN.includes('konvoi'), 'im Wechsel und im Testmenü');
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben, fr = raum.gegner.front; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 2, auftragPause: 10, auftragHalten: 1, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 });
    raum.einst.aufgabenBelohnung = 1;
    raum.gegner.t = 1e9; const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { f?.(); raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    const neu = art => { A.liste = []; A.pausen = []; const q = A.ziehen(art); assert.ok(q, art + ' gestartet'); return q; };
    const leeren = () => { for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id); };
    const kaputt = g => { let n = 0; while (!g.platt && n < 20) { raum.fahr.plattmachen(g, 2, true); n++; } return n; };   // RPG-7: 5–10 Treffer
    const funk = re => bis(() => meldung.some(m => re.test(m)), 2000);

    // ---- PzH beschützen ----
    let q = neu('beschuetzen'); const pzh = q.d.fz;
    assert.equal(pzh.art, 'pzh'); const j = -jenseits(fr, pzh);
    assert.ok(j >= BESCHUETZEN.lage[0] / 1.6 && j <= BESCHUETZEN.lage[1] * 1.6, 'diesseits der Linie: ' + j);
    assert.ok(Math.hypot(q.ort.x - pzh.x, q.ort.z - pzh.z) < 1, 'Marke an der PzH'); assert.match(q.text, /Panzerung 100 %/);
    assert.ok(await funk(/Neuer Auftrag: Feindliche Infanterie mit Panzerabwehr/));
    Object.assign(l, { x: pzh.x + 8, z: pzh.z }); l.queue.length = 0; A.t = 1; takt(1.2);
    assert.equal(q.d.phase, 'schutz', 'Zeit läuft, wenn ein Spieler da ist'); assert.match(q.text, /noch \d:\d\d$/);
    q.d.welle = 0.05; A.t = 1; takt(1.2);
    assert.ok(q.d.trupps.length >= 1, 'Welle greift an');
    const rpg = raum.gegner.soldaten('n').filter(z => q.d.trupps.includes(z.trupp) && GEGNER_WAFFEN[GEGNER[z.soldat].waffe].rakete);
    assert.ok(rpg.length >= 1, 'mindestens ein Panzerschütze'); assert.ok(await funk(/greift die Panzerhaubitze bei Pkt \d{4} an/));
    // der Panzerschütze schießt auf die PzH, wenn er sie sieht
    const kol = raum.welt.kollision, schuss = [], alt = raum.zombies.feindRakete; raum.zombies.feindRakete = (z, ziel) => schuss.push(ziel);
    let platz = null;
    for (let w = 0; w < 64 && !platz; w++) { const e = 30 + (w % 4) * 10, x = pzh.x + Math.sin(w * 0.7) * e, z = pzh.z + Math.cos(w * 0.7) * e; if (!kol.blockiert(x, z, 1) && kol.sichtfrei(x, z, pzh.x + (x - pzh.x) / e * 6.7, pzh.z + (z - pzh.z) / e * 6.7, 0)) platz = { x, z }; }
    if (platz) {
      Object.assign(rpg[0], platz); q.d.rpg.set(rpg[0].id, 0); A.t = 1; takt(0.6, () => Object.assign(rpg[0], platz));
      assert.ok(schuss.some(p => Math.hypot(p.x - pzh.x, p.z - pzh.z) < 1), 'RPG auf die PzH');
    }
    raum.zombies.feindRakete = alt;
    // Treffer in die Seite: Panzerung in % in der Anzeige
    q.d.schon = 0; (q.d.besucht ??= new WeakSet()).add(pzh);   // 26.12. Schonzeit vorbei; Kanonen der KI wirken auf Auftragsfahrzeuge nur mit AUFTRAG_KANONE
    raum.kriegswaffen.panzerTreffer({ g: pzh, f: pzh }, 35 / AUFTRAG_KANONE, [Math.cos(pzh.w), 0, -Math.sin(pzh.w)], null);
    A.t = 1; takt(0.6); assert.match(q.text, /Panzerung 50 %/);
    q.d.t = q.d.soll - 0.2; A.t = 1; takt(1.2);
    assert.ok(q.ok, 'gehalten: erfüllt'); assert.ok(await funk(/Auftrag erfüllt: Schützt die Panzerhaubitze/));
    // Scheitern: PzH zerstört
    leeren(); q = neu('beschuetzen'); assert.notEqual(q.d.fz, pzh, 'zweite PzH aus dem Vorrat');
    raum.fahr.plattmachen(q.d.fz, 2); A.t = 1; takt(0.6);
    assert.ok(!A.liste.includes(q), 'weg'); assert.ok(await funk(/Auftrag gescheitert: Schützt die Panzerhaubitze.* – Die Panzerhaubitze ist zerstört/));

    // ---- Konvoi begleiten ----
    leeren(); Object.assign(l, { x: o.x, z: o.z }); q = neu('konvoi'); let K = q.d.K;
    assert.equal(K.glieder.length, 3, 'drei Unimogs'); assert.ok(K.glieder.every(g => g.art === 'unimog' && g.nr >= 900 && g.kolonne?.K === K));
    assert.ok(K.bahn.lang >= KONVOI.strecke[0] * 0.8, 'mehrere hundert Meter: ' + Math.round(K.bahn.lang)); assert.ok(jenseits(fr, q.d.ziel) < -30, 'Ziel diesseits');
    assert.ok(q.d.hinterhalte.length >= 1 && q.d.hinterhalte.every(h => raum.gegner.soldaten('n').some(z => z.trupp === h.t)), 'Hinterhalt am Weg');
    assert.ok(await funk(/Neuer Auftrag: Ein Konvoi bringt Nachschub nach Pkt \d{4}/));
    // ohne Begleitung: wartet
    const lead = () => K.glieder[0], weg = () => { const g = lead(), w = g.w + Math.PI / 2; Object.assign(l, { x: g.x + Math.sin(w) * 90, z: g.z + Math.cos(w) * 90 }); };
    const s0 = K.s; A.t = 1; takt(2, weg);
    assert.equal(K.s, s0, 'steht ohne Begleitung'); assert.match(q.text, /^Konvoi wartet auf Begleitung – nach Pkt \d{4}$/);
    const dabei = () => Object.assign(l, { x: lead().x + 6, z: lead().z });
    A.t = 1; const spur = []; takt(4, () => { dabei(); spur.push(K.s); });
    const schritte = spur.slice(1).map((v, i) => v - spur[i]).filter(d => d > 0);   // 10.12. flüssig: jeder 0,1-s-Takt rückt ein Stück vor, keine 0,5-s-Sprünge
    assert.ok(schritte.length >= 20 && Math.max(...schritte) < 0.5, 'flüssig: ' + schritte.length + ' Schritte, größter ' + Math.max(...schritte).toFixed(2));
    assert.ok(K.s > s0 + 3, 'fährt mit Begleitung: ' + (K.s - s0)); assert.match(q.text, /^Begleitet den Konvoi/); assert.ok(q.f > 0 || K.s / K.bahn.lang < 0.01);
    assert.ok(Math.hypot(q.ort.x - lead().x, q.ort.z - lead().z) < 8, 'Marke am Lkw');
    leeren(); const boden0 = raum.boden.liste.size; K.s = K.bahn.lang - 1; A.t = 1; takt(3, dabei);   // 3 s: der Sprung ans Ende lässt den Lkw erst einen Takt ohne Begleitung
    assert.ok(q.ok, 'Ziel erreicht: erfüllt'); assert.ok(raum.boden.liste.size > boden0 && q.d.abgeladen.length, 'Nachschub abgeladen');
    assert.ok(K.glieder.every(g => !g.kolonne && !g.platt), 'Lkw frei'); assert.ok(await funk(/Konvoi am Ziel bei Pkt \d{4}: Nachschub liegt am Boden bereit/));
    // Scheitern: Lkw zerstört (bei zweien fährt erst der andere weiter)
    leeren(); Object.assign(l, { x: o.x, z: o.z }); q = neu('konvoi'); K = q.d.K;
    if (K.glieder.length > 1) {
      const [g1, g2] = K.glieder, n = kaputt(g1); assert.ok(n >= 5 && n <= 10, '5–10 Treffer: ' + n); assert.ok(await funk(/⚠ Lkw getroffen – hält noch \d+ Treffer aus/)); A.t = 1; takt(0.6, dabei);
      assert.ok(A.liste.includes(q) && K.glieder.length === 2 && K.glieder[0] === g2, 'die übrigen fahren weiter'); assert.ok(await funk(/Ein Lkw des Konvois ist zerstört/));
    }
    {   // RPG-7 der Feinde (über die echte Einschlag-Rechnung): nur ein Treffer
      const g = K.glieder[0], n0 = g.aushalten.n, y = raum.welt.gelaende.terrainAn(g.x, g.z) + 1;
      raum.kriegswaffen.einschlag({ wd: GEGNER_WAFFEN.rpg7.rakete, b: { punkt: [g.x, y, g.z], fz: { g, f: g }, art: 'fz' }, d: [1, 0, 0], von: null, seite: 'n' });
      assert.ok(!g.platt && g.aushalten.n === n0 + 1, 'Feind-RPG zählt einen Treffer'); l.lp = 100; l.unten = false;
    }
    for (const g of K.glieder) { assert.equal(raum.fahr.plattmachen(g, 0), false, 'nicht überrollbar'); assert.ok(raum.fahr.plattmachen(g, 2) && g.platt, 'Panzerfaust/Kanone: sofort zerstört'); }
    A.t = 1; takt(0.6);
    assert.ok(!A.liste.includes(q), 'weg'); assert.ok(await funk(/Auftrag gescheitert: .*Konvoi.* – (Der Lkw ist|Die Lkw des Konvois sind) zerstört/));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
