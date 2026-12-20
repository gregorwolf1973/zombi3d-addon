// 19.12. Gregor: „Die Feindpanzer fahren einfach durch die Wracks der alten Panzer – sie sollen drum herum fahren oder sie wegschieben.“
// Ein Wrack aus einem Reserveplatz (wrack: true, wie nach dem Laden des Spielstands) liegt quer auf der Bahn einer Feindkolonne:
// die Kolonne sieht es (voraus), fährt nie mitten hindurch und kommt vorbei – außen herum oder indem sie es zur Seite schiebt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { bahnPunkt, bahnWinkel } from '../server/strassennetz.mjs';
import { abstandZurHuelle } from '../server/fahren.mjs';
import { SCHIEBEN } from '../server/kolonne.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function lauf(quer, sperren) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {});
    await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false });
    l.suUnsterblich = true; raum.kolonnen.feinde = () => [];
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (bisDa?.()) return true; } return false; };
    takt(0.5);
    const K = raum.kolonnen.starten('n', l, [350, 600], ['t80']); assert.ok(K, 'Kolonne');
    K.vorruecken = true;
    if (sperren) raum.kolonnen.vorbei = () => false, raum.kolonnen.umfahren = () => false;   // kein Platz daneben: nur Schieben hilft
    const sB = K.s + 60, [bx, bz] = bahnPunkt(K.bahn, sB), wB = bahnWinkel(K.bahn, sB);
    const g = raum.fahr.liste.find(q => q.wrack && q.art === 't80' && q.x > 1e5); assert.ok(g, 'freier Wrackplatz');
    raum.fahr.wrackStellen(g, bx, bz, wB + (quer ? Math.PI / 2 : 0));
    assert.ok(g.platt && g.klasse == null && g.nr === undefined, 'Wrack wie aus dem Spielstand');
    const lead = K.glieder[0], x0 = g.x, z0 = g.z; let drin = 0, gesehen = false, geschoben = false;
    takt(150, () => {
      if (K.hin?.o === g || K.eng?.o === g) gesehen = true;
      if (K.schieb?.o === g) geschoben = true;
      for (const f of K.glieder) if (!f.platt && abstandZurHuelle(g, f.x, f.z) <= 0) drin++;
      return K.s > sB + 25;
    });
    const weg = Math.hypot(g.x - x0, g.z - z0);
    console.log(`   quer ${quer}, gesperrt ${sperren}: gesehen ${gesehen}, geschoben ${geschoben} (${weg.toFixed(1)} m), K.s ${K.s.toFixed(0)}/${sB.toFixed(0)}, mitten im Wrack ${drin}`);
    assert.ok(gesehen, 'die Kolonne sieht das Wrack');
    assert.equal(drin, 0, 'kein Fahrzeug fährt mitten durch das Wrack');
    assert.ok(K.s > sB + 25, 'die Kolonne kommt am Wrack vorbei: ' + K.s.toFixed(0) + ' / ' + sB.toFixed(0));
    if (sperren) { assert.ok(geschoben && weg > 1.5, 'ohne Platz daneben wird das Wrack geschoben: ' + weg.toFixed(1) + ' m'); assert.ok(!K.schieb, 'Schieben endet'); }
    return { lead };
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}

test('Wrack auf der Bahn: die Kolonne sieht es und fährt herum, nie hindurch', async () => { await lauf(true, false); });
test('Wrack auf der Bahn ohne Platz daneben: wird im Schritttempo zur Seite geschoben', async () => { assert.ok(SCHIEBEN.tempo < 3); await lauf(true, true); });
