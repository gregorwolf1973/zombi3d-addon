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

// 23.12. Gregor: „der N-Panzer T80? fährt mitten durch die wracks“ – mehrere Wracks hintereinander, zwei Fahrzeuge: früher wich nur das erste Wrack dem ersten Fahrzeug
test('Mehrere Wracks hintereinander: jedes Fahrzeug schiebt jedes Wrack weg, keines fährt hindurch', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {}); await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false });
    l.suUnsterblich = true; raum.kolonnen.feinde = () => []; for (let i = 0; i < 10; i++) raum.schritt(0.05);
    const K = raum.kolonnen.starten('n', l, [350, 600], ['t80', 't80']); assert.ok(K && K.glieder.length === 2, 'zwei Panzer'); K.vorruecken = true;
    raum.kolonnen.vorbei = () => false; raum.kolonnen.umfahren = () => false;
    const wracks = raum.fahr.liste.filter(q => q.wrack && ['t80', 'unimog', 'btr82'].includes(q.art) && q.x > 1e5).slice(0, 4), s0 = K.s + 60;
    wracks.forEach((g, i) => { const s1 = s0 + i * 9, [x, z] = bahnPunkt(K.bahn, s1), w = bahnWinkel(K.bahn, s1), v = (i % 2 ? 1 : -1) * 0.6; raum.fahr.wrackStellen(g, x + Math.cos(w) * v, z - Math.sin(w) * v, w + Math.PI / 2 * (i % 2)); });
    const tief = (f, g) => { let n = 0; for (let a = -0.4; a <= 0.41; a += 0.1) for (const b of [-0.35, 0, 0.35]) { const x = f.x + Math.sin(f.w) * a * f.l + Math.cos(f.w) * b * f.b, z = f.z + Math.cos(f.w) * a * f.l - Math.sin(f.w) * b * f.b; if (abstandZurHuelle(g, x, z) <= 0) n++; } return n / 27; };
    let drin = 0, schlimm = 0; const glieder = [...K.glieder];
    for (let i = 0; i < 240 * 20 && K.s < s0 + 75; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; for (const f of glieder) for (const g of wracks) if (!f.platt) { const t = tief(f, g); schlimm = Math.max(schlimm, t); if (t > 0.12) drin++; } }
    console.log(`   ${wracks.length} Wracks: größte Überdeckung ${(schlimm * 100).toFixed(0)} %, Takte darin ${drin}, K.s ${K.s.toFixed(0)}/${(s0 + 75).toFixed(0)}`);
    assert.equal(drin, 0, 'kein Fahrzeug steckt in einem Wrack'); assert.ok(K.s >= s0 + 75, 'beide kommen durch');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
