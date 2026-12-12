// 0.99.147 Panzerfaust/RPG: nie gratis, Bots nur eine Rakete je Ziel und dann 5 s Sperre; nur ein Funkgerät wirkt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schussAbziehen } from '../server/waffen.mjs';
import { pzfGesperrt, PZF_SPERRE, PZF_UMKREIS } from '../server/botkampf.mjs';
import { funkAktiv } from '../gemeinsam/sprache_regeln.mjs';

test('Panzerfaust kostet immer ihren Schuss, auch mit der Fähigkeit Zielen (kein zweiter Schuss ohne Nachladen)', () => {
  const lauf = art => ({ st: { stufen: { zielen: 5 }, zielen: 5 }, w: { aktiv: 1, plaetze: [{ art, mag: 1 }, null], feuerT: 0, schussNr: 0 } });
  const l = lauf('panzerfaust'); schussAbziehen(l, 0, () => 0); assert.equal(l.w.plaetze[0].mag, 0);
  const r = lauf('rpg7'); schussAbziehen(r, 0, () => 0); assert.equal(r.w.plaetze[0].mag, 0);
});
test('Bots: nach einer Rakete ist das Ziel und sein Umkreis 5 s für alle Raketen gesperrt', () => {
  const sys = { zeit: 100, pzfZiele: [{ id: 'a', x: 10, z: 10, bis: 100 + PZF_SPERRE }] };
  assert.equal(PZF_SPERRE, 5);
  assert.equal(pzfGesperrt(sys, { id: 'a', x: 50, z: 50 }), true, 'dasselbe Ziel, auch wenn es sich bewegt hat');
  assert.equal(pzfGesperrt(sys, { id: 'b', x: 10 + PZF_UMKREIS - 1, z: 10 }), true, 'Nachbar im Umkreis');
  assert.equal(pzfGesperrt(sys, { id: 'c', x: 10 + PZF_UMKREIS + 1, z: 10 }), false, 'anderes Ziel weiter weg');
  sys.zeit = 100 + PZF_SPERRE + 0.01; assert.equal(pzfGesperrt(sys, { id: 'a', x: 10, z: 10 }), false, 'nach 5 s wieder frei'); assert.equal(sys.pzfZiele.length, 0);
});
test('Funk: nur eines wirkt – Headset vor Funkgerät, gewähltes bleibt, abgelegtes fällt weg', () => {
  const l = { inv: { d: { kampfheadset: 1, funkgeraet: 1 }, zaehle(id) { return this.d[id] ?? 0; } } };
  assert.equal(funkAktiv(l), 'kampfheadset');
  l.funk = 'funkgeraet'; assert.equal(funkAktiv(l), 'funkgeraet');
  l.inv.d.funkgeraet = 0; assert.equal(funkAktiv(l), 'kampfheadset');
  l.inv.d.kampfheadset = 0; assert.equal(funkAktiv(l), null);
});
