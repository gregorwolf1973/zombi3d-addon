// 0.99.45 Paket B: Aufträge mit echtem Widerstand (Zerstören gesichert + Schützenpanzer, Halten aus zwei Richtungen, Abholen mit Hinterhalt,
// Gefangene mit mehr Wachen und Verstärkung bei Alarm) und Runden mit Steigerung (server/aufgaben.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { AufgabenSystem } from '../server/aufgaben.mjs';
import { WIDERSTAND, mannZahl } from '../server/auftraege.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Runden: nach 5 erfüllten Aufträgen Runde 2 – mehr Gegner, kürzere Abstände; neue Werte aus der Verwaltung und ein neues Spiel', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; const einst = laufzeit(w), T0 = { ...einst.truppen };
  assert.deepEqual([T0.rundeAuftraege, T0.rundeSteigerung], [5, 25]);
  const gesendet = [], raum = { einst, clients: [{ sessionId: 'a', send: (t, m) => gesendet.push(m) }], lauf: new Map() };
  const A = Object.create(AufgabenSystem.prototype); Object.assign(A, { raum, runde: 1, erfuellt: 0, tObj: null, tRunde: 0, liste: [], geaendert: false });
  A.verschaerfen(); assert.equal(einst.truppen.grund, T0.grund, 'Runde 1: wie eingestellt');
  for (let i = 0; i < 4; i++) A.rundeZaehlen(); assert.equal(A.runde, 1); assert.deepEqual(A.rundeEintrag(), { id: 'runde', sym: '🎖️', text: 'Runde 1: erfüllte Aufträge bis zur nächsten', f: 4, z: 5, ok: 0 });
  A.rundeZaehlen(); assert.equal(A.runde, 2); assert.ok(gesendet.some(m => /Lage verschärft sich: Runde 2/.test(m)), 'Funk');
  const T = einst.truppen;
  assert.equal(T.jeSpieler, Math.round(T0.jeSpieler * 1.25)); assert.equal(T.kolonne, Math.round(T0.kolonne / 1.25)); assert.equal(T.grossangriff, Math.round(T0.grossangriff / 1.25));
  for (let i = 0; i < 10; i++) A.rundeZaehlen(); assert.equal(A.runde, 4); assert.equal(T.trupp, T0.trupp + 1, 'Trupps alle zwei Runden einen Mann größer');
  assert.ok(T.kolonne >= 90 && T.einschlag >= 45, 'Untergrenzen');
  // Verwaltung setzt neue Werte (neues Objekt): die Runde gilt darauf
  einst.truppen = { ...T0, kolonne: 600 }; A.verschaerfen(); assert.equal(einst.truppen.kolonne, Math.round(600 / 1.75));
  // neues Spiel: wieder wie eingestellt
  const B = Object.create(AufgabenSystem.prototype); Object.assign(B, { raum, runde: 1, erfuellt: 0, tObj: null, tRunde: 0 }); B.verschaerfen(); assert.equal(einst.truppen.kolonne, 600);
});

test('Aufträge mit Widerstand: Wachen am Ziel und Schützenpanzer, Halten aus zwei Richtungen, Hinterhalt beim Abholen, Verstärkung bei Alarm', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 2, auftragPause: 10, auftragHalten: 1, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 });
    raum.gegner.t = 1e9; const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });
    const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; f?.(); } };
    const neu = art => { A.liste = []; A.pausen = []; const q = A.ziehen(art); assert.ok(q, art + ' gestartet'); return q; };
    const leeren = () => { for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id); };
    const im = t => raum.gegner.soldaten('n').filter(z => z.trupp === t).length;

    let q = neu('zerstoeren');
    assert.ok(q.d.wachen >= WIDERSTAND.zerstWache[0] && q.d.wachen <= WIDERSTAND.zerstWache[1], 'Wachen: ' + q.d.wachen);
    assert.ok(raum.gegner.soldaten('n').every(z => Math.hypot(z.x - q.ort.x, z.z - q.ort.z) < 20) && q.d.wache.art === 'hinterhalt', 'liegen beim Ziel auf der Lauer');
    q.d.t = WIDERSTAND.btrNach + 1; A.t = 1; takt(1.2);
    assert.ok(q.d.btr === false || (q.d.btr && Math.hypot(q.d.btr.x - q.ort.x, q.d.btr.z - q.ort.z) < 100), 'Schützenpanzer beim Ziel'); if (q.d.btr) assert.ok(await bis(() => meldung.some(m => /Schützenpanzer verstärkt/.test(m)), 2000));

    leeren(); q = neu('halten'); Object.assign(l, { x: q.ort.x, z: q.ort.z }); l.queue.length = 0; q.d.welle = 0.05; A.t = 1; takt(1.2);
    assert.ok(q.d.trupps.length === 2, 'zwei Trupps zugleich: ' + q.d.trupps.length);
    const [t1, t2] = q.d.trupps, m1 = raum.gegner.soldaten('n').filter(z => z.trupp === t1), m2 = raum.gegner.soldaten('n').filter(z => z.trupp === t2);
    assert.ok(Math.hypot(m1[0].x - m2[0].x, m1[0].z - m2[0].z) > 60, 'aus zwei Richtungen'); assert.ok(m1.length >= mannZahl(raum.aufgaben, raum.einst.truppen.trupp + 1), 'je einer stärker (allein entsprechend weniger)');

    leeren(); Object.assign(l, { x: o.x, z: o.z }); q = neu('abholen'); assert.ok(q.d.hinterhalt && im(q.d.hinterhalt) >= 3, 'Hinterhalt gelegt');

    leeren(); q = neu('gefangene'); assert.ok(q.d.wachenStart >= WIDERSTAND.gefWache[0]); const vorher = raum.gegner.trupps.length;
    raum.gegner.soldaten('n').find(z => z.trupp === q.d.wachen).tot = true; A.t = 1; takt(1.2);
    assert.ok(q.d.alarm, 'Alarm'); assert.ok(raum.gegner.trupps.length > vorher && raum.gegner.trupps.at(-1).punkt === q.d.ort, 'Verstärkung marschiert auf den Ort');
    assert.ok(await bis(() => meldung.some(m => /Alarm bei Pkt \d{4}/.test(m)), 2000));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
