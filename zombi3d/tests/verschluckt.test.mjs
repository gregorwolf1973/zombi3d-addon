// Kein Code hinter einem Zeilenkommentar: 23.12.2026 standen acht Anweisungen so in der Datei und liefen nie (u. a. Truppgröße, Regenton, Erfahrung sichern)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const werkzeug = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'verschluckt_suchen.mjs');
test('kein Code ist hinter einen Kommentar gerutscht', { skip: !fs.existsSync(werkzeug) && 'tools/ fehlt (Add-on-Image)' }, async () => {
  const { alleDateien, verschluckt } = await import(werkzeug);
  assert.equal(verschluckt('const a = 1;   // Erklärung dazu if (a > 0) return;').length, 1, 'Anweisung');
  assert.equal(verschluckt('x = 2;   // trocken: klumpig wS /= max(0.1, wS.x);').length, 1, 'Shader');
  assert.equal(verschluckt('const a = 1;   // Erklärung (siehe server/raum.mjs), 3 m; danach Stufe 2').length, 0, 'Text');
  assert.equal(verschluckt("if (/^https?:\\/\\//i.test(l)) this.a.append(' ');").length, 0, 'regulärer Ausdruck');
  const funde = alleDateien().flatMap(d => verschluckt(fs.readFileSync(d, 'utf8')).map(f => `${path.basename(d)}:${f.zeile} ${f.rest.slice(0, 80)}`));
  assert.deepEqual(funde, []);
});
