// P2.5 Inventarbilder: jeder Gegenstand (und die Faust) hat ein kleines WebP, ist genannt und in CREDITS.md beschrieben.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { DING_BILDER, dingBild, iconHtml } from '../client/ding_icons.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), CLIENT = path.join(hier, '..', 'client');

test('Inventarbilder: je Gegenstand ein WebP, Rückfall Fragezeichen, Herkunft in CREDITS', () => {
  const svg = ['splitterweste', 'schutzweste', 'helm', 'fernglas'];   // 0.75 Westen, Helm, 12.12. Fernglas: eingebautes Vektorbild (client/ding_icons.mjs SVG_BILDER)
  assert.deepEqual([...DING_BILDER].sort(), [...Object.keys(GEGENSTAENDE).filter(id => !svg.includes(id)), 'faust'].sort());
  for (const id of svg) assert.match(iconHtml(id, 32), /data:image\/svg\+xml/, id);
  for (const id of DING_BILDER) {
    const b = fs.readFileSync(path.join(CLIENT, dingBild(id)));
    assert.equal(b.subarray(8, 12).toString(), 'WEBP', id); assert.ok(b.length > 500 && b.length < 20000, `${id}: ${b.length} Bytes`);
    assert.ok(iconHtml(id, 32).includes(`src="grafik/dinge/${id}.webp"`));
  }
  assert.match(iconHtml('gibtsnicht'), /unbekannt/);
  assert.match(fs.readFileSync(path.join(CLIENT, '..', 'CREDITS.md'), 'utf8'), /grafik\/dinge[^|]*\|[^|]*Google Gemini/);
});
