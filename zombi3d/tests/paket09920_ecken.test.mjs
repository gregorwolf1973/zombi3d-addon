// 0.99.20 Gregor: „Ein Bot alleine mit Messer sieht 5 N-Soldaten und legt sich hin – er muss sofort abhauen. Über seinem Kopf stand ‚Deckung suchen‘ und ‚absetzen‘
// zig mal abwechselnd. Kein Soldat rennt im Gefecht um eine Hausecke: Rücken an die Wand, schnell über die Schulter schauen, zurück, nochmal länger, erst dann um die Ecke.“
// Für beide Seiten gleich (server/eckesichern.mjs, botlage.mjs abhauenSchritt, gegner_ki.mjs abhauen). Echte Welt, echter Server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { eckeVoraus, ECKE } from '../server/eckesichern.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let server, raum, mensch, bot, bsid;
before(async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 1 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  raum = matchMaker.getLocalRoomById(a.roomId); mensch = raum.lauf.get(a.sessionId); mensch.suUnsterblich = true;
  raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, vorruecken: false, einschlag: 1e9 });
  [[bsid, bot]] = raum.bots.botListe();
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const weg = () => { for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id); raum.welt.kollision.eckenGesichert?.clear(); };
function stelle(l, p) { Object.assign(l, { x: p.x, z: p.z, ebene: 0 }); l.queue.length = 0; }
// eine freie Hausecke nahe dem Start: Standort P 6 m vor der Ecke an der Wand, Ziel T hinter der Ecke
function eckeFinden() {
  const k = raum.welt.kollision, s = raum.welt.start[0], weg = raum.bots.weg;
  for (let r = 20; r < 400; r += 15) for (let w = 0; w < 6.28; w += 0.3) {
    const x = s.x + Math.sin(w) * r, z = s.z + Math.cos(w) * r;
    for (const e of k.eckenBei(x, z, 8)) for (const [pa, na, pb, nb] of [[e.p0, e.n0, e.p2, e.n2], [e.p2, e.n2, e.p0, e.n0]]) {
      const C = e.c, l = Math.hypot(C.x - pa.x, C.z - pa.z), ua = { x: (C.x - pa.x) / l, z: (C.z - pa.z) / l }, lb = Math.hypot(pb.x - C.x, pb.z - C.z), tb = { x: (pb.x - C.x) / lb, z: (pb.z - C.z) / lb };
      if (l < 8 || lb < 8) continue;
      const P = { x: C.x - ua.x * 6 + na.x * 1.2, z: C.z - ua.z * 6 + na.z * 1.2 }, T = { x: C.x + nb.x * 4 + tb.x * 6, z: C.z + nb.z * 4 + tb.z * 6 };
      if (k.blockiert(P.x, P.z, 0.5, 0) || k.blockiert(T.x, T.z, 0.5, 0) || raum.welt.innen?.hausAn(P.x, P.z) >= 0 || raum.welt.innen?.hausAn(T.x, T.z) >= 0) continue;
      if (!weg.frei(P.x, P.z, C.x - ua.x * 0.5 + na.x * 1.2, C.z - ua.z * 0.5 + na.z * 1.2)) continue;
      const E = eckeVoraus(k, P, [T]); if (E?.key === e.key && weg.pfad(P.x, P.z, T.x, T.z)) return { P, T, C, E, na, nb };
    }
  }
  throw new Error('keine Ecke gefunden');
}

