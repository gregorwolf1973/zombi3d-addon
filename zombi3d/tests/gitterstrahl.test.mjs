// 23.12.2026 Strahlen nur durch die gekreuzten Gitterzellen (gemeinsam/gitterstrahl.mjs) und die Grenze nach Streifen: dasselbe Ergebnis wie die alte Fassung (hier nachgebaut) in beiden Welten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { Zellgang } from '../gemeinsam/gitterstrahl.mjs';

const zufall = saat => () => { saat = saat + 0x6D2B79F5 | 0; let t = Math.imul(saat ^ saat >>> 15, 1 | saat); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const schnitt = (px, pz, qx, qz, ax, az, bx, bz) => { const rx = qx - px, rz = qz - pz, sx = bx - ax, sz = bz - az, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-12) return null; const t = ((ax - px) * sz - (az - pz) * sx) / d, u = ((ax - px) * rz - (az - pz) * rx) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null; };

test('Zellgang nennt jede gekreuzte Zelle', () => {
  const r = zufall(3);
  for (let n = 0; n < 3000; n++) {
    const a = [(r() - 0.5) * 600, (r() - 0.5) * 600], b = n % 7 ? [(r() - 0.5) * 600, (r() - 0.5) * 600] : [a[0], a[1] + r() * 200], g = new Zellgang(...a, ...b, 32), da = new Set(); do da.add(g.cx + ',' + g.cz); while (g.weiter(1));
    for (let i = 0; i <= 400; i++) { const x = (a[0] + (b[0] - a[0]) * i / 400) / 32, z = (a[1] + (b[1] - a[1]) * i / 400) / 32; if (Math.abs(x - Math.round(x)) > 1e-6 && Math.abs(z - Math.round(z)) > 1e-6) assert.ok(da.has(Math.floor(x) + ',' + Math.floor(z)), `${a} → ${b}`); }
  }
});

test('Strahl gegen Häuser und Grenze wie vorher', async () => {
  const w = welt, k = w.kollision, innen = k.innen, r = zufall(11), { xw, xe, zn, zs } = k.r; let treffer = 0, frei = 0;
  const alle = (x0, z0, x1, z1) => {   // alle Häuser ohne Gitter: die Wahrheit
    let best = 1; for (const p of k.polys) { if (p.tot || Math.max(x0, x1) < p.x0 || Math.min(x0, x1) > p.x1 || Math.max(z0, z1) < p.z0 || Math.min(z0, z1) > p.z1) continue; if (imPolygon(p.ring, x0, z0)) return 0; for (let a = 0, b = p.ring.length - 1; a < p.ring.length; b = a++) { const t = schnitt(x0, z0, x1, z1, ...p.ring[b], ...p.ring[a]); if (t !== null && t < best) best = t; } }
    return best;
  };
  const strahl = Object.getPrototypeOf(k).strahl; k.innen = null;
  try { for (let n = 0; n < 20000; n++) { const x0 = xw + r() * (xe - xw), z0 = zn + r() * (zs - zn), l = 5 + r() * 220, q = r() * 6.283, x1 = x0 + Math.sin(q) * l, z1 = z0 + Math.cos(q) * l, t = strahl.call(k, x0, z0, x1, z1); if (t < 1) treffer++; else frei++; assert.equal(t, alle(x0, z0, x1, z1), `${x0} ${z0} → ${x1} ${z1}`); } } finally { k.innen = innen; }
  assert.ok(treffer > 3000 && frei > 3000, `${treffer} Treffer, ${frei} frei`);
  for (let n = 0; n < 60000; n++) { const x = xw + r() * (xe - xw), z = zn + r() * (zs - zn); let d = false; for (let i = 0, R = w.grenze.ring, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } assert.equal(w.grenze.innen(x, z), d, `${x} ${z}`); }
});
