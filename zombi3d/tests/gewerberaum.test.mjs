// 17.12. Räume hinter den Fenstern der Gewerbebauten (gemeinsam/gewerberaum.mjs, client/gewerbezimmer.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { fensterHaeuser } from '../gemeinsam/nachtlicht.mjs';
import { raeumePlanen, raumArt, RAUMART, RAUM } from '../gemeinsam/gewerberaum.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { GEWERBE_GLSL } from '../client/gewerbezimmer.mjs';

const W = new URL('../client/welt/', import.meta.url), json = n => JSON.parse(readFileSync(new URL(n, W))), info = json('haeuser_info.json').haeuser, grund = json('haeuser_grund.json');
const l = instanzenVon(binLesen(new Uint8Array(readFileSync(new URL('haeuser_inst.bin', W))).buffer), 'fenster'), F = []; for (let i = 0; i < l.n; i++) { const o = i * l.st, a = l.a; F.push({ x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], b: a[o + 4], h: a[o + 5] }); }
const von = fensterHaeuser(F, grund), t0 = performance.now(), { raum, hoch } = raeumePlanen(F, von, info, grund), ms = performance.now() - t0, R = i => [...raum.subarray(i * 4, i * 4 + 4)];

test('Räume: jedes Gewerbefenster hat einen, Wohnhäuser behalten ihr Zimmer', () => {
  let gewerbe = 0, ohne = 0; const arten = {};
  F.forEach((f, i) => { const g = info[von[i]]?.kl === 'gewerbe', a = Math.floor(R(i)[3]); if (!g) return assert.equal(R(i)[3], 0); gewerbe++; if (!a) ohne++; else arten[a] = (arten[a] ?? 0) + 1; });
  assert.ok(gewerbe > 3000 && ohne < gewerbe * 0.02, `${ohne} von ${gewerbe} ohne Raum`); for (const a of Object.values(RAUMART)) assert.ok(arten[a] > 150, `Art ${a}: ${arten[a]}`); assert.ok(ms < 900, `${ms | 0} ms`);
  if (process.env.ZAHL) console.log(arten, ohne, ms | 0, 'ms');
});
test('Räume: das Fenster liegt in der Raumwand, Maße sind brauchbar, der Raum bleibt im Haus', () => {
  let drin = 0, n = 0;
  F.forEach((f, i) => { const [x, b, t, a] = R(i); if (!a) return; assert.ok(x <= -f.b / 2 && x + b >= f.b / 2, `Fenster ${i} neben dem Raum`); assert.ok(t >= 2.2 && t <= RAUM.tiefMax && b < 125); const [bo, h] = hoch.subarray(i * 2, i * 2 + 2); assert.ok(bo < -0.7 && bo > -1.31 && h >= f.h - bo, `Höhe ${bo} ${h}`);
    n++; const m = x + b / 2, ex = Math.cos(f.yaw), ez = -Math.sin(f.yaw), nx = Math.sin(f.yaw), nz = Math.cos(f.yaw); if (imPolygon(grund[von[i]], f.x + ex * m - nx * t * 0.9, f.z + ez * m - nz * t * 0.9)) drin++; });
  assert.ok(drin > n * 0.95, `${drin} von ${n}`);
});
test('Räume: Fenster desselben Raums sehen dieselben Wände', () => {
  const m = new Map(); F.forEach((f, i) => { const [x, b, t, a] = R(i); if (!a) return; const k = von[i] + ',' + Math.round(f.yaw * 20) + ',' + a + ',' + b.toFixed(2), u = f.x * Math.cos(f.yaw) - f.z * Math.sin(f.yaw) + x; (m.get(k) ?? m.set(k, []).get(k)).push([u, t]); });
  let mehr = 0; for (const l of m.values()) { for (const [u, t] of l) assert.ok(Math.abs(u - l[0][0]) < 0.02 && t === l[0][1]); if (l.length > 1) mehr++; } assert.ok(mehr > 250, `${mehr} Räume mit mehreren Fenstern`);
});
test('Räume: Sonderhäuser und Wohnhäuser bekommen nie Regale', () => { assert.equal(raumArt(5, { kl: 'wohn' }), null); assert.equal(raumArt(5, { id: 'DEBY_LOD2_4532996', kl: 'gewerbe', etagen: 1, area: 900 }), 'buero'); });
test('Räume: GLSL ohne Backtick-Reste, Klammern gehen auf', () => { for (const [a, b] of ['()', '{}', '[]']) assert.equal(GEWERBE_GLSL.split(a).length, GEWERBE_GLSL.split(b).length); assert.ok(!/undefined|\$\{/.test(GEWERBE_GLSL)); });
test('Fensterbänder: Felder zwischen den Hallenfenstern werden zu Scheiben am Ende der Liste', async () => {
  const { bandFelder, FELD_VOR } = await import('../gemeinsam/fensterband.mjs'), b = binLesen(new Uint8Array(readFileSync(new URL('haeuser_inst.bin', W))).buffer), t0 = performance.now(), f = instanzenVon(b, 'fenster'), n = bandFelder(f, instanzenVon(b, 'tor'), instanzenVon(b, 'tuer'), grund, info);
  if (process.env.ZAHL) console.log('Felder', n.n - f.n, (performance.now() - t0) | 0, 'ms'); assert.equal(n.ab, f.n); assert.ok(n.n - f.n > 150 && n.n - f.n < 1500, `${n.n - f.n} Felder`); assert.deepEqual([...n.a.subarray(0, 400)], [...f.a.subarray(0, 400)]); assert.equal(n.kachel.length, n.n);
  for (let i = n.ab; i < n.n; i++) { const o = i * n.st, a = n.a, x = a[o], z = a[o + 2], y = a[o + 1], nx = Math.sin(a[o + 3]), nz = Math.cos(a[o + 3]); assert.ok(a[o + 4] > 0.3 && a[o + 4] < 2.3); assert.ok(grund.some(r => r?.length && imPolygon(r, x - nx * (FELD_VOR + 0.4), z - nz * (FELD_VOR + 0.4))), 'nicht hinter der Wand'); for (let j = 0; j < n.n; j++) { const q = j * n.st; if (j === i || Math.abs(a[q] - x) > 4 || Math.abs(a[q + 2] - z) > 4 || Math.abs(a[q + 3] - a[o + 3]) > 0.05 || Math.abs(a[q + 1] - y) > 1) continue; const e = Math.abs((a[q] - x) * nz - (a[q + 2] - z) * nx), v = Math.abs((a[q] - x) * nx + (a[q + 2] - z) * nz); if (v < 0.3 && (j < n.ab || j > i)) assert.ok(e > (a[q + 4] + a[o + 4]) / 2 - 0.08, `Feld ${i} überdeckt ${j}`); } }
});
test('Fensterbänder: das Feld gehört zum selben Raum wie die Fenster daneben', async () => {
  const { bandFelder } = await import('../gemeinsam/fensterband.mjs'), b = binLesen(new Uint8Array(readFileSync(new URL('haeuser_inst.bin', W))).buffer), n = bandFelder(instanzenVon(b, 'fenster'), instanzenVon(b, 'tor'), instanzenVon(b, 'tuer'), grund, info), L = []; for (let i = 0; i < n.n; i++) { const o = i * n.st, a = n.a; L.push({ x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], b: a[o + 4], h: a[o + 5] }); }
  const v = fensterHaeuser(L, grund), p = raeumePlanen(L, v, info, grund, n.ab); let gleich = 0, alle = 0;
  for (let i = n.ab; i < n.n; i++) { const a = p.raum[i * 4 + 3]; assert.ok(a > 0); if (Math.floor(a) === RAUMART.buero) continue; alle++; const f = L[i]; if (L.some((q, j) => j < n.ab && v[j] === v[i] && Math.hypot(q.x - f.x, q.z - f.z) < 6 && p.raum[j * 4 + 3] === a)) gleich++; }
  assert.ok(alle > 100 && gleich === alle, `${gleich} von ${alle}`);
});
