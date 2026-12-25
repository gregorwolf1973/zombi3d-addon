// 24.12.2026 LVL3 Kertsch: Container am Kai (gemeinsam/hafen.mjs CONTAINER, tools/container_plaetze.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { CONTAINER as M, amContainer, containerBoden } from '../gemeinsam/hafen.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt_kertsch'), welt = ladeWelt(ordner), k = welt.kollision, g = welt.gelaende;
const L = JSON.parse(fs.readFileSync(path.join(ordner, 'hafen.json'), 'utf8')).container, strassen = JSON.parse(fs.readFileSync(path.join(ordner, 'strassen.json'), 'utf8')).strassen;
const punkt = (c, u, v) => [c[0] + u * Math.sin(c[2]) + v * Math.cos(c[2]), c[1] + u * Math.cos(c[2]) - v * Math.sin(c[2])];

test('Plätze: eben, neben Straßen und Gleisen, über dem Wasser', () => {
  assert.ok(L.length > 60 && L.length < 160, String(L.length)); assert.ok(L.filter(c => c[5]).length >= 5);
  for (const c of L) {
    const X = M.l[c[3]] / 2, ys = [[-X, -1.2], [X, -1.2], [X, 1.2], [-X, 1.2], [0, 0]].map(([u, v]) => g.terrainAn(...punkt(c, u, v))); assert.ok(Math.max(...ys) - Math.min(...ys) < 0.3, `schief bei ${c}`); assert.ok(Math.min(...ys) > g.meer + 1);
    for (const s of strassen) for (let i = 0; i + 3 < s.p.length; i += 2) { const dx = s.p[i + 2] - s.p[i], dz = s.p[i + 3] - s.p[i + 1], l2 = dx * dx + dz * dz || 1; for (const u of [-X, 0, X]) { const [x, z] = punkt(c, u, 0), t = Math.max(0, Math.min(1, ((x - s.p[i]) * dx + (z - s.p[i + 1]) * dz) / l2)); assert.ok(Math.hypot(x - s.p[i] - dx * t, z - s.p[i + 1] - dz * t) > (s.t === 'rail' ? 1.6 : s.b / 2) + 0.8, `auf ${s.t}: ${c}`); } }
  }
});
test('Stapel sperren Weg, Blick und Schuss bis zur Oberkante, darüber ist frei', () => {
  let geprueft = 0;
  for (const c of L.filter(q => !q[5])) {
    assert.equal(k.blockiert(c[0], c[1], 0.3), true); const a = punkt(c, 0, 2.2), b = punkt(c, 0, -2.2); if (k.blockiert(...a, 0.3) || k.blockiert(...b, 0.3)) continue; geprueft++;
    assert.equal(k.sichtfrei(...a, ...b), false); assert.equal(amContainer(k, ...punkt(c, 0, M.b / 2)), true); assert.equal(amContainer(k, ...a), false);
    const y0 = containerBoden(c, (x, z) => g.terrainAn(x, z)), oben = y0 + M.h * c[4], d = [(b[0] - a[0]) / 4.4, 0, (b[1] - a[1]) / 4.4], schuss = y => schiesse({ o: [a[0], y, a[1]], d, auge: [a[0], y, a[1]], reichweite: 4.4, ziele: [], kollision: k, gelaende: g, ebene: 0 }).art;
    assert.equal(schuss(y0 + 1.4), 'wand'); assert.equal(schuss(oben - 0.1), 'wand'); assert.equal(schuss(oben + 0.15), 'nichts');
  }
  assert.ok(geprueft > 10, String(geprueft));
});
test('offene Container: durch die Tür hinein, Wände halten Schüsse auf', () => {
  for (const c of L.filter(q => q[5])) {
    const X = M.l[c[3]] / 2; for (let u = X + 1.8; u > -X + 0.6; u -= 0.2) assert.equal(k.blockiert(...punkt(c, u, 0), 0.35), false, `verstellt bei ${u.toFixed(1)}: ${c}`);
    const [x, z] = punkt(c, 0, 0), y = g.terrainAn(x, z) + 1.3; assert.equal(k.blockiert(...punkt(c, -X, 0), 0.3), true);
    for (const v of [-1, 1]) { const q = punkt(c, 0, v), d = [q[0] - x, 0, q[1] - z]; assert.equal(schiesse({ o: [x, y, z], d, auge: [x, y, z], reichweite: 3, ziele: [], kollision: k, gelaende: g, ebene: 0 }).art, 'wand'); assert.equal(k.sichtfrei(x, z, ...punkt(c, 0, v * 2.5)), false); }
    assert.equal(k.sichtfrei(x, z, ...punkt(c, X + 1.5, 0)), true);
  }
});
test('Hafen bleibt überall zu Fuß erreichbar', () => {
  // Flutfüllung im 1-m-Raster über den Westkai: alle freien Plätze rings um die Container hängen zusammen
  const x0 = 200, z0 = -210, B = 140, T = 570, frei = new Uint8Array(B * T), weg = new Uint8Array(B * T); for (let j = 0; j < T; j++) for (let i = 0; i < B; i++) frei[j * B + i] = k.blockiert(x0 + i, z0 + j, 0.35) ? 0 : 1;
  const start = [Math.round(301 - x0), Math.round(-15 - z0)], st = [start[1] * B + start[0]]; assert.ok(frei[st[0]]); weg[st[0]] = 1; while (st.length) { const q = st.pop(), i = q % B, j = (q / B) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = i + a, n = j + b, p = n * B + m; if (m >= 0 && n >= 0 && m < B && n < T && frei[p] && !weg[p]) { weg[p] = 1; st.push(p); } } }
  for (const c of L) { const X = M.l[c[3]] / 2 + 1.2, q = [[X, 0], [-X, 0], [0, 2.6], [0, -2.6]].map(([u, v]) => punkt(c, u, v)).filter(p => !k.blockiert(...p, 0.5)); for (const [x, z] of q) { const i = Math.round(x - x0), j = Math.round(z - z0); if (i < 1 || j < 1 || i >= B - 1 || j >= T - 1) continue; assert.ok([0, 1, -1].some(a => [0, 1, -1].some(b => weg[(j + b) * B + i + a])), `eingeschlossen bei ${x.toFixed(0)}, ${z.toFixed(0)}`); } }
});
