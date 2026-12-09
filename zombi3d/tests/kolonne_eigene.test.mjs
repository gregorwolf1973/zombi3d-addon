// 9.12. Gregor: eigene Soldaten nicht überfahren (Kolonne wartet), Totwinkel der Bordwaffe nah am Panzer, Infanterie hinter dem Panzer als Haufen mit Sicherern
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, WARTE, ROHR_UNTEN } from '../server/kolonne.mjs';
import { haufenPlatz } from '../server/vorruecken.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

const glied = { x: 0, z: 0, w: 0, l: 7, b: 3.5, platt: false };   // fährt nach +z
const mit = soldaten => Object.assign(Object.create(KolonnenSystem.prototype), { raum: { zombies: { liste: new Map(soldaten.map((z, i) => [i, { soldat: true, tot: false, ...z }])) } }, boden: () => 0 });

test('Kolonne wartet vor eigenem Soldaten in der Fahrspur, nicht vor Feinden oder Soldaten daneben', () => {
  const K = { seite: SEITE.BW, glieder: [glied] };
  assert.equal(mit([{ x: 0.5, z: 3.5 + 3, seite: SEITE.BW }]).eigeneVorne(K), true, 'eigener Soldat 3 m vor dem Bug');
  assert.equal(mit([{ x: 0.5, z: 3.5 + 3, seite: SEITE.N }]).eigeneVorne(K), false, 'Feind: kein Halt');
  assert.equal(mit([{ x: 4, z: 6, seite: SEITE.BW }]).eigeneVorne(K), false, 'neben der Spur');
  assert.equal(mit([{ x: 0, z: 3.5 + WARTE.vor + 1, seite: SEITE.BW }]).eigeneVorne(K), false, 'weit voraus');
  assert.equal(mit([{ x: 0, z: -6, seite: SEITE.BW }]).eigeneVorne(K), false, 'hinter dem Panzer');
});

test('Totwinkel: nah am Panzer (unter dem tiefsten Rohrwinkel) kein Ziel, weiter weg schon', () => {
  const S = mit([]), B = { rohr: 3, hoch: 2.4 };
  assert.equal(S.imTotwinkel(glied, B, { x: 0, z: 5, y: 0 }), true, '5 m: zu nah');
  assert.equal(S.imTotwinkel(glied, B, { x: 0, z: 12, y: 0 }), true, '12 m am Boden: unter dem Rohr');
  assert.equal(S.imTotwinkel(glied, B, { x: 0, z: 30, y: 0 }), false, '30 m: trifft');
  assert.equal(S.imTotwinkel(glied, B, { x: 0, z: 12, y: 3 }), false, 'oben im Fenster: trifft');
  assert.ok(ROHR_UNTEN < 0 && ROHR_UNTEN > -0.3);
});

test('Haufen hinter dem Panzer: Plätze im Wannenschatten, zwei Sicherer seitlich mit Blick nach außen', () => {
  const b = 3.5;
  for (const i of [0, 1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15]) { const [hinten, quer, blick] = haufenPlatz(i, b); assert.ok(hinten <= 0 && Math.abs(quer) <= b / 2 && blick === 0, `Platz ${i}`); }
  const r = haufenPlatz(2, b), l = haufenPlatz(3, b);
  assert.ok(r[1] > b / 2 + 1 && l[1] < -b / 2 - 1, 'Sicherer neben dem Panzer'); assert.deepEqual([r[2], l[2]], [1, -1]);
  const plaetze = [0, 1, 4, 5, 6, 7, 8, 9].map(i => haufenPlatz(i, b));
  for (let i = 0; i < plaetze.length; i++) for (let j = i + 1; j < plaetze.length; j++) assert.ok(Math.hypot(plaetze[i][0] - plaetze[j][0], plaetze[i][1] - plaetze[j][1]) > 0.9, `Abstand ${i}/${j}`);
});
