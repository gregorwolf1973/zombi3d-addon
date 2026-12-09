// 0.99.57 Gregor: „liegende Bots stapeln sich“ – vor dem Hinlegen freien Fleck suchen, Liegende kriechen auseinander, Soldaten knien neben Liegenden
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liegeplatzSchritt, liegenZuNah, soldatPlatzBelegt, LIEGE } from '../server/liegeplatz.mjs';

function raumMit(blockiert = () => false) {
  const lauf = new Map();
  return { lauf, welt: { kollision: { blockiert, sichtfrei: () => true } }, zombies: { liste: new Map() }, bots: { zeit: 0 } };
}
const bot = (raum, sid, x, z, mehr = {}) => { const l = { x, z, ebene: 0, blick: 0, bot: { nr: raum.lauf.size, ein: {}, ...mehr } }; raum.lauf.set(sid, l); return l; };
// wie handeln(): jeder will liegen; danach Lagewechsel (1 s) und Bewegung (gehen 2 m/s, kriechen 0,6 m/s)
function laufen(raum, sek, dt = 0.05) {
  for (let t = 0; t < sek; t += dt) {
    raum.bots.zeit += dt;
    for (const [sid, l] of raum.lauf) {
      const b = l.bot; if (!b || b.steht) continue;
      b.ein = { dx: 0, dz: 0, s: 2, b: 0 };
      liegeplatzSchritt(raum, sid, l, b);
      if (b.lageT > 0) { b.lageT -= dt; b.ein.dx = 0; b.ein.dz = 0; }
      else if ((b.ein.s === 2) !== !!b.lageWar) { b.lageWar = b.ein.s === 2; b.lageT = 1; b.ein.dx = 0; b.ein.dz = 0; }
      const v = b.lageWar ? 0.6 : 2;
      l.x += b.ein.dx * v * dt; l.z += b.ein.dz * v * dt; l.hingelegt = !!b.lageWar;
    }
  }
}
const paare = (raum) => { const L = [...raum.lauf.values()], aus = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (liegenZuNah(L[i], L[j])) aus.push([i, j]); return aus; };

test('Abstand: seitlich 1 m, längs rund 2 m', () => {
  const a = { x: 0, z: 0, blick: 0 };
  assert.ok(liegenZuNah(a, { x: 0.9, z: 0, blick: 0 })); assert.ok(!liegenZuNah(a, { x: 1.05, z: 0, blick: 0 }), 'nebeneinander ab 1 m frei');
  assert.ok(liegenZuNah(a, { x: 0, z: 1.9, blick: 0 }), 'hintereinander 1,9 m: Füße im Gesicht'); assert.ok(!liegenZuNah(a, { x: 0, z: 2.25, blick: 0 }));
});

test('fünf Bots am selben Punkt: alle liegen, keiner im anderen', () => {
  const raum = raumMit(); for (let i = 0; i < 5; i++) bot(raum, 'b' + i, 10, 10);
  laufen(raum, 12);
  for (const l of raum.lauf.values()) assert.ok(l.bot.lageWar, 'liegt');
  assert.deepEqual(paare(raum), [], 'keine Überlappung');
  const weit = Math.max(...[...raum.lauf.values()].map(l => Math.hypot(l.x - 10, l.z - 10)));
  assert.ok(weit <= LIEGE.ringe.at(-1) + 0.5, 'bleiben beisammen: ' + weit.toFixed(1) + ' m'); assert.ok(Math.hypot(raum.lauf.get('b0').x - 10, raum.lauf.get('b0').z - 10) < 0.01, 'der erste bleibt, wo er ist');
});

test('liegender Mensch: der Bot legt sich daneben, nicht darauf', () => {
  const raum = raumMit(); raum.lauf.set('m', { x: 0, z: 0, ebene: 0, blick: 0, hingelegt: true }); const l = bot(raum, 'b', 0.2, 0.1);
  laufen(raum, 6);
  assert.ok(l.bot.lageWar && !liegenZuNah(l, raum.lauf.get('m')), 'frei neben dem Menschen');
});

test('kein freier Fleck (alles zugestellt): legt sich trotzdem hin, läuft nicht ewig herum', () => {
  const raum = raumMit((x, z) => Math.hypot(x, z) > 0.5); bot(raum, 'a', 0, 0); const l = bot(raum, 'b', 0, 0);
  laufen(raum, 4);
  assert.ok(l.bot.lageWar, 'liegt');
});

test('schon ineinander liegend: der mit der höheren Nummer kriecht weg', () => {
  const raum = raumMit(); const a = bot(raum, 'a', 0, 0, { lageWar: true }), b = bot(raum, 'b', 0.3, 0, { lageWar: true }); a.hingelegt = b.hingelegt = true;
  laufen(raum, 4);
  assert.ok(Math.hypot(a.x, a.z) < 0.01, 'der erste bleibt'); assert.deepEqual(paare(raum), []); assert.ok(b.bot.lageWar, 'bleibt dabei liegen');
});

test('Soldaten: wo schon einer liegt, ist der Platz belegt (dann knien sie)', () => {
  const a = { x: 0, z: 0, blick: 0, soldat: 'schuetze', hingelegt: true }, b = { x: 0.4, z: 0.2, blick: 1, soldat: 'schuetze' }, c = { x: 3, z: 0, blick: 0, soldat: 'schuetze' };
  assert.equal(soldatPlatzBelegt(b, [a, b, c]), true); assert.equal(soldatPlatzBelegt(c, [a, b, c]), false);
  assert.equal(soldatPlatzBelegt(b, [{ ...a, tot: true }, b]), false, 'Tote zählen nicht');
});
