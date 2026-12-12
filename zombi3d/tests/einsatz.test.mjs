// 0.99.81 Paket 1 „Einsatz mit Ende“ (server/einsatz.mjs): letzte Runde → Endkampf (verstärkter Großangriff) → Sieg → Abschlussbild → neues Spiel; Niederlage, wenn alle am Boden liegen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { NIEDERLAGE } from '../server/einsatz.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Einsatz: nach der letzten Runde Endkampf, zerschlagen = Sieg mit Abschlussbild und neuem Spiel; alle am Boden = Niederlage', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), abschluss = [], aufgaben = [];
    a.onMessage('abschluss', m => abschluss.push(m)); a.onMessage('aufgaben', m => aufgaben.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), E = raum.einsatz; raum.takten = () => {}; raum.flak.schritt = () => {};
    raum.einst.truppen = Object.assign({ ...raum.einst.truppen }, { auftraege: true, auftragPause: 1e6, rundeAuftraege: 1, siegRunden: 2, siegNeu: 5, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gaStellen: 2, gaT80: 1, gaBtr: 1, gaMann: 4 });
    raum.gegner.t = 1e9; const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); f?.(); } };
    assert.ok(E.an, 'Einsatzende an');

    // Runde 1 → 2 (letzte), dann Endkampf statt Runde 3
    raum.aufgaben.rundeZaehlen(); assert.equal(raum.aufgaben.runde, 2);
    assert.match(raum.aufgaben.rundeEintrag().text, /^Runde 2 von 2: erfüllte Aufträge bis zum Endkampf$/);
    raum.aufgaben.rundeZaehlen(); assert.equal(raum.aufgaben.runde, 2, 'keine dritte Runde'); assert.equal(E.phase, 'endkampf'); assert.equal(raum.aufgaben.soll(), 0, 'keine neuen Aufträge');

    // der Endkampf startet einen verstärkten Großangriff an der größten Zahl Stellen
    takt(1, () => { l.lp = 100; l.unten = false; });
    assert.ok(E.lauf && raum.grossangriff.lauf === E.lauf && E.lauf.endkampf, 'Großangriff des Endkampfs läuft');
    assert.equal(E.lauf.stellen.length, 2, 'alle Stellen');
    const t80 = E.lauf.stellen.flatMap(st => st.K?.glieder ?? []).filter(g => g.art === 't80').length;
    assert.ok(t80 >= 2 || E.lauf.stellen.some(st => !st.K), 'je Stelle ein Kampfpanzer mehr: ' + t80);
    assert.ok(await bis(() => aufgaben.at(-1)?.[0]?.text?.startsWith('Endkampf: letzten Großangriff abwehren'), 2000), 'Anzeige: ' + JSON.stringify(aufgaben.at(-1)?.[0]));

    // Angreifer ausschalten → Sieg
    for (const st of E.lauf.stellen) {
      for (const g of st.K?.glieder ?? []) g.platt = true;
      const tr = new Set(st.trupps); for (const z of raum.zombies.liste.values()) if (tr.has(z.trupp)) z.tot = true;
    }
    takt(0.5, () => { l.lp = 100; l.unten = false; });
    assert.equal(E.phase, 'sieg');
    assert.ok(await bis(() => abschluss.length === 1, 2000)); const m = abschluss[0];
    assert.equal(m.titel, '🎖️ Sieg!'); assert.ok(m.sieg && m.krieg && /zerschlagen/.test(m.text)); assert.equal(m.neuIn, 5);
    assert.equal(m.punkte.find(z => z[0] === 'Anna')?.[7], 1, 'Spalte Sieg gezählt');

    // nach siegNeu s ein neues Spiel: Runde 1, Einsatz läuft wieder
    takt(5.5, () => { l.lp = 100; l.unten = false; });
    assert.equal(E.phase, 'laeuft'); assert.equal(raum.aufgaben.runde, 1); assert.equal(raum.grossangriff.lauf, null);

    // Niederlage: der einzige Spieler liegt am Boden, niemand der Bundeswehr steht
    l.unten = true; l.lp = 0; l.untenSek = 0;
    takt(NIEDERLAGE.allein - 0.5, () => { l.unten = true; }); assert.equal(E.phase, 'laeuft', 'noch nicht');
    takt(1, () => { l.unten = true; }); assert.equal(E.phase, 'niederlage');
    assert.ok(await bis(() => abschluss.length === 2, 2000)); assert.equal(abschluss[1].titel, '💀 Niederlage'); assert.equal(abschluss[1].sieg, false);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
