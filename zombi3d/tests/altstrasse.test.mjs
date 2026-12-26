// 24.12. alter Asphalt (client/altstrasse.mjs): nur Kertsch, alle Einbaustellen im Shader vorhanden, Bilder passen zu den Schichtnummern
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { altFarbe, altDekl, ALT } from '../client/altstrasse.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { ULTRA_FARBE, mitReichweite } from '../client/bodenultra.mjs';
const q = fs.readFileSync(new URL('../client/gezeichnetboden.mjs', import.meta.url), 'utf8'), a = q.indexOf('const FARBE = `'), FARBE = q.slice(a + 15, q.indexOf('`;', a));
const klammern = t => [...t].reduce((n, c) => n + (c === '{') - (c === '}'), 0);

test('nur Kertsch und Wetrowsk haben alte Straßen; ohne den Schalter bleiben die Shader unverändert', () => {
  assert.deepEqual(LEVEL_KATALOG.filter(l => l.strasse === 'alt').map(l => l.id), ['kertsch', 'wetrowsk']); assert.equal(ALT, false);
  assert.equal(altFarbe(FARBE, false, 6), FARBE); assert.equal(altFarbe(ULTRA_FARBE, true, 9), ULTRA_FARBE); assert.equal(altDekl('x'), 'x');
});
test('beide Bodenshader nehmen den alten Belag auf (Rand, Asphalt, Pfützen, Gehweg), Klammern gehen auf', () => {
  for (const [t, ultra, n] of [[FARBE, false, 6], [mitReichweite(ULTRA_FARBE, 4), true, 9]]) { const neu = altFarbe(t, ultra, n, true); assert.ok(neu.includes('asLoch(w)') && neu.includes(`(${n}.0, w, wx, wy, 0.32`) && !neu.includes('ALTS') && neu.includes('0.3 * asT')); assert.equal(klammern(neu), klammern(t)); }
});
test('Schichtnummern: boden_c hat 6, boden_ultra_c 9 Schichten', async () => {
  const jpg = b => { for (let i = 2; i < b.length;) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + l; } };
  for (const [f, n] of [['boden_c.jpg', 6], ['boden_ultra_n.jpg', 9]]) { const [b, h] = jpg(fs.readFileSync(new URL('../client/welt/texturen/' + f, import.meta.url))); assert.equal(h / b, n, f); }
});
