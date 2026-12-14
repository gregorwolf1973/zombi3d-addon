// Hintergärten (gemeinsam/gartendinge.mjs): fest, nicht in Häusern, nicht auf Straßen, nicht auf Zäunen, in der Grenze, Anteil und Arten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ladeWelt } from '../server/welt.mjs';
import { gartenRechnen, ARTEN, GARTEN } from '../gemeinsam/gartendinge.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';

const O = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt/'), J = n => JSON.parse(fs.readFileSync(O + n, 'utf8'));
const w = ladeWelt(O), ringe = J('haeuser_grund.json'), info = J('haeuser_info.json').haeuser, sj = J('strassen.json');
const rechne = () => gartenRechnen({ ringe, haeuser: info, strassen: sj, zaeune: w.kollision.zaeune, grenze: w.grenze, halb: w.meta, kollision: w.kollision, hoehe: (x, z) => w.gelaende.terrainAn(x, z) });
const alle = rechne(), lagen = alle.filter(l => GARTEN[l.art]);   // 13.12. dazu feste Reihenhaus-Dinge (tests/reihengaerten.test.mjs)

test('fest, alle Arten vorhanden, nur bei Wohnhäusern, etwa 35–40 % der Wohnhäuser', () => {
  assert.deepEqual(rechne(), alle);
  const je = {}; lagen.forEach(l => je[l.art] = (je[l.art] ?? 0) + 1); console.log('Gartendinge', lagen.length, JSON.stringify(je));
  for (const a of ARTEN) assert.ok(je[a] > 20, a);
  assert.ok(lagen.every(l => info[l.haus].kl === 'wohn'));
  const wohn = info.filter(h => h.kl === 'wohn').length, mit = new Set(lagen.map(l => l.haus)).size; console.log('Wohnhäuser mit Gartending', mit, 'von', wohn);
  assert.ok(mit / wohn > 0.28 && mit / wohn < 0.45);
  const proHaus = new Map(); lagen.forEach(l => proHaus.set(l.haus, (proHaus.get(l.haus) ?? 0) + 1)); assert.ok([...proHaus.values()].every(n => n <= 3));
});
test('keine Gartendinge in Häusern, auf Straßen, auf Zäunen oder außerhalb der Grenze', () => {
  const strecken = []; for (const s of sj.strassen) if (s.t !== 'rail') for (let i = 0; i + 3 < s.p.length; i += 2) strecken.push([s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3], (s.b ?? 2) / 2]);
  const dist = (a, x, z) => { const dx = a[2] - a[0], dz = a[3] - a[1], l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz); };
  for (const l of lagen) {
    assert.ok(w.grenze.innen(l.x, l.z), 'Grenze'); assert.ok(!ringe.some(r => imPolygon(r, l.x, l.z)), 'in Haus ' + l.art + ' ' + l.x + ',' + l.z);
    for (const a of strecken) if (Math.abs(a[0] - l.x) < 60 && Math.abs(a[1] - l.z) < 60) assert.ok(dist(a, l.x, l.z) > a[4] + 0.5, 'auf Straße ' + l.art);
    for (const k of w.kollision.zaeune.bei(l.x, l.z) ?? []) { const s = w.kollision.zaeune.seg[k]; assert.ok(dist([s.x0, s.z0, s.x1, s.z1], l.x, l.z) > s.halb + 0.4, 'auf Zaun ' + l.art); }
    assert.ok(GARTEN[l.art]);
  }
});
