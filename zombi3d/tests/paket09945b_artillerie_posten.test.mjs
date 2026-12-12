// 0.99.145: eigene Soldaten weichen feindlicher Artillerie aus; die Posten hinter Sandsäcken stehen und beobachten
import test from 'node:test';
import assert from 'node:assert/strict';
import { artillerieAlarm, alarmBei, schutz, SCHUTZ } from '../server/artillerieschutz.mjs';
import { stellungHoeren } from '../server/gegner_ki.mjs';

const welt = () => ({ zombies: { zeit: 100 }, welt: { kollision: { blockiert: () => false }, innen: null }, aufklaerung: { feuer: [] } });

test('Alarm: nur Gegenseite, hinaus aus dem Gebiet, danach Entwarnung', () => {
  const r = welt(), a = { x: 0, z: 0, seite: 'n', fest: true }; r.aufklaerung.feuer.push(a); artillerieAlarm(r, a);
  const o = { x: 5, z: 0 }, merk = {};
  assert.equal(alarmBei(r, 'n', o), null, 'eigener Schlag');
  const s = schutz(r, 'bw', o, merk);
  assert.ok(s && !s.da && Math.hypot(s.ziel.x, s.ziel.z) > 50, 'Ziel außerhalb');
  assert.equal(schutz(r, 'bw', { x: s.ziel.x, z: s.ziel.z }, merk).da, true, 'angekommen');
  r.zombies.zeit += 30; assert.ok(alarmBei(r, 'bw', o), 'solange gefeuert wird');
  r.aufklaerung.feuer.length = 0; r.zombies.zeit += SCHUTZ.nachlauf + 0.5;
  assert.equal(schutz(r, 'bw', o, merk), null, 'Entwarnung');
});

test('Knall weckt die Posten hinter Sandsäcken', () => {
  const z = { x: 0, z: 0, s: { stg: {} } };
  stellungHoeren([z], 60, 0, 200);
  assert.deepEqual(z.s.stg.knallNeu, { x: 60, z: 0 });
});

test('echter Server: ein Soldat im Freien rennt aus dem Artillerie-Gebiet', async () => {
  const { starte } = await import('../server/index.mjs'), { matchMaker } = await import('@colyseus/core'), { Client } = await import('@colyseus/sdk');
  const { artenMit, SEITEN_WAFFEN } = await import('../gemeinsam/gegner.mjs'), { ZOMBIE_TYPEN } = await import('../gemeinsam/regeln.mjs');
  const { freierPort, bis } = await import('./hilfe.mjs');
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    Object.assign(raum.einst.truppen, { auftraege: false, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 }); raum.gegner.t = 1e9;
    const o = raum.welt.start[0]; Object.assign(l, { x: o.x + 300, z: o.z });
    const takt = sek => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    let frei = null;   // der Start liegt im Safehouse – ein freier Fleck draußen
    for (let r = 20; r < 90 && !frei; r += 5) for (let w = 0; w < 6.3 && !frei; w += 0.5) { const x = o.x + Math.sin(w) * r, zz = o.z + Math.cos(w) * r; if (!raum.welt.kollision.blockiert(x, zz, 1) && raum.welt.innen.hausAn(x, zz) < 0) frei = { x, z: zz }; }
    const z = raum.zombies.spawn(frei.x, frei.z, ZOMBIE_TYPEN.indexOf(artenMit('bw', SEITEN_WAFFEN.bw.schuetze)[0]), 0, {}, 0);
    z.seite = 'bw'; z.trupp = { art: 'angriff', seite: 'bw', seit: raum.zombies.zeit, nebel: 0 };
    takt(1);
    const x0 = z.x, z0 = z.z, ang = { x: z.x, z: z.z, seite: 'n', fest: true };
    raum.aufklaerung.feuer.push({ ...ang, t: -60, n: 0, walze: 1 }); const f = raum.aufklaerung.feuer.at(-1); artillerieAlarm(raum, f);
    takt(25);
    assert.ok(Math.hypot(z.x - x0, z.z - z0) > 35, 'hinausgerannt: ' + Math.round(Math.hypot(z.x - x0, z.z - z0)));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
