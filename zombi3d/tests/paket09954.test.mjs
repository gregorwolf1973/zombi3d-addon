// 0.99.54: Hänger durch Shader-Neubau (Spiegel blendete Lichter aus, Nachbearbeitung nicht vorgewärmt); Panzerfaust in Hallen unter Geländeniveau
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { schussBahn } from '../gemeinsam/kanone.mjs';

const C = new URL('../client/', import.meta.url);
test('Spiegel lässt die Lichter an (gleiche Lichtzahl = kein Neubau aller Shader)', () => {
  assert.match(fs.readFileSync(new URL('spiegel.mjs', C), 'utf8'), /o === this\.gruppe \|\| o\.isLight\) continue; const r0/);
});
test('Vorwärmer übersetzt auch für das Zwischenbild der Nachbearbeitung', () => {
  const v = fs.readFileSync(new URL('vorwaermen.mjs', C), 'utf8'), s = fs.readFileSync(new URL('spiel.mjs', C), 'utf8'), n = fs.readFileSync(new URL('nachbild.mjs', C), 'utf8');
  assert.match(v, /renderer\.setRenderTarget\(ziel\); try \{ for \(const m of renderer\.compile/);
  assert.match(s, /vorwaermer\.ziel = \(\) => szene\.nachbild\.c\?\.renderTarget1/); assert.match(n, /this\.beiFertig\?\.\(\)/);
});
test('Schussbahn: der Boden ist der Hausboden – in einer Halle 2 m unter dem Gelände fliegt die Rakete durch die Halle', () => {
  const kollision = { strahl: () => 1, baumStrahl: () => 1, baeume: [], hind: null };
  const gelaende = { terrainAn: () => 0, hoeheAn: (x, z) => (x > -1 && x < 40 ? -2.2 : 0) };   // Halle von x −1 bis 40, Boden 2,2 m tiefer
  const b = schussBahn({ m: [0, -0.7, 0], d: [1, 0, 0], reichweite: 60, kollision, gelaende });
  assert.equal(b.art, 'boden'); assert.ok(b.punkt[0] > 39 && b.punkt[0] < 41, 'erst an der Hallenwand bzw. dem Gelände dahinter: ' + b.punkt[0]);
});
test('0.99.55: Großhallen ohne Fahrzeuge bekommen keine Zimmerdecke auf 2,6 m (else gehört zu if (plan.gross))', () => {
  const ih = fs.readFileSync(new URL('innenhaus.mjs', C), 'utf8');
  assert.match(ih, /if \(plan\.gross\) this\.grosshalle\([^\n]*\n\s*else add\('decke'/);
});
test('0.99.56: entfernte Figuren geben ihre Knochentexturen frei; Hallenstützen eigene Farbe', () => {
  const f = fs.readFileSync(new URL('figur.mjs', C), 'utf8'); assert.match(f, /entsorgen\(\) \{[^}]*removeFromParent[\s\S]{0,200}s\.dispose\(\)/);
  for (const d of ['gegnerklient.mjs', 'hinterlandklient.mjs', 'stuetzpunktklient.mjs']) assert.match(fs.readFileSync(new URL(d, C), 'utf8'), /\.entsorgen\(\)/, d);
  assert.doesNotMatch(fs.readFileSync(new URL('spiel.mjs', C), 'utf8'), /scene\.remove\(fig\.gruppe\)/);
  assert.match(fs.readFileSync(new URL('../gemeinsam/grosshalle.mjs', C), 'utf8'), /0\.45\), st: true \}/);
  assert.match(fs.readFileSync(new URL('innenhaus.mjs', C), 'utf8'), /filter\(w => !w\.gel && !w\.st\)/);
});