test('Bot ohne Schusswaffe sieht 5 N-Soldaten: haut sofort ab, legt sich nie hin, kein Hin und Her', () => {
  weg(); const o = offenerPlatz(40); stelle(mensch, { x: o.x + 250, z: o.z + 250 }); stelle(bot, o); bot.w.plaetze = [null, null];
  const fs = []; for (let i = 0; i < 5; i++) fs.push(Object.assign(raum.zombies.spawn(o.x + (i - 2) * 3, o.z - 25, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' }));
  const gedanken = new Set(); let lag = false;
  for (let i = 0; i < 20 * 10; i++) { raum.schritt(0.05); bot.lp = 100; bot.unten = false; mensch.lp = 100; if (i > 25) { gedanken.add(bot.bot.gedanke); lag ||= !!bot.bot.liegt || !!bot.hingelegt; } }
  assert.equal(lag, false, 'legt sich nie hin');
  assert.deepEqual([...gedanken], ['ohne Waffe – haut ab'], 'immer dieselbe Entscheidung: ' + [...gedanken].join(' | '));
  assert.ok(ab(bot, { x: o.x, z: o.z - 25 }) > 55, 'ist weit weg: ' + ab(bot, { x: o.x, z: o.z - 25 }).toFixed(0) + ' m');
});

test('Bot sichert eine Hausecke: an die Wand, kurz schauen, zurück, länger schauen, dann weiter', () => {
  weg(); bot.w.plaetze = [{ art: 'gewehr', mag: 30 }, null]; bot.bot.lage = null; bot.bot.abhauen = null; bot.bot.absetz = null; bot.bot.beschossen = null;   // Rest aus dem Test davor (Soldaten schießen seit der Reichweite 100 m weiter)
  const { P, T, E } = eckeFinden(); stelle(mensch, { x: P.x - (T.x - P.x) * 6, z: P.z - (T.z - P.z) * 6 }); stelle(bot, P);
  const phasen = [], b = bot.bot; let beiS = 0, beiQ = 0;
  for (let i = 0; i < 20 * 16 && ab(bot, T) > 1; i++) {
    b.denkBis = 1e9; b.tun = { key: 'posten', ziel: { x: T.x, z: T.z, ebene: 0 }, halt: 0.7, rennen: true };
    raum.schritt(0.05); bot.lp = 100; mensch.lp = 100;
    const ph = b.ecke?.phase ?? '-'; if (phasen.at(-1) !== ph) phasen.push(ph);
    if (ab(bot, E.S) < 0.3) beiS++; if (ab(bot, E.Q) < 0.3) beiQ++;
  }
  assert.deepEqual(phasen.filter(p => p !== '-'), ['hin', 'guck1', 'zurueck', 'guck2'], phasen.join(' → '));
  assert.ok(beiQ * 0.05 >= ECKE.guck1 + ECKE.guck2 - 0.2, 'stand am Guckplatz: ' + (beiQ * 0.05).toFixed(1) + ' s');
  assert.ok(beiS * 0.05 >= ECKE.pause, 'wartete an der Wand: ' + (beiS * 0.05).toFixed(1) + ' s');
  assert.ok(ab(bot, T) <= 1.5, 'danach um die Ecke zum Ziel');
  // dieselbe Ecke gleich nochmal: gilt als gesichert, kein Halt
  stelle(bot, P); b.ecke = null; let halt = false;
  for (let i = 0; i < 20 * 3; i++) { b.denkBis = 1e9; b.tun = { key: 'posten', ziel: { x: T.x, z: T.z, ebene: 0 }, halt: 0.7, rennen: true }; raum.schritt(0.05); halt ||= !!b.ecke; }
  assert.equal(halt, false, 'gesicherte Ecke: weitergehen');
});

test('N-Soldat sichert dieselbe Art Ecke beim Marsch – genauso wie die Bots', () => {
  weg(); const { P, T, E } = eckeFinden(); stelle(mensch, { x: P.x - (T.x - P.x) * 15, z: P.z - (T.z - P.z) * 15 }); stelle(bot, { x: mensch.x + 3, z: mensch.z });   // außer Sicht: wer beim Spähen jemanden sieht, bricht (richtig) ab
  const z = Object.assign(raum.zombies.spawn(P.x, P.z, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' });
  z.trupp = { ziel: { x: T.x + (T.x - P.x) * 3, z: T.z + (T.z - P.z) * 3 }, staerke: 1, glieder: [z] }; z.s.vx = 0; z.s.vz = 0;
  const phasen = [];
  for (let i = 0; i < 20 * 14; i++) { raum.schritt(0.05); mensch.lp = 100; bot.lp = 100; const ph = z.s.ecke?.phase ?? '-'; if (phasen.at(-1) !== ph) phasen.push(ph); if (phasen.includes('guck2') && ph === '-') break; }
  assert.deepEqual(phasen.filter(p => p !== '-'), ['hin', 'guck1', 'zurueck', 'guck2'], phasen.join(' → '));
  assert.ok(ab(z, E.C) < 12, 'bleibt an der Ecke, statt vorbeizulaufen');
});

test('N-Soldat allein gegen Übermacht haut ab wie ein Bot, ohne sich hinzulegen', () => {
  weg(); const o = offenerPlatz(40); stelle(mensch, { x: o.x, z: o.z + 20 }); stelle(bot, { x: o.x + 3, z: o.z + 20 });
  const n = Object.assign(raum.zombies.spawn(o.x, o.z - 20, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' }); n.s.reak = 1e6;
  const bw = []; for (let i = 0; i < 4; i++) bw.push(Object.assign(raum.zombies.spawn(o.x - 9 + i * 6, o.z + 18, ZOMBIE_TYPEN.indexOf('b_s1'), 0, {}, 0), { seite: 'bw' }));
  const bwOrt = bw.map(q => ({ x: q.x, z: q.z }));
  let lag = false, haut = false, gedeckt = false;
  for (let i = 0; i < 20 * 8; i++) { raum.schritt(0.05); mensch.lp = 100; bot.lp = 100; for (const q of [...bw, n]) { q.lp = 1e4; q.s.reak = 1e6; }   /* ein Treffer des Bots tötete ihn sonst */ for (const [q, p] of bw.map((q, j) => [q, bwOrt[j]])) { Object.assign(q, p); q.hingelegt = false; } /* die Übermacht steht sichtbar da */ haut ||= !!n.s.abhauen; if (n.s.abhauen) lag ||= !!n.hingelegt; gedeckt ||= !!(n.s.deckung?.flucht && n.s.phase === 'da'); }
  assert.ok(haut, 'erkennt die Übermacht (6 gegen 1)'); assert.equal(lag, false, 'liegt nicht');
  // nicht näher am Feind und weg – oder er hat eine nahe volle Deckung erreicht (von Deckung zu Deckung)
  assert.ok(ab(n, { x: o.x, z: o.z + 20 }) > 38 && (ab(n, { x: o.x, z: o.z - 20 }) > 12 || gedeckt), 'ist weggerannt: ' + ab(n, { x: o.x, z: o.z - 20 }).toFixed(0) + ' m vom Start, ' + ab(n, { x: o.x, z: o.z + 20 }).toFixed(0) + ' m vom Feind');
});
