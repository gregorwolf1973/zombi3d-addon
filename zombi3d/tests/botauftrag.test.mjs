// 24.12. Gregor: „Die Bots bleiben beim Auftrag immer stehen und rücken nur vor, wenn ich Q3 drücke“ (server/botauftrag.mjs): selbständig zum Auftrag, Leine, Befehl, Gefecht
import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ZUG } from '../server/botauftrag.mjs';
import { befehl } from '../server/botplan.mjs';
import { mannZahl } from '../server/auftraege.mjs';
import { befehleFuer, befehlsSatz } from '../client/befehlslogik.mjs';
import { freierPort, bis } from './hilfe.mjs';

const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), LAUT = process.env.LAUT === '1';
async function raumMit() {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), T = raum.einst.truppen; raum.takten = () => {};
  Object.assign(T, { auftraege: false, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gegenwehr: 0, vrAlle: 0 }); raum.gegner.t = 1e9;
  raum.auflauern?.neuStart?.(); if (raum.auflauern) raum.auflauern.schritt = () => {};
  // freier Startpunkt auf einer Straße und ein erreichbares Ziel, 170–230 m Weg entfernt
  const k = raum.welt.kollision, innen = raum.welt.innen, st = raum.welt.start[0], frei = (x, z) => !k.blockiert(x, z, 1.5, 0) && innen.hausAn(x, z) < 0 && (!k.grenze || k.grenze.innen(x, z));
  let an = null, ziel = null;
  for (let r = 40; r < 200 && !an; r += 5) for (let w = 0; w < 6.2 && !an; w += 0.3) { const x = st.x + Math.sin(w) * r, z = st.z + Math.cos(w) * r; if (frei(x, z) && frei(x + 4, z) && frei(x - 4, z)) an = { x, z }; }
  for (let w = 0; w < 6.2 && !ziel; w += 0.2) { const x = an.x + Math.sin(w) * 150, z = an.z + Math.cos(w) * 150; if (!frei(x, z)) continue; const p = raum.bots.weg.pfad(an.x, an.z, x, z, 3); if (p && p.rest <= 3 && p.punkte.length < 230) ziel = { x, z }; }
  assert.ok(an && ziel, 'Punkte gefunden'); Object.assign(l, an, { ebene: 0 }); l.queue.length = 0;
  const bots = []; for (let i = 0; i < 4; i++) { const id = raum.bots.neu(), b = raum.lauf.get(id); Object.assign(b, { x: an.x + (i - 1.5) * 1.5, z: an.z + 2, ebene: 0 }); bots.push(b); }
  const auftrag = { id: 77, art: 'zerstoeren', ok: false, ort: ziel, d: {} }; raum.aufgaben.schritt = () => {}; raum.aufgaben.offene = () => (auftrag.weg ? [] : [auftrag]);   // ohne schritt(): sonst räumt die Verwaltung endlos an der Attrappe
  const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { if (f?.(i / 10) === true) return; raum.schritt(0.1); l.lp = 100; l.unten = false; Object.assign(l, l.fest ?? {}); } };
  return { s, raum, l, an, ziel, bots, auftrag, takt };
}

