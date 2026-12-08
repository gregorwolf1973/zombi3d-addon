// Bots und die neuen Gegner (P6) gegen den echten Server: Kreischer zuerst, liegende Lauerer nur aus der Nähe, Sprung ausweichen.
// Spielzeit von Hand wie in bots.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
import { mulberry } from './ki_hilfe.mjs';
import { ROLLE, ZA, ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { lage, zielWahl } from '../server/botkampf.mjs';
import { sprungVersuchen } from '../server/ki_sprung.mjs';

let server, url, raum, sid, bot, o;
const TYP = ZOMBIE_TYPEN.indexOf('zc_mann1');
before(async () => {
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 10, bots: 1, afk_sekunden: 0, vertretung: 0, gegner: { sprung: true, rollen: true } } });
  const r = await new Client(url).create('zombi3d', { name: 'Anna' }); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false; raum.zombies.rnd = mulberry(11); raum.setSimulationInterval(() => {}, 1000);
  [sid, bot] = raum.bots.botListe()[0];
  o = offenerPlatz(22);
  const mensch = raum.lauf.get(r.sessionId); Object.assign(mensch, { x: o.x, z: o.z - 18, ebene: 0, suUnsterblich: true });
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const frisch = () => { raum.zombies.liste.clear(); Object.assign(bot, { x: o.x, z: o.z, ebene: 0, lp: 100, blick: 0 }); bot.bot.sprungWeg = null; bot.bot.pfad = null; };
const setze = (x, z, rolle = 0) => raum.zombies.spawn(x, z, TYP, 0, {}, rolle);

test('Zielwahl: Kreischer vor dem näheren Zombie; Lauerer nur aus der Nähe und nachrangig', () => {
  frisch();
  const nah = setze(o.x + 6, o.z), kreischer = setze(o.x, o.z + 12, ROLLE.kreischer); nah.ziel = sid; kreischer.ziel = sid;
  assert.equal(zielWahl(sid, lage(raum, bot), 30).z.id, kreischer.id);
  raum.zombies.liste.delete(kreischer.id);
  const lauerNah = setze(o.x - 5, o.z, ROLLE.lauerer);
  assert.equal(zielWahl(sid, lage(raum, bot), 30).z.id, nah.id, 'der Angreifer geht vor');
  raum.zombies.liste.delete(nah.id);
  assert.equal(zielWahl(sid, lage(raum, bot), 30).z.id, lauerNah.id, 'ruhig und nah: erledigen');
  lauerNah.x = o.x - 9.6; assert.equal(zielWahl(sid, lage(raum, bot), 30), null);
});

test('Sprung: der Bot tritt rechtzeitig zur Seite (mindestens 8 von 10 Sprüngen verfehlen ihn)', () => {
  const lauf = steht => { let verfehlt = 0, spruenge = 0;
  for (let i = 0; i < 10; i++) {
    frisch(); bot.w.plaetze[0].mag = 0; bot.w.munition.pistole = 0;   // ohne Munition: nur das Ausweichen zählt
    const w = i * 0.63, z = setze(bot.x + Math.sin(w) * 4.2, bot.z + Math.cos(w) * 4.2);
    z.ziel = sid; z.reakT = 0; z.sprungPause = 0; raum.zombies.sprungSperre.clear();
    if (steht) bot.bot.sprungWeg = { bis: Infinity, tun: null };   // Vergleich: der Bot bleibt stehen
    const ctx = { einst: raum.zombies.einst, zeit: raum.zombies.zeit, sprungSperre: raum.zombies.sprungSperre, rnd: () => 0, kollision: raum.welt.kollision };
    if (!sprungVersuchen(z, bot, 4.2, ctx, 0.05)) continue; spruenge++;
    let geflogen = false;
    for (let t = 0; t < 40 && (z.sprung || !geflogen); t++) { bot.klingT = 9; raum.schritt(0.05); if (z.anim === ZA.sprung) geflogen = true; }   // ohne Faustschlag: er soll nur ausweichen
    assert.ok(geflogen); if (bot.lp === 100) verfehlt++;
  }
  return { verfehlt, spruenge }; };
  const weicht = lauf(false), steht = lauf(true);
  assert.ok(weicht.spruenge >= 8, 'Sprünge ' + weicht.spruenge); assert.ok(weicht.verfehlt >= Math.ceil(weicht.spruenge * 0.8), `verfehlt ${weicht.verfehlt} von ${weicht.spruenge}`);
  assert.ok(steht.verfehlt <= Math.floor(steht.spruenge * 0.2), `Vergleich ohne Ausweichen: verfehlt ${steht.verfehlt} von ${steht.spruenge}`);
});
