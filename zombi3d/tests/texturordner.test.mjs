// 24.12. Kertsch hatte keinen Ordner texturen: Boden, Dächer, Blech, Holz und Putz fehlten (404, nur das Luftbild war zu sehen). Alle Karten nehmen jetzt client/texturordner.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXTUREN } from '../client/texturordner.mjs';
const client = new URL('../client/', import.meta.url);
test('Welttexturen: ein Ordner für alle Karten, jede benutzte Datei ist da', () => {
  let n = 0;
  for (const f of fs.readdirSync(client).filter(d => d.endsWith('.mjs'))) {
    const s = fs.readFileSync(new URL(f, client), 'utf8');
    assert.ok(!/(basis|BASIS)\}?\s*\+?\s*['"`]?texturen\//.test(s), f + ': Texturen nicht aus dem Ordner der Karte laden');
    for (const m of s.matchAll(/TEXTUREN \+ '([\w.]+)'/g)) { n++; assert.ok(fs.existsSync(new URL(TEXTUREN + m[1], client)), `${f}: ${m[1]}`); }
    if (f === 'innenhaus.mjs') for (const m of s.matchAll(/\btex\('([\w.]+)'/g)) { n++; assert.ok(fs.existsSync(new URL(TEXTUREN + m[1], client)), m[1]); }
  }
  assert.ok(n >= 12, 'gefunden: ' + n);
});
