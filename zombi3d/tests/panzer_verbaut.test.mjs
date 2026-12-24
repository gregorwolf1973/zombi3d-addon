// 24.12. Gregor: „Der Marder bei der BW schießt auf einen N-Soldaten, es steht ein Wrack (Puma) im Weg und er schießt ununterbrochen auf das Wrack. Der Marder sollte etwas vorfahren“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, VERBAUT } from '../server/kolonne.mjs';

// flaches Gelände, ein Wrack (Kasten x ± hb, z ± hl, h m hoch) in der Schusslinie; blockiert(x, z): nicht befahrbar
const raum = (wrack, blockiert = () => false) => {
  const strahl = (x0, z0, x1, z1, ok) => { for (let i = 0; i <= 400; i++) { const t = i / 400, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (Math.abs(x - wrack.x) < wrack.hb && Math.abs(z - wrack.z) < wrack.hl && ok(t, wrack)) return t; } return 1; };
  return {
    lauf: new Map(), zombies: { zeit: 100, liste: new Map(), merkeLaerm() {} }, fahr: { liste: [], aktiv: [], mkLoch() {}, plattmachen() {} }, einst: { spielart: 'gefecht' }, menschen: null, gemeldet: [],
    broadcast(n, d) { if (n === 'kn') this.gemeldet.push(d); }, einschlaege: { sprengen() {} }, kriegswaffen: { fahrzeuge: () => [], panzerTreffer() {} },
    welt: { gelaende: { terrainAn: () => 0 }, kollision: { sichtfrei: () => true, strahl: () => 1, baumStrahl: () => 1, baeumeBei: () => [], blockiert: (x, z, r) => blockiert(x, z, r) || (Math.abs(x - wrack.x) < wrack.hb + r && Math.abs(z - wrack.z) < wrack.hl + r), hind: { strahl, treffer: () => null, liste: [], gitter: new Map() } } },
  };
};
const marder = (ks, bleibt) => { ks.nachschub = () => {}; const g = { k: 1, art: 'marder', x: 0, z: 0, w: 0, l: 6.8, b: 3.2, turm: 0, rohr: 0, insassen: new Set() }; ks.bemannen(g, 'bw', bleibt); return g; };
const lauf = (ks, g, s, dt = 0.05) => { const K = g.kolonne.K; for (let t = 0; t < s; t += dt) { ks.denken(K, dt); ks.fahre(g); } };
const amWrack = d => d.at(-1) === 4;

for (const bleibt of [false, true]) test(`Wrack in der Schusslinie: Marder fährt ein Stück und trifft dann (${bleibt ? 'hält die Stellung' : 'frei'})`, () => {
  const r = raum({ x: 0, z: 30, hb: 1.9, hl: 3.8, h: 2.6, k: 9 }), ks = new KolonnenSystem(r, () => 0.5), g = marder(ks, bleibt), z = { id: 'a', soldat: 'g_s1', seite: 'n', x: 0, z: 70, ebene: 0, s: {} };
  r.zombies.liste.set('a', z); lauf(ks, g, 40);
  const n = r.gemeldet.findIndex(d => !amWrack(d)); assert.ok(n >= 0 && n <= VERBAUT.schuss + 1, `höchstens ein paar Schüsse auf das Wrack (${n})`);
  assert.ok(r.gemeldet.slice(n).every(d => !amWrack(d)), 'danach nie mehr'); assert.ok(r.gemeldet.length > n + 3, 'schießt weiter');
  const weg = Math.hypot(g.x, g.z); assert.ok(weg > 4 && weg < 30, `ein Stück gefahren (${weg.toFixed(1)} m)`); assert.ok(g.z > 0, 'nach vorn'); assert.ok(Math.hypot(g.x, g.z - 30) > 3.5, 'nicht ins Wrack');
});
test('Kein Platz zum Ausweichen: lässt von dem Ziel ab und nimmt ein anderes', () => {
  const r = raum({ x: 0, z: 30, hb: 1.9, hl: 3.8, h: 2.6, k: 9 }, (x, z) => Math.hypot(x, z) > 3), ks = new KolonnenSystem(r, () => 0.5), g = marder(ks, true);
  r.zombies.liste.set('a', { id: 'a', soldat: 'g_s1', seite: 'n', x: 0, z: 70, ebene: 0, s: {} }); r.zombies.liste.set('b', { id: 'b', soldat: 'g_s1', seite: 'n', x: 90, z: 60, ebene: 0, s: {} });
  lauf(ks, g, 8); assert.equal(Math.hypot(g.x, g.z), 0, 'steht'); const s = r.gemeldet; assert.ok(s.some(d => !amWrack(d)), 'schießt auf den anderen'); assert.ok(s.filter(amWrack).length <= VERBAUT.schuss + 1, `nur kurz aufs Wrack (${s.filter(amWrack).length})`);
});
test('Freie Schusslinie: bleibt stehen', () => {
  const r = raum({ x: 40, z: 30, hb: 1.9, hl: 3.8, h: 2.6, k: 9 }), ks = new KolonnenSystem(r, () => 0.5), g = marder(ks, true); r.zombies.liste.set('a', { id: 'a', soldat: 'g_s1', seite: 'n', x: 0, z: 70, ebene: 0, s: {} });
  lauf(ks, g, 15); assert.equal(Math.hypot(g.x, g.z), 0); assert.ok(r.gemeldet.length > 4);
});
