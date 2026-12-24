// 13.12. Gregor: Großangriffe brechen an wechselnden Stellen der ganzen Front ein (truppen.gaOrt), Funk und Auftragsliste nennen den Pkt (server/grossangriff.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { frontQuer } from '../gemeinsam/front.mjs';
import { EINBRUCH, VERSPRENGT } from '../server/grossangriff.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Einstellung: Einbruch „meist irgendwo an der Front“ ist die Vorgabe', () => { const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.gaOrt, 'gemischt'); });

test('Großangriff bricht an wechselnden Stellen ein, Pkt in Funk und Auftragsliste', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), funk = [];
    a.onMessage('*', (typ, m) => { if (typeof m === 'string' && m.includes('Großangriff')) funk.push(m); else if (typeof m?.text === 'string' && m.text.includes('Großangriff')) funk.push(m.text); });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, G = raum.grossangriff;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    const st = raum.welt.start[0]; l.x = st.x; l.z = st.z; l.queue.length = 0;
    const lauf = wo => { raum.einst.truppen.gaOrt = wo; const aus = [];
      for (let i = 0; i < 5; i++) {
        G.lauf = null; raum.kolonnen.neuStart(); if (!G.starten()) continue;
        const e = G.eintrag(); assert.ok(e && /Pkt \d{4}/.test(e.text) && e.ort && e.r === EINBRUCH.r, 'Eintrag: ' + JSON.stringify(e));
        assert.ok(raum.aufgaben.ausgabe().some(x => x.id === 'einbruch'), 'in der Auftragsliste');
        aus.push({ pkt: G.lauf.pkt, d: Math.hypot(G.lauf.mitte.x - l.x, G.lauf.mitte.z - l.z), q: frontQuer(f, G.lauf.mitte) });
      }
      return aus;
    };
    const fern = lauf('front'); console.log('front:', fern.map(o => `${o.pkt} ${Math.round(o.d)} m`).join(' · '));
    assert.ok(fern.length >= 3, 'Angriffe gestartet: ' + fern.length);
    assert.ok(fern.some(o => o.d > 450), 'auch weit weg vom Spieler');
    assert.ok(new Set(fern.map(o => o.pkt)).size >= 3, 'verschiedene Stellen');
    for (let i = 1; i < fern.length; i++) assert.ok(Math.abs(fern[i].q - fern[i - 1].q) > EINBRUCH.abstand * 0.6, 'nicht zweimal hintereinander dieselbe Gegend');
    const nah = lauf('nah'); console.log('nah:', nah.map(o => `${o.pkt} ${Math.round(o.d)} m`).join(' · '));
    assert.ok(nah.length && nah.every(o => o.d < 750), 'nahe beim Spieler');
    // 24.12. Gregor „25 von 26 – und nun?“: Der letzte Versprengte hält den Angriff nicht mehr offen, der Zielpunkt zeigt auf ihn
    const L = G.lauf; assert.ok(L); for (const s of L.stellen) for (const g of G.kraefte(s).fz) g.platt = true;
    const mann = L.stellen.flatMap(s => G.kraefte(s).mann); assert.ok(mann.length > 6, 'Soldaten ' + mann.length); for (const z of mann.slice(1)) z.tot = true;
    G.verfolgen(1); assert.equal(G.lauf, L); const e = G.eintrag(); assert.ok(Math.hypot(e.ort[0] - mann[0].x, e.ort[1] - mann[0].z) < 0.2, 'Zielpunkt am letzten Mann'); assert.equal(e.z - e.f, 1);
    for (let i = 0; i < VERSPRENGT.s + 1 && G.lauf; i++) G.verfolgen(1); assert.equal(G.lauf, null, 'abgewehrt, obwohl einer lebt'); assert.ok(!mann[0].tot && G.ruhe > 0);
    G.lauf = null; G.melden(); assert.ok(!raum.aufgaben.ausgabe().some(x => x.id === 'einbruch'), 'nach dem Angriff weg');
    await bis(() => funk.some(t => /bricht bei Pkt \d{4} ein/.test(t)), 3000).catch(() => {});
    assert.ok(funk.some(t => /bricht bei Pkt \d{4} ein/.test(t)), 'Funk nennt den Pkt: ' + funk.slice(0, 2).join(' | '));
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
