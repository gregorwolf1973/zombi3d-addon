// LVL3 Kertsch (24.12.): Meer als Sperre und Untergrund, Baumarten je Welt, Level 3 im Katalog
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { meerEinbauen, meerTiefe, imMeer, WATEN } from '../gemeinsam/meer.mjs';
import { nassUntergrund } from '../gemeinsam/nassboden.mjs';
import { baumArt, nadelSetzen } from '../gemeinsam/baeume.mjs';

// 100 × 100 m, Rampe: Boden fällt nach Osten von +5 auf −5 m, Wasserspiegel −1
const welt = meer => { const nh = 51, h = new Float32Array(nh * nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nh; i++) h[j * nh + i] = 5 - i * 0.2; const meta = { groesse: 100, raster: 2, nh, zref: 0, ...(meer ? { meer } : {}) }; const g = new Gelaende(h, meta), k = new Kollision([], rahmen(meta)); meerEinbauen(k, g); return { g, k }; };

test('Meer: flaches Wasser zum Waten, tiefes sperrt Fußgänger und Fahrzeuge; ohne meta.meer bleibt alles frei', () => {
  const { g, k } = welt({ y: -1 }), x = t => 10 + t * 10;   // Boden bei x: −x/10 → Wasser ab x = 10, Tiefe t bei x(t)
  assert.equal(imMeer(g, 5, 0), false); assert.ok(Math.abs(meerTiefe(g, x(0.5), 0) - 0.5) < 1e-3); assert.equal(imMeer(g, x(0.5), 0), true);
  assert.equal(k.blockiert(x(WATEN - 0.1), 0, 0.3), false, 'waten'); assert.equal(k.blockiert(x(WATEN + 0.1), 0, 0.3), true, 'zu tief');
  assert.equal(k.blockiert(x(2), 0, 1.5, 0, { panzer: true, baeumeFrei: true, buescheFrei: true }), true, 'auch ein Panzer');
  assert.equal(nassUntergrund({ gelaende: g }, x(0.5), 0, 'gras').boden, 'wasser'); assert.equal(nassUntergrund({ gelaende: g }, x(0.5), 0, 'gras', true).boden, 'gras', 'im Haus trocken');
  const o = welt(null); assert.equal(o.g.meer, null); assert.equal(o.k.blockiert(40, 0, 0.3), false); assert.equal(meerTiefe(o.g, 40, 0), 0);
});

test('Baumarten: Anteil der Nadelbäume je Welt, ohne Angabe wie bisher', () => {
  const orte = Array.from({ length: 2000 }, (_, i) => [i * 1.37 - 900, (i * 7.91) % 700 - 350]), nadel = () => orte.filter(([x, z]) => baumArt(x, z) >= 5).length / orte.length, vorher = orte.map(([x, z]) => baumArt(x, z));
  try { nadelSetzen(0.08); assert.ok(nadel() > 0.04 && nadel() < 0.13, String(nadel())); nadelSetzen(0); assert.equal(nadel(), 0); } finally { nadelSetzen(undefined); }
  assert.deepEqual(orte.map(([x, z]) => baumArt(x, z)), vorher); assert.ok(Math.abs(nadel() - 0.55) < 0.05);
});

test('Kertsch und Wetrowsk stehen als drittes und viertes Gebiet im Katalog, ältere Einstellungen bekommen sie hinten dazu', async () => {
  const { LEVEL_KATALOG, bereinigeFolge } = await import('../gemeinsam/levelkatalog.mjs'); assert.deepEqual(LEVEL_KATALOG.map(k => k.id), ['geretsried', 'koenigsdorf', 'kertsch', 'wetrowsk']);
  assert.deepEqual(bereinigeFolge([{ karte: 'geretsried', aktiv: true }, { karte: 'koenigsdorf', aktiv: true }]).slice(2), [{ karte: 'kertsch', aktiv: true }, { karte: 'wetrowsk', aktiv: true }]);
});
