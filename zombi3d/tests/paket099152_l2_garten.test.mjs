// Paket L2 (11.12.2026): Gartendinge und Tankstellen realistischer – Geometrie, Maße (bleiben innerhalb der Grundflächen aus gemeinsam/gartendinge.mjs), Dreieckbudget, Gruppen/Attribute,
// Stuhl aus Poly Haven (vereinfacht), Holztöne, neutrales Tankstellenschild. Nur Geometrie (client/gartenbau.mjs, client/tankstelle.mjs), ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from '../client/lib/three.module.js';
import { GARTEN } from '../gemeinsam/gartendinge.mjs';
import { ORT_ARTEN } from '../gemeinsam/orte.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, weiter) { return s === 'three' ? { url: ${JSON.stringify(pathToFileURL(path.join(hier, '../client/lib/three.module.js')).href)}, shortCircuit: true } : weiter(s, c); }`));
const B = await import('../client/gartenbau.mjs'), T = await import('../client/tankstelle.mjs'), { STUHL } = await import('../client/modelle/gartenstuhl.mjs');
const { mergeGeometries } = await import('../client/lib/jsm/utils/BufferGeometryUtils.js');

const gruppen = teile => { const g = new Map(); for (const p of teile) (g.get(p.userData.grp ?? '') ?? g.set(p.userData.grp ?? '', []).get(p.userData.grp ?? '')).push(p); return g; };
const kasten = teile => { const b = new THREE.Box3(); for (const p of teile) { p.computeBoundingBox(); b.union(p.boundingBox); } return b; };
const ARTEN_BAU = { gartenhaus: () => B.gartenhaus(), gartenhaus_platt: () => B.gartenhausPlatt(), komposter: () => B.komposter(), holzstapel: () => B.holzstapel(), waeschespinne: () => B.waeschespinne(false), waeschespinne_w: () => B.waeschespinne(true),
  terrasse: () => B.terrasse(4), terrasse2: () => B.terrasse(2, B.TERRASSE_VAR[1]), trampolin: () => B.trampolin(), sandkasten: () => B.sandkasten() };
const BUDGET = { gartenhaus: 900, gartenhaus_platt: 450, komposter: 450, holzstapel: 600, waeschespinne: 300, waeschespinne_w: 420, terrasse: 1000, terrasse2: 700, trampolin: 750, sandkasten: 200 };

test('Budget: Dreiecke je Stück, Attribute gleich innerhalb einer Gruppe (zusammenführbar), nur nicht indizierte Netze', () => {
  for (const [art, f] of Object.entries(ARTEN_BAU)) {
    const teile = f(), n = B.dreiecke(teile); assert.ok(n > 10 && n <= BUDGET[art], `${art}: ${n} Dreiecke (Budget ${BUDGET[art]})`);
    for (const [grp, gs] of gruppen(teile)) {
      const m = mergeGeometries(gs); assert.ok(m, `${art}/${grp || 'plain'} lässt sich zusammenführen`); assert.equal(m.index, null);
      assert.ok(m.attributes.position && m.attributes.normal && m.attributes.color, `${art}/${grp}: position, normal, color`);
      assert.equal(!!m.attributes.uv, grp === 'holz' || grp === 'stapel', `${art}/${grp || 'plain'}: uv nur bei Textur-Gruppen`);
      const p = m.attributes.position.array; assert.ok(p.every(Number.isFinite), `${art}: endliche Eckpunkte`);
    }
  }
});

