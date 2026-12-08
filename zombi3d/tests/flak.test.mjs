// 0.89.0 Puma und Skyranger: an den Bundeswehrposten fahrbar aufgestellt, im Testmenü holbar; der Skyranger schießt Aufklärer und FPV-Drohnen der Seite N ab,
// besetzt schießt er nicht von selbst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, befehl } from '../server/superuser.mjs';
import { FAHRZEUGE, TURM, FAHRKLASSE, ZIELARTEN, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { FLAK } from '../server/flak.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Tabelle: Puma und Skyranger sind Bundeswehr-Ziele, fahrbar, mit Turm (Skyranger steil)', () => {
  for (const art of ['puma', 'skyranger']) { assert.ok(FAHRZEUGE[art] && ZIELARTEN.includes(art) && zielSeite(art) === 'bw' && FAHRKLASSE[art] && TURM[art], art); }
  assert.ok(TURM.skyranger.rohrMax > 1.2, 'Flugabwehr richtet hoch');
});

test('Server: Posten bekommen Puma und Skyranger, Testmenü holt sie, Skyranger schießt Aufklärer und FPV-Drohne ab', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), kn = [], meldung = [];
    a.onMessage('kn', m => kn.push(m)); a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(20); const stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; l.lp = 100; l.unten = false; };
    const takt = (sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); stellen(); if (jeTakt?.()) return true; } return false; };
    stellen(); takt(0.5);
    // an den Posten
    const posten = raum.welt.grenze.posten, da = art => raum.fahr.liste.filter(f => f.art === art && f.x < 1e5);
    for (const art of ['puma', 'skyranger']) {
      const fs = da(art); assert.ok(fs.length >= 1 && fs.length <= posten.length, `${art} an Posten: ${fs.length}`);
      for (const f of fs) { assert.equal(f.klasse, FAHRKLASSE[art], 'fahrbar'); assert.ok(posten.some(p => Math.hypot(p.x - f.x, p.z - f.z) <= 72), 'nahe am Posten'); }
      assert.ok(raum.fahr.liste.some(f => f.art === art && f.x > 1e5), 'eines bleibt als Ziel übrig');
    }
    // Testmenü: Skyranger in die Nähe holen (fahrbar)
    const vor = new Set(da('skyranger'));
    l.su = true; assert.equal(befehl(raum, { sessionId: a.sessionId }, { befehl: 'fahrzeug', art: 'skyranger' }), null, 'Testmenü');
    const sky = da('skyranger').find(f => !vor.has(f)) ?? da('skyranger').find(f => Math.hypot(f.x - l.x, f.z - l.z) < 95);
    assert.ok(sky && Math.hypot(sky.x - l.x, sky.z - l.z) < 95, 'Skyranger in der Nähe');
    assert.equal(sky.klasse, 'lkw');
    // Aufklärer der Seite N über der Spielerin: der Skyranger dreht hoch und holt ihn herunter
    const A = raum.aufklaerung, d = A.starten('n'); assert.ok(d, 'Aufklärer gestartet');
    let maxRohr = 0;
    const ok = takt(90, () => { maxRohr = Math.max(maxRohr, sky.rohr); return d.faellt > 0; });
    assert.ok(ok, `Aufklärer abgeschossen (Treffer ${d.treffer}, Schüsse ${kn.filter(m => m[0] === sky.k).length})`);
    assert.ok(maxRohr > 0.4, 'Rohr steil: ' + maxRohr.toFixed(2));
    await bis(() => kn.some(m => m[0] === sky.k && m[8] === 0), 2000); assert.ok(kn.some(m => m[0] === sky.k), 'Leuchtspur an die Clients');
    takt(20);   // abgestürzt
    // FPV-Drohne eines N-Spielers 60 m neben dem Skyranger in 30 m Höhe
    l.seite = 'n'; l.drohnen = 2; assert.ok(raum.drohnen.start(a.sessionId), 'Drohne gestartet');
    const dr = l.drohne, boden = raum.welt.gelaende.terrainAn(sky.x, sky.z); Object.assign(dr, { x: sky.x + 45, z: sky.z + 40, y: boden + 30, v: 0 });
    const weg = takt(40, () => { if (l.drohne) Object.assign(l.drohne, { x: sky.x + 45, z: sky.z + 40, y: boden + 30, v: 0, t: 0 }); return !l.drohne; });
    assert.ok(weg, 'FPV-Drohne abgeschossen'); assert.ok(raum.flak.abschuesse >= 2, 'Zähler ' + raum.flak.abschuesse);
    // besetzt: kein Selbstfeuer (Spielerin der Bundeswehr sitzt drin, Drohne einer N-Spielerin wäre Ziel)
    l.seite = 'bw'; sky.insassen = ['x']; const n0 = kn.filter(m => m[0] === sky.k).length;
    raum.flak.schritt(0.05); assert.equal(sky.flak, false, 'besetzt: Turm gehört dem Schützen');
    assert.equal(kn.filter(m => m[0] === sky.k).length, n0); sky.insassen = [];
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
