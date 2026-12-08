// Tagruhe (0.48.0 Paket E): tagsüber dösen Zombies in Gruppen in Häusern, Lärm/Nähe/Treffer wecken, draußen nur selten einer, Horden nur nachts, ab der Dämmerung wachen alle auf
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tageszeit } from '../server/tageszeit.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { laermHoeren, DOES_NAH } from '../server/zombie_ki.mjs';
import { ausOptionen, grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const mulberry32 = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function system(stunde, tagruhe = true) {
  const einst = { ...ausOptionen({ zombies_grund: 12, zombies_je_spieler: 0, horde_je_spieler: 4, tagruhe, zeit_anhalten: true }) };
  const zs = new ZombieSystem({ welt, einst, rnd: mulberry32(3) }), uhr = new Tageszeit(einst); uhr.stellen(stunde); zs.tageszeit = uhr;
  const o = offenerPlatz(16), spieler = new Map([['s', { x: o.x, z: o.z, ebene: 0, anim: 'stehen' }]]);
  return { zs, uhr, spieler, einst };
}

test('Verwaltung: Schalter je Level, ab Werk an; Tests ohne Angabe aus', () => {
  const g = grundwerte(), L = g.level; assert.equal(g.zombies.level[L].tagruhe, true); assert.equal(laufzeit(g).tagruhe.an, true); assert.equal(laufzeit(g).tagruhe.draussen, 120);
  assert.equal(ausOptionen({ zombies_grund: 1 }).tagruhe.an, false);
});

test('Tag: Nachschub döst in Gruppen in Häusern, keine Horde; Lärm und Nähe wecken; Nacht: alle wach', () => {
  const { zs, uhr, spieler } = system(12);
  assert.equal(uhr.ruhe(), true);
  for (let i = 0; i < 40; i++) zs.schritt(0.5, spieler, () => {});
  const alle = [...zs.liste.values()].filter(z => !z.tot), doesend = alle.filter(z => z.doest);
  assert.ok(alle.length >= 8, 'Nachschub: ' + alle.length);
  assert.ok(alle.length - doesend.length <= 1, 'draußen höchstens einer in 20 s: ' + (alle.length - doesend.length));
  assert.ok(doesend.every(z => welt.innen.hausAn(z.x, z.z) >= 0), 'Dösende stehen in Häusern');
  const haeuser = new Map(); for (const z of doesend) haeuser.set(welt.innen.hausAn(z.x, z.z), (haeuser.get(welt.innen.hausAn(z.x, z.z)) ?? 0) + 1);
  assert.ok([...haeuser.values()].some(n => n >= 2), 'Gruppen: ' + [...haeuser.values()]);
  const ort = new Map(doesend.map(z => [z, [z.x, z.z]]));
  for (let i = 0; i < 10; i++) zs.schritt(0.5, spieler, () => {});
  assert.ok(doesend.filter(z => z.doest).every(z => Math.hypot(z.x - ort.get(z)[0], z.z - ort.get(z)[1]) < 0.6), 'sie bleiben stehen (nur Abstoßen in der Gruppe)');
  assert.ok(![...zs.liste.values()].some(z => z.horde), 'keine Horde am Tag');
  // Lärm weckt
  const a = doesend[0]; laermHoeren([a], a.x + 2, a.z, 10, zs.rnd); zs.schritt(0.1, spieler, () => {}); assert.equal(a.doest, false, 'Lärm weckt');
  // Nähe weckt (gleiche Stelle, freie Sicht)
  const b = doesend.find(z => z.doest); spieler.set('n', { x: b.x + DOES_NAH * 0.5, z: b.z, ebene: b.ebene ?? 0, anim: 'stehen' }); zs.schritt(0.1, spieler, () => {});
  assert.ok(!b.doest, 'Nähe weckt'); spieler.delete('n');
  // Treffer weckt
  const c = [...zs.liste.values()].find(z => z.doest); zs.treffer(c, 1, c.x + 1, c.z, 's'); assert.equal(c.doest, false, 'Treffer weckt');
  // Dämmerung: alle wach
  uhr.stellen(21.2); assert.equal(uhr.ruhe(), false); zs.schritt(0.1, spieler, () => {});
  assert.ok(![...zs.liste.values()].some(z => z.doest), 'ab der Dämmerung wach');
});

test('Schalter aus: wie bisher (keine Dösenden)', () => {
  const { zs, uhr, spieler } = system(12, false);
  assert.equal(uhr.ruhe(), false);
  for (let i = 0; i < 20; i++) zs.schritt(0.5, spieler, () => {});
  assert.ok([...zs.liste.values()].length > 0 && ![...zs.liste.values()].some(z => z.doest));
});