test('Maße: jedes Gartending bleibt in seiner Grundfläche (GARTEN) plus Dachüberstand/Zubehör, Höhen plausibel', () => {
  const grenzen = { gartenhaus: [0.5, 2.95, 0.5], komposter: [0.8, 1.1, 0.8], holzstapel: [1.1, 1.4, 0.55], waeschespinne: [1.7, 1.9, 1.7], terrasse: [1.6, 2.5, 1.4], terrasse2: [1.4, 2.5, 1.3], trampolin: [1.9, 0.75, 1.9], sandkasten: [0.8, 0.4, 0.8] };
  const wahl = { gartenhaus: 'gartenhaus', komposter: 'komposter', holzstapel: 'holzstapel', waeschespinne: 'waeschespinne_w', terrasse: 'terrasse', terrasse2: 'terrasse2', trampolin: 'trampolin', sandkasten: 'sandkasten' };
  for (const [art, [hx, hy]] of Object.entries(grenzen)) {
    const b = kasten(ARTEN_BAU[wahl[art]]()), g = GARTEN[art];
    // Gartenhaus: Dachüberstand und Regenrinne ragen bis 0,45 m über die Grundfläche (die Planung hält 0,9 m Abstand zu Häusern/Zäunen)
    const rand = art === 'gartenhaus' ? 0.45 : 0.1;
    assert.ok(b.max.x <= g.hx + rand && b.min.x >= -g.hx - rand, `${art} x ${b.min.x.toFixed(2)} … ${b.max.x.toFixed(2)}`);
    assert.ok(b.max.z <= g.hz + rand + (art === 'gartenhaus' ? 0.1 : 0) && b.min.z >= -g.hz - rand - 0.1, `${art} z ${b.min.z.toFixed(2)} … ${b.max.z.toFixed(2)}`);
    assert.ok(b.max.y <= hy + 0.05, `${art} Höhe ${b.max.y.toFixed(2)}`); assert.ok(b.min.y >= -0.15, art + ' nicht tief im Boden');
    void hx;
  }
  const haus = kasten(B.gartenhaus()); assert.ok(haus.max.y >= 2.6 && haus.max.y <= 2.9, 'Firsthöhe wie vorher (2,75 m)');
});

test('Gartenhaus: Stülpschalung (viele Bretter), Holzgruppe getrennt von Dach/Fenster/Tür; plattgewalzt passt in dieselbe Grundfläche', () => {
  const g = gruppen(B.gartenhaus()), holz = B.dreiecke(g.get('holz')), glatt = B.dreiecke(g.get('')); assert.ok(holz > 150, 'Schalung: ' + holz); assert.ok(glatt > 150, 'Dach, Rinne, Tür, Fenster: ' + glatt);
  const w = B.schalung(2, 2, 1); w.computeBoundingBox(); assert.ok(w.boundingBox.max.z <= 0.0301 && w.boundingBox.max.z > 0.025, 'Schalung 3 cm tief'); assert.ok(Math.abs(w.boundingBox.max.y - 2) < 1e-6);
  const platt = kasten(B.gartenhausPlatt()), heil = kasten(B.gartenhaus());
  assert.ok(platt.max.y < 0.6, 'flach'); assert.ok(platt.max.x - platt.min.x < 4 && platt.max.z - platt.min.z < 4.4, 'Trümmer in Nähe der Grundfläche');
  assert.ok(platt.min.x > heil.min.x - 0.9 && platt.max.x < heil.max.x + 0.9 && platt.min.z > heil.min.z - 0.9 && platt.max.z < heil.max.z + 0.9);
  assert.ok(gruppen(B.gartenhausPlatt()).has('holz'), 'Trümmer tragen denselben Holzton');
});

test('Holztöne: drei, verschieden, gestreut über Positionen', () => {
  assert.equal(B.HOLZTON.length, 3); for (const h of B.HOLZTON) { assert.equal(h.length, 3); assert.ok(h.every(v => v > 0.2 && v < 2)); }
  const zahl = [0, 0, 0]; for (let i = 0; i < 300; i++) zahl[Math.floor(B.zufall(i * 7.13 + i * 0.31 * 3.37) * 3) % 3]++;
  assert.ok(zahl.every(n => n > 60), 'Verteilung ' + zahl);
});

