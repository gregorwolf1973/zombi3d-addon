// 21.12. Panzer in den Panzerlöchern von Königsdorf (gemeinsam/lochpanzer.mjs): 3 Leopard + 1 Marder, fahrbar, Front zum Feind, über die hintere Rampe heraus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { fahrSchritt, fahrzeugFrei, lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { FAHRKLASSE, FAHRZEUGE, mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const V = JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'verteidigung.json'), 'utf8'));
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), kol = w.kollision, gel = w.gelaende, ew = gel.erdwerke, WERTE = ausOptionen({}).fahr;
const tanks = w.autos.map((a, k) => ({ ...a, k })).filter(a => a.loch);

test('4 Panzer in den 4 Löchern: 3 Leopard, 1 Marder, fahrbare Klasse', () => {
  assert.equal(V.panzerstellungen.length, 4); assert.equal(tanks.length, 4);
  assert.deepEqual(tanks.map(t => t.art).sort(), ['leopard', 'leopard', 'leopard', 'marder']);
  tanks.forEach((t, i) => { assert.equal(t.art, V.panzerstellungen[i].art); assert.equal(FAHRKLASSE[t.art], 'panzer'); });
});

test('Lage: Wanne mittig im Loch, Front zum Feind (Blick), Heck zur Rampe, kein Wall unter der Wanne', () => {
  for (const [i, t] of tanks.entries()) {
    const p = V.panzerstellungen[i], m = mitMassen([t])[0], ux = Math.sin(t.w), uz = Math.cos(t.w);
    assert.ok(Math.abs(t.w - p.blick) < 1e-9, 'Front in Blickrichtung');
    const cx = t.x + ux * m.kv, cz = t.z + uz * m.kv;   // Kollisionsmitte der Wanne
    assert.ok(Math.hypot(cx - p.x, cz - p.z) < 0.01, 'Wanne mittig im Loch');
    assert.ok(fahrzeugFrei(kol, t.art, t.k, t.x, t.z, t.w, false, 0, true), t.art + ' steht frei');
    const f = lageAufGelaende(gel, t.art, t.x, t.z, t.w), ob = gel.terrainAn(p.x, p.z);
    assert.ok(f.y < ob - 1.0 && f.y > ob - 1.4, `steht im Loch: y ${f.y.toFixed(2)} gegen Gelände ${ob.toFixed(2)}`);
    for (const [l, q] of [[m.kl / 2, m.b / 2], [m.kl / 2, -m.b / 2], [-m.kl / 2, m.b / 2], [-m.kl / 2, -m.b / 2], [0, m.b / 2], [0, -m.b / 2]]) {   // Wannenecken: im Grund, nicht im Wall
      const x = cx + l * ux + q * uz, z = cz + l * uz - q * ux, h = ew.hoehe(x, z, gel.terrainAn(x, z));
      assert.ok(h < gel.terrainAn(x, z) - 1.0, `Ecke (${l.toFixed(1)}, ${q.toFixed(1)}) im Grund: ${(gel.terrainAn(x, z) - h).toFixed(2)} m tief`);
    }
    // Rampe liegt hinter dem Heck: das Loch wird dort flacher
    const hx = cx - ux * 11, hz = cz - uz * 11;
    assert.ok(gel.terrainAn(hx, hz) - ew.hoehe(hx, hz, gel.terrainAn(hx, hz)) < 0.9, 'Rampe hinten steigt an');
  }
});

test('jeder Panzer fährt rückwärts über die Rampe aus dem Loch heraus (Fahrphysik wie im Spiel)', () => {
  for (const t of tanks) {
    const f = { art: t.art, k: t.k, x: t.x, z: t.z, w: t.w, v: 0, lenk: 0 }, ux = Math.sin(t.w), uz = Math.cos(t.w);
    let weg = 0, zeit = 0;
    for (; zeit < 60 && weg < 17; zeit += 0.05) { fahrSchritt(f, { g: -1, l: 0, b: 0, st: 7, la: 0, d: 0.05 }, kol, WERTE, gel); weg = -((f.x - t.x) * ux + (f.z - t.z) * uz); }
    assert.ok(weg >= 17, `${t.art} fährt heraus: ${weg.toFixed(1)} m in ${zeit.toFixed(0)} s`);
    const m = FAHRZEUGE[t.art], hl = (m.kl ?? m.l) / 2, kv = m.kv ?? 0, bx = f.x + ux * (kv - hl), bz = f.z + uz * (kv - hl);   // Heck
    assert.ok(gel.terrainAn(bx, bz) - ew.hoehe(bx, bz, gel.terrainAn(bx, bz)) < 0.05, 'das Heck steht oben');
    assert.ok(Math.abs(f.w - t.w) < 0.4, 'Richtung ungefähr gehalten: ' + (f.w - t.w).toFixed(2));
  }
});
