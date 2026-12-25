// 24.12. Autokennzeichen je Ort (gemeinsam/kennzeichen.mjs): Form der Schilder, Lage an jedem zivilen Modell, gleiche Nummer geparkt und gefahren
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { KZ_LAGE, KZ_ZAHL, kennzeichenText, kennzeichenNr } from '../gemeinsam/kennzeichen.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

test('deutsche und russische Schilder haben die richtige Form und wiederholen sich kaum', () => {
  const de = new Set(), ru = new Set();
  for (let i = 0; i < KZ_ZAHL; i++) {
    const d = kennzeichenText(i), r = kennzeichenText(i, 'ru'); de.add(d.kreis + d.text); ru.add(r.text + r.gebiet);
    assert.match(d.kreis, /^(TÖL|WOR|M|STA)$/); assert.match(d.text, /^[A-Z]{2} \d{2,3}$/); assert.doesNotMatch(d.text, /^(HJ|KZ|NS|SA|SS) /);
    assert.match(r.text, /^[АВЕКМНОРСТУХ] \d{3} [АВЕКМНОРСТУХ]{2}$/); assert.match(r.gebiet, /^(82|123)$/);
  }
  assert.ok(de.size >= KZ_ZAHL - 1 && ru.size >= KZ_ZAHL - 1);
});
test('jedes gewöhnliche Auto der drei Orte hat eine Schildlage vorn und hinten an der Stoßstange', () => {
  for (const [a, L] of Object.entries(KZ_LAGE)) { const F = FAHRZEUGE[a]; for (const [y, z] of [L.h, L.v]) { assert.ok(y > 0.35 && y < 0.95, a); assert.ok(Math.abs(z - F.l / 2) < 0.12, `${a}: ${z} zu ${F.l / 2}`); } }
  const zivil = new Set(['welt', 'welt_koenigsdorf', 'welt_kertsch'].filter(w => fs.existsSync(new URL('../client/' + w + '/behaelter.json', import.meta.url))).flatMap(w => JSON.parse(fs.readFileSync(new URL('../client/' + w + '/behaelter.json', import.meta.url))).autos.map(a => a.art)));
  for (const a of zivil) if (['opel', 'limousine', 'octavia', 'sprinter', 'golf', 'passat', 'stufenheck'].includes(a)) assert.ok(KZ_LAGE[a], a);
});
test('Nummer des Autos: immer ein gültiges Feld, Nachbarn verschieden', () => { for (let k = 0; k < 900; k++) { const n = kennzeichenNr(k); assert.ok(Number.isInteger(n) && n >= 0 && n < KZ_ZAHL); assert.notEqual(n, kennzeichenNr(k + 1)); } });
