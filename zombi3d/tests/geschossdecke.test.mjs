// Geschossdecke (0.6.3): geschlossene Platte über der Hausgrundfläche; nur die Treppenöffnung bleibt frei. Rasterprobe senkrecht von oben/unten gegen die Dreiecke.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { welt } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';

// 'three' ist im Browser per importmap gelöst; hier per Loader auf die mitgelieferte Datei abbilden
const three = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'lib', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const { plattenGeometrie } = await import('../client/innengeometrie.mjs');
const { RAUM_HOEHE, GESCHOSS_H } = await import('../gemeinsam/innenplan.mjs');

// Liegt (x, z) unter einem Dreieck der Geometrie, dessen Normale ny hat, auf Höhe y?
function deckt(geo, x, z, y, ny) {   // Punkte genau auf einer Dreieckskante können durchs Raster der Innen-Außen-Prüfung fallen: kleine Versätze mitprobieren
  return [[0, 0], [1e-3, 0], [-1e-3, 0], [0, 1e-3], [0, -1e-3]].some(([a, b]) => deckt1(geo, x + a, z + b, y, ny));
}
function deckt1(geo, x, z, y, ny) {
  const p = geo.attributes.position.array, n = geo.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) {
    if (Math.sign(n[i + 1]) !== ny || Math.abs(p[i + 1] - y) > 1e-4) continue;
    const tri = [[p[i], p[i + 2]], [p[i + 3], p[i + 5]], [p[i + 6], p[i + 8]]];
    if (imPolygon(tri, x, z)) return true;
  }
  return false;
}

const mitOg = welt.innen.haeuser.filter(h => h.treppe && h.plan.og);
const lochT = (T, x, z, m = 0.03) => { const dx = x - T.x, dz = z - T.z, l = dx * T.ux + dz * T.uz, q = Math.abs(dx * T.uz - dz * T.ux); return q <= T.B / 2 + m && Math.abs(l) <= T.L / 2 + m; };

test('Geschossdecke deckt die OG-Grundfläche lückenlos bis auf das Treppenloch (viele Häuser)', () => {
  assert.ok(mitOg.length > 20);
  let proben = 0, luecken = 0, imLoch = 0;
  for (const h of mitOg.slice(0, 60)) {
    const { plan, treppe: T } = h, yU = plan.yf + RAUM_HOEHE, yO = plan.yf + GESCHOSS_H - 0.01, geo = plattenGeometrie(plan.ring, yU, yO, T);
    const [x0, z0, x1, z1] = plan.bbox;
    for (let x = x0; x < x1; x += 0.2) for (let z = z0; z < z1; z += 0.2) {
      if (!imPolygon(plan.ring, x, z)) continue;
      const loch = lochT(T, x, z), rand = Math.abs(((x - T.x) * T.uz - (z - T.z) * T.ux)) > T.B / 2 - 0.03 || Math.abs((x - T.x) * T.ux + (z - T.z) * T.uz) > T.L / 2 - 0.03;   // je 3 cm Toleranz am Lochrand innen
      if (loch) { imLoch++; if (rand) continue; if (deckt(geo, x, z, yU, -1)) { luecken++; if (process.env.DBG) console.log("P", plan.id, x.toFixed(2), z.toFixed(2)); } continue; }
      if (lochT(T, x, z, 0.045)) continue;   // 1,5 cm Streifen direkt am Lochrand auslassen (Rundung)
      proben++;
      if (!deckt(geo, x, z, yU, -1) || !deckt(geo, x, z, yO, 1)) { luecken++; if (process.env.DBG) console.log("L", plan.id, x.toFixed(2), z.toFixed(2), deckt(geo, x, z, yU, -1), deckt(geo, x, z, yO, 1)); }
    }
  }
  assert.ok(proben > 5000 && imLoch > 50, `Stichprobe: ${proben} / ${imLoch}`);
  assert.equal(luecken, 0, 'Lücken oder Platte im Treppenloch: ' + luecken);
});

test('Decke ohne Obergeschoss und OG-Decke: Unterseite deckt den Umriss ganz', () => {
  const h = welt.innen.haeuser.find(q => !q.plan.og) ?? mitOg[0], plan = h.plan, y = plan.yf + RAUM_HOEHE, geo = plattenGeometrie(plan.ring, y);
  let n = 0;
  for (let x = plan.bbox[0]; x < plan.bbox[2]; x += 0.2) for (let z = plan.bbox[1]; z < plan.bbox[3]; z += 0.2) if (imPolygon(plan.ring, x, z)) { n++; assert.ok(deckt(geo, x, z, y, -1), `Lücke ${x},${z}`); }
  assert.ok(n > 100);
});
