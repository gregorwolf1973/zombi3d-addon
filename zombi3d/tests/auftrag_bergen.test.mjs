// 22.12. Auftrag „Leopard bergen“ (server/auftraege.mjs): Liegeplatz nahe der Front, Büffel fährt hin, kuppelt nach 60 s an und schleppt zurück; zweiter Büffel,
// Leopard zerstört, Frist, mehrmals hintereinander – gegen den echten Server, auf beiden Karten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { BERGEN, FRIST } from '../server/auftraege.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { TEIL, SCHLEPP, kupplungsAbstand } from '../gemeinsam/schleppen.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function spiel(level, f) {
  begrenzungZuruecksetzen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bergen-')), datei = path.join(dir, 'e.json');
  fs.writeFileSync(datei, JSON.stringify({ level, spielart: { art: 'gefecht' } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: datei, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, bots: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {}; raum.gegner.t = 1e9; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 1, auftragPause: 1e6, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, auftragFrist: 30 });
    const o = raum.welt.start[0];
    const setze = p => { Object.assign(l, { x: p.x, z: p.z, ebene: 0 }); l.queue.length = 0; };
    const soldaten = () => { for (const z of [...raum.zombies.liste.values()]) if (z.soldat) raum.zombies.liste.delete(z.id); raum.gegner.trupps.length = 0; };
    const bueffel = () => raum.fahr.liste.filter(g => g.art === 'bueffel' && g.x < 1e5 && !g.platt);
    const weg = () => { for (const q of A.liste) A.arten()[q.art]?.aufraeumen?.(q.d, A); A.liste = []; A.pausen = [1e6]; soldaten(); };
    const neu = () => { weg(); setze(o); let q = null; for (let v = 0; v < 6 && !q; v++) q = A.ziehen('bergen'); assert.ok(q, 'Auftrag gestartet'); return q; };
    // der Spieler läuft unverwundbar neben dem Büffel (nebenher = Begleitung), Feinde werden entfernt
    const takt = (sek, q, { begleiten = true, feinde = false, bis: ende } = {}) => {
      for (let i = 0; i < sek * 10 && !ende?.(); i++) {
        const g = q?.d.g; if (begleiten && g && g.x < 1e5 && l.fz == null) setze({ x: g.x + 12, z: g.z + 12 });
        if (!feinde) soldaten();
        raum.schritt(0.1); l.lp = 100; l.unten = false;
      }
    };
    setze(o); takt(1.5);
    await f({ raum, l, A, o, setze, takt, weg, neu, soldaten, bueffel, a });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
}
const offen = (A, q) => A.liste.includes(q) && !q.ok;

for (const level of ['geretsried', 'koenigsdorf']) test(`${level}: Leopard bergen – Erfolg, zweimal hintereinander`, { timeout: 600000 }, () => spiel(level === 'geretsried' ? undefined : level, async t => {
  const { raum, A, takt, neu, bueffel } = t, fr = raum.gegner.front;
  for (let runde = 0; runde < 2; runde++) {
    const q = neu(), d = q.d, leo = d.leo;
    const h = -jenseits(fr, leo); assert.ok(h >= BERGEN.lage[0] - 1 && h <= BERGEN.lage[1] + 1, 'nahe der Front, eigene Seite: ' + h.toFixed(0));
    assert.ok(leo.liegt && !leo.klasse, 'liegengeblieben, nicht besteigbar'); assert.ok(d.ort, 'Zielmarke');
    // 24.12. Gregor: „der gelbe Zylinder muss auf dem Bergepanzer sein … der Leo steht mitten auf der Straße“
    assert.ok(Math.hypot(d.ort.x - d.g.x, d.ort.z - d.g.z) < 1, 'gelbe Säule steht auf dem Büffel'); assert.ok(leo.teile & TEIL.KETTE, 'gerissene Kette');
    if (leo.teile & TEIL.FEST) assert.ok(Math.hypot(leo.x - d.halt.x, leo.z - d.halt.z) > 4, 'steckt neben der Straße, nicht auf der Bahn des Büffels');
    const s0 = { x: d.g.x, z: d.g.z };
    takt(5, q, { begleiten: false }); // ohne Begleitung wartet er
    assert.equal(d.wartet, Math.hypot(t.l.x - d.g.x, t.l.z - d.g.z) > BERGEN.begleit);
    let t0 = raum.zombies.zeit;
    takt(500, q, { bis: () => d.phase === 'kuppeln' }); assert.equal(d.phase, 'kuppeln', `angekommen (${Math.round(d.K?.s ?? -1)}/${Math.round(d.hin.lang)} m)`);
    const sollAn = d.hin.lang / BERGEN.tempo; assert.ok(raum.zombies.zeit - t0 < sollAn * 1.5 + 20, 'ohne Hängenbleiben');
    assert.ok(Math.hypot(d.g.x - s0.x, d.g.z - s0.z) > 40);
    takt(20, q); assert.ok(d.g.teile & TEIL.KRAN && d.g.teile & TEIL.SCHILD, 'Kran aus, Schild unten'); assert.ok(d.t > 5 && d.t < 30, 'Fortschritt ' + d.t);
    assert.ok(q.text.includes('Ankuppeln'));
    takt(60, q, { bis: () => d.phase === 'rueck' }); assert.equal(d.phase, 'rueck'); assert.equal(d.g.schlepp, leo); assert.equal(d.g.teile & (TEIL.KRAN | TEIL.SCHILD), 0);
    let vmax = 0, abstand = 0;
    t0 = raum.zombies.zeit;
    takt(600, q, { bis: () => { vmax = Math.max(vmax, Math.abs(d.g.v)); if (d.g.schlepp && Math.abs(d.g.v) > 0.5) abstand = Math.max(abstand, kupplungsAbstand(d.g, leo)); return q.ok; } });
    assert.ok(q.ok, `übergeben (${d.K ? Math.round(d.K.s) + '/' + Math.round(d.K.bahn.lang) : 'ohne Bahn'} m, Ziel ${Math.hypot(d.g.x - d.ziel.x, d.g.z - d.ziel.z).toFixed(0)} m)`);
    assert.ok(vmax <= SCHLEPP.vmax && vmax > 1); assert.ok(abstand < SCHLEPP.stange + 0.05, 'Stange starr ' + abstand);
    assert.ok(!leo.liegt && leo.klasse === 'panzer' && !leo.gezogenVon && leo.x < 1e5, 'Leopard gehört den Spielern'); assert.equal(leo.teile & (TEIL.FEST | TEIL.KETTE), 0, 'instand gesetzt: Kette wieder drauf');
    const g = d.g, hier = { x: g.x, z: g.z }; for (let i = 0; i < 8; i++) { t.setze({ x: g.x + 8, z: g.z + 8 }); takt(1, null); } assert.ok(g.x < 1e5, 'in Sicht bleibt er'); assert.ok(Math.hypot(g.x - hier.x, g.z - hier.z) > 8, 'fährt weg');
    t.setze({ x: g.x + 2000, z: g.z + 2000 }); takt(5, null); assert.ok(g.x > 1e5 && !g.schema, 'Büffel außer Sicht verschwunden');
  }
}));

