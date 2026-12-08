// 0.63.0 Garagen: jede fünfte offen, davon ein Teil mit Auto; Auto passt hinein
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { garagenVerzeichnis, GARAGEN_AUTOS, AUTO_FREI, TOR_FREI } from '../gemeinsam/garagen.mjs';
import { abschnitte } from '../gemeinsam/stimmen.mjs';

const W = new URL('../client/welt/', import.meta.url), lies = n => fs.readFileSync(new URL(n, W));

test('Offene Garagentore: Anteil, Innenmaße, Autos passen', () => {
  const buf = lies('haeuser_inst.bin'), t = instanzenVon(binLesen(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), 'tor');
  const v = garagenVerzeichnis(JSON.parse(lies('haeuser_grund.json')), JSON.parse(lies('haeuser_info.json')).haeuser);
  let tore = 0; const offen = [];
  for (let i = 0; i < t.n; i++) { const o = i * t.st, a = t.a; if (v.bei(a[o], a[o + 2]) < 0) continue; tore++; const r = v.offenes(i, a[o], a[o + 2], a[o + 3], a[o + 4]); if (r) offen.push(r); }
  assert.ok(offen.length > tore * 0.1 && offen.length < tore * 0.25, `offen ${offen.length} von ${tore}`);
  const mit = offen.filter(r => r.auto); assert.ok(mit.length > offen.length * 0.08 && mit.length < offen.length * 0.35, 'mit Auto ' + mit.length);
  for (const r of mit) assert.ok(GARAGEN_AUTOS[r.auto] < r.tiefe && r.davor >= AUTO_FREI, 'passt hinein und kann herausfahren');
  assert.ok(offen.every(r => r.davor >= TOR_FREI));
});

test('Rufe in einer Aufnahme werden als Abschnitte gefunden', () => {
  const rate = 1000, w = new Float32Array(6000); for (const s of [500, 3000]) for (let i = s; i < s + 900; i++) w[i] = Math.sin(i);
  const l = abschnitte(w, rate); assert.equal(l.length, 2); assert.ok(Math.abs(l[0][0] - 0.5) < 0.15 && Math.abs(l[1][0] - 3) < 0.15, JSON.stringify(l));
});
