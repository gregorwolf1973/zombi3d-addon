// 23.12.2026 Bewohner, die in den Häusern ausharren: Plätze, Auslosung, Finden, Einschlag, Möbel wieder zurück
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ANTEIL, ART, ZUSTAND, platzVon } from '../gemeinsam/bewohner.mjs';
import { SAETZE } from '../gemeinsam/stimmen.mjs';
import { freierPort, bis } from './hilfe.mjs';

const WERKZEUG = fileURLToPath(new URL('../../tools/bewohner_plaetze.mjs', import.meta.url));
test('plan.bw ist aktuell', { skip: !fs.existsSync(WERKZEUG) }, () => { execFileSync(process.execPath, [WERKZEUG, 'welt', '--pruefen'], { stdio: 'pipe' }); });

const raumMit = async (spielart, fn) => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart, zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), post = []; a.onMessage('*', (n, d) => post.push([n, d]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId); raum.takten = () => {}; if (raum.gegner) raum.gegner.t = 1e9;
    await fn(raum, raum.lauf.get(a.sessionId), post);
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
};
const takte = (raum, sek) => { for (let t = 0; t < sek; t += 0.25) raum.bewohner.schritt(0.25); };

test('Krieg: 20 % der Häuser, gemischte Verstecke, Finden, Einschlag, alles wieder zurück', async () => {
  await raumMit('gefecht', async (raum, l, post) => {
    const B = raum.bewohner, innen = raum.welt.innen; if (!B.bereit) takte(raum, 4);
    assert.ok(B.bereit && B.an);
    const wohn = innen.haeuser.filter(h => !h.plan.halle && !h.plan.rohbau && !h.plan.lager && !h.plan.thema && h.plan.zustand !== 'ausgebrannt'), voll = B.besetzt();
    assert.ok(Math.abs(B.liste.size - wohn.length * ANTEIL) <= 1, `${B.liste.size} von ${wohn.length}`);
    for (const z of B.zahl) assert.ok(z >= B.liste.size / 5, `gemischt: ${B.zahl}`);
    for (const b of B.liste.values()) { const h = innen.haeuser[b.k]; assert.ok(h.nr === b.nr && h.plan.zustand !== 'ausgebrannt' && !voll.has(b.nr)); }
    // Kollision: Couch ist wirklich vorgerückt, neben dem Bett steht der Körper im Weg
    const eine = art => [...B.liste.values()].find(b => b.art === art && b.ebene === 0), couch = eine(ART.couch), bett = eine(ART.bett), tisch = eine(ART.tisch);
    assert.ok(couch && bett && tisch, 'je einer im Erdgeschoss');
    const hc = innen.haeuser[couch.k], alt = hc.bewohner.zurueck.map(([g, i, m]) => [g, i, m]); assert.ok(alt.length && alt.every(([g, i, m]) => g.moebel[i] !== m));
    assert.ok(innen.haeuser[bett.k].moebel.includes(innen.haeuser[bett.k].bewohner.koerper), 'Körper neben dem Bett');
    // Finden
    const gesagt = []; const alteBroadcast = raum.broadcast.bind(raum); raum.broadcast = (n, d, o) => { gesagt.push([n, d]); return alteBroadcast(n, d, o); };
    for (const c of raum.clients) { const s = c.send.bind(c); c.send = (n, d) => { gesagt.push([n, d]); return s(n, d); }; }
    for (const b of [couch, bett, tisch]) {
      gesagt.length = 0; b.erster = true; b.sprichT = 0; l.x = b.x + 0.9; l.z = b.z; l.ebene = 0; l.unten = false; if (innen.hausAn(l.x, l.z) !== b.k) l.x = b.x - 0.9;
      takte(raum, 1); assert.equal(b.zustand, ZUSTAND.schaut); assert.ok(gesagt.some(([n, d]) => n === 'bwz' && d[0] === b.nr && d[1] === ZUSTAND.schaut));
      assert.equal(gesagt.filter(([, d]) => Array.isArray(d) && SAETZE[d[0]]?.id === 'nichtschiessen').length, 1, 'erster Satz: nicht schießen');
      takte(raum, 10); assert.equal(gesagt.filter(([n]) => n !== 'bwz' && n !== 'bwl').length, 1, 'redet nicht dauernd');
      // Einschlag am Haus
      B.knall(b.x + 6, b.z); assert.equal(b.zustand, b.flach ? ZUSTAND.flach : ZUSTAND.kauert); if (b.flach) { takte(raum, 2); assert.equal(b.zustand, ZUSTAND.flach, 'bleibt liegen'); }
      l.x = b.x + 300; takte(raum, 30); assert.equal(b.zustand, ZUSTAND.kauert);
    }
    // neues Spiel: neu ausgelost
    const vorher = [...B.liste.keys()].sort().join(); B.neuStart(); assert.equal(B.liste.size, 0); assert.ok(alt.every(([g, i, m]) => g.moebel[i] === m), 'Couch steht wieder an der Wand');
    takte(raum, 4); assert.ok(B.liste.size > 100); assert.notEqual([...B.liste.keys()].sort().join(), vorher);
    // Raumende: nichts bleibt in der geteilten Welt zurück
    B.aufraeumen(); assert.ok(innen.haeuser.every(h => !h.bewohner)); assert.equal(innen.bewohnerMerk, null); assert.ok(alt.every(([g, i, m]) => g.moebel[i] === m));
    await bis(() => post.some(([n, d]) => n === 'bwl' && d.length > 100));   // der Client hat die Liste bekommen
  });
});

test('Zombies: keine Bewohner', async () => {
  await raumMit('zombies', async raum => { takte(raum, 5); assert.equal(raum.bewohner.liste.size, 0); assert.ok(raum.welt.innen.haeuser.every(h => !h.bewohner)); });
});

test('Plätze: jeder liegt im eigenen Haus (Überlappung mit Möbeln prüft das Werkzeug beim Eintragen)', async () => {
  await raumMit('gefecht', async raum => {
    const innen = raum.welt.innen; let n = 0;
    for (const h of innen.haeuser) for (let i = 0; i < (h.plan.bw?.length ?? 0); i++) { const p = platzVon(h.plan, i); n++; assert.equal(innen.hausAn(p.x, p.z), h.k, `Haus ${h.nr} Platz ${i}`); }
    assert.ok(n > 1000, `${n} Plätze`);
  });
});
