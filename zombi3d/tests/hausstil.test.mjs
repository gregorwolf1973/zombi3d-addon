import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hausStil, wandStil, ALT, NORMAL, NEU } from '../gemeinsam/hausstil.mjs';
import { binLesen } from '../gemeinsam/binaer.mjs';

test('0.57.0 Fassaden: fest je Farbe, etwa 40 % neu, 40 % normal, 20 % alt', () => {
  assert.deepEqual(hausStil(241, 239, 232), hausStil(241, 239, 232));
  const z = [0, 0, 0]; let holz = 0;
  for (let i = 0; i < 4000; i++) { const s = hausStil(180 + i % 60, 150 + (i >> 3) % 70, 100 + (i >> 6)); z[s.alter]++; if (s.holz) holz++; }
  assert.ok(Math.abs(z[NEU] / 4000 - 0.4) < 0.05 && Math.abs(z[NORMAL] / 4000 - 0.4) < 0.05 && Math.abs(z[ALT] / 4000 - 0.2) < 0.05, String(z));
  assert.ok(holz > 400 && holz < 900, String(holz));
});

test('0.57.0 Fassaden: echte Kachel – gemischte Zustände, Eingabe bleibt unverändert, Scheunen aus Holz/Blech behalten ihre Farbe', () => {
  const dir = new URL('../client/welt/kacheln/', import.meta.url);
  const datei = readdirSync(dir).filter(f => /^h_.*\.bin$/.test(f)).map(f => readFileSync(new URL(f, dir))).sort((a, b) => b.length - a.length)[0];
  const bin = binLesen(datei.buffer.slice(datei.byteOffset, datei.byteOffset + datei.length));
  const col = bin.feld('wand_col'), ex = bin.feld('wand_ex'), pos = bin.feld('wand_pos'), vorher = col.slice();
  const r = wandStil(col, ex, pos);
  assert.deepEqual(col, vorher);
  const zust = new Set(); for (let i = 0; i < r.stil.length; i += 4) zust.add(r.stil[i]);
  assert.equal(zust.size, 3);
  for (let i = 0; i < col.length / 3; i++) { const mt = ex[i * 4 + 3] % 10; if (mt === 1 || mt === 2) { assert.equal(r.farben[i * 3], col[i * 3]); assert.equal(r.stil[i * 4 + 2], 0); } }
  assert.ok([ALT, NORMAL, NEU].includes(r.alterBei(pos[0], pos[2])));
});
