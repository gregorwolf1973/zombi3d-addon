// 25.12.2026 G28 der Bundeswehr: Werte (ein Körpertreffer bis rund 300 m), Zoomstufen, Haltemarken, Trupp mit G28 statt G22, Modell und Töne vorhanden
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WAFFEN, WAFFEN_ID, ZF_ZOOM, ZF_GEWEHRE, einzelDruck, ZONEN_FAKTOR, schadenAnteil, zielVergroesserung, waffenPlatz } from '../gemeinsam/waffen.mjs';
import { WAFFEN_ID_ERWEITERT } from '../gemeinsam/gegenstaende.mjs';
import { GEGNER, GEGNER_WAFFEN, SEITEN_WAFFEN, UA_WAFFEN, artenMit } from '../gemeinsam/gegner.mjs';
import { startAngebot, startDinge } from '../gemeinsam/startausruestung.mjs';
import { kugelFall } from '../gemeinsam/ballistik.mjs';
import { G28_MARKEN } from '../client/visier.mjs';
import { GegnerSystem } from '../server/gegner.mjs';

test('Werte: ein Körpertreffer reicht bis 300 m, danach zwei; schneller als das G22, kürzer als dieses', () => {
  const W = WAFFEN.g28, s = d => W.schaden * ZONEN_FAKTOR.rumpf * schadenAnteil(W, d);
  assert.ok(s(150) >= 100 && s(299) >= 100 && s(345) < 100 && s(345) * 2 >= 100, [s(150), s(299), s(345)].join(' '));
  assert.ok(W.pause < WAFFEN.scharf.pause / 4 && W.reichweite < WAFFEN.scharf.reichweite && W.magazin === 10 && W.einzel === true); assert.equal(waffenPlatz('g28'), waffenPlatz('scharf'));
  assert.deepEqual(ZF_ZOOM.g28, [3, 8, 20]); assert.deepEqual([0, 1, 2].map(i => zielVergroesserung('g28', i)), [3, 8, 20]); assert.ok(ZF_GEWEHRE.includes('g28') && ZF_GEWEHRE.includes('scharf'));
  assert.equal(WAFFEN_ID.indexOf('g28'), WAFFEN_ID_ERWEITERT.indexOf('g28')); assert.equal(G28_MARKEN.at(-1), W.reichweite);
  for (let i = 1; i < G28_MARKEN.length; i++) assert.ok(kugelFall('g28', G28_MARKEN[i]) / G28_MARKEN[i] > kugelFall('g28', G28_MARKEN[i - 1]) / G28_MARKEN[i - 1], 'Haltemarken wandern nach unten');
});

test('Seiten: Trupps der Bundeswehr tragen das G28, Häuser und die Seite N das alte Gewehr', () => {
  assert.deepEqual([SEITEN_WAFFEN.bw.dm, SEITEN_WAFFEN.bw.scharf, SEITEN_WAFFEN.n.dm, UA_WAFFEN.dm], ['g28', 'scharf', 'scharf', 'g28']);
  assert.deepEqual(artenMit('bw', 'g28'), ['b_s7']); assert.equal(artenMit('n', 'g28').length, 0); assert.ok(GEGNER_WAFFEN.g28.reich < GEGNER_WAFFEN.scharf.reich && GEGNER.b_s7.figur);
  // echter Trupp: nur die nötigen Teile des Raums
  const arten = [], raum = { einst: { level: 'geretsried', truppen: { trupp: 6 } }, lauf: new Map(), welt: { kollision: { blockiert: () => false }, innen: null }, zombies: { zeit: 0, liste: new Map(), spawn: (x, z, typ) => { const s = { x, z, typ }; arten.push(typ); return s; } } };
  const G = Object.create(GegnerSystem.prototype); Object.assign(G, { raum, rnd: () => 0.1, trupps: [], frei: () => 99, befehl: () => true, spieler: () => [] });
  G.trupp([], 6, 0, false, false, 'bw', { x: 0, z: 0 }, ['schuetze', 'mg', 'pzabw', 'scharf', 'schuetze', 'schuetze']);
  assert.equal(arten.length, 6); return import('../gemeinsam/regeln.mjs').then(({ ZOMBIE_TYPEN }) => { const w = arten.map(t => GEGNER[ZOMBIE_TYPEN[t]].waffe); assert.deepEqual(w.slice(0, 4), ['gewehr', 'mg3', 'panzerfaust', 'g28']); });
});

test('Startausrüstung nur für die Bundeswehr, Modell und Inventarbild liegen bei', () => {
  assert.ok(startAngebot('bw').some(e => e.id === 'g28') && !startAngebot('n').some(e => e.id === 'g28'));
  assert.deepEqual(startDinge(['g28']), [{ id: 'g28', n: 1, mag: 10 }, { id: 'mun_gewehr', n: 40 }]);
  for (const f of ['modelle/g28.glb', 'grafik/dinge/g28.webp']) assert.ok(fs.statSync(new URL('../client/' + f, import.meta.url)).size > 2000, f);
});
test('Einzelfeuer: ein Schuss je Druck, Halten schießt nicht weiter, schneller Klick und Druck in der Pause gehen nicht verloren', () => {
  const a = {}, st = { feuer: false, feuerN: 0, feuerAb: 0 }, druck = t => { st.feuer = true; st.feuerN++; st.feuerAb = t; }, los = () => { st.feuer = false; };
  const lauf = (von, bis, sperre = false) => { let n = 0; for (let t = von; t < bis; t += 16) { if (einzelDruck(a, st, t, sperre)) n++; if (!st.feuer) a.los = true; } return n; };
  a.n = 0; assert.equal(lauf(0, 100), 0, 'nichts gedrückt');
  druck(100); assert.equal(lauf(100, 3000), 1, 'gehalten: nur ein Schuss'); los(); assert.equal(lauf(3000, 3100), 0);
  druck(3100); assert.equal(lauf(3100, 3200), 1, 'erneut gedrückt'); los(); lauf(3200, 3216);
  druck(3300); los(); assert.equal(lauf(3305, 3400), 1, 'Klick kürzer als ein Bild');
  druck(3500); los(); assert.equal(lauf(3500, 3600, true), 0, 'Schusspause'); assert.equal(lauf(3600, 3700), 1, 'danach fällt er'); assert.equal(lauf(3700, 4500), 0);
  druck(5000); los(); lauf(5000, 5400, true); assert.equal(lauf(5400, 5600), 0, 'nach 0,25 s verfallen');
  st.feuer = true; assert.equal(lauf(6000, 6100), 1, 'ohne Zähler (Prüfwerkzeuge setzen nur feuer)');
});
