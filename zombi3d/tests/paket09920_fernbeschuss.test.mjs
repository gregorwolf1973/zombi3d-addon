// 0.99.20 Gregor: „Die N-Soldaten werden beschossen, aber verharren in einer Sitzhocke – ich vermute, die Entfernung ist zu hoch.“ Ursache: in der Deckung („ducken“)
// wartete er, solange der Beschussdruck > 0,8 war – jeder Treffer setzt ihn auf 3,5 s; wer alle 2–3 s traf, hielt ihn für immer in einer Deckung, die nicht schützt.
// Jetzt: in der Deckung getroffen → Platz meiden, neue Deckung oder vorrücken/absetzen. Wer schießt, ist auf doppelte Sichtweite zu sehen (beide Seiten).
// Dazu (Gregors Bild „sitzt dort und lässt sich nicht erschießen“): Aufgesessene ohne gültiges Fahrzeug werden abgesetzt, nie im Wrack gelassen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { sichtweite, SCHUETZE_SICHT } from '../server/gegner_ki.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let server, raum, mensch, msid, bot;
before(async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 1 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  raum = matchMaker.getLocalRoomById(a.roomId); msid = a.sessionId; mensch = raum.lauf.get(msid); mensch.suUnsterblich = true;
  raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, vorruecken: false, einschlag: 1e9 });
  [[, bot]] = raum.bots.botListe();
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const weg = () => { for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id); };

test('Wer gerade geschossen hat, ist auf doppelte Sichtweite zu sehen', () => {
  const ctx = { einst: raum.einst, zeit: 100, tageszeit: { dunkel: () => 0 } };
  const ruhig = sichtweite({}, ctx), schiesst = sichtweite({ mfBis: 102 }, ctx);
  assert.equal(schiesst, ruhig * SCHUETZE_SICHT);
  assert.ok(schiesst >= 150, 'am Tag mindestens 150 m: ' + schiesst);
});

test('In der Deckung immer wieder getroffen: verlässt sie und kehrt nicht dorthin zurück', () => {
  // bebaute Gegend; der Schütze Q steht 45 m entfernt (in Reichweite der AK), ungesehen; seine Treffer kommen „trotz Deckung“ (erhöhter Schütze, Lücke)
  const k = raum.welt.kollision, s0 = raum.welt.start[0]; let z = null, Q = null, decks = [];
  Object.assign(mensch, { x: s0.x + 600, z: s0.z + 600, ebene: 0 }); Object.assign(bot, { x: s0.x + 620, z: s0.z + 600 });
  const treffer = () => { const tot = z.lp; raum.zombies.treffer(z, 1, Q.x, Q.z, msid, { schuss: true }); z.lp = tot; };
  for (let r = 25; r < 300 && !decks.length; r += 20) for (let w = 0; w < 6.28 && !decks.length; w += 0.8) {
    weg(); const x = s0.x + Math.sin(w) * r, zz = s0.z + Math.cos(w) * r; if (k.blockiert(x, zz, 0.6, 0) || raum.welt.innen?.hausAn(x, zz) >= 0) continue;
    Q = { x: x + 45, z: zz };
    z = Object.assign(raum.zombies.spawn(x, zz, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' }); z.lp = 1e4;
    for (const q of raum.zombies.liste.values()) if (q !== z) raum.zombies.liste.delete(q.id);   // nur er
    treffer();
    for (let i = 0; i < 20 * 5 && !(z.s.deckung && z.s.phase === 'ducken'); i++) { raum.schritt(0.05); if (i % 30 === 0) treffer(); }
    if (z.s.deckung && z.s.phase === 'ducken') decks.push(z.s.deckung);
  }
  assert.ok(decks.length, 'Platz mit Deckung gefunden');
  let hockt = 0, laengstes = 0;
  for (let i = 0; i < 20 * 25; i++) {
    if (i % 40 === 0) treffer();
    raum.schritt(0.05); mensch.lp = 100; bot.lp = 100;
    const D = z.s.deckung; if (D && decks.at(-1) !== D) decks.push(D);
    if (D && z.s.phase === 'ducken') { hockt++; laengstes = Math.max(laengstes, hockt); } else hockt = 0;
  }
  const plaetze = decks.map(d => `${d.x.toFixed(0)},${d.z.toFixed(0)}`);
  assert.ok(laengstes * 0.05 < 6, 'hockt nie lange in einer Deckung, in der er getroffen wird: ' + (laengstes * 0.05).toFixed(1) + ' s, ' + plaetze.join(' → '));
  for (let i = 1; i < decks.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(decks[i].x - decks[j].x, decks[i].z - decks[j].z) < 1) assert.fail('zurück in eine Deckung, in der er getroffen wurde: ' + plaetze.join(' → '));
});

test('Aufgesessener ohne gültiges Fahrzeug wird abgesetzt und steht nie im Fahrzeug', () => {
  weg(); const o = offenerPlatz(40);
  const z = Object.assign(raum.zombies.spawn(o.x, o.z, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' });
  const fz = raum.fahr.liste.find(g => g.art === 't80' || g.art === 't72') ?? raum.fahr.liste[0];
  z.reiter = { fz, lang: 0, quer: 0, dw: 0 }; z.deck = 1.5;   // verwaist: in keinem Vorstoß
  for (let i = 0; i < 20 * 2; i++) raum.schritt(0.05);
  assert.equal(z.reiter, null, 'abgesessen'); assert.equal(z.deck, 0);
  // er steckt im Hindernis (Wrack um ihn herum): wird hinausgesetzt
  const k = raum.welt.kollision, h = k.hind?.liste?.find(a => a && !a.platt && a.l > 3);
  if (h) { Object.assign(z, { x: h.x, z: h.z }); for (let i = 0; i < 20 * 2; i++) raum.schritt(0.05); assert.equal(k.blockiert(z.x, z.z, 0.25, 0), false, 'aus dem Hindernis befreit'); }
});
