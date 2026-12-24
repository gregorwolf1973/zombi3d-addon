// 21.12. Gregor: „der eine Kampfstand ist halb ins Safehouse gebaut“, danach „jetzt ist der Kampfstand mitten auf der Straße … die Autos fahren darüber“ –
// Königsdorf: Kampfstände und Gräben halten Abstand zu Häusern und Fahrstraßen (Fußwege dürfen sie kreuzen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const W = new URL('../client/welt_koenigsdorf/', import.meta.url), json = f => JSON.parse(fs.readFileSync(new URL(f, W)));
const abstand = (x, z, ax, az, bx, bz) => { const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)); };

test('Kampfstände und Gräben liegen weder auf Fahrstraßen noch an oder in Häusern', () => {
  const V = json('verteidigung.json').erdwerke, punkte = [], fehler = [];
  V.staende.forEach((s, i) => punkte.push([s.x, s.z, `Stand ${i} (${s.art})`]));
  V.linien.forEach((l, i) => { if (l.art !== 'graben') return; for (let k = 0; k + 1 < l.p.length; k++) for (let t = 0; t < 1; t += 0.2) punkte.push([l.p[k][0] + (l.p[k + 1][0] - l.p[k][0]) * t, l.p[k][1] + (l.p[k + 1][1] - l.p[k][1]) * t, `Graben ${i}`]); });
  assert.ok(punkte.length > 200);
  const kanten = []; for (const s of json('strassen.json').strassen) if (!['footway', 'path', 'steps', 'cycleway', 'track'].includes(s.t)) for (let i = 0; i + 3 < s.p.length; i += 2) kanten.push([...s.p.slice(i, i + 4), s.b / 2 + 1.5, 'Straße']);
  for (const h of json('haeuser_grund.json')) { const r = h.ring ?? h, ring = Array.isArray(r[0]?.[0]) ? r[0] : r; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; kanten.push([a[0], a[1], b[0], b[1], 2, 'Haus']); }); }
  for (const [x, z, n] of punkte) for (const [ax, az, bx, bz, r, was] of kanten) { if (Math.min(Math.abs(ax - x), Math.abs(bx - x)) > 120) continue; const d = abstand(x, z, ax, az, bx, bz); if (d < r) { fehler.push(`${n} bei ${x.toFixed(0)},${z.toFixed(0)}: ${was} ${d.toFixed(1)} m`); break; } }
  assert.deepEqual(fehler, []);
});
