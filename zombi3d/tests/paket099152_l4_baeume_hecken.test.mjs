// 0.99.152 Gregor 11.12. (Paket L4): Bäume und Hecken realistischer
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Zaeune, ZA_HECKE, heckeHoehe, HECKE_MIN, HECKE_MAX, HECKE_KLETTER, KLETTER_HOCH } from '../gemeinsam/zaeune.mjs';
import { baumArt, NADEL_ANTEIL } from '../gemeinsam/baeume.mjs';

const WELT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt');
const json = f => JSON.parse(fs.readFileSync(path.join(WELT, f), 'utf8'));

test('Hecken: Höhe 1,0 bis 1,8 m, nach Daten gestaffelt, Zäune unverändert', () => {
  for (const h of [0.8, 1.2, 1.6, 2.0, 2.4]) { const v = heckeHoehe(h, 10, 20, 12, 21); assert.ok(v >= HECKE_MIN && v <= HECKE_MAX, 'Höhe ' + v); }
  assert.ok(heckeHoehe(2.4, 5, 5, 6, 5) > heckeHoehe(0.8, 5, 5, 6, 5), 'höhere Daten bleiben höher');
  const z = new Zaeune({ l: [[ZA_HECKE, 2.4, 0, 0, 2, 0], [0, 1.1, 5, 0, 7, 0]] });
  assert.ok(z.seg[0].h <= HECKE_MAX && z.seg[0].h >= HECKE_MIN);
  assert.equal(z.seg[1].h, 1.1);   // Zaun bleibt
  assert.equal(z.seg[0].kletter, z.seg[0].h <= HECKE_KLETTER);
  const m = new Zaeune({ l: [[2, 1.3, 0, 0, 2, 0], [ZA_HECKE, 0.8, 5, 0, 7, 0]] });
  assert.equal(m.seg[0].kletter, 1.3 <= KLETTER_HOCH, 'Mauer bis 1,4 m wie bisher');
  assert.equal(m.seg[1].h <= HECKE_KLETTER, m.seg[1].kletter);
  assert.ok(HECKE_KLETTER <= 1.0 && KLETTER_HOCH === 1.4);
});

test('Hecken der Weltdaten: keine über 1,8 m, Höhe schwankt von Stück zu Stück', () => {
  const z = new Zaeune(json('zaeune.json')), h = z.seg.filter(s => s.art === ZA_HECKE).map(s => s.h);
  assert.ok(h.length > 5000);
  assert.ok(Math.max(...h) <= HECKE_MAX + 1e-9 && Math.min(...h) >= HECKE_MIN - 1e-9);
  assert.ok(new Set(h).size > 15, 'verschiedene Höhen');
});

test('Wald: gut die Hälfte Nadelbäume (Pine_*)', () => {
  const b = json('baeume.json'), n = b.filter(([x, z]) => baumArt(x, z) >= 5).length / b.length;
  assert.ok(Math.abs(n - NADEL_ANTEIL) < 0.04, 'Nadelanteil ' + n.toFixed(3));
});

test('Garagen: keine Büsche/Pflanzen im Grundriss, keine niedrigen Bäume dicht daneben', () => {
  const grund = json('haeuser_grund.json'), info = json('haeuser_info.json').haeuser, pfl = json('pflanzen.json'), baeume = json('baeume.json');
  const garagen = []; info.forEach((h, i) => { if (h.kl === 'garage') garagen.push(grund[i]); });
  const im = (r, x, z) => { let c = false; for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [a, b] = r[i], [d, e] = r[k]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };
  const kante = (r, x, z) => { let m = 1e9; for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [a, b] = r[k], [c, d] = r[i], dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a - t * dx, z - b - t * dz)); } return m; };
  const nahe = [];
  for (const r of garagen) {
    const xs = r.map(p => p[0]), zs = r.map(p => p[1]), x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, z0 = Math.min(...zs) - 6, z1 = Math.max(...zs) + 6;
    for (const p of pfl.p) if (p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1 && !/Grass/.test(pfl.arten[p[2]]) && (im(r, p[0], p[1]) || (/^Bush_/.test(pfl.arten[p[2]]) && kante(r, p[0], p[1]) < 1.1))) nahe.push('Pflanze ' + p[0] + ',' + p[1]);
    for (const b of baeume) if (b[0] > x0 && b[0] < x1 && b[1] > z0 && b[1] < z1 && (im(r, b[0], b[1]) || (b[2] < 9 && kante(r, b[0], b[1]) < 5))) nahe.push('Baum ' + b[0] + ',' + b[1]);
  }
  assert.deepEqual(nahe, []);
});
