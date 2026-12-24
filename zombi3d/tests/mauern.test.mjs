// 17.12.2026 Gartenmauern (client/mauern.mjs), Türblätter (client/innengeometrie.mjs) und Höhe der Hauseingänge am Hang (gemeinsam/fassaden.mjs haustuerVon)
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { mauernOrdnen, mauerBauen, UEBERSTAND } = await import('../client/mauern.mjs'), { tuerBlattGeometrie } = await import('../client/innengeometrie.mjs'), { haustuerVon } = await import('../gemeinsam/fassaden.mjs'), { Zaeune, ZA_MAUER, HALB } = await import('../gemeinsam/zaeune.mjs');
const seg = JSON.parse(readFileSync(new URL('../client/welt/zaeune.json', import.meta.url))).l.map(([art, h, x0, z0, x1, z1]) => ({ art, h, x0, z0, x1, z1 })), ordnung = mauernOrdnen(seg);
const sammler = () => ({ e: [], viereck(e, uv, ton) { assert.ok(e.flat().every(Number.isFinite) && uv.flat().every(v => v >= 0 && v <= 1) && ton.flat().every(v => v >= 0 && v < 2)); this.e.push(e); } });
test('Mauern: jede Kette hat eine Art, alle drei Arten kommen vor, Dreiecke im Rahmen', () => {
  assert.equal(ordnung.size, seg.filter(s => s.art === ZA_MAUER).length); const arten = new Set(); let drei = 0;
  for (const [k, m] of ordnung) {
    arten.add(m.art); for (const e of m.enden) for (const [, j] of e.nb) assert.equal(ordnung.get(j).art, m.art, 'Art wechselt in der Mauer');
    const s = seg[k], B = sammler(); mauerBauen(B, s, k, m, 0, 0.3); drei += B.e.length * 2; assert.ok(B.e.length < 1600, `${B.e.length} Flächen`);
    const L = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), ux = (s.x1 - s.x0) / L, uz = (s.z1 - s.z0) / L;
    for (const p of B.e.flat()) { const x = p[0] - s.x0, z = p[2] - s.z0, u = x * ux + z * uz, q = Math.abs(-x * uz + z * ux); assert.ok(u > -0.6 && u < L + 0.6 && q < 0.45, `ragt heraus: ${u} ${q}`); assert.ok(p[1] < s.h + 0.45); }
  }
  assert.equal(arten.size, 3); const m = seg.filter(s => s.art === ZA_MAUER).reduce((a, s) => a + Math.hypot(s.x1 - s.x0, s.z1 - s.z0), 0); assert.ok(drei / m < 420, `${drei} Dreiecke auf ${m.toFixed(0)} m`);   // 24.12. je Meter statt für die ganze Karte: gezeichnet wird nur die Umgebung if (process.env.ZAHL) console.log(drei);
});
test('Mauern: an Knicken schließen die Stücke ohne Spalt', () => {
  let n = 0; for (const [k, m] of ordnung) m.enden.forEach((e, i) => {
    if (e.nb.length !== 1) return; const [s2, j] = e.nb[0], m2 = ordnung.get(j), x = i ? seg[k].x1 : seg[k].x0, z = i ? seg[k].z1 : seg[k].z0, i2 = Math.hypot(s2.x0 - x, s2.z0 - z) < 0.3 ? 0 : 1, q = m2.enden[i2].q;
    if (Math.abs(Math.abs(q[0] * e.q[0] + q[1] * e.q[1]) / Math.hypot(...q) / Math.hypot(...e.q) - 1) < 1e-6) n++;
  }); assert.ok(n > 100, `${n} Gehrungen`);
});
test('Türblatt: drei Arten, jede Fläche zeigt nach außen und bleibt im Maß', () => {
  for (const art of [0, 1, 2]) { const g = tuerBlattGeometrie(1.04, 2.05, 0.05, art), p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) { const u = [0, 1, 2].map(k => p[i + 3 + k] - p[i + k]), v = [0, 1, 2].map(k => p[i + 6 + k] - p[i + k]), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; assert.ok(c[0] * n[i] + c[1] * n[i + 1] + c[2] * n[i + 2] > 0, `Art ${art}, Dreieck ${i / 9}`); }
    for (let i = 0; i < p.length; i += 3) assert.ok(p[i] > -1e-6 && p[i] < 1.0401 && p[i + 1] > -1e-6 && p[i + 1] < 2.0501 && Math.abs(p[i + 2]) < 0.08);
  }
});
test('Hauseingang: Höhe kommt von der Tür, nicht vom Gelände', () => { const z = { h: { tuer: [10, 1, 20, 0, 1] } }; assert.deepEqual(haustuerVon(z, [{ x: 10.2, y: 2.3, z: 20 }, { x: 30, y: 9, z: 20 }]), [10, 2.3, 20, 0, 1]); assert.equal(haustuerVon(z, [])[1], 1); });
test('Innenwände: nie Tapete an der Außenseite, nichts in Vorsprüngen ohne Raum', async () => {
  const { wandGeometrie } = await import('../client/innengeometrie.mjs'), { imPolygon } = await import('../gemeinsam/kollision.mjs'), T = [0.11, 0.22, 0.33];
  const d = new URL('../client/welt/innen/', import.meta.url), alle = readdirSync(d).filter(f => /^k\d+\.json$/.test(f)).flatMap(f => JSON.parse(readFileSync(new URL(f, d))).haeuser).filter(h => !h.halle), farbe = { raum: () => 0, weiss: () => false, von: () => [1, 0, 0] };
  for (const p of alle) for (const g0 of [p, p.og]) {
    if (!g0) continue;
    const g = wandGeometrie(g0, farbe, null, p.ring, () => T), pos = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array; let aussen = 0;
    for (let i = 0; i < pos.length; i += 9) {
      if (n[i + 1]) continue; const x = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, z = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3; if (imPolygon(p.ring, x + n[i] * 0.06, z + n[i + 2] * 0.06) || imPolygon(p.ring, x + n[i] * 0.2, z + n[i + 2] * 0.2)) continue;
      const lang = Math.max(Math.hypot(pos[i + 3] - pos[i], pos[i + 5] - pos[i + 2]), Math.hypot(pos[i + 6] - pos[i + 3], pos[i + 8] - pos[i + 5])); if (lang < 0.25) continue;   // Laibungen
      aussen++; assert.ok(Math.abs(c[i] - T[0]) < 1e-6, `Haus ${p.nr}: Tapete außen bei ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
    assert.ok(aussen > 4, `Haus ${p.nr}`);
  }
});
test('Reihenhäuser: Putztöne im Wand-Shader und für die Innenwände außen sind dieselben', async () => {
  const { PUTZ } = await import('../client/reihenwand.mjs'), zeile = readFileSync(new URL('../client/haeuser.mjs', import.meta.url), 'utf8').match(/vec3 pal = [^;]+;/)[0];
  assert.deepEqual([...zeile.matchAll(/vec3\(([\d., ]+)\)/g)].map(m => m[1].split(',').map(Number)), PUTZ);
});
