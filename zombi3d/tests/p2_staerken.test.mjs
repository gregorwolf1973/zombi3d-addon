// P2.2 Heldenstärken: ausgewogene Tabelle, Wirkungen wie im 2D-Spiel, wirklich im Server (Tempo, Schaden, Munition, Hörweite, Heilen, Plätze) und in der Vorhersage des Clients.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { HELDEN, HELDEN_STANDARD } from '../gemeinsam/regeln.mjs';
import { GESICHT_HELDEN, heldBasis } from '../gemeinsam/bwgesichter.mjs';
import { HELD_STUFEN, FAEHIGKEIT_IDS, PUNKTE, MAX_STUFE, heldStand, wirkung, wirkungText } from '../gemeinsam/faehigkeiten.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { Lauf } from '../server/spieler.mjs';
import { staerkenSetzen, hoer } from '../server/staerken.mjs';
import { schussAbziehen } from '../server/waffen.mjs';
import { heilenFertig } from '../server/ausruestung.mjs';
import { lebenSchritt, schadenSpieler } from '../server/leben.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

const lauf = held => { const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2); if (held) staerkenSetzen(l, held, true); return l; };

test('Tabelle: jeder Held gleich viele Punkte, Stufen 0–4 (Platz zum Aufleveln), Tragen nur 0 oder 3, Standardhelden alle verschieden', () => {
  for (const h of HELDEN) {
    const s = HELD_STUFEN[h]; assert.ok(s, h); assert.deepEqual(Object.keys(s), FAEHIGKEIT_IDS);
    assert.equal(Object.values(s).reduce((a, b) => a + b, 0), PUNKTE, h);
    assert.ok(Object.values(s).every(v => Number.isInteger(v) && v >= 0 && v < MAX_STUFE), h); assert.ok([0, 3].includes(s.tragen), h);
  }
  const eigene = HELDEN_STANDARD.filter(h => !GESICHT_HELDEN.includes(h));   // 1.0 Gesichtshelden haben die Stärken ihrer Grundfigur
  assert.equal(new Set(eigene.map(h => JSON.stringify(HELD_STUFEN[h]))).size, eigene.length);
  for (const h of GESICHT_HELDEN) assert.deepEqual(HELD_STUFEN[h], HELD_STUFEN[heldBasis(h).figur], h);
});

test('Wirkungen wie im 2D-Spiel; ausgeschaltet oder unbekannt = neutral; spätere Level-Punkte zählen bis Stufe 5', () => {
  const voll = { s: Object.fromEntries(FAEHIGKEIT_IDS.map(i => [i, 5])) };
  assert.equal(wirkung.schussFrei(voll), 0.4); assert.equal(wirkung.tempo(voll), 1.2); assert.ok(Math.abs(wirkung.schadenFaktor(voll) - 1 / 1.5) < 1e-9);
  assert.equal(wirkung.verbrauch(voll), 0.5); assert.ok(Math.abs(wirkung.hoerweite(voll) - 0.6) < 1e-9); assert.equal(wirkung.heilen(voll), 1.75); assert.equal(wirkung.plaetze(voll), 2);
  for (const st of [heldStand('susi', false), heldStand('niemand'), null]) { assert.equal(wirkung.tempo(st), 1); assert.equal(wirkung.schadenFaktor(st), 1); assert.equal(wirkung.plaetze(st), 0); assert.equal(wirkungText('tempo', st), ''); }
  assert.equal(heldStand('jana', true, { tempo: 3 }).s.tempo, 5);
  assert.equal(wirkungText('tempo', heldStand('jana')), '+16 % Tempo');
});

