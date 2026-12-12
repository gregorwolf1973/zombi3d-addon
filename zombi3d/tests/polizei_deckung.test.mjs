// 0.99.131 Gregor: „man kniet nicht hinter dem Auto, wenn drumherum Gefechte stattfinden“ – wegfahren oder wegrennen; für eigene Kolonnen den Wagen zur Seite fahren
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HinterlandSystem, POLIZEI } from '../server/hinterland.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

function aufbau() {
  const feinde = [], panzer = [], liste = [], auto = { k: 0, x: 0, z: 0, w: 0, insassen: [], platt: false, hinterland: { art: 'sperre' } };
  const raum = { einst: { spielart: 'gefecht' }, lauf: new Map(), broadcast: () => {}, kolonnen: { liste }, fahr: { liste: [auto] },
    welt: { kollision: { blockiert: () => false }, innen: null },
    gegner: { front: { d: 0 }, soldaten: s => feinde.filter(q => !s || q.seite === s), panzer: () => panzer } };
  const H = new HinterlandSystem(raum, () => 0.5);
  const l = (x, z) => ({ x, z, hx: x, hz: z, tx: x, tz: z, lage: 0, blick: 0, figur: 'rb_polizistin', tot: false });
  H.sperren = [{ k: 0, x: 0, z: 0, w: 0, leute: [l(-1.6, 3), l(1.6, 3)] }];
  const s = H.sperren[0];
  return { H, s, feinde, panzer, liste, auto, laufen: sek => { for (let t = 0; t < sek; t += 0.1) { H.polizei(0.1); H.fahre(auto); } } };
}
const posten = s => s.leute.every(l => !l.drin && l.lage === 0 && Math.hypot(l.x - l.hx, l.z - l.hz) < 0.05);

test('Gefecht in der Nähe: beide steigen ein und fahren nach hinten, danach zurück', () => {
  const { s, feinde, auto, laufen } = aufbau();
  laufen(2); assert.ok(posten(s), 'ohne Gefahr auf dem Posten');
  feinde.push({ x: 0, z: 90, seite: SEITE.N });
  laufen(15);
  assert.ok(s.leute.every(l => l.drin), 'im Wagen'); assert.ok(Math.hypot(auto.x, auto.z) > 40, `weggefahren (${Math.hypot(auto.x, auto.z).toFixed(0)} m)`);
  feinde.length = 0; laufen(POLIZEI.ruhe + 30);
  assert.ok(Math.hypot(auto.x, auto.z) < 0.1, 'Wagen wieder quer an der Sperre'); assert.ok(posten(s), 'Polizisten auf dem Posten');
});

test('Eigene Soldaten lösen nichts aus, ein Einschlag schon', () => {
  const { H, s, feinde, laufen } = aufbau();
  feinde.push({ x: 0, z: 10, seite: SEITE.BW }); laufen(2); assert.ok(posten(s));
  H.knall(20, 20); laufen(8); assert.ok(s.leute.every(l => l.drin));
});

test('Feindpanzer ganz nah: zu Fuß weit weg, der Wagen bleibt', () => {
  const { s, panzer, auto, laufen } = aufbau();
  panzer.push({ x: 0, z: 25, seite: SEITE.N }); laufen(20);
  for (const l of s.leute) { assert.ok(!l.drin); assert.equal(l.lage, 2); assert.ok(Math.hypot(l.x, l.z - 25) > 55, 'weit weg'); }
  assert.ok(Math.hypot(auto.x, auto.z) < 0.1);
});

test('Eigene Kolonne: Wagen zur Seite, solange warten, danach wieder quer', () => {
  const { H, s, liste, auto, laufen } = aufbau(), glied = { x: 0, z: -90, w: 0, platt: false };
  liste.push({ seite: SEITE.BW, glieder: [glied] });
  laufen(0.2); assert.ok(H.imWeg(0, -3), 'Kolonne wartet, solange der Wagen auf der Straße steht');
  laufen(8);
  assert.ok(!H.imWeg(0, -3), 'Straße frei'); assert.ok(Math.abs(auto.x) >= 6, `am Rand (${auto.x.toFixed(1)})`); assert.equal(s.leute.filter(l => l.drin).length, 0, 'ausgestiegen');
  glied.z = 60; laufen(25);
  assert.ok(Math.hypot(auto.x, auto.z) < 0.1, 'wieder quer'); assert.ok(posten(s));
});

test('Nachricht: wer im Wagen sitzt, wird nicht mehr gezeichnet', () => {
  const { H, s } = aufbau();
  assert.equal(H.nachricht().s[0][4][0].length, 10);
  s.leute[0].drin = true; assert.equal(H.nachricht().s[0][4].length, 1);
});
