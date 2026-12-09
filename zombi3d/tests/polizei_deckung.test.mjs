// 0.99.62 Gregor: „Polizisten an der Straßensperre stehen dumm rum“ – Deckung hinter dem Wagen, Flucht vor dem Panzer, danach zurück auf den Posten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HinterlandSystem, POLIZEI } from '../server/hinterland.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

function aufbau() {
  const feinde = [], panzer = [], gesendet = [];
  const raum = { einst: { spielart: 'gefecht' }, lauf: new Map(), broadcast: (t, m) => gesendet.push(m),
    welt: { kollision: { blockiert: () => false }, innen: null },
    gegner: { front: { d: 0 }, soldaten: s => feinde.filter(q => !s || q.seite === s), panzer: () => panzer } };
  const H = new HinterlandSystem(raum, () => 0.5);
  const l = (x, z) => ({ x, z, hx: x, hz: z, tx: x, tz: z, lage: 0, blick: 0, figur: 'rb_polizistin', tot: false });
  H.sperren = [{ k: 1, x: 0, z: 0, w: 0, leute: [l(-1.6, 3), l(1.6, 3)] }];
  return { H, feinde, panzer, gesendet, laufen: s => { for (let t = 0; t < s; t += 0.1) H.polizei(0.1); } };
}

test('Feind in der Nähe: Polizisten ducken sich hinter den Wagen (abgewandte Seite, Blick zum Feind), danach zurück', () => {
  const { H, feinde, laufen } = aufbau();
  laufen(2); assert.ok(H.sperren[0].leute.every(l => l.lage === 0), 'ohne Gefahr auf dem Posten');
  feinde.push({ x: 0, z: 40, seite: SEITE.N });
  laufen(4);
  for (const l of H.sperren[0].leute) {
    assert.equal(l.lage, 1);
    assert.ok(l.z < -1.5, `hinter dem Wagen (z ${l.z.toFixed(1)})`);
    assert.ok(Math.abs(l.blick) < 0.5, 'Blick zum Feind');
  }
  feinde.length = 0; laufen(POLIZEI.ruhe * 1.1 + 4);
  for (const l of H.sperren[0].leute) { assert.equal(l.lage, 0); assert.ok(Math.hypot(l.x - l.hx, l.z - l.hz) < 0.01, 'wieder auf dem Posten'); }
});

test('Eigene Soldaten lösen nichts aus, ein Einschlag schon', () => {
  const { H, feinde, laufen } = aufbau();
  feinde.push({ x: 0, z: 10, seite: SEITE.BW }); laufen(2);
  assert.ok(H.sperren[0].leute.every(l => l.lage === 0));
  H.knall(20, 20); laufen(1);
  assert.ok(H.sperren[0].leute.every(l => l.lage === 1));
});

test('Feindpanzer nah: Polizisten rennen vom Panzer weg', () => {
  const { H, panzer, laufen } = aufbau();
  panzer.push({ x: 0, z: 25, seite: SEITE.N }); laufen(5);
  for (const l of H.sperren[0].leute) { assert.equal(l.lage, 2); assert.ok(Math.hypot(l.x, l.z - 25) > 35, 'weit weg vom Panzer'); }
});

test('Nachricht: Polizisten mit Lage, Ziel und festem Postenplatz', () => {
  const { H } = aufbau();
  const m = H.nachricht(); assert.equal(m.s[0][4][0].length, 10); assert.deepEqual(m.s[0][4][0].slice(8), [-160, 300]);
});
