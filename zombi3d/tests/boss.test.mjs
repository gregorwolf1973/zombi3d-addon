// 0.65.0 Boss-Zombies: Rufen, Zähigkeit, Hieb mit Rückstoß, Beute, Auftreten nach Uhr, Trefferzonen und Modelle.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { grundwerte, laufzeit, ausOptionen } from '../server/einstellungen.mjs';
import { ZOMBIE_TYPEN, zombieForm, zombieHoehe, ZOMBIE_NENNHOEHE, zombieModellNamen, ZA } from '../gemeinsam/regeln.mjs';
import { BOSSE, BOSS_ARTEN, BOSS_TREFFER_MAX } from '../gemeinsam/boss.mjs';
import { zielTreffer } from '../gemeinsam/schuss.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Daten: Modelle, Bewegungsnamen, Trefferzonen (Kopf des Brockens sitzt vorn), Vorgaben', () => {
  for (const art of BOSS_ARTEN) {
    const b = fs.readFileSync(new URL(`../client/modelle/figuren/${art}.glb`, import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    assert.equal(j.scenes[0].extras.zombi3d.fest, true, art);
    if (art === 'boss_daemon') assert.deepEqual(j.animations.map(a => a.name).sort(), ['Death', 'Eigen_Schrei', 'Idle', 'Idle_Attack', 'Walk']);
    const t = ZOMBIE_TYPEN.indexOf(art); assert.ok(t >= 0 && t < 256);
    assert.equal(zombieHoehe('7', t), ZOMBIE_NENNHOEHE); assert.deepEqual(zombieForm(t, ZA.liegen, 0), { koerper: BOSSE[art].koerper, faktor: 1 });
    assert.equal(zombieModellNamen('?zombies=comic')[t], art, 'Bosse werden nie ersetzt');
  }
  const typ = ZOMBIE_TYPEN.indexOf('boss_brocken'), K = BOSSE.boss_brocken.koerper, ziel = { x: 0, z: 0, y: 0, typ, anim: 0, merkmal: 0, groesse: ZOMBIE_NENNHOEHE, blick: Math.PI / 2 };
  assert.equal(zielTreffer([K.kopfVor + 0.25, K.kopfY + 0.15, -5], [0, 0, 1], ziel, 0, 20)?.zone, 'kopf', 'vor der Körpermitte in Blickrichtung');
  assert.equal(laufzeit(grundwerte()).boss.an, true); assert.equal(ausOptionen({ zombies_grund: 0 }).boss.an, false, 'andere Tests bleiben ungestört');
});

let server, raum, sr, sid, P;
before(async () => {
  const port = await freierPort(); server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, boss: { an: true, abstand: 2, lp: 30, schaden: 3, angriff: true } } });
  raum = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Jäger' }); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  sr = matchMaker.getLocalRoomById(raum.roomId); sid = raum.sessionId; sr.setSimulationInterval(() => {}, 1e8); sr.zombies.nachschubAn = false;
  P = offenerPlatz(12);
});
after(async () => { await raum?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const lauf = () => sr.lauf.get(sid);
const stellen = () => { const l = lauf(); Object.assign(l, { x: P.x, z: P.z, ebene: 0, lp: 100, unten: false, schutzT: 0 }); l.queue.length = 0; sr.zombies.liste.clear(); sr.boss.neuStart(); };

test('Nur ein Boss; sehr zäh; kein Treffer erledigt ihn allein; er taumelt nicht; Beute und Meldung beim Tod', () => {
  stellen();
  const z = sr.boss.rufen('boss_brocken', { x: P.x, z: P.z + 8 });
  assert.ok(z && z.boss === 'boss_brocken'); assert.equal(sr.boss.rufen('boss_daemon', { x: P.x + 5, z: P.z + 8 }), null);
  assert.equal(z.lpMax, Math.round(sr.einst.zombieLp * 30 * BOSSE.boss_brocken.lp));
  assert.equal(sr.zombies.treffer(z, 1e9, P.x, P.z, sid), false); assert.ok(Math.abs(z.lp - z.lpMax * (1 - BOSS_TREFFER_MAX)) < 1e-6);
  const vor = [z.x, z.z]; sr.zombies.treffer(z, 10, P.x, P.z, sid, { rueck: 2, taumel: 1, schuss: true, kopf: true }); assert.deepEqual([z.x, z.z], vor); assert.ok(!(z.taumelT > 0) && !z.tot);
  const dinge = () => sr.boden.liste?.size ?? sr.state.boden?.size ?? 0, davor = dinge();
  let n = 0; while (!z.tot && n++ < 20) sr.zombies.treffer(z, 1e9, P.x, P.z, sid);
  assert.ok(z.tot && n <= 9); assert.ok(dinge() >= davor + 4, 'Beute liegt: ' + (dinge() - davor));
  assert.equal(sr.boss.lebt(), null);
});

test('Hieb: trifft aus größerer Entfernung, härter als ein Zombie, und schleudert zurück', () => {
  stellen();
  const z = sr.boss.rufen('boss_daemon', { x: P.x, z: P.z + 2.2 }); z.ziel = sid; z.blick = Math.PI;
  for (let i = 0; i < 60 && lauf().lp === 100; i++) sr.schritt(0.05);
  assert.ok(100 - lauf().lp > sr.einst.zombieSchaden * 2, 'Schaden ' + (100 - lauf().lp));
  assert.ok(P.z - lauf().z > 1, 'zurückgeschleudert um ' + (P.z - lauf().z).toFixed(2));
});

test('Uhr: der erste Boss kommt nach der halben Wartezeit, nicht während der Tagruhe', () => {
  stellen(); sr.zombies.nachschubAn = true; const spawn = sr.zombies.spawnPunkt; sr.zombies.spawnPunkt = () => ({ x: P.x, z: P.z + 9 }); const ruhe = sr.zeit.ruhe;
  try {
    sr.zeit.ruhe = () => true; for (let i = 0; i < 200; i++) sr.boss.schritt(1); assert.equal(sr.boss.lebt(), null);
    sr.zeit.ruhe = () => false; for (let i = 0; i < 58; i++) sr.boss.schritt(1); assert.equal(sr.boss.lebt(), null);
    for (let i = 0; i < 4; i++) sr.boss.schritt(1); assert.ok(sr.boss.lebt());
  } finally { sr.zombies.spawnPunkt = spawn; sr.zeit.ruhe = ruhe; sr.zombies.nachschubAn = false; }
});
