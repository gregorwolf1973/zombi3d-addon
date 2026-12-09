// 9.12. Gregor: „Der russische Schützenpanzer trifft mich nicht oder verletzt mich kaum“ – die Garbe der Bordwaffe flog durch Spieler hindurch
// (sie standen nicht in der Trefferliste der Schussbahn) und schlug weit dahinter ein. Jetzt hält der Spieler die Bahn auf und bekommt einen Volltreffer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, BORD } from '../server/kolonne.mjs';

const raum = (spielerListe) => {
  const treffer = [], explosionen = [];
  const r = {
    treffer, explosionen, lauf: new Map(spielerListe), zombies: { zeit: 10, liste: new Map(), merkeLaerm() {} }, fahr: { aktiv: [], liste: [] },
    welt: { kollision: { strahl: () => 1, baumStrahl: () => 1, baeume: [], bewege: (x, z, nx, nz) => [nx, nz] }, gelaende: { terrainAn: () => 0 } },
    einschlaege: { sprengen: (x, z, s) => explosionen.push({ x, z, s }) },
    kriegswaffen: { fahrzeuge: () => [] }, broadcast() {},
    spielerGetroffen: (sid, menge, biss, quelle, zone, ursache) => treffer.push({ sid, menge, quelle, ursache }),
  };
  return r;
};
const spieler = (seite, x, z, extra = {}) => ({ seite, x, z, ebene: 0, w: { plaetze: [] }, inv: { plaetze: [] }, ...extra });

test('BTR-82 trifft einen stehenden Spieler direkt: Volltreffer ohne Westenschutz, Einschlag beim Spieler statt dahinter', () => {
  const r = raum([['bw1', spieler('bw', 0, 60)]]), ks = new KolonnenSystem(r);
  ks.rnd = () => 0.5;   // keine Streuung
  ks.boden = () => 0;
  const g = { art: 'btr82', x: 0, z: 0, turm: 0, rohr: Math.atan2(1.2 - 2.6, 60 - 2.6), k: 3 }, B = BORD.btr82, K = { seite: 'n' };
  ks.schuss(K, g, B, { x: 0, z: 60, y: 1.2, sid: 'bw1' });
  assert.equal(r.treffer.length, 1, 'Volltreffer gemeldet');
  assert.equal(r.treffer[0].sid, 'bw1'); assert.equal(r.treffer[0].menge, B.voll); assert.equal(r.treffer[0].quelle, undefined, 'keine Splitter-/Schussregel: Weste schützt nicht');
  assert.match(r.treffer[0].ursache, /BTR-82.*Volltreffer/);
  assert.equal(r.explosionen.length, 1); assert.ok(Math.abs(r.explosionen[0].z - 60) < 1, `Einschlag am Spieler (z ${r.explosionen[0].z.toFixed(1)})`);
});

test('Eigene Spieler, Spieler im Fahrzeug und am Boden Liegende (unten) halten die Bahn nicht auf', () => {
  for (const [name, l] of [['eigen', spieler('n', 0, 60)], ['an Bord', spieler('bw', 0, 60, { anBord: true })], ['unten', spieler('bw', 0, 60, { unten: true })]]) {
    const r = raum([['x', l]]), ks = new KolonnenSystem(r); ks.rnd = () => 0.5; ks.boden = () => 0;
    const g = { art: 'btr82', x: 0, z: 0, turm: 0, rohr: Math.atan2(1.2 - 2.6, 60 - 2.6), k: 3 };
    ks.schuss({ seite: 'n' }, g, BORD.btr82, { x: 0, z: 60, y: 1.2 });
    assert.equal(r.treffer.length, 0, name);
    assert.ok(r.explosionen.every(e => e.z > 70), `${name}: Garbe fliegt weiter`);
  }
});

test('Jede Bordwaffe hat einen Volltreffer-Schaden; Kanone tödlicher als Maschinenkanone', () => {
  for (const [art, B] of Object.entries(BORD)) assert.ok(B.voll > 0, art);
  assert.ok(BORD.t80.voll > BORD.btr82.voll);
});
