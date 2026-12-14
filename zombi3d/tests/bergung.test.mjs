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
  u = aufbau([soldat(1, 0, 0, { tot: true, seite: 'bw' }), soldat(2, 8, 0), soldat(3, 12, 0)]); lauf(u.b, 120); assert.equal(u.b.auftraege.length, 0, 'Seite N birgt keine Toten der Bundeswehr');
  tot.geborgen = false; tot.ruhig = 0; u = aufbau([tot, a, c]); lauf(u.b, 70); assert.equal(a.bergen, tot);
  a.s.druck = 3; lauf(u.b, 1); assert.ok(!a.bergen && !c.bergen && u.liste.has(1)); assert.equal(u.b.saecke.length, 0);
});

test('Bergung: höchstens 40 Säcke, nie ineinander', () => {
  const { b } = aufbau([]);
  for (let i = 0; i < BERGUNG.max + 5; i++) b.ablegen({ x: i * 2, z: 0, blick: 0 });
  assert.equal(b.saecke.length, BERGUNG.max);
});

test('Bergung (13.12.): Säcke werden gestapelt – unten 3, darauf 2, oben 1, dann ein neuer Stapel; überzählige oben vom ältesten Stapel weg', async () => {
  const { STAPEL } = await import('../server/bergung.mjs');
  const { b, gesendet } = aufbau([]);
  for (let i = 0; i < 7; i++) b.ablegen({ x: i * 0.5, z: 0, blick: 0 });
  const st1 = b.saecke.filter(s => s.st === b.saecke[0].st);
  assert.equal(st1.length, STAPEL.length); assert.deepEqual(st1.map(s => s.lage).sort(), [0, 0, 0, 1, 1, 2]);
  for (const s of st1) for (const t of st1) if (s !== t && s.lage === t.lage) assert.ok(Math.hypot(s.x - t.x, s.z - t.z) >= 0.8, 'Säcke einer Lage liegen nebeneinander');
  assert.equal(b.saecke.filter(s => s.st !== st1[0].st).length, 1, 'siebter Sack: neuer Stapel');
  assert.ok(gesendet.at(-1)[1].every(e => e.length === 4), 'Lage geht an den Client');
  for (let i = 0; i < BERGUNG.max; i++) b.ablegen({ x: 100 + i * 9, z: 0, blick: 0 });
  assert.equal(b.saecke.length, BERGUNG.max);
  for (const s of b.saecke) if (s.lage) assert.ok(b.saecke.some(t => t.st === s.st && t.lage === s.lage - 1), 'nichts schwebt');
});

test('Bergung (13.12.): auch die Bundeswehr birgt ihre Toten – Helfer der Bundeswehr, Feind von Seite N stört', () => {
  const bw = (id, x, z, extra = {}) => soldat(id, x, z, { seite: 'bw', soldat: 'b_s1', ...extra });
  const tot = bw(1, 0, 0, { tot: true }), a = bw(2, 8, 0), c = bw(3, 12, 0), n = soldat(4, 30, 0);
  let u = aufbau([tot, a, c, n]); lauf(u.b, 120); assert.ok(!a.bergen, 'Feind in der Nähe');
  tot.geborgen = false; tot.ruhig = 0; u = aufbau([tot, a, c]); lauf(u.b, 70); assert.equal(a.bergen, tot); assert.equal(c.bergen, tot);
  a.x = 1; lauf(u.b, BERGUNG.dauer + 1); assert.ok(!u.liste.has(1), 'Leiche weg'); assert.equal(u.b.saecke.length, 1);
  u.b.ablegen({ x: 1, z: 0, blick: 0, seite: 'n' }); const [s1, s2] = u.b.saecke; assert.ok(s1.bw && !s2.bw && s1.st !== s2.st, 'Säcke der Seiten auf getrennten Stapeln');
  const f = bw(5, 0, 0, { tot: true }), g = bw(6, 8, 0, { trupp: { begleit: 's0' } }), h = bw(7, 12, 0); u = aufbau([f, g, h]); lauf(u.b, 120); assert.ok(!g.bergen, 'Begleiter bleibt beim Spieler');
});
