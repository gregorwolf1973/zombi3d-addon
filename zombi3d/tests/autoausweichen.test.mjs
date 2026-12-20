// 20.12.: Zivilautos fahren bei festem Hindernis über die Wiese vorbei (Bogen zurück auf die Bahn) oder geben auf: Insassen steigen aus, einige stehen ratlos herum.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { bahnWinkel, bahnPunkt } from '../server/strassennetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

let server, raum, sr, sid;
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, fahr_schluessel: false, menschen: 0, zivilautos: 4, verwandlung: 60 } });
  raum = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Zeuge' }); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  sr = matchMaker.getLocalRoomById(raum.roomId); sid = raum.sessionId;
  sr.setSimulationInterval(() => {}, 1e8); sr.zombies.nachschubAn = false;
});
after(async () => { await raum?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const takte = (n, vor = () => {}) => { for (let i = 0; i < n; i++) { vor(i); sr.schritt(0.05); } };
const civ = () => sr.verkehr.autos.map(k => sr.fahr.liste[k]);
function buehne() {
  sr.zombies.liste.clear(); sr.menschen.liste.clear(); sr.verkehr.abraeumen(); sr.fahr.neuStart(); sr.menschen.nachschub = []; sr.menschen.weitT = 1e9;
  const l = sr.lauf.get(sid); sr.fahr.aussteigen(sid, true); l.x = -200; l.z = 200; l.schutzT = 1e9; l.lp = 100; l.unten = false;
}
// Ein Auto auf gerader Bahn (≥ 90 m), davor 20 m weiter eine Reihe fester Sperr-Fahrzeuge quer über die Fahrbahn. Breit = so viele, dass kein Umweg bleibt.
// Für den Umweg-Test wird eine Stelle gesucht, an der er frei ist (Stelle sonst von Häusern/Zäunen eingeengt); keine andere Route (Sackgasse).
function aufbau(breit, mitWeg) {
  for (let versuch = 0; versuch < 40; versuch++) {
    buehne(); sr.verkehr.aufstellen();
    const sperren = sr.fahr.liste.filter(g => !FAHRZEUGE[g.art].zivil && !g.insassen.length).slice(0, 9);
    for (const f of civ()) {
      const c = f.zivil; if (!c.bahn || c.bahn.lang < 90) continue;
      const w = bahnWinkel(c.bahn, 24); if (Math.abs(w - bahnWinkel(c.bahn, 0)) > 0.1) continue;
      const br = Math.max(...sperren.map(g => FAHRZEUGE[g.art].b)) + 0.1, anz = breit ? 9 : 3, lage = [0, 1, -1, 2, -2, 3, -3, 4, -4].slice(0, anz);
      const [bx, bz] = bahnPunkt(c.bahn, 20);
      lage.forEach((i, n) => sr.verkehr.versetzen(sperren[n], bx - Math.cos(w) * i * br, bz + Math.sin(w) * i * br, w));
      const s0 = c.s, q0 = c.quer; c.s = 5; c.quer = 0; const weg = sr.verkehr.umwegSuchen(f, []); c.s = s0; c.quer = q0;
      if (!breit && !weg) continue; if (breit && weg) continue;
      for (const g of civ()) if (g !== f) g.zivil.pause = 1e9;
      sr.verkehr.neueRoute = () => false;
      return { f, c, sperren: sperren.slice(0, anz), w };
    }
  }
  return null;
}
const nachher = () => { delete sr.verkehr.neueRoute; };

// Je Szene kann der Rückwärtsweg zu kurz sein (Haus, anderes Auto hinten): dann gibt das Auto auf – bis zu vier Szenen probieren
test('Hindernis quer auf der Straße: Auto fährt über die Wiese vorbei, nie durch ein Hindernis, und kehrt auf die Bahn zurück', { timeout: 200000 }, () => {
  let ok = false, melde = '';
  for (let szene = 0; szene < 4 && !ok; szene++) {
    const a = aufbau(false); assert.ok(a, 'Teststelle gefunden'); const { f, c, sperren } = a;
    let umweg = false, drin = 0, n = 0, maxQuer = 0, ende = 0;
    takte(1100, () => {
      if (!f.zivil) return; if (c.umweg) { umweg = true; maxQuer = Math.max(maxQuer, Math.abs(c.quer)); n++; if (!fahrzeugFrei(sr.welt.kollision, f.art, f.k, f.x, f.z, f.w)) drin++; }
      else if (umweg) ende = Math.max(ende, c.s);
    });
    nachher();
    if (!umweg) { melde = 'kein Umweg'; continue; }
    assert.equal(drin, 0, `nie in einem Hindernis: ${drin}/${n}`);   // immer, auch bei abgebrochenem Umweg
    const mx = sperren.reduce((a, g) => a + g.x, 0) / sperren.length, mz = sperren.reduce((a, g) => a + g.z, 0) / sperren.length;
    const vorbei = (f.x - mx) * Math.sin(a.w) + (f.z - mz) * Math.cos(a.w) > 10;   // weit hinter den Sperren, in Fahrtrichtung
    melde = `Umweg gefahren, aber nicht vorbei (quer ${maxQuer.toFixed(1)}, Ende ${ende})`;
    if (vorbei && !c.umweg && maxQuer > 3 && fahrzeugFrei(sr.welt.kollision, f.art, f.k, f.x, f.z, f.w)) ok = true;
  }
  assert.ok(ok, melde);
});

test('Umweg meidet Wald und Holz (kein Befahren der Bodenarten), sehr steil nicht', () => {
  const v = sr.verkehr, bei = sr.welt.boden.bei.bind(sr.welt.boden);
  const a = aufbau(false); assert.ok(a, 'Teststelle'); const { f, c } = a;
  c.s = 5; c.quer = 0; assert.ok(v.umwegSuchen(f, []), 'vorher ein Weg');
  sr.welt.boden.bei = () => 'wald';   // überall Wald: kein Umweg
  try { assert.equal(v.umwegSuchen(f, []), null); } finally { sr.welt.boden.bei = bei; nachher(); }
});

test('Kein Weg (Sperre über die ganze Breite): Auto bleibt stehen, Insassen steigen aus, ein Teil steht ratlos herum', { timeout: 120000 }, () => {
  const a = aufbau(true); assert.ok(a, 'Teststelle'); const { f } = a;
  const l = sr.lauf.get(sid); sr.einst.menschen.flucht = 100;
  const rnd = sr.verkehr.rnd; sr.verkehr.rnd = () => 0.5;   // mehrere Insassen, einer davon ratlos
  let leute = [], steht = 0;
  takte(1700, () => { l.x = f.x + 30; l.z = f.z + 30; if (!f.zivil && !leute.length) leute = [...sr.menschen.liste.values()]; if (leute.some(m => m.ratlos && m.steht > 0)) steht++; });
  sr.verkehr.rnd = rnd; nachher();
  assert.equal(f.zivil, null, 'ausgestiegen'); assert.ok(leute.length >= 2, 'mehrere Insassen: ' + leute.length);
  assert.ok(leute.some(m => m.ratlos !== undefined) && steht > 20, 'ein Teil steht ratlos herum: ' + steht);
  assert.ok(leute.some(m => m.flucht > 0 || Math.hypot(m.x - f.x, m.z - f.z) > 6), 'andere gehen weg');
});
