// 20.12. Gregor: „Der Konvoi fährt auch durch Wracks oder Autos.“ Harte Fahrzeuge (Lkw, Bus, Anhänger) halten jede Kolonne auf; Pkw walzen nur Kettenfahrzeuge platt,
// Radfahrzeuge fahren daran vorbei (server/kolonne.mjs imWeg, KETTE in gemeinsam/fahrzeuge.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { bahnPunkt, bahnWinkel } from '../server/strassennetz.mjs';
import { abstandZurHuelle } from '../server/fahren.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function lauf(fz, art) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {});
    await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false });
    l.suUnsterblich = true; raum.kolonnen.feinde = () => [];
    if (raum.verkehr) raum.verkehr.schritt = () => {};
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (bisDa?.()) return true; } return false; };
    takt(0.5);
    const K = raum.kolonnen.starten('n', l, [350, 600], [fz]); assert.ok(K, 'Kolonne'); K.vorruecken = true;
    const sB = K.s + 60, [bx, bz] = bahnPunkt(K.bahn, sB), wB = bahnWinkel(K.bahn, sB);
    const g = raum.fahr.liste.find(q => q.art === art && !q.zivil && !q.platt && !q.insassen.length && !q.kolonne && q.x < 1e5); assert.ok(g, 'abgestelltes Fahrzeug ' + art);
    raum.fahr.wrackSchieben(g, bx, bz, wB);
    let drin = 0, gesehen = false;
    takt(150, () => {
      if (K.hin?.o === g || K.eng?.o === g) gesehen = true;
      if (!g.platt) for (const f of K.glieder) if (!f.platt && abstandZurHuelle(g, f.x, f.z) <= 0) drin++;
      return K.s > sB + 25;
    });
    console.log(`   ${fz} gegen ${art}: gesehen ${gesehen}, platt ${!!g.platt}, K.s ${K.s.toFixed(0)}/${sB.toFixed(0)}, mitten drin ${drin}`);
    return { gesehen, platt: !!g.platt, drin, vorbei: K.s > sB + 25 };
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}

test('Lkw auf der Bahn: Kettenfahrzeug fährt nicht hindurch', async () => { const r = await lauf('t80', 'iveco'); assert.ok(r.gesehen); assert.equal(r.drin, 0); assert.ok(r.vorbei); });
test('Pkw auf der Bahn: Kettenfahrzeug walzt ihn platt', async () => { const r = await lauf('t80', 'golf'); assert.ok(r.platt); assert.ok(r.vorbei); });
test('Pkw auf der Bahn: Radfahrzeug fährt vorbei statt darüber', async () => { const r = await lauf('kamaz', 'golf'); assert.ok(r.gesehen); assert.ok(!r.platt, 'nicht platt'); assert.equal(r.drin, 0); assert.ok(r.vorbei); });
