// Einkreisen (P6): Plätze rund um das Ziel, Wände zählen, Angreifer kommen von mehreren Seiten statt in einer Kette (auch bei Bots als Ziel), abschaltbar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plaetze, verteilen, winkel, RING_NAH } from '../server/ki_einkreisen.mjs';
import { welt, offenerPlatz, sys, spieler, lauf, entf, jaeger } from './ki_hilfe.mjs';

// größte Winkellücke (rad) zwischen den Zombies, vom Ziel aus gesehen
function groessteLuecke(zs, p) {
  const w = zs.map(z => Math.atan2(z.x - p.x, z.z - p.z)).sort((a, b) => a - b);
  return Math.max(...w.map((v, i) => (i + 1 < w.length ? w[i + 1] - v : w[0] + 2 * Math.PI - v)));
}

test('Plätze: innen und außen; Plätze in oder hinter Wänden entfallen', () => {
  const o = offenerPlatz(12);
  assert.equal(plaetze({ x: o.x, z: o.z }, welt.kollision).length, 20);
  const k = welt.kollision, p = k.polys.find(q => !q.tot && q.x1 - q.x0 > 6 && !k.blockiert(q.x0 - 0.8, (q.z0 + q.z1) / 2, 0.4) && k.blockiert(q.x0 + 0.5, (q.z0 + q.z1) / 2, 0.35));
  assert.ok(p, 'Haus gefunden');
  const am = { x: p.x0 - 0.8, z: (p.z0 + p.z1) / 2 }, frei = plaetze(am, k);
  assert.ok(frei.length < 20 && frei.length > 0, 'an der Hauswand weniger Plätze: ' + frei.length);
  for (const f of frei) assert.ok(!k.blockiert(am.x + Math.sin(f.w) * f.r, am.z + Math.cos(f.w) * f.r, 0.35));
});

test('Verteilung: drei Angreifer aus derselben Richtung bekommen Winkel weit auseinander; Überzählige warten außen', () => {
  const ziel = { x: 0, z: 0 }, drei = [1, 2, 3].map(i => ({ id: String(i), x: 0.1 * i, z: 5 + i }));
  const m = verteilen(drei, plaetze(ziel, null), ziel), w = [...m.values()].map(p => p.w);
  assert.equal(m.size, 3);
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.abs(winkel(w[i] - w[j])) >= Math.PI / 2 - 0.01, 'Abstand der Plätze ' + Math.abs(winkel(w[i] - w[j])).toFixed(2));
  const zwoelf = Array.from({ length: 12 }, (_, i) => ({ id: String(i), x: Math.sin(i) * 0.5, z: 4 + i * 0.3 })), n = verteilen(zwoelf, plaetze(ziel, null), ziel);
  assert.equal([...n.values()].filter(p => p.ring === 0).length, 8); assert.equal([...n.values()].filter(p => p.ring === 1).length, 4);
  assert.equal(new Set([...n.values()].map(p => p.ring + ':' + p.i)).size, 12, 'kein Platz doppelt');
  // Platz bleibt (kein Flattern)
  const wieder = verteilen(drei.map(a => ({ ...a, platz: m.get(a.id) })), plaetze(ziel, null), ziel);
  for (const [id, p] of m) assert.equal(wieder.get(id).i, p.i);
});

for (const [name, mehr] of [['Mensch', {}], ['Bot als Ziel', { bot: { nr: 1 } }]]) test(`Einkreisen: sechs Zombies aus einer Richtung umstellen das Ziel (${name}); ohne den Schalter bleiben sie auf ihrer Seite`, () => {
  const o = offenerPlatz(14);
  const messen = an => {
    const s = sys({ einkreisen: an }), sp = spieler({ x: o.x, z: o.z, ...mehr });
    const zs = Array.from({ length: 6 }, (_, i) => jaeger(s, o.x + (i % 2) * 0.4, o.z + 8 + i * 0.9));
    lauf(s, sp, 9);
    return { luecke: groessteLuecke(zs, o), nah: zs.filter(z => entf(z, o) < 1.7).length };
  };
  const mit = messen(true), ohne = messen(false);
  assert.ok(mit.luecke < Math.PI * 0.6, 'größte Lücke mit Einkreisen ' + (mit.luecke * 180 / Math.PI).toFixed(0) + '°');
  assert.ok(ohne.luecke > mit.luecke + Math.PI / 4, 'deutlich dichter beieinander ohne Einkreisen: ' + (ohne.luecke * 180 / Math.PI).toFixed(0) + '°');
  assert.ok(mit.nah >= 5 && mit.nah >= ohne.nah, `am Ziel: mit ${mit.nah}, ohne ${ohne.nah}`);
});

test('Einkreisen an der Hauswand: niemand läuft in die Wand, die Angreifer erreichen das Ziel', () => {
  const k = welt.kollision, p = k.polys.find(q => !q.tot && q.x1 - q.x0 > 8 && [3, 6, 9].every(d => !k.blockiert(q.x0 - d, (q.z0 + q.z1) / 2, 0.5)) && !k.blockiert(q.x0 - 0.8, (q.z0 + q.z1) / 2, 0.4));
  const am = { x: p.x0 - 0.8, z: (p.z0 + p.z1) / 2 }, s = sys({ einkreisen: true }), sp = spieler(am);
  const zs = Array.from({ length: 5 }, (_, i) => jaeger(s, am.x - 7 - i * 0.8, am.z + (i % 3 - 1) * 0.5)).filter(z => !k.blockiert(z.x, z.z, 0.4));
  let treffer = 0;
  lauf(s, sp, 8, () => treffer++, () => { for (const z of zs) assert.ok(!k.blockiert(z.x, z.z, 0.3), 'Zombie in der Wand'); });
  assert.ok(treffer >= 3, 'Treffer ' + treffer);
  assert.ok(zs.filter(z => entf(z, am) < 3.3).length >= zs.length - 1, 'fast alle sind da');
  assert.ok(RING_NAH < 1.4);
});

test('Dicht dran: kein Zombie dreht dem Ziel den Rücken zu oder weicht zurück, auch wenn es sich umsieht (Schleicher, Kreischer, Einkreisen)', () => {
  const o = offenerPlatz(15), s = sys({ einkreisen: true, rollen: true, schleicher: 25, kreischer: 25 }), sp = spieler({ x: o.x, z: o.z });
  const zs = Array.from({ length: 8 }, (_, i) => jaeger(s, o.x + Math.sin(i * 0.8) * (6 + i % 3), o.z + Math.cos(i * 0.8) * (6 + i % 3))), p = [...sp.values()][0], vorher = new Map();
  let nah = 0, falsch = 0, t = 0;
  lauf(s, sp, 40, () => {}, () => {
    if (++t % 40 === 0) p.blick = (p.blick ?? 0) + 1.7;
    for (const z of zs) { const d = entf(z, o); if (t > 100 && d < 2.2) { nah++; const ab = Math.atan2(o.x - z.x, o.z - z.z) - z.blick; if (Math.cos(ab) < 0 || d - (vorher.get(z) ?? d) > 0.05) falsch++; } vorher.set(z, d); }
  });
  assert.ok(nah > 500, 'am Ziel: ' + nah); assert.ok(falsch / nah < 0.01, `abgewandt oder zurückweichend: ${falsch} von ${nah}`);
});
