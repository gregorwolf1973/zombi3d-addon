// 0.82.0 Panzerkolonne: taucht außer Sicht auf ihrer Seite auf, fährt über die Straßen heran, hält, Infanterie sitzt ab, Bordwaffen feuern, lässt sich zerstören
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { KOLONNE, ZUG } from '../server/kolonne.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
// feste Zufallsfolge für alle Systeme des Raums: Wegwahl, Startknoten, Streuung wiederholbar
const festerZufall = (raum, seed) => { const r = mulberry32(seed); for (const v of Object.values(raum)) if (v && typeof v === 'object' && typeof v.rnd === 'function' && !Object.getOwnPropertyDescriptor(Object.getPrototypeOf(v), 'rnd')?.get) v.rnd = r; };

test('Einstellung: Panzerkolonne alle 360 s im Krieg', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.kolonne, 360);
});

test('Panzerkolonne: Anfahrt über die Straße, Halt, Absitzen, Feuer, Zerstörung', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = [], kn = []; a.onMessage('funk', m => meldung.push(m[0])); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision;
    festerZufall(raum, 1234); raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    // Anna steht an einer Straße mit freiem Umfeld, 30–120 m vor der Linie
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -30 && jenseits(f, q) > -120 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; };
    const bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'kn') kn.push(m); return bc(n, m, ...r); };
    let treffer = 0; const sg = raum.spielerGetroffen.bind(raum); raum.spielerGetroffen = (id, ...r) => { if (id === a.sessionId) treffer++; return sg(id, ...r); };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); if (bisDa?.()) return true; } return false; };
    stellen(); takt(0.5);
    const t0 = Date.now(), K = raum.kolonnen.starten('n', l, [250, 550]); const ms = Date.now() - t0;
    assert.ok(K, 'Kolonne gestartet'); assert.equal(K.glieder.length, ZUG.n.length); assert.ok(ms < 1500, 'Wegsuche ' + ms + ' ms');
    assert.ok(K.glieder.every(g => Math.hypot(g.x - l.x, g.z - l.z) > 120), 'außer Sicht weit weg');
    assert.ok(jenseits(f, K.glieder[0]) > 0, 'auf der Seite N');
    for (let i = 1; i < K.glieder.length; i++) assert.ok(Math.abs(Math.hypot(K.glieder[i].x - K.glieder[i - 1].x, K.glieder[i].z - K.glieder[i - 1].z) - KOLONNE.abstand) < 8, 'Abstand');
    const nah = () => Math.min(...K.glieder.map(g => Math.hypot(g.x - l.x, g.z - l.z)));
    if (nah() > 320) { await new Promise(r => setTimeout(r, 300)); assert.ok(!meldung.some(m => /Panzerkolonne/.test(m)), 'fern: keine Warnung (Gregor 8.12.)'); }
    takt(90, () => nah() < 280); takt(0.2);
    await bis(() => meldung.some(m => /Panzerkolonne aus Nordost/.test(m)), 2000); assert.equal(meldung.filter(m => /Panzerkolonne/.test(m)).length, 1, 'genau einmal'); assert.ok(meldung.some(m => /Panzerkolonne aus Nordost! 2 × T-90/.test(m)), meldung.join(' | '));
    const vorher = Math.hypot(K.glieder[0].x - l.x, K.glieder[0].z - l.z);
    assert.ok(takt(120, () => K.phase === 'kampf'), 'Halt: ' + K.phase + ' s=' + K.s.toFixed(0) + '/' + K.bahn.lang.toFixed(0));
    const nachher = Math.hypot(K.glieder[0].x - l.x, K.glieder[0].z - l.z);
    assert.ok(nachher < vorher - 30, `näher gekommen: ${vorher.toFixed(0)} → ${nachher.toFixed(0)}`);
    assert.ok(raum.gegner.soldaten('n').length >= 5, 'Infanterie abgesessen: ' + raum.gegner.soldaten('n').length);
    assert.ok(raum.gegner.panzer().filter(p => p.seite === 'n').length >= 2, 'Soldaten der Bundeswehr sehen die Panzer');
    // Feuer (wenn sie Anna sehen): sonst rücken sie weiter vor
    // 0.85.5 Anna allein: die Kanone des T-72 schweigt; erst eine Gruppe (Anna + zwei Soldaten) lohnt den Schuss
    takt(25, () => kn.length > 0); assert.equal(kn.filter(k => k[1] === 0).length, 0, 'kein Kanonenschuss auf Einzelne');
    raum.gegner.trupp(raum.gegner.spieler('bw'), 2, 0, false, false, 'bw', { x: o.x + 3, z: o.z + 2 });
    takt(100, () => kn.length >= 3);
    console.log(`   Kolonne: ${vorher.toFixed(0)} → ${nachher.toFixed(0)} m, Phase ${K.phase}, Schüsse ${kn.length}, Treffer bei Anna ${treffer}, Wegsuche ${ms} ms`);
    assert.ok(kn.length > 0, 'feuert: Phase ' + K.phase + ' vor ' + K.vorruecken + ' s=' + K.s.toFixed(0) + '/' + K.bahn.lang.toFixed(0) + ' Abstand ' + Math.hypot(K.glieder[0].x - l.x, K.glieder[0].z - l.z).toFixed(0));
    // Zerstörung: Panzerfausttreffer in die Seite
    for (const g of K.glieder) for (let i = 0; i < 4; i++) raum.kriegswaffen.panzerTreffer({ g, f: g }, 60, [Math.cos(g.w), 0, -Math.sin(g.w)], null);
    assert.ok(K.glieder.every(g => g.platt), 'alle zerstört');
    takt(0.2); assert.ok(!raum.kolonnen.liste.includes(K), 'Kolonne aufgelöst');
    raum.kolonnen.neuStart(); assert.ok(K.glieder.every(g => !g.kolonne && g.x > 1e5), 'Neustart räumt ab');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.85.5 Kanone: nicht auf Einzelne, nur auf Fahrzeuge und Gruppen', async () => {
  const { lohnt } = await import('../server/kolonne.mjs');
  const einer = { x: 0, z: 0 }, fz = { x: 50, z: 0, fz: {} };
  assert.equal(lohnt(einer, [einer, fz]), false, 'einzelner Soldat');
  assert.equal(lohnt(einer, [einer, { x: 3, z: 0 }, fz]), false, 'zwei');
  assert.equal(lohnt(einer, [einer, { x: 3, z: 0 }, { x: 0, z: 5 }]), true, 'Gruppe aus dreien');
  assert.equal(lohnt(fz, [fz]), true, 'Fahrzeug');
});