test('Server: Tempo, Plätze, Munition, Heilen, Aufhelfen', () => {
  const kollision = { bewege: (a, b, x, z) => [x, z] }, e = { dx: 0, dz: 1, s: 1, d: 0.1, b: 0 };
  const a = lauf(), b = lauf('jana'); bewegeSpieler(a, e, kollision); bewegeSpieler(b, e, kollision);
  assert.ok(Math.abs(b.z / a.z - 1.16) < 1e-6, 'Jana läuft 16 % schneller');
  assert.equal(lauf('greta').inv.max, 9); assert.equal(lauf('jana').inv.max, 8);
  // Zielen 4: bei Würfel unter 0,32 kostet der Schuss nichts
  const g = lauf('greta'); g.w.plaetze[0] = { art: 'pistole', mag: 10 }; g.w.aktiv = 1;
  schussAbziehen(g, 0, () => 0.1); assert.equal(g.w.plaetze[0].mag, 10); schussAbziehen(g, 0, () => 0.9); assert.equal(g.w.plaetze[0].mag, 9); assert.equal(g.w.schussNr, 2); assert.ok(g.w.feuerT > 0, 'Feuerpause gilt auch beim Gratisschuss');
  const o = lauf(); o.w.plaetze[0] = { art: 'pistole', mag: 10 }; o.w.aktiv = 1; schussAbziehen(o, 0, () => { throw new Error('ohne Zielen wird nicht gewürfelt'); }); assert.equal(o.w.plaetze[0].mag, 9);
  // Sanitäter 4: Verband +72 statt +45
  const s = lauf('susi'); s.inv.hinzu('verband', 1); s.lp = 10; heilenFertig(s, 'verband'); assert.equal(Math.round(s.lp), 82);
  const dauer = helfer => { const u = lauf(); schadenSpieler(u, 200); helfer.x = 1; helfer.helfenT = 99; helfer.inv.hinzu('medikit', 1); const m = new Map([['u', u], ['h', helfer]]); let t = 0; while (u.unten && t < 20) { lebenSchritt(m, 0.05, { alle: 0 }, () => {}); t += 0.05; } return t; };
  assert.ok(Math.abs(dauer(lauf()) - 4) < 0.1); assert.ok(Math.abs(dauer(lauf('susi')) - 4 / 1.6) < 0.1);
  assert.ok(Math.abs(hoer(lauf('lea')) - 0.68) < 1e-9); assert.equal(hoer(lauf()), 1);
});

test('Im Raum: Held beim Beitritt, Schaden schwächer, Schüsse leiser, Client-Vorhersage gleich, abschaltbar', async () => {
  const port = await freierPort(), url = `http://127.0.0.1:${port}`, server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, faehigkeiten: true } });
  try {
    const c = await new Client(url).create('zombi3d', { name: 'A', figur: 'lea' }); const nachr = [];
    c.onMessage('staerke', m => nachr.push(m)); c.onMessage('*', () => {});
    assert.ok(await bis(() => c.state?.spieler?.has(c.sessionId) && nachr.length));
    const r = matchMaker.getLocalRoomById(c.roomId), l = r.lauf.get(c.sessionId);
    assert.equal(nachr[0].held, 'lea'); assert.equal(nachr[0].s.leise, 4); assert.equal(l.tempoF, 1.12);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); const o = offenerPlatz(12); Object.assign(l, { x: o.x, z: o.z, schutzT: 0, lp: 100 });
    r.spielerGetroffen(c.sessionId, 22); assert.ok(Math.abs(l.lp - (100 - 22 / 1.1)) < 1e-6, 'Schaden ' + l.lp);
    // Schuss: ein Zombie knapp außerhalb des verkürzten Lärmradius hört nichts, knapp innerhalb schon
    const { WAFFEN } = await import('../gemeinsam/waffen.mjs'); const weite = WAFFEN.pistole.laerm;
    l.w.plaetze[0] = { art: 'pistole', mag: 15 }; l.w.aktiv = 1; l.w.feuerT = 0;
    const horcht = d => { const z = { id: 'h' + d, x: l.x, z: l.z + d, lp: 100 }; r.zombies.liste.clear(); r.zombies.liste.set(z.id, z); l.w.feuerT = 0; schiessen(r, c.sessionId, [l.x, 2, l.z, 0, 1, 0, 0, 0], () => 0.99); r.zombies.liste.clear(); return !!z.punkt; };
    assert.equal(horcht(weite * 0.68 - 1), true); assert.equal(horcht(weite * 0.68 + 1), false);
    // Verwaltung schaltet die Stärken aus: sofort neutral, Client erfährt es
    server.einstellungenAnwenden({ helden: { staerken: false } });
    assert.ok(await bis(() => nachr.length > 1)); assert.equal(l.tempoF, 1); assert.equal(nachr.at(-1).an, false);
    const bot = r.bots.neu(); assert.equal(r.lauf.get(bot).tempoF, 1);
    server.einstellungenAnwenden({ helden: { staerken: true } }); const f = r.state.spieler.get(bot).figur; assert.deepEqual(r.lauf.get(bot).st, heldStand(f), 'Bots haben ihre Stärken');
    await c.leave();
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});