test('Ohne Befehl: Bots gehen von selbst vor, bis ZUG.voraus m vor dem Spieler, folgen ihm bis ans Ziel; „aus“ schaltet es ab', async () => {
  const { s, raum, l, an, ziel, bots, auftrag, takt } = await raumMit();
  try {
    l.fest = { ...an }; let max = 0, zeit = null, liegt = 0;
    takt(45, t => { const d = Math.max(...bots.map(b => ab(b, l))); max = Math.max(max, d); if (zeit === null && bots.filter(b => ab(b, ziel) < ab(an, ziel) - 15).length >= 3) zeit = t; if (LAUT && t % 5 === 0) console.log(t, bots.map(b => `${ab(b, l).toFixed(0)}/${ab(b, ziel).toFixed(0)} ${b.bot.gedanke}`).join(' | ')); });
    liegt = bots.filter(b => ab(b, ziel) < ab(an, ziel) - 12).length; console.log(`steht: nach ${zeit} s vorn, höchstens ${max.toFixed(0)} m vom Spieler, ${liegt} vorn`);
    assert.ok(zeit !== null && zeit < 30, 'rücken von selbst vor'); assert.ok(max < ZUG.voraus + 15, 'bleiben an der Leine: ' + max.toFixed(0)); assert.ok(liegt >= 3);
    // der Spieler geht den Weg entlang (2,5 m/s): sie bleiben vor bzw. bei ihm und sind mit ihm am Ziel
    const w = raum.bots.weg.pfad(an.x, an.z, ziel.x, ziel.z, 3).punkte; let vorn = 0, n = 0;
    takt(w.length / 2.5 + 15, t => { l.fest = w[Math.min(w.length - 12, Math.floor(t * 2.5))]; n++; if (Math.min(...bots.map(b => ab(b, ziel))) < ab(l, ziel) - 4) vorn++; if (LAUT && t % 5 === 0) console.log('geht', t, ab(l, ziel).toFixed(0), bots.map(b => `${ab(b, l).toFixed(0)}/${ab(b, ziel).toFixed(0)} ${b.bot.gedanke}`).join(' | ')); });
    const da = bots.filter(b => ab(b, ziel) < ZUG.ringFz + 5).length; console.log(`geht: ${Math.round(100 * vorn / n)} % der Zeit einer vorn, am Ziel ${da} von 4`);
    assert.ok(vorn / n > 0.6, 'meist vor ihm'); assert.ok(da >= 3, 'am Ziel');
    raum.einst.truppen.botAuftrag = 'aus'; takt(1); assert.ok(bots.every(b => !b.bot.zug)); raum.einst.truppen.botAuftrag = 'mit'; auftrag.weg = true; takt(1); assert.ok(bots.every(b => !b.bot.zug), 'ohne Auftrag wie bisher');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});

test('Befehl „Zum Auftrag“: gehen ohne den Spieler bis ans Ziel und vertreiben die Wache; „Folgen“ holt sie zurück', async () => {
  const { s, raum, l, an, ziel, bots, auftrag, takt } = await raumMit();
  try {
    l.fest = { ...an }; raum.einst.truppen.botAuftrag = 'aus';
    const b = befehleFuer(true).find(q => q.k === 'auftrag'); assert.ok(b); assert.equal(befehl(raum, [...raum.lauf].find(([, q]) => q === l)[0], befehlsSatz(b, 'de')), 'auftrag');
    assert.ok(raum.gegner.trupp(raum.gegner.spieler('n'), 3, 0, true, false, 'n', { x: ziel.x, z: ziel.z })); const T = raum.gegner.trupps.at(-1); auftrag.d = { wache: T };
    // der letzte eines zerschlagenen Trupps flieht: es zählt, wer noch am Ziel ist
    const lebt = () => [...raum.zombies.liste.values()].filter(z => z.trupp === T && !z.tot && ab(z, ziel) < ZUG.jagd).length, start = lebt(); assert.ok(start >= 2);
    let da = null, tot = null, liegen = 0; takt(260, t => { for (const q of bots) { if (process.env.HART) { if (q.unten) liegen = Math.max(liegen, bots.filter(b => b.unten).length); } else q.lp = Math.max(q.lp, 60); } if (da === null && bots.some(q => ab(q, ziel) < 45)) da = t; if (!lebt()) { tot = t; return true; } if (LAUT && t % 5 === 0) console.log(t, lebt(), bots.map(q => `${ab(q, ziel).toFixed(0)} ${q.bot.gedanke} [${q.bot.befehl?.art ?? '-'} ${q.bot.zug ? 'Zug' : '-'} ${q.bot.lage?.urteil ?? ''}${q.bot.lage?.uebermacht ? '!' : ''} ${q.bot.tun?.key ?? ''}]`).join(' | ')); });
    console.log(`Befehl: nach ${da} s am Feind, Wache (${start}) ausgeschaltet nach ${tot} s, zugleich am Boden ${liegen}`); assert.ok(da !== null && da < 90, 'gehen ohne ihn hin'); assert.ok(tot !== null, `Wache lebt noch: ${lebt()}`);
    assert.equal(befehl(raum, [...raum.lauf].find(([, q]) => q === l)[0], 'alle folgt mir'), 'komm'); takt(2); assert.ok(bots.every(q => q.unten || (!q.bot.zug && q.bot.befehl?.art === 'komm')));
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});

test('Allein mit Bots: etwa ein Viertel weniger Gegner je Trupp, kleine Trupps bleiben', () => {
  const S = n => ({ raum: { lauf: new Map(Array.from({ length: n }, (_, i) => ['s' + i, { seite: 'bw' }]).concat([['b', { bot: {}, seite: 'bw' }]])) } });
  assert.deepEqual([4, 6, 8, 12].map(n => mannZahl(S(1), n)), [4, 5, 6, 9]); assert.equal(mannZahl(S(2), 8), 8);
});
