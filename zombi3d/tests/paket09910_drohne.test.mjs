// 10.12. Gregor: N-Feinddrohne nur ein Artillerieangriff, danach heim; „Volle Deckung“ ohne Warteschlange
import test from 'node:test';
import assert from 'node:assert/strict';
import { AufklaerungSystem, SCHLAG } from '../server/aufklaerung.mjs';
import { FunkSchlange } from '../gemeinsam/funkschlange.mjs';

test('Feinddrohne N: nur ein Angriff, danach fliegt sie weg', () => {
  const raum = { einst: { spielart: 'sonstwas', truppen: {} }, lauf: new Map(), einschlaege: { ausloesen() {}, sprengen() {} }, welt: { kollision: {}, gelaende: { terrainAn: () => 0 } } };
  const A = new AufklaerungSystem(raum, () => 0.5); A.uhr = SCHLAG.schon + 1; A.beginn = 0;
  const d = { nr: 1, seite: 'n', phase: 'kreisen', x: 0, z: 0 }; A.liste.push(d);
  const auftrag = () => A.auftrag({ drohne: d, seite: 'n', x: 10, z: 10, t: -1, n: 0, fest: true, ohneEinschiessen: true, geschuetz: {} });
  assert.equal(auftrag(), true); A.uhr += SCHLAG.abstand + 1; assert.equal(auftrag(), false, 'kein zweiter Angriff');
  for (let i = 0; i < 40; i++) A.artillerie(1);
  assert.equal(d.phase, 'heim');
});
test('Funk: Warnung läuft sofort, andere warten dahinter', () => {
  const q = new FunkSchlange(); q.ein('📻 a', 0); q.naechster(0); assert.equal(q.sofort('📻 Deckung', 1000), '📻 Deckung'); q.ein('📻 b', 1000); assert.equal(q.naechster(2000), null);
});
test('Einschläge ohne Warnung halten Abstand, angesagte treffen wie bisher', () => {
  const wo = [], lauf = new Map([['a', { x: 0, z: 0 }], ['b', { x: 20, z: 0 }]]);
  const A = new AufklaerungSystem({ einst: {}, lauf, welt: { kollision: {}, gelaende: { terrainAn: () => 0 } }, einschlaege: { ausloesen: (x, y, z) => wo.push([x, z]), sprengen() {} } }, () => 0.3);
  for (const [x, z] of [[0, 0], [10, 0], [5, 8], [19, 1]]) A.knall(x, z, 2, 'n');
  assert.ok(wo.length > 0);
  for (const [x, z] of wo) for (const l of lauf.values()) assert.ok(Math.hypot(l.x - x, l.z - z) >= 25.9, `${x} ${z}`);
  wo.length = 0; A.knall(1, 1, 2, 'n', true); assert.deepEqual(wo, [[1, 1]]);
});
