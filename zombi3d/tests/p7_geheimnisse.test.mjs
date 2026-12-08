// P7.5: Geheimnisse – fest verteilt nach Verwaltungs-Mengen, abgeschlossene Zimmer nur mit Schlüssel (Wand dicht, nichts Wichtiges dahinter),
// Funde gelten für alle (Netz), geheime Vorräte füllen sich nicht nach, Bots finden nur zurückhaltend.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { geheimVerteilung, GEHEIM_REICH } from '../gemeinsam/geheimverteilung.mjs';
import { ZETTEL } from '../gemeinsam/geschichte.mjs';
import { GRUPPEN, ausOptionen, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { welt, WELT_ORDNER, freierPort, bis, warte } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const inn = welt.innen, MENGEN = laufzeit(bereinige({})).geheim;
const daten = ladeInnenDaten(WELT_ORDNER);

test('Verwaltung: Mengen mit Vorgaben, abschaltbar; Tests laufen ohne, solange sie nichts verlangen', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'geheimnisse'));
  assert.deepEqual(MENGEN, { an: true, zettel: 8, andenken: 12, schloesser: 6, regale: 8, dielen: 8, botAnteil: 25 });
  assert.equal(ausOptionen({ zombies_grund: 0 }).geheim.an, false);
  assert.deepEqual(geheimVerteilung(inn, { ...MENGEN, an: false }), []);
});

test('Verteilung: fest, in den verlangten Mengen, jede Seite der Geschichte einmal, Schlüssel im selben Haus', () => {
  const l = geheimVerteilung(inn, MENGEN), zahl = a => l.filter(e => e.art === a).length;
  assert.deepEqual(l, geheimVerteilung(inn, MENGEN));
  assert.equal(new Set(l.map(e => e.id)).size, l.length);
  assert.deepEqual([zahl('zettel'), zahl('stueck'), zahl('tuer'), zahl('schluessel'), zahl('regal'), zahl('diele')], [8, 12, 6, 6, 8, 8]);
  assert.deepEqual(l.filter(e => e.art === 'zettel').map(e => e.nr), ZETTEL.map((_, i) => i));
  for (const t of l.filter(e => e.art === 'tuer')) { const s = l.find(e => e.fuer === t.id); assert.ok(s && s.haus === t.haus, t.id); }
  assert.equal(geheimVerteilung(inn, { ...MENGEN, zettel: 3, schloesser: 0 }).filter(e => e.art === 'zettel' || e.art === 'tuer').length, 3);
  assert.ok(daten.haeuser.filter(p => p.geheim?.schloss || p.og?.geheim?.schloss).length >= 20, 'genug Zimmer zum Abschließen');
});

