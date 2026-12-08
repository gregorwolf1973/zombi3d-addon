// 0.80.0 Feindliche Aufklärungsdrohne: Anflug, Kreisen mit Funkwarnung, im Versteck kein Feuer, im Freien Einschießen + Feuerwalze, Abschuss mit dem Gewehr
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { AUFKL, SCHLAG, ART } from '../server/aufklaerung.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Einstellung: Aufklärungsdrohne alle 360 s im Krieg, 0 = aus', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.aufklaerung, 360);
});

test('Aufklärungsdrohne: kreist, warnt, ruft Artillerie auf Sichtbare, nicht ins Haus, lässt sich abschießen', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = [], ad = [], cd = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('funk', m => meldung.push(m[0])); /* 0.99.23 Funk mit Ort */ a.onMessage('cd', k => cd.push(k)); a.onMessage('ad', m => ad.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufklaerung; A.beginn = -1e9;   // 0.99.11 ohne Schonzeit
    raum.takten = () => {}; raum.flak.schritt = () => {};   // 0.89.0 die Skyranger an den Posten würden sie sonst abschießen (eigener Test: flak.test.mjs)
    const frei = offenerPlatz(15), k = raum.welt.kollision, innen = raum.welt.innen;
    let haus = null; for (let r = 5; r < 300 && !haus; r += 3) for (let w = 0; w < 6.28 && !haus; w += 0.2) { const x = frei.x + Math.sin(w) * r, z = frei.z + Math.cos(w) * r; if (innen.hausAn(x, z) >= 0 && !k.blockiert(x, z, 0.4)) haus = { x, z }; }
    assert.ok(haus, 'Haus gefunden');
    let o = haus; const stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; };
    const takt = (sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); jeTakt?.(); } };
    stellen(); raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    assert.equal(A.liste.length, 0, 'in Tests aus');
    // im Haus: sie kreist, aber es kommt kein Feuer
    const d = A.starten('n'); assert.ok(d); assert.equal(d.ziel, a.sessionId);
    takt(20); assert.equal(d.phase, 'kreisen', 'angekommen');
    assert.ok(Math.abs(Math.hypot(d.x - l.x, d.z - l.z) - AUFKL.radius) < 8 && d.y - raum.welt.gelaende.terrainAn(d.x, d.z) > 50, 'kreist hoch über ihr');
    await bis(() => meldung.some(m => /Feinddrohne über euch/.test(m)), 2000); assert.ok(meldung.some(m => /Feinddrohne über euch/.test(m)), 'Funkwarnung');
    const n0 = raum.einschlaege.liste.length; takt(AUFKL.beob + AUFKL.vorlauf + 5); assert.equal(raum.einschlaege.liste.length, n0, 'im Haus: kein Feuer');
    // im Freien: Einschießen, dann Walze um ihre Stelle
    o = { x: haus.x, z: haus.z }; for (let r = 3; r < 200; r += 2) { const p = [0, 1.57, 3.14, 4.71].map(w => ({ x: haus.x + Math.sin(w) * r, z: haus.z + Math.cos(w) * r })).find(q => innen.hausAn(q.x, q.z) < 0 && !k.blockiert(q.x, q.z, 1)); if (p) { o = p; break; } }
    // 0.92.1 (Gregor): kein Einschießen mehr; vorher Funk „Volle Deckung! Granateinschlag!“, dann alle Granaten im Umkreis ART.festR um die gemeldete Stelle
    takt(AUFKL.beob + 1, () => meldung.some(m => /Volle Deckung/.test(m)));
    await bis(() => meldung.some(m => /Volle Deckung! Granateinschlag!/.test(m)), 2000); assert.ok(meldung.some(m => /Volle Deckung! Granateinschlag!/.test(m)), 'Funk vor dem Schlag');
    takt(AUFKL.vorlaufFest[0] + 4 - 1); assert.equal(raum.einschlaege.liste.length, n0, '0.99.4 erst nach dem Countdown');
    await bis(() => cd.length >= 6, 2000); assert.deepEqual(cd, [8, 5, 4, 3, 2, 1], '0.99.4 Countdown bis 1');
    takt(AUFKL.vorlaufFest[1] - AUFKL.vorlaufFest[0] + 1 + SCHLAG.walzeS + 1);   // 0.91.2 eine Salve = SCHLAG.salve Granaten (0.93.0: 10)
    await bis(() => cd.length >= 7, 2000); assert.equal(cd[6], 0, 'Einschlag gemeldet');
    const walze = raum.einschlaege.liste.slice(-SCHLAG.salve); assert.equal(raum.einschlaege.liste.length - n0, SCHLAG.salve, 'nur die Walze, kein Einschießen');
    assert.ok(walze.every(e => Math.hypot(e[0] / 100 - l.x, e[2] / 100 - l.z) <= ART.festR + 1), 'Walze im Umkreis 30 m um ihre Stelle');
    // Abschuss: drei Treffer mit dem Gewehr
    waffeGeben(l, 'gewehr');
    for (let i = 0; i < AUFKL.treffer; i++) {
      l.w.feuerT = 0; l.w.nachladenT = 0; l.aufT = 0; const p = l.w.plaetze[l.w.aktiv]; if (p) p.mag = 30;
      const auge = raum.welt.gelaende.hoeheAn(l.x, l.z, 0) + 1.5, v = [d.x - l.x, d.y - auge, d.z - l.z], n = Math.hypot(...v);
      schiessen(raum, a.sessionId, [l.x, auge, l.z, ...v.map(q => q / n), 1, 0], () => 0.5);
    }
    assert.ok(d.faellt > 0, 'getroffen: ' + d.treffer);
    takt(15); assert.equal(A.liste.length, 0, 'abgestürzt');
    await bis(() => ad.length && ad.at(-1).length === 0, 2000); assert.deepEqual(ad.at(-1), [], 'Clients: keine Drohne mehr');
    assert.ok(meldung.some(m => /Feinddrohne vernichtet/.test(m)));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
