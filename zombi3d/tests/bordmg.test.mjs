// 25.12.2026 Bord-MG des Spielers in Leopard, Marder und Puma: Regel (gemeinsam/bordmg.mjs), Schuss gegen den echten Server (server/bordmg.mjs)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { BORDMG, mgMuendung, mgNeu, mgKann, mgSchuss, mgSchritt, mgFehlt, mgAnzeige } from '../gemeinsam/bordmg.mjs';
import { muendung } from '../gemeinsam/kanone.mjs';
import { FZMUN, MUN_AUF_S, munNeu, munSchritt } from '../gemeinsam/fahrzeugmunition.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Regel: Mündung sitzt fest neben dem Rohr, auch bei gedrehtem Turm und gehobenem Rohr', () => {
  for (const [art, B] of Object.entries(BORDMG)) {
    assert.ok(FZMUN[art], art);
    const soll = Math.hypot(B.seit, B.hoch, B.vor);
    for (const [w, turm, rohr] of [[0, 0, 0], [1, 2.2, 0.1], [2, -1.3, 0.3], [0, 3, -0.08]]) {
      const f = { art, x: 5, z: -3, w, turm, rohr }, mu = muendung(f, 2), p = mgMuendung(mu, f), v = p.map((c, i) => c - mu.zapfen[i]);
      assert.ok(Math.abs(Math.hypot(...v) - soll) < 1e-6, `${art}: Abstand zum Zapfen bleibt gleich`);
      assert.ok(Math.abs(v[0] * mu.d[0] + v[1] * mu.d[1] + v[2] * mu.d[2] - B.vor) < 1e-6, `${art}: Lage in Rohrrichtung`);
    }
  }
  const f = { art: 'marder', x: 0, z: 0, w: 0, turm: 0, rohr: 0 }, mu = muendung(f, 0); assert.ok(mgMuendung(mu, f)[0] > mu.zapfen[0] + 0.7, 'Marder: links vom Rohr (+x bei Blick nach +z)');
});