test('Abgeschlossene Zimmer: zu heißt unerreichbar, Schlüssel und Rest des Hauses bleiben erreichbar', () => {
  const l = geheimVerteilung(inn, { ...MENGEN, schloesser: 40 }), tueren = l.filter(e => e.art === 'tuer');
  assert.ok(tueren.length >= 20);
  for (const t of tueren) {
    const h = inn.haeuser[t.haus], g = t.ebene ? h.plan.og : h.plan, s = l.find(e => e.fuer === t.id), tuer = inn.tueren.get(t.tuer);
    inn.sperren(t.tuer, true, t.raum); inn.tuerenIgnorieren = true;
    try {
      assert.ok(inn.blockiert(tuer.x, tuer.z, 0.3, t.ebene), 'Tür versperrt');
      assert.ok(inn.verschlossen(t.kiste[0], t.kiste[1], t.ebene)); assert.ok(!inn.verschlossen(s.x, s.z, t.ebene) || s.x === undefined);
      // Flutfüllung vom Eingang (bzw. Treppenabsatz) mit Körperradius
      const ST = 0.1, [x0, z0] = h.bbox, start = g.eingang, gesehen = new Set(), reihe = [[Math.round((start[0] - x0) / ST), Math.round((start[1] - z0) / ST)]];
      for (let k = 0; k < reihe.length; k++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = reihe[k][0] + a, v = reihe[k][1] + b, key = u * 10000 + v; if (u < -5 || v < -5 || u > 600 || v > 600 || gesehen.has(key) || inn.hausAn(x0 + u * ST, z0 + v * ST) !== t.haus || inn.blockiert(x0 + u * ST, z0 + v * ST, 0.4, t.ebene)) continue; gesehen.add(key); reihe.push([u, v]); }
      const da = (x, z, r) => reihe.some(([u, v]) => Math.hypot(x0 + u * ST - x, z0 + v * ST - z) <= r);
      assert.ok(!da(t.kiste[0], t.kiste[1], 0.25), `${h.plan.id}: Vorrat ohne Schlüssel erreichbar`);
      assert.ok(da(s.x, s.z, GEHEIM_REICH.schluessel), `${h.plan.id}: Schlüssel nicht erreichbar`);
      assert.ok(da(tuer.x, tuer.z, GEHEIM_REICH.tuer), `${h.plan.id}: Tür nicht erreichbar`);
    } finally { inn.sperren(t.tuer, false); inn.tuerenIgnorieren = false; }
    assert.ok(!inn.blockiert(tuer.x, tuer.z, 0.3, t.ebene), 'wieder offen');
  }
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 2, afk_sekunden: 0, geheimnisse: { an: true, botAnteil: 25 } } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Über das Netz: Zettel lesen, Schlüssel holen, Tür aufschließen, Vorrat; alle sehen denselben Stand; Bots nehmen höchstens ihren Anteil', async () => {
  const c = new Client(url), a = await c.create('zombi3d', { name: 'Ada' }); const staende = { a: [], b: [] }, zettel = [];
  a.onMessage('geheim', m => staende.a.push(m)); a.onMessage('zettel', n => zettel.push(n)); a.onMessage('*', () => {});
  const b = await c.joinById(a.roomId, { name: 'Ben' }); b.onMessage('geheim', m => staende.b.push(m)); b.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId) && staende.b.length);
  const raum = matchMaker.getLocalRoomById(a.roomId), g = raum.geheim, l = raum.lauf.get(a.sessionId); raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  assert.equal(staende.b.at(-1).liste.length, 48);
  const hin = e => Object.assign(l, { x: e.x, z: e.z, ebene: e.ebene });
  const z = [...g.liste.values()].find(e => e.art === 'zettel');
  a.send('geheim', z.id); await warte(200); assert.ok(!g.gefunden.has(z.id), 'zu weit weg');
  hin(z); a.send('geheim', z.id); assert.ok(await bis(() => zettel.includes(z.nr)), 'Finder liest');
  assert.ok(await bis(() => staende.b.at(-1).zahlen.zettel[0] === 1), 'Ben sieht den Zähler');
  const t = [...g.liste.values()].find(e => e.art === 'tuer'), s = [...g.liste.values()].find(e => e.fuer === t.id), tuer = raum.welt.innen.tueren.get(t.tuer);
  assert.ok(tuer.gesperrt); assert.ok(raum.behaelter.liste.has(t.id + 'v'));
  hin({ x: tuer.x + tuer.nx * 0.8, z: tuer.z + tuer.nz * 0.8, ebene: t.ebene }); assert.equal(g.nimm(a.sessionId, t.id), false, 'ohne Schlüssel zu');
  hin(s); assert.ok(g.nimm(a.sessionId, s.id));
  hin({ x: tuer.x + tuer.nx * 0.8, z: tuer.z + tuer.nz * 0.8, ebene: t.ebene }); a.send('geheim', t.id); assert.ok(await bis(() => !tuer.gesperrt), 'aufgeschlossen');
  assert.ok(await bis(() => staende.b.at(-1).liste.find(e => e.id === t.id).da === 1));
  const r = [...g.liste.values()].find(e => e.art === 'regal'); assert.ok(!raum.behaelter.liste.has(r.id + 'v')); hin(r); assert.ok(g.nimm(a.sessionId, r.id));
  const kiste = raum.behaelter.liste.get(r.id + 'v'); assert.equal(raum.behaelter.nachfuellen(kiste), 0); raum.behaelter.fuelle(kiste); assert.ok(kiste.inhalt.length >= 2, 'lohnt sich');
  // Bots: neben einem Andenken nach einigen Sekunden, aber nie mehr als ein Viertel
  const [bid, bot] = [...raum.lauf].find(([, q]) => q.bot); Object.assign(l, { x: 0, z: 0, ebene: 0 }); Object.assign(raum.lauf.get(b.sessionId), { x: 2, z: 0, ebene: 0 });
  let n = 0; for (const e of [...g.liste.values()].filter(e => e.art === 'stueck')) { Object.assign(bot, { x: e.x, z: e.z, ebene: e.ebene, unten: false, versteckt: null }); bot.geheimT = new Map(); for (let i = 0; i < 12 && !g.gefunden.has(e.id); i++) { Object.assign(bot, { x: e.x, z: e.z, ebene: e.ebene }); g.t = 0; g.schritt(1); } if (g.gefunden.has(e.id)) n++; }
  assert.ok(n >= 1 && n <= 3, `Bot ${bid} fand ${n} von 12 Andenken`);
  // Mengen ändern: Gefundenes bleibt gefunden
  raum.einst.geheim = { ...raum.einst.geheim, schloesser: 0 }; g.aufbauen(); assert.ok(!tuer.gesperrt); assert.ok(g.gefunden.has(z.id)); assert.equal(g.zahlen().zettel[0] >= 1, true);
  await a.leave(); await b.leave();
});
