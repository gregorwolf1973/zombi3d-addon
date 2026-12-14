// Reihenhäuser (gemeinsam/reihenhaus.mjs): Erkennung, Einheitenbreiten, Trennlinien, einheitAn
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { reihenEinheiten, umschliessend, BREITE_MIN, BREITE_MAX } from '../gemeinsam/reihenhaus.mjs';

const O = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt/'), lies = n => JSON.parse(fs.readFileSync(O + n, 'utf8'));
const ringe = lies('haeuser_grund.json'), haeuser = lies('haeuser_info.json').haeuser;

test('umschliessend: gedrehtes Rechteck', () => {
  const w = 0.5, c = Math.cos(w), s = Math.sin(w), ring = [[0, 0], [20, 0], [20, 9], [0, 9]].map(([x, z]) => [x * c - z * s, x * s + z * c]);
  const o = umschliessend(ring); assert.ok(Math.abs(o.len - 20) < 1e-6 && Math.abs(o.tiefe - 9) < 1e-6 && o.fuell > 0.99);
});
test('Einheiten: breit 5,5–7,5 m, deterministisch, viele Reihen', () => {
  const r = reihenEinheiten(ringe, haeuser); assert.deepEqual(reihenEinheiten(ringe, haeuser).einheiten, r.einheiten);
  const nHaus = new Set(r.einheiten.map(e => e.haus)).size;
  console.log('Häuser mit Einheiten', nHaus, 'Einheiten', r.einheiten.length, 'Trennlinien', r.trennlinien.length);
  assert.ok(nHaus > 100 && r.einheiten.length > nHaus);
  for (const f of r.rahmen) if (f && f.lang) { const w = f.len / f.n; assert.ok(w >= BREITE_MIN - 0.01 && w <= BREITE_MAX + 0.01, 'Breite ' + w); }
  for (const e of r.einheiten) { assert.ok(Math.abs(Math.hypot(e.vorn[0], e.vorn[1]) - 1) < 1e-9); assert.ok(Math.abs(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) - e.breite) < 1e-6); }
  assert.ok(r.trennlinien.length > 50);
});
test('einheitAn: Mitte jeder Einheit liefert ihre Nummer, davor/dahinter geklemmt', () => {
  const r = reihenEinheiten(ringe, haeuser);
  for (const e of r.einheiten) {
    const mx = (e.a[0] + e.b[0]) / 2 - e.vorn[0] * 2, mz = (e.a[1] + e.b[1]) / 2 - e.vorn[1] * 2;
    assert.equal(r.einheitAn(e.haus, mx, mz), e.nr);
  }
  assert.equal(r.einheitAn(0, 1e6, 1e6) >= -1, true);
});
test('Beispiel Fußweg (401,583): Reihenhäuser in der Nähe', () => {
  const r = reihenEinheiten(ringe, haeuser), n = r.einheiten.filter(e => Math.hypot(e.a[0] - 401.5, e.a[1] - 583.3) < 60);
  console.log('Einheiten nahe Fußweg', n.length); assert.ok(n.length >= 1);
});
test('Stil: fest, Nachbarn verschieden, Pakete exakt', async () => {
  const { einheitStil, stilListe, stilPaket, PUTZ } = await import('../gemeinsam/reihenhaus.mjs');
  assert.deepEqual(stilListe(5, 6), stilListe(5, 6));
  const c = new Array(PUTZ.length).fill(0), holz = [0];
  for (let h = 0; h < 400; h++) { const l = stilListe(h, 6); l.forEach((s, k) => { c[s.putz]++; holz[0] += s.holz; if (k) { assert.notEqual(s.putz, l[k - 1].putz); } }); const p = stilPaket(h, 6); assert.ok(p[0] < 2 ** 24); l.forEach((s, k) => assert.equal(Math.floor(p[0] / 16 ** k) % 16, s.putz + 8 * s.holz)); }
  assert.ok(c.every(v => v > 50), String(c)); assert.ok(holz[0] > 100 && holz[0] < 700, String(holz));
});
