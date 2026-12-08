// Haustür: gezeichnetes Türblatt, Tür-Kollision (tuerStueck) und Wandöffnung liegen bei allen Häusern übereinander (Abstand < 0,2 m).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tuerLage } from '../client/tuerlage.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';
const welt = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt');
const plaene = ladeInnenDaten(welt).haeuser, info = JSON.parse(fs.readFileSync(path.join(welt, 'haeuser_info.json'))).haeuser;
// eingebackene Türen = Türpunkte der Hausinfos (x, z) mit Blickrichtung
const baked = info.filter(h => h.tuer).map(h => ({ x: h.tuer[0], z: h.tuer[2], yaw: 0 }));

test('Haustür: Türblatt, Kollisionsplatte und Wandöffnung liegen aufeinander (alle Häuser)', () => {
  let n = 0;
  for (const p of plaene) {
    const d = p.tueren.find(t => t.haus); if (!d) continue; n++;
    const l = tuerLage(d, baked, p.yf);
    assert.ok(Math.hypot(l.x - d.x, l.z - d.z) < 0.2, `${p.id}: Türblatt ${Math.hypot(l.x - d.x, l.z - d.z).toFixed(2)} m neben der Plan-Tür`);
    // Kollisionsplatte (tuerStueck) sitzt auf d; Wandöffnung: Wand mit typ 'tuer', deren Öffnungsmitte nahe d liegt
    let best = Infinity;
    for (const w of p.waende) for (const o of w.oe ?? []) if (o[4] === 'tuer') {
      const dl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / dl, uz = (w.b[1] - w.a[1]) / dl, um = (o[0] + o[1]) / 2;
      best = Math.min(best, Math.hypot(w.a[0] + ux * um - d.x, w.a[1] + uz * um - d.z));
    }
    assert.ok(best < 0.2, `${p.id}: Wandöffnung ${best.toFixed(2)} m neben der Plan-Tür`);
  }
  assert.ok(n > 100);
});
