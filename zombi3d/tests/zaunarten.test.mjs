// Zaun-Unterarten (gemeinsam/zaunarten.mjs): fest, je Reihe/Raster einheitlich, Verteilung, Jägerzaun höchstens 15 %
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Zaeune, ZA_ZAUN } from '../gemeinsam/zaeune.mjs';
import { zaunArten, hausReihen, artAusU, ZU_JAEGER, ZU_LATTEN, ZU_MASCHEN, ZU_STAB, RASTER_M } from '../gemeinsam/zaunarten.mjs';

const O = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt/'), lies = n => JSON.parse(fs.readFileSync(O + n, 'utf8'));
const z = new Zaeune(lies('zaeune.json')), ringe = lies('haeuser_grund.json'), arten = zaunArten(z.seg, ringe);

test('deterministisch und Verteilung: Jägerzaun ≤ 15 %, jede Art vertreten', () => {
  assert.deepEqual(zaunArten(z.seg, ringe), arten);
  const c = [0, 0, 0, 0]; let n = 0; z.seg.forEach((s, k) => { if (s.art === ZA_ZAUN) { c[arten[k]]++; n++; } });
  console.log('Zaunstücke', n, 'Maschen/Latten/Stab/Jäger', c.join('/'), c.map(v => (v / n).toFixed(3)).join('/'));
  assert.ok(c[ZU_JAEGER] / n <= 0.15, 'Jäger ' + c[ZU_JAEGER] / n); assert.ok(c[ZU_MASCHEN] / n > 0.3 && c[ZU_LATTEN] / n > 0.18 && c[ZU_STAB] / n > 0.13 && c[ZU_JAEGER] / n > 0.08);
  z.seg.forEach((s, k) => { if (s.art !== ZA_ZAUN) assert.equal(arten[k], ZU_LATTEN); });
});
test('niedrige Zäune: Lattenzaun oder Jägerzaun, nie Maschendraht/Stabmatte', () => {
  for (let u = 0; u < 1; u += 0.01) assert.ok(artAusU(u, 0.9) !== ZU_MASCHEN && artAusU(u, 0.9) !== ZU_STAB);
});
test('Häuserreihe: alle Zäune einer Reihe haben dieselbe Unterart; Zug im Raster ohne Haus auch', () => {
  const { reihe, nahe } = hausReihen(ringe), jeReihe = new Map(), gross = new Map();
  reihe.forEach(r => gross.set(r, (gross.get(r) ?? 0) + 1));
  assert.ok([...gross.values()].some(v => v >= 3), 'es gibt echte Reihen');
  z.seg.forEach((s, k) => { if (s.art !== ZA_ZAUN) return; const n = nahe((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); if (!n) return; const r = reihe[n.haus]; if (!jeReihe.has(r)) jeReihe.set(r, new Set()); jeReihe.get(r).add(arten[k]); });
  let mehr = 0, einheit = 0; for (const [r, s] of jeReihe) if (gross.get(r) >= 2) { { if (s.size === 1) einheit++; mehr++; } }
  assert.ok(einheit / mehr >= 0.8, 'Reihen einheitlich ' + einheit + '/' + mehr);   // 9.12.: Ketten können zwei Reihen verbinden, daher nicht mehr 100 %
  assert.ok(mehr > 50, 'Reihen mit Zäunen: ' + mehr);
  // ohne Haus in der Nähe: dasselbe Raster → dieselbe Art
  const raster = new Map(); z.seg.forEach((s, k) => { if (s.art !== ZA_ZAUN) return; const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2; if (nahe(mx, mz)) return; const c = Math.floor(mx / RASTER_M) + ':' + Math.floor(mz / RASTER_M); raster.set(c, (raster.get(c) ?? new Set()).add(arten[k])); });
  let r1 = 0; for (const s of raster.values()) if (s.size === 1) r1++;
  assert.ok(r1 / raster.size >= 0.8, 'Raster einheitlich ' + r1 + '/' + raster.size);
});
test('zusammenhängende Kette (Endpunkte < 1 m) hat genau eine Art', () => {
  const idx = []; z.seg.forEach((s, k) => { if (s.art === ZA_ZAUN) idx.push(k); });
  const eltern = new Map(idx.map(k => [k, k])), w = k => { while (eltern.get(k) !== k) k = eltern.get(k); return k; };
  const g = new Map(), c = (x, zz) => Math.floor(x / 2) + ':' + Math.floor(zz / 2);
  for (const k of idx) for (const [x, zz] of [[z.seg[k].x0, z.seg[k].z0], [z.seg[k].x1, z.seg[k].z1]]) { const key = c(x, zz); (g.get(key) ?? g.set(key, []).get(key)).push([k, x, zz]); }
  for (const l of g.values()) for (const [k, x, zz] of l) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [o, ox, oz] of g.get(c(x + a * 2, zz + b * 2)) ?? []) if (Math.hypot(x - ox, zz - oz) < 0.99) eltern.set(w(k), w(o));
  const je = new Map(); let mehrteilig = 0; for (const k of idx) { const r = w(k); if (!je.has(r)) je.set(r, new Set()); je.get(r).add(arten[k]); }
  for (const [r, s] of je) assert.equal(s.size, 1, 'Kette ' + r);
  mehrteilig = je.size; assert.ok(mehrteilig < idx.length, 'es gibt echte Ketten: ' + mehrteilig + ' Ketten für ' + idx.length);
});
