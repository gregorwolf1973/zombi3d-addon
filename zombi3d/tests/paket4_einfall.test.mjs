// Paket 4 (Gregor 7.12.): Angriffe über 2–3 Einfallstraßen statt immer derselben, Linie 120 m, Panzer im feindlichen Hinterland (Bereitstellungsräume),
// zweites Safehouse im Lager am Kaufland
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { einfallStrassen } from '../server/einfall.mjs';
import { imSafehouse } from '../server/ansteckung.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Einstellung: Demarkationslinie 120 m', () => { const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.linie, 120); });

test('Einfallstraßen, Kolonnen über verschiedene Straßen, Bereitstellungsräume, zweites Safehouse', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    // Einfallstraßen: mindestens drei innerhalb von 450 m entlang der Linie um das Safehouse
    const E = einfallStrassen(raum.welt, f), nah = E.filter(e => Math.abs(e.t) < 450);
    assert.ok(nah.length >= 3, 'Einfallstraßen nahe dem Safehouse: ' + E.map(e => Math.round(e.t)).join(', '));
    for (const e of E) assert.ok(Math.abs(jenseits(f, e)) < 12, 'liegt auf der Linie');
    // Kolonnen auf Anna am Safehouse: über mindestens zwei verschiedene Einfallstraßen, die Bahn führt durch die gewählte
    const st = raum.welt.start[0]; l.x = st.x; l.z = st.z; l.queue.length = 0;
    const genutzt = new Set();
    for (let i = 0; i < 6; i++) {
      raum.kolonnen.neuStart();
      const K = raum.kolonnen.starten('n', l, [250, 550]); if (!K) continue;
      const e = raum.kolonnen.einfallLetzt?.n; assert.ok(e, 'Einfallstraße gewählt'); genutzt.add(e);
      let nahe = Infinity; for (let s = 0; s <= K.bahn.lang; s += 3) { const q = raum.kolonnen.pose({ ...K, s }, 0); nahe = Math.min(nahe, Math.hypot(q.x - e.x, q.z - e.z)); }
      assert.ok(nahe < 15, 'Bahn über die Einfallstraße: ' + nahe.toFixed(1));
    }
    assert.ok(genutzt.size >= 2, 'verschiedene Einfallstraßen: ' + genutzt.size);
    raum.kolonnen.neuStart();
    // Bereitstellungsräume: Panzer jenseits der Linie, bemannt in Stellung; Kolonnen holen sie nicht weg
    raum.einst.truppen.ziele = true; raum.bereitstellung.neuStart(); raum.bereitstellung.schritt(0.05);
    const lage = raum.bereitstellung.lage(); assert.ok(lage.length >= 1, 'Bereitstellungsraum');
    for (const R of lage) { assert.ok(R.tief > 120, 'tief im Feindgebiet: ' + R.tief); assert.ok(R.fz.includes('t80'), 'Kampfpanzer dabei: ' + R.fz); }
    const bereit = raum.fahr.liste.filter(g => g.bereit); assert.ok(bereit.length >= 2);
    for (const g of bereit) { assert.ok(jenseits(f, g) > 120, 'Fahrzeug jenseits'); assert.ok(g.kolonne?.K.bleibt, 'bemannt, hält die Stellung'); }
    const K2 = raum.kolonnen.starten('n', l, [250, 550]); assert.ok(K2, 'Kolonne trotzdem');
    assert.ok(K2.glieder.every(g => !g.bereit), 'keine Fahrzeuge aus der Bereitstellung');
    assert.ok(bereit.every(g => jenseits(f, g) > 120 && !g.platt), 'Bereitstellung steht noch');
    // zweites Safehouse: im Lager am Kaufland aufstehen, dort keine Ansteckung
    raum.einst.truppen.stuetzpunkt = true; for (let i = 0; i < 40 && !raum.stuetzpunkt.aufgebaut; i++) raum.stuetzpunkt.schritt(0.5);
    const S = raum.stuetzpunkt; assert.ok(S.aufgebaut, 'Stützpunkt steht'); const m = S.safe;
    l.x = m.x + 60; l.z = m.z; raum.neustart(a.sessionId, l);
    assert.ok(Math.hypot(l.x - m.x, l.z - m.z) < 18, 'im Lager aufgestanden: ' + Math.hypot(l.x - m.x, l.z - m.z).toFixed(1));
    assert.ok(imSafehouse(raum, l), 'Lager zählt als Safehouse');
    l.x = st.x + 30; l.z = st.z + 10; raum.neustart(a.sessionId, l);
    assert.ok(Math.hypot(l.x - st.x, l.z - st.z) < 30, 'nahe der Kirche: an der Kirche');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
