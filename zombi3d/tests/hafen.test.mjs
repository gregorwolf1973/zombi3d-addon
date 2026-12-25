// LVL3 Kertsch, Stufe 2 (24.12.): Hafen – Decks über dem Wasser, Kaikante, Frachter mit Gangway und Reling, Portalkräne
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { meerEinbauen, imMeer } from '../gemeinsam/meer.mjs';
import { nassUntergrund } from '../gemeinsam/nassboden.mjs';
import { fahrzeugFrei, moebelBruch } from '../gemeinsam/fahren.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
import { Decks, plakatBruchListe, hafenEinbauen, kaiStuecke, kranBeine, schiffPunkt, tankNummern, KAI_H, KRAN, SCHIFF as S } from '../gemeinsam/hafen.mjs';

// 300 × 300 m: Land (1,6 m) westlich von x = 0, Becken (−6 m) östlich; Küstenlinie von Süden nach Norden, Land links
const nh = 151, h = new Float32Array(nh * nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nh; i++) h[j * nh + i] = -150 + i * 2 < -1 ? KAI_H : -6;
const meta = { groesse: 300, raster: 2, nh, zref: 0, meer: { y: 0 } }, schiff = { x: S.breit / 2 + 1.2, z: 0, w: Math.PI };
const H = { kai: [[[0, 140], [0, -140]]], stege: [[0, 100, 40, 100]], molen: [], kraene: [[-10, 60, Math.PI]], tanks: [{ id: 'T1' }, { id: 'fehlt' }], schiff };
const bau = () => { const g = new Gelaende(h, meta), k = new Kollision([], rahmen(meta)); hafenEinbauen(g, k, H); meerEinbauen(k, g); return { g, k }; };

test('Decks: Vieleck mit fester Höhe, Rampe steigt, das höchste Deck gilt', () => {
  const q = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], d = new Decks([{ ring: q(0, 0, 10, 10), y: 2 }, { ring: q(10, 0, 20, 10), y: 2, ramp: { x: 10, z: 0, ux: 1, uz: 0, l: 10, y1: 4 } }, { ring: q(4, 4, 6, 6), y: 5 }]);
  assert.equal(d.an(1, 1), 2); assert.equal(d.an(5, 5), 5); assert.ok(Math.abs(d.an(15, 5) - 3) < 1e-9); assert.equal(d.an(-1, 5), null); assert.equal(d.an(500, 500), null);
});

test('Kai und Steg tragen, das Becken daneben sperrt; Untergrund Beton', () => {
  const { g, k } = bau(); const [s] = kaiStuecke(H.kai); assert.ok(s.nx < -0.99, 'Land liegt links der Küstenlinie');
  assert.equal(g.terrainAn(-0.5, -100), KAI_H); assert.equal(k.blockiert(-0.5, -100, 0.3), false); assert.equal(k.blockiert(6, -100, 0.3), true);
  assert.equal(g.terrainAn(30, 100), KAI_H); assert.equal(k.blockiert(30, 100, 0.3), false); assert.equal(imMeer(g, 30, 100), false); assert.equal(imMeer(g, 30, 110), true);
  assert.equal(nassUntergrund({ gelaende: g }, 30, 100, 'gras').boden, 'beton');
});

test('Werbeschilder: Panzer fahren sie um, Pkw und Fußgänger nicht; sie bleiben liegen, bis die Welt neu beginnt', () => {
  const g = new Gelaende(h, meta), k = new Kollision([], rahmen(meta)); hafenEinbauen(g, k, { ...H, plakate: [{ art: 'tafel', x: -60, z: 0, w: 0, m: 4 }, { art: 'mast', x: -60, z: 40, w: 0, m: 5 }] }); const pb = k.plakatBruch;
  assert.equal(k.blockiert(-60, 0, 0.3), true); const f = { art: 'leopard', x: -60, z: -8, w: 0, v: 0, dreh: 0 };
  assert.equal(fahrzeugFrei(k, f.art, -1, -60, 0, 0), true, 'der Panzer kommt durch'); assert.equal(fahrzeugFrei(k, 'lada', -1, -60, 0, 0), false, 'ein Pkw nicht');
  moebelBruch({ art: 'lada', x: -60, z: 0, w: 0 }, k); assert.equal(pb.wegListe().length, 0);
  moebelBruch({ ...f, z: -2.8 }, k); assert.deepEqual(pb.wegListe(), [0]); assert.equal(k.blockiert(-60, 0, 0.3), false); assert.deepEqual(pb.seitenListe(), [1], 'kippt vom Panzer weg');
  k.setzeAutos([]); assert.equal(k.blockiert(-60, 0, 0.3), false, 'bleibt auch nach neuen Fahrzeuglagen weg');
  moebelBruch({ ...f, z: 42.8, w: Math.PI }, k); assert.deepEqual(pb.seitenListe(), [1, -2]);
  const zwei = new MoebelBruch(plakatBruchListe([{ art: 'tafel', x: -60, z: 0, w: 0 }, { art: 'mast', x: -60, z: 40, w: 0 }])); zwei.ausSeiten([1, -2], false); assert.deepEqual(zwei.seitenListe(), [1, -2], 'Netz und Speicherstand');
  pb.stellen(); assert.equal(k.blockiert(-60, 0, 0.3), true);
});

