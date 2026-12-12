import { test } from 'node:test';
import assert from 'node:assert';
import { BERGUNG, BergungSystem } from '../server/bergung.mjs';
import { soldatDenken } from '../server/gegner_ki.mjs';

// Bergung ohne Spielwelt: freies Feld, eine Straße längs x bei z = 10
const welt = () => ({ meta: { halbe: 500 }, kollision: { blockiert: () => false }, innen: null, strassen: [] });
const soldat = (id, x, z, extra = {}) => ({ id, x, z, ebene: 0, soldat: 'g_s1', seite: 'n', tot: false, leicheT: 180, blick: 0, s: { druck: 0 }, ...extra });
function aufbau(figuren, spieler = []) {
  const liste = new Map(figuren.map(f => [f.id, f])), gesendet = [];
  const raum = { einst: { spielart: 'gefecht', truppen: { bergen: true } }, zombies: { liste }, lauf: new Map(spieler.map((p, i) => ['s' + i, p])), welt: welt(), broadcast: (n, d) => gesendet.push([n, d]) };
  return { raum, liste, gesendet, b: new BergungSystem(raum) };
}
const lauf = (b, s, tun = () => {}) => { for (let t = 0; t < s; t += 0.5) { tun(); b.schritt(0.5); } };

test('Bergung: erst nach 60 s Ruhe, zwei Helfer, 6 s knien, dann Sack statt Leiche', () => {
  const tot = soldat(1, 0, 0, { tot: true }), a = soldat(2, 8, 0), c = soldat(3, 12, 0), { b, liste, gesendet } = aufbau([tot, a, c]);
  lauf(b, BERGUNG.ruhe - 10); assert.ok(!a.bergen, 'noch zu früh');
  lauf(b, 14); assert.equal(a.bergen, tot); assert.equal(c.bergen, tot); assert.ok(liste.has(1));
  a.x = 1; lauf(b, BERGUNG.dauer + 1);
  assert.ok(!liste.has(1), 'Leiche weg'); assert.equal(b.saecke.length, 1); assert.ok(!a.bergen && !c.bergen);
  assert.equal(gesendet.at(-1)[0], 'sack'); assert.equal(gesendet.at(-1)[1].length, 1);
});

test('Bergung: kein Trupp bei Feind in der Nähe, nur eigene Tote der Seite N, Feuer bricht ab', () => {
  const tot = soldat(1, 0, 0, { tot: true }), a = soldat(2, 8, 0), c = soldat(3, 12, 0), spieler = { x: 30, z: 0, seite: 'bw' };
  let u = aufbau([tot, a, c], [spieler]); lauf(u.b, 120); assert.ok(!a.bergen);
  u = aufbau([soldat(1, 0, 0, { tot: true, seite: 'bw' }), soldat(2, 8, 0), soldat(3, 12, 0)]); lauf(u.b, 120); assert.equal(u.b.auftraege.length, 0);
  tot.geborgen = false; tot.ruhig = 0; u = aufbau([tot, a, c]); lauf(u.b, 70); assert.equal(a.bergen, tot);
  a.s.druck = 3; lauf(u.b, 1); assert.ok(!a.bergen && !c.bergen && u.liste.has(1)); assert.equal(u.b.saecke.length, 0);
});

test('Bergung: höchstens 40 Säcke, nie ineinander', () => {
  const { b } = aufbau([]);
  for (let i = 0; i < BERGUNG.max + 5; i++) b.ablegen({ x: i * 2, z: 0, blick: 0 });
  assert.equal(b.saecke.length, BERGUNG.max);
});
