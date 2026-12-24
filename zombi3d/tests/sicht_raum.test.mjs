// 21.12. Gehört zu sicht_deckung.test.mjs: dort die Regel, hier die Verdrahtung im echten Spielraum (die Gegenprobe zeigte, dass ein abgeklemmter Qualm sonst niemandem auffällt).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
let server, c, sr, P;
before(async () => {
  const port = await freierPort(); server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  c = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Sicht' }); c.onMessage('*', () => {});
  assert.ok(await bis(() => c.state?.spieler?.has(c.sessionId))); sr = matchMaker.getLocalRoomById(c.roomId); P = offenerPlatz(15); P = { x: P.x ?? P[0], z: P.z ?? P[1] };
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const zu = () => sr.nebelSperrt(P.x - 12, P.z, P.x + 12, P.z), warteTakt = () => { sr.qualm.bis = -Infinity; };

test('Einschlag am Boden: Staub sperrt sofort; Treffer hoch in der Luft nicht', () => {
  const y = sr.welt.gelaende.terrainAn(P.x, P.z); sr.qualm.neuStart(); assert.equal(zu(), false);
  sr.einschlaege.ausloesen(P.x, y + 30, P.z, 3); assert.equal(zu(), false, 'Luftziel'); assert.equal(sr.zombies.nebel(P.x - 12, P.z, P.x + 12, P.z), false);
  sr.einschlaege.ausloesen(P.x, y, P.z, 3); assert.equal(zu(), true, 'Staub'); assert.equal(sr.zombies.nebel(P.x - 12, P.z, P.x + 12, P.z), true, 'gilt auch für die Soldaten');
  sr.qualm.neuStart(); assert.equal(zu(), false);
});
test('gesprengtes Auto: der Rauch sperrt, nur plattgewalzt nicht', () => {
  const autos = sr.fahr.liste.filter(f => f.art === 'opel' && !f.platt && !f.insassen.length), stell = f => { f.x = P.x; f.z = P.z; sr.welt.kollision.hind.versetze(f.k, P.x, P.z, 0); };
  assert.ok(autos.length > 1); stell(autos[0]); sr.fahr.plattmachen(autos[0], 0); warteTakt(); assert.equal(zu(), false, 'plattgewalzt');
  sr.welt.kollision.hind.versetze(autos[0].k, P.x + 60, P.z, 0); autos[0].x += 60;
  stell(autos[1]); sr.fahr.plattmachen(autos[1], 2); warteTakt(); assert.equal(zu(), true, 'brennt'); autos[1].x += 60; sr.welt.kollision.hind.versetze(autos[1].k, P.x + 60, P.z, 0); warteTakt(); assert.equal(zu(), false);
});
test('Explosion und Handgranate: hinter dem Auto kaum Splitter, im Freien voll', () => {
  const f = sr.fahr.liste.find(q => q.art === 'opel' && !q.platt && !q.insassen.length), hat = (mitAuto, wie) => {
    f.x = P.x + (mitAuto ? 0 : 60); f.z = P.z; f.w = 0; sr.welt.kollision.hind.versetze(f.k, f.x, f.z, 0);
    const z = sr.zombies.spawn(P.x + 1.9, P.z, 0, 0); z.lp = z.lpMax = 1e6; z.hingelegt = true; wie(P.x - 1.9, P.z); const weg = 1e6 - z.lp; sr.zombies.liste.delete(z.id); return weg;
  };
  for (const [n, wie] of [['sprengen', (x, z) => sr.einschlaege.sprengen(x, z, { radius: 6, soldat: 1000, spieler: 0 })], ['Handgranate', (x, z) => sr.granaten.explodieren({ x, z, y: sr.welt.gelaende.terrainAn(x, z), ebene: 0, von: null })]]) {
    const frei = hat(false, wie), hinter = hat(true, wie); assert.ok(frei > 0, `${n} im Freien ${frei}`); assert.ok(hinter < frei * 0.4, `${n}: hinter dem Auto ${hinter}, im Freien ${frei}`);
  }
});