test('Stuhl: Poly-Haven-Monoblock vereinfacht (≤ 200 Dreiecke), Stuhlgröße, Lehne nach −z', () => {
  assert.ok(STUHL.idx.length / 3 <= 200 && STUHL.idx.length / 3 >= 100, 'Dreiecke ' + STUHL.idx.length / 3);
  const g = B.stuhlGeo(0, 0, 0, 0xffffff); g.computeBoundingBox(); const b = g.boundingBox;
  assert.ok(b.max.y > 0.8 && b.max.y < 0.95 && Math.abs(b.min.y) < 0.02, 'Höhe 0,88 m'); assert.ok(b.max.x - b.min.x > 0.55 && b.max.x - b.min.x < 0.7);
  let oben = 0, n = 0; const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.7) { oben += p.getZ(i); n++; } assert.ok(oben / n < -0.1, 'Rückenlehne hinten');
  const t = B.terrasse(4), stuehle = t.filter(x => x.attributes.position.count === STUHL.idx.length); assert.equal(stuehle.length, 4, 'vier Stühle'); assert.equal(B.terrasse(2).filter(x => x.attributes.position.count === STUHL.idx.length).length, 2);
});

test('Schirm: Bahnen wechseln die Farbe (12 Segmente, zwei Farben); zwei Terrassen-Fassungen', () => {
  const t = B.terrasse(2), kegel = t.find(g => g.userData.schirm); assert.ok(kegel, 'Kegel mit 12 Dreiecken');
  const c = kegel.attributes.color, farben = new Set(); for (let i = 0; i < c.count; i += 3) farben.add([c.getX(i), c.getY(i), c.getZ(i)].map(v => v.toFixed(3)).join()); assert.equal(farben.size, 2);
  assert.notEqual(B.TERRASSE_VAR[0].stuhl, B.TERRASSE_VAR[1].stuhl);
});

test('Wäschespinne: Leinen mindestens 2 cm, Mast 9 cm, mit Wäsche mehr Teile und bunt', () => {
  const ohne = B.waeschespinne(false), mit = B.waeschespinne(true); assert.ok(mit.length >= ohne.length + 6, 'Wäschestücke');
  const leine = ohne.filter(g => { g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()); return s.y > 0.02 && s.y < 0.025 && Math.max(s.x, s.z) > 0.4; }); assert.ok(leine.length >= 12, 'Leinen ' + leine.length);
  const b = kasten(mit); assert.ok(b.max.y > 1.7 && b.max.y < 1.9);
});

test('Holzstapel: Block mit Scheitenden-Textur, einzelne Scheite stehen vor, Pfosten', () => {
  const g = gruppen(B.holzstapel()); assert.equal(B.dreiecke(g.get('stapel')), 4); assert.ok(B.dreiecke(g.get('')) > 200);
  assert.ok(B.STAPEL.h > 1 && B.STAPEL.b <= GARTEN.holzstapel.hx * 2);
});

test('Komposter: Lattenkasten aus Brettern (holz), Kompost und Deckel', () => {
  const g = gruppen(B.komposter()); assert.ok(B.dreiecke(g.get('holz')) >= 200); assert.ok(g.get(''), 'Kompost');
  const b = kasten(B.komposter()); assert.ok(b.max.x - b.min.x < 1.1 && b.max.y < 1.0);
});

test('Tankstelle: Vordach, 2–4 Zapfsäulen, Schaufensterfront, Schriftband; Maße und Budget', () => {
  assert.equal(ORT_ARTEN.tankstelle.schild, 'TANKSTELLE', 'neutrales Schild ohne Marke');
  for (const [l, sicht] of [[8, 5], [12, 8], [25, 10], [5, 6], [40, 3]]) {
    const m = T.tankMasse(l, sicht); assert.ok(m.W >= 7.5 && m.W <= 11.5 && m.D >= 3.8 && m.D <= 6.5 && m.n >= 2 && m.n <= 4 && m.Wg >= 4 && m.Wg <= 7.2, JSON.stringify(m));
    const { teile, schrift } = T.tankTeile({ l, sicht }), tri = B.dreiecke(teile); assert.ok(tri > 200 && tri < 14000, 'Dreiecke ' + tri); assert.equal(schrift.length, 1);
    const b = kasten(teile); assert.ok(b.min.y >= -0.2 && b.max.y > 4.7 && b.max.y < 5.3, 'Vordachhöhe ' + b.max.y); assert.ok(b.min.z > -0.05 && b.max.z <= m.D + 0.4, 'liegt vor der Wand');
    assert.ok(mergeGeometries(teile), 'zusammenführbar');
  }
  assert.equal(T.tankMasse(30, 10).n, 3);
});
