// Reihenhaus-Gärten (gemeinsam/reihengaerten.mjs): fest, Grenzen im Zaunsystem, nichts in Häusern/auf Straßen/in Garagentor-Streifen, Server = Client-Rechnung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ladeWelt } from '../server/welt.mjs';
import { reihenGaerten, REIHEN_ARTEN, trennwaende } from '../gemeinsam/reihengaerten.mjs';
import { gartenRechnen, gartenBruchListe } from '../gemeinsam/gartendinge.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { zaunArten } from '../gemeinsam/zaunarten.mjs';
import { ZA_ZAUN, ZA_HECKE } from '../gemeinsam/zaeune.mjs';

const O = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt/'), J = n => JSON.parse(fs.readFileSync(O + n, 'utf8'));
const w = ladeWelt(O), ringe = J('haeuser_grund.json'), info = J('haeuser_info.json').haeuser, sj = J('strassen.json');
const r = w.kollision.zaeune.reihen;

test('Zaeune tragen die Reihenhaus-Daten, Rechnung ist fest', () => {
  assert.ok(r && r.dinge.length > 50 && r.wege.length > 50);
  const nochmal = reihenGaerten({ ringe, haeuser: info, strassen: sj, zaeuneListe: J('zaeune.json').l, halb: w.meta });
  assert.deepEqual(nochmal.dinge.length > 0, true); assert.equal(nochmal.zaeune.length > 100, true);
  assert.deepEqual(reihenGaerten({ ringe, haeuser: info, strassen: sj, zaeuneListe: J('zaeune.json').l, halb: w.meta }).zaeune, nochmal.zaeune);
});
test('Grenzen: Stücke ≤ 2,5 m, Unterarten und Hecken, im Zaunsystem (blockieren/klettern)', () => {
  const g = reihenGaerten({ ringe, haeuser: info, strassen: sj, zaeuneListe: J('zaeune.json').l, halb: w.meta });
  const sub = [0, 0, 0, 0], hecke = g.zaeune.filter(z => z[0] === ZA_HECKE).length;
  for (const [art, h, x0, z0, x1, z1, , u] of g.zaeune) { assert.ok(Math.hypot(x1 - x0, z1 - z0) <= 2.52); assert.ok(h > 0.8 && h < 2); if (art === ZA_ZAUN) { assert.ok([0, 1, 2].includes(u)); sub[u]++; } }
  assert.ok(hecke > 50 && sub.every((n, i) => i === 3 || n > 50), hecke + ' ' + sub);
  const z = w.kollision.zaeune, n0 = z.reihen.ab, mein = z.seg.slice(n0);
  assert.ok(mein.length > 500 && mein.every(q => q.art === ZA_HECKE || q.sub != null));
  const s = mein.find(q => q.art === ZA_ZAUN); assert.ok(s.kletter);   // Zaun: überkletterbar, hält aber Kriecher auf
  assert.ok(z.blockiert((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 0.3, { kriecher: true }));
  const arten = zaunArten(z.seg, ringe); mein.forEach((q, k) => { if (q.art === ZA_ZAUN) assert.equal(arten[n0 + k], q.sub); });
});
test('Dinge: nicht in Häusern, nicht auf Straßen, im Spiel-Rahmen, Bruchliste kennt sie', () => {
  const strecken = []; for (const s of sj.strassen) if (s.t !== 'rail') for (let i = 0; i + 3 < s.p.length; i += 2) strecken.push([s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3], (s.b ?? 2) / 2]);
  const dist = (a, x, z) => { const dx = a[2] - a[0], dz = a[3] - a[1], l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz); };
  const c = {};
  for (const d of r.dinge) {
    assert.ok(REIHEN_ARTEN[d.art]); c[d.art] = (c[d.art] ?? 0) + 1; assert.ok(w.grenze ? w.grenze.innen(d.x, d.z) : true);
    assert.ok(!ringe.some(q => imPolygon(q, d.x, d.z)), 'in Haus ' + d.art);
    for (const a of strecken) if (Math.abs(a[0] - d.x) < 60 && Math.abs(a[1] - d.z) < 60) assert.ok(dist(a, d.x, d.z) > a[4] || d.art === 'gartentor', 'auf Straße ' + d.art);
  }
  console.log('Reihenhaus-Dinge', JSON.stringify(c), 'Zaunstücke', r && w.kollision.zaeune.seg.length, 'Wege', r.wege.length);
  for (const a of Object.keys(REIHEN_ARTEN)) assert.ok(c[a] > 10, a);
  const lagen = gartenRechnen({ ringe, haeuser: info, strassen: sj, zaeune: w.kollision.zaeune, grenze: w.grenze, halb: w.meta, kollision: w.kollision, hoehe: (x, z) => w.gelaende.terrainAn(x, z) });
  assert.ok(lagen.filter(l => REIHEN_ARTEN[l.art]).length > 100); assert.equal(gartenBruchListe(lagen).length, lagen.length);
});
test('Trennwände nur zwischen getrennten Wohnhäusern', () => {
  const t = trennwaende(ringe, i => info[i]?.kl === 'wohn'); assert.ok(t.length > 300);
  for (const q of t) { assert.equal(info[q.a].kl, 'wohn'); assert.equal(info[q.b].kl, 'wohn'); assert.ok(q.hi - q.lo >= 2); }
});