test('Frachter: vom Kai über die Gangway aufs Deck und auf die Back, überall sonst sperrt die Reling', () => {
  const { g, k } = bau(), an = (u, v) => schiffPunkt(schiff, u, v), hoehe = (u, v) => g.terrainAn(...an(u, v));
  assert.ok(an(0, 1)[0] < an(0, 0)[0], '+v zeigt zum Kai');
  const weg = (p, q, n = 60) => { let vor = null; for (let i = 0; i <= n; i++) { const u = p[0] + (q[0] - p[0]) * i / n, v = p[1] + (q[1] - p[1]) * i / n, [x, z] = an(u, v), y = g.terrainAn(x, z); if (k.blockiert(x, z, 0.3)) return `gesperrt bei ${u.toFixed(1)}/${v.toFixed(1)}`; if (vor !== null && Math.abs(y - vor) > 0.45) return `Stufe ${(y - vor).toFixed(2)} bei ${u.toFixed(1)}/${v.toFixed(1)}`; vor = y; } return 'frei'; };
  for (const u of S.gang.u) assert.equal(weg([u, S.breit / 2 + S.gang.l + 1], [u, S.breit / 2 - 1.2]), 'frei', 'Gangway ' + u);
  const [tb, th] = S.treppen, m = t => (t.v0 + t.v1) / 2;
  assert.equal(weg([S.gang.u[0], 8.2], [S.gang.u[1], 8.2], 200), 'frei', 'Seitengang zwischen den Gangways'); assert.equal(weg([S.gang.u[1], 8.2], [tb.u0 - 4, 8.2]), 'frei'); assert.equal(weg([tb.u0 - 0.8, m(tb) + 0.4], [tb.u1 + 2.5, m(tb) + 0.4]), 'frei', 'Treppe zur Back');
  assert.equal(weg([th.u0 + 0.8, m(th)], [th.u1 - 4, m(th)]), 'frei', 'Treppe zum Achterdeck'); assert.ok(Math.abs(hoehe(-40, 7.4) - S.heck) < 1e-6);
  assert.ok(Math.abs(hoehe(0, 8.2) - S.deck) < 1e-6); assert.ok(Math.abs(hoehe(49, 0) - S.back) < 1e-6);
  assert.match(weg([5, 8.2], [5, 12]), /gesperrt/, 'Reling'); assert.match(weg([5, -8.2], [5, -12]), /gesperrt/, 'Reling Wasserseite'); assert.match(weg([-20, 8.2], [-20, 0]), /gesperrt/, 'Luke'); assert.match(weg([-28, 0], [-40, 0]), /gesperrt/, 'Aufbau');
});

test('Portalkran: vier Beine sperren, dazwischen geht es durch; Tanks nur mit vorhandenem Haus', () => {
  const { k } = bau(); for (const b of kranBeine(H.kraene[0])) assert.equal(k.blockiert(b.x, b.z, 0.3), true); assert.equal(k.blockiert(-10, 60, 1.5), false); assert.equal(k.blockiert(-10, 60 + KRAN.laengs / 2, 1.5), false, 'Durchfahrt zwischen den Beinen'); assert.equal(kranBeine(H.kraene[0]).length, 4); assert.ok(KRAN.portal > 6);
  assert.deepEqual(tankNummern(H, [{ id: 'A' }, { id: 'T1' }]), [1]); assert.deepEqual(tankNummern(null, []), []);
  const g = new Gelaende(h, { ...meta, meer: undefined }), k2 = new Kollision([], rahmen(meta)); hafenEinbauen(g, k2, H); assert.equal(g.decks, null, 'ohne Meer kein Hafen');
});