test('Regel: Marder wechselt nach 500 Schuss den Kasten, Leopard nicht; leer bleibt leer; Ladestelle füllt auf', () => {
  const m = mgNeu('marder'); for (let i = 0; i < 500; i++) { assert.equal(mgKann(m), 'ok'); mgSchuss(m, 'marder'); }
  assert.deepEqual([mgKann(m), m.gesamt, mgAnzeige(m)], ['umladen', 4500, [0, 4500, 8]]);
  for (let t = 0; t < 7.8; t += 0.1) mgSchritt(m, 'marder', 0.1); assert.equal(mgKann(m), 'umladen'); for (let t = 0; t < 0.5; t += 0.1) mgSchritt(m, 'marder', 0.1); assert.deepEqual([mgKann(m), m.kasten], ['ok', 500]);
  const l = mgNeu('leopard'); for (let i = 0; i < 4750; i++) mgSchuss(l, 'leopard'); assert.equal(mgKann(l), 'leer'); mgSchritt(l, 'leopard', 60); assert.equal(mgKann(l), 'leer');
  const v = munNeu('leopard'); v.mg.gesamt = v.mg.kasten = 0; assert.ok(mgFehlt(v.mg, 'leopard'));
  for (let t = 0; t < MUN_AUF_S / 2; t += 0.1) munSchritt(v, 'leopard', 0.1, true, true); assert.ok(Math.abs(v.mg.gesamt - 2375) < 60, 'nach der halben Zeit halb voll: ' + v.mg.gesamt); assert.ok(v.ladend);
  for (let t = 0; t < MUN_AUF_S / 2 + 0.5; t += 0.1) munSchritt(v, 'leopard', 0.1, true, true); assert.deepEqual([v.mg.gesamt, v.mg.kasten, v.ladend], [4750, 4750, false]);
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Server: Bord-MG trifft einen Soldaten (drei Körpertreffer), zieht Munition ab, hält die Schussfolge, schont eigene Soldaten', async () => {
  const c = new Client(url), raum = await c.create('zombi3d', { name: 'MG' }), kn = [], marker = []; raum.onMessage('kn', m => kn.push(m)); raum.onMessage('marker', m => marker.push(m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  const sr = matchMaker.getLocalRoomById(raum.roomId), l = sr.lauf.get(raum.sessionId), o = offenerPlatz(15), F = sr.fahr; sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  const leo = F.liste.find(f => f.art === 'leopard' && !f.nr); Object.assign(leo, { x: o.x, z: o.z - 11, w: 0, turm: 0, rohr: 0, v: 0, platt: false }); sr.welt.kollision.hind.versetze(leo.k, leo.x, leo.z, 0); F.aktivieren(leo);
  const p = F.platzNeben(leo); l.x = p.x; l.z = p.z; l.schutzT = 99; raum.send('einsteigen', leo.k); assert.ok(await bis(() => l.fz === leo.k));
  raum.send('bordmg'); assert.ok(await bis(() => kn.length), 'Meldung an alle'); assert.equal(kn[0][1], 2, 'MG3'); assert.equal(leo.mun.mg.gesamt, 4749); assert.equal(leo.mun.gesamt, 42, 'Kanone unberührt');
  // gerade Bahn: der Soldat steht genau in Schussrichtung
  const { bordMgFeuern } = await import('../server/bordmg.mjs'), treffer = [], alt = sr.zombies.treffer.bind(sr.zombies); sr.zombies.treffer = (z, s, ...r) => { treffer.push([z.id, s]); return false; };
  const y0 = sr.welt.gelaende.terrainAn(leo.x, leo.z), zx = leo.x, zz = leo.z + 16, mu = muendung(leo, y0), ziel = sr.welt.gelaende.hoeheAn(zx, zz) + 1.2; leo.rohr = Math.atan2(ziel - mu.zapfen[1], 16);
  const s = { id: 9001, x: zx, z: zz, ebene: 0, typ: 'mensch', anim: 0, soldat: 'g_s1', seite: 'n', tot: false, s: { druck: 0, suchPause: 0 }, blick: Math.PI, lp: 100 }; sr.zombies.liste.set(s.id, s);
  let t = 1000; leo.mgT = 0; for (let i = 0; i < 5; i++) bordMgFeuern(F, raum.sessionId, () => 0.5, t += 0.2);
  assert.equal(treffer.length, 5, 'alle fünf sitzen: ' + JSON.stringify(treffer)); assert.ok(treffer.every(x => x[0] === 9001 && x[1] >= 20)); for (const B of Object.values(BORDMG)) assert.ok(B.schaden * 3 >= 100 && B.schaden * 2 < 100, B.name + ': drei Körpertreffer reichen'); assert.ok(await bis(() => marker.length >= 5));
  // Schussfolge: 100 Meldungen auf einmal ergeben nur den kleinen Vorgriff
  treffer.length = 0; leo.mgT = 0; t += 10; for (let i = 0; i < 100; i++) bordMgFeuern(F, raum.sessionId, () => 0.5, t); assert.ok(treffer.length <= 4, 'Vorgriff begrenzt: ' + treffer.length);
  // eigene Soldaten werden nicht getroffen
  s.seite = 'bw'; treffer.length = 0; bordMgFeuern(F, raum.sessionId, () => 0.5, t += 10); assert.equal(treffer.length, 0);
  // leer: kein Schuss
  s.seite = 'n'; leo.mun.mg.gesamt = leo.mun.mg.kasten = 0; assert.equal(bordMgFeuern(F, raum.sessionId, () => 0.5, t += 10), null);
  sr.zombies.treffer = alt; sr.zombies.liste.delete(9001); raum.send('aussteigen'); await bis(() => l.fz === null); assert.equal(bordMgFeuern(F, raum.sessionId), null, 'ausgestiegen'); await raum.leave();
});
