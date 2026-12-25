// 0.99.113 Gegenwehr gegen Kampffahrzeuge bei Aufträgen (server/gegenwehr.mjs): Warnung, dann Trupps mit fester Zahl Panzerschützen; aus = nichts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { gegenwehr, GW } from '../server/gegenwehr.mjs';
import { readFileSync } from 'node:fs';
import { SCHWARM, AUFTRAG_ARTEN } from '../server/auftraege.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Gegenwehr: Trupps gegen den Leopard am Auftragsziel', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {};
    const f = raum.fahr.liste.find(g => g.art === 'leopard'), k = raum.fahr.liste.indexOf(f), o = raum.welt.start[0];
    Object.assign(f, { x: o.x, z: o.z, platt: false }); Object.assign(l, { x: o.x, z: o.z, fz: k });
    const d = { ort: { x: o.x + 200, z: o.z } }; A.offene = () => [{ d }]; A.dt = 1; A.rnd = (() => { let n = 1; return () => (n = (n * 16807) % 2147483647) / 2147483647; })();
    const trupps = () => new Set(raum.gegner.soldaten('n').map(z => z.trupp)).size;
    raum.einst.truppen.gegenwehr = 0; gegenwehr(A); assert.equal(d.gw, undefined, 'aus');
    raum.einst.truppen.gegenwehr = 1; const vorher = trupps();
    gegenwehr(A); assert.equal(trupps(), vorher, 'erst nur Warnung');
    for (let i = 0; i <= GW.warnung; i++) gegenwehr(A);
    const neu = A.gwTrupps; assert.equal(neu.length, GW.arten.leopard.trupps, 'zwei Trupps');
    const rpg = raum.gegner.soldaten('n').filter(z => z.trupp === neu[0].trupp && GEGNER_WAFFEN[GEGNER[z.soldat].waffe].rakete);
    assert.equal(rpg.length, GW.arten.leopard.rpg);
    assert.ok(await bis(() => meldung.some(m => /Panzerabwehr setzt sich/.test(m)), 2000));
    assert.equal(raum.drohnen.ki.liste.length, 0, 'erste Drohne erst nach 30 s');
    for (let i = 0; i < 600; i++) gegenwehr(A);
    assert.equal(raum.drohnen.ki.liste.length, 1, 'immer nur eine Drohne je Fahrzeug');
    assert.ok(A.gwTrupps.length <= GW.hoechstens, 'Höchstzahl');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Auftrag Drohnenschwarm: drei Wellen, Skyranger wartet auf Besatzung, Drohnen treffen und lassen sich abschießen', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 1, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gegenwehr: 0 });
    raum.gegner.t = 1e9; Object.assign(l, raum.welt.start[0], { ebene: 0 }); raum.schritt(0.1);
    A.liste = []; A.pausen = []; const q = A.ziehen('drohnen'); assert.ok(q, 'gestartet');
    const pzh = q.d.fz, ki = raum.drohnen.ki; assert.equal(pzh.art, 'pzh'); if (q.d.sky) assert.equal(q.d.sky.flakAus, true);
    Object.assign(l, { x: pzh.x + 8, z: pzh.z }); raum.drohnen.abwehr = () => null;
    const takt = sek => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    takt(SCHWARM.erste + 2); assert.equal(ki.liste.length, SCHWARM.wellen[0], 'erste Welle');
    const d = ki.fliegend()[0].d, o = [d.x, d.y, d.z - 20];
    assert.equal(ki.beschuss(l, o, [0, 0, 1], 100), 1); assert.equal(ki.beschuss(l, o, [0, 0, 1], 100), 2, 'abgeschossen');
    takt(55); assert.ok(raum.fahr.liste.includes(pzh) && !/100 %/.test(q.text), 'Treffer an der PzH: ' + q.text);
    for (let i = 0; i < 200 && !q.ok && A.liste.includes(q); i++) { for (const p of [...ki.liste]) ki.weg(p.sid); takt(1); }
    assert.ok(q.ok, 'erfüllt: ' + q.text); if (q.d.sky) assert.equal(q.d.sky.flakAus, false);
    for (let i = 0; i < 12; i++) {   // 0.99.115 der Vorrat läuft nicht leer, jeder Auftrag steht im Testmenü
      const art = i % 2 ? 'beschuetzen' : 'drohnen'; A.platzMachen(art); assert.ok(A.ziehen(art), `${art} beim ${i + 1}. Mal`); takt(0.5);
    }
    A.platzMachen('raeumen'); const R = A.ziehen('raeumen'); assert.ok(R, 'Stellungen räumen'); takt(1);
    assert.equal(R.d.stellungen.length, 3); assert.equal(R.d.fz?.art, 'puma');
    const leute = raum.gegner.soldaten('n').filter(z => R.d.stellungen.some(p => p.t === z.trupp));
    assert.equal(leute.filter(z => GEGNER_WAFFEN[GEGNER[z.soldat].waffe].rakete).length, 3, 'eine RPG je Stellung');
    for (const z of leute) raum.zombies.liste.delete(z.id);
    A.t = 1; takt(1.2); assert.ok(R.ok, 'geräumt: ' + R.text);
    const menue = readFileSync(new URL('../client/sumenue.mjs', import.meta.url), 'utf8');
    for (const art of AUFTRAG_ARTEN) assert.ok(menue.includes(`'auftrag:${art}'`), art + ' im Menü');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
