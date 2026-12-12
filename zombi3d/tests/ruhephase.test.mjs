// 0.99.85 Paket 4: Ruhephase nach einem Großangriff (server/grossangriff.mjs ruheStarten/ruhtN; gegner, kolonne, aufklaerung, einschlag halten sich daran)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Ruhephase: nach dem abgewehrten Großangriff Funk, keine neuen Trupps der Seite N und keine Uhr bis zum nächsten Angriff; danach Funk „vorbei“', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), funk = [];
    a.onMessage('funk', m => funk.push(Array.isArray(m) ? m[0] : m)); a.onMessage('meldung', m => funk.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), G = raum.grossangriff; raum.takten = () => {}; raum.flak.schritt = () => {};
    raum.einst.truppen = { ...raum.einst.truppen, auftraege: false, gaRuhe: 30, grossangriff: 600, einschlag: 0, kolonne: 0, aufklaerung: 0, haeuser: 0, grund: 0, jeSpieler: 0, hoechstens: 0, gaMann: 4 };
    const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });
    const takt = sek => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    assert.ok(G.starten() > 0, 'Großangriff gestartet'); const L = G.lauf;
    for (const st of L.stellen) { for (const g of st.K?.glieder ?? []) g.platt = true; const tr = new Set(st.trupps); for (const z of raum.zombies.liste.values()) if (tr.has(z.trupp)) z.tot = true; }
    L.gegen = { fehl: true };   // Gegenstoß gilt als gelaufen
    takt(0.3);
    assert.equal(G.lauf, null); assert.equal(G.ruhe > 29, true, 'Ruhe läuft: ' + G.ruhe); assert.ok(G.ruhtN());
    assert.ok(await bis(() => funk.some(t => /Großangriff abgewehrt.*Etwa 1 min Ruhe/.test(t)), 2000), JSON.stringify(funk.slice(-3)));
    // in der Ruhe: Trupps der Seite N bleiben aus, die Uhr zum nächsten Großangriff steht
    raum.einst.truppen.grund = 8; raum.einst.truppen.hoechstens = 20; raum.gegner.t = 0; const t0 = G.t;
    takt(10); assert.equal(raum.gegner.soldaten('n').filter(z => !z.stellung && !z.streife && !z.tot).length, 0, 'keine neuen Trupps'); assert.equal(G.t, t0, 'Uhr steht');
    takt(21); assert.equal(G.ruhe, 0); assert.ok(!G.ruhtN());
    assert.ok(await bis(() => funk.some(t => /Die Ruhe ist vorbei/.test(t)), 2000));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
