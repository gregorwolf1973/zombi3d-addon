// 20.12. Gregor: „Man bleibt beim Laufen in den Schützengräben ständig hängen“ – eine Figur läuft jeden Graben und Verbindungsgraben in Königsdorf
// von Ende zu Ende (Wegpunkte = Knicke der Linie); sie darf nirgends stecken bleiben (Ursache war die Wandprüfung mit vollem Körperradius bei 0,9 m Sohle).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');

test('Gräben in Königsdorf: von Ende zu Ende ohne Hängenbleiben (stehend und geduckt)', () => {
  const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision, ew = w.gelaende.erdwerke, rand = k.r.halb - 8;
  const linien = ew.T.linien.filter(l => (l.art === 'graben' || l.art === 'verbindung') && l.abschnitte.every(s => Math.max(...[s.a, s.b].flat().map(Math.abs)) < rand));
  assert.ok(linien.length >= 30, 'Linien ' + linien.length);
  for (const s of [0, 1]) {
    const haenger = [];
    for (const L of linien) {
      const p = [L.abschnitte[0].a, ...L.abschnitte.map(a => a.b)], z = { x: p[0][0], z: p[0][1], blick: 0, anim: '' };
      let ziel = 1, t = 0, letzt = [z.x, z.z], steh = 0;
      while (ziel < p.length && t < 300) {
        const dx = p[ziel][0] - z.x, dz = p[ziel][1] - z.z, l = Math.hypot(dx, dz); if (l < 0.4) { ziel++; continue; }
        bewegeSpieler(z, { dx: dx / l, dz: dz / l, s, d: 0.05, b: Math.atan2(dx, dz) }, k); t += 0.05;
        if (Math.round(t / 0.05) % 20 === 0) { if (Math.hypot(z.x - letzt[0], z.z - letzt[1]) < 0.3) { if (++steh === 2) { haenger.push(`${L.nr} bei ${z.x.toFixed(1)}/${z.z.toFixed(1)}`); break; } } else steh = 0; letzt = [z.x, z.z]; }
      }
    }
    assert.ok(haenger.length <= 1, (s ? 'geduckt' : 'stehend') + ' hängt: ' + haenger.join('; '));
  }
});