test('Büffel zerstört → zweiter; beide zerstört, Leopard zerstört, Frist → gescheitert und aufgeräumt', { timeout: 600000 }, () => spiel(undefined, async t => {
  const { raum, A, takt, neu, bueffel, setze } = t;
  const zerstoeren = g => { g.aushalten = undefined; delete g.aushalten; raum.fahr.plattmachen(g, 2); };
  const sauber = d => { assert.ok(d.leo.x > 1e5 && !d.leo.schema, 'Leopard zurück im Vorrat'); assert.equal(bueffel().length, 0, 'Büffel zurück'); };
  // zweiter Büffel kommt und schafft es
  let q = neu(), d = q.d; takt(20, q); const erster = d.g; zerstoeren(erster); takt(1, q);
  assert.equal(d.phase, 'ersatz'); assert.ok(offen(A, q)); takt(BERGEN.ersatz + 2, q); assert.equal(d.phase, 'anfahrt'); assert.ok(d.g && !d.g.platt && d.g.x < 1e5);
  takt(500, q, { bis: () => d.phase === 'kuppeln' }); takt(90, q, { bis: () => d.phase === 'rueck' }); assert.equal(d.phase, 'rueck');
  takt(40, q); zerstoeren(d.g); takt(1, q); assert.ok(!offen(A, q), 'beide zerstört'); sauber(d);
  // Leopard zerstört
  q = neu(); d = q.d; takt(5, q); raum.fahr.plattmachen(d.leo, 2); takt(1, q); assert.ok(!offen(A, q)); assert.match(d.fehl, /Leopard/); sauber(d);
  // Frist
  raum.einst.truppen.auftragFrist = 1; q = neu(); d = q.d; setze({ x: d.leo.x + FRIST.nah + 300, z: d.leo.z });
  takt(70, q, { begleiten: false }); assert.ok(!offen(A, q), 'Frist'); assert.match(d.fehl, /Zeit/); sauber(d);
  // danach wieder möglich
  raum.einst.truppen.auftragFrist = 30; q = neu(); assert.ok(q.d.g.x < 1e5);
  // „erledigen“ aus dem Testmenü
  A.erledigen(); takt(1, q); assert.ok(q.ok); assert.equal(q.d.leo.klasse, 'panzer');
}));

test('Spieler fährt selbst, steigt wieder aus, kuppelt rückwärts an; Angriff und Feind am Büffel halten an', { timeout: 600000 }, () => spiel(undefined, async t => {
  const { raum, l, takt, neu, setze, a } = t;
  const q = neu(), d = q.d; takt(20, q);
  const g = d.g, p = raum.fahr.platzNeben(g); setze(p); a.send('einsteigen', g.k); assert.ok(await bis(() => l.fz === g.k), 'eingestiegen');
  takt(2, q, { begleiten: false }); assert.ok(!g.kolonne, 'der Spieler fährt'); const x = g.x; takt(2, q, { begleiten: false }); assert.equal(g.x, x);
  raum.fahr.aussteigen(l.sid ?? [...raum.lauf.keys()][0]); takt(8, q); assert.ok(g.kolonne && g.x !== x, 'fährt allein weiter');
  takt(500, q, { bis: () => d.phase === 'kuppeln' }); takt(25, q);
  const soll = d.t; takt(5, q, { feinde: true, bis: () => false }); assert.ok(raum.gegner.trupps.length || soll >= 30, 'Angriff');
  const z = [...raum.zombies.liste.values()].find(z => z.soldat && z.seite === 'n');
  if (z) { z.x = g.x + 3; z.z = g.z; const vor = d.t; takt(0.6, q, { feinde: true }); assert.ok(d.t - vor <= 0.1, 'Feind am Büffel: ruht'); }
}));
