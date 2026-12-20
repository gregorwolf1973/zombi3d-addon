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

// 20.12. Gregor: „Ich bleibe immer an den Schützengräben hängen, ich will hineinfallen oder springen“ – quer zur Linie von außen hineingehen: man steht danach
// unten auf der Sohle (nicht an der Kante); mit gehaltener Leertaste (sp) kommt man auf der anderen Seite sofort wieder hinaus, ohne erst 0,3 s zu drücken
test('Gräben in Königsdorf: von der Seite hineinfallen, mit der Leertaste hinaus', () => {
  const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision, ew = w.gelaende.erdwerke, rand = k.r.halb - 8;
  const nah = (x, z) => ew.T.taschen.some(t => Math.hypot(t.x - x, t.z - z) < 4);
  const stellen = ew.T.abschnitte.filter(s => s.linie.art === 'graben' && s.L > 6 && Math.max(...[s.a, s.b].flat().map(Math.abs)) < rand)
    .map(s => ({ s, m: [s.a[0] + s.u[0] * s.L / 2, s.a[1] + s.u[1] * s.L / 2] })).filter(({ s, m }) => !nah(...m) && !k.ohneErdwerke(m[0], m[1], 0.3)).slice(0, 25);
  assert.ok(stellen.length >= 15, 'Stellen ' + stellen.length);
  let unten = 0, raus = 0;
  for (const { s, m } of stellen) {
    const n = s.n, start = [m[0] + n[0] * 2.5, m[1] + n[1] * 2.5]; if (k.ohneErdwerke(...start, 0.3)) continue;
    // schräg (50° zur Senkrechten) anlaufen: bisher rutschte man an der Kante entlang, das Drücken (STEIG_ZEIT) zählte nie
    const c = Math.cos(0.87), si = Math.sin(0.87), dx = -n[0] * c + s.u[0] * si, dz = -n[1] * c + s.u[1] * si;
    const z = { x: start[0] - s.u[0] * 2.5 * si / c, z: start[1] - s.u[1] * 2.5 * si / c, blick: 0, anim: '' }, geh = (sp, sek) => { for (let t = 0; t < sek; t += 0.05) bewegeSpieler(z, { dx, dz, s: 0, sp, d: 0.05, b: 0 }, k); };
    geh(0, 2.6);   // 3,9 m schräg: über die Kante bis zur Grabenmitte
    const tief = ew.hoehe(z.x, z.z) < ew.hoehe(...start) - 1.2; if (tief) unten++;
    geh(1, 2.4); if (tief && (z.x - m[0]) * n[0] + (z.z - m[1]) * n[1] < -1.2) raus++;
  }
  assert.ok(unten >= stellen.length * 0.85, `unten ${unten}/${stellen.length}`);
  assert.ok(raus >= unten * 0.8, `hinaus ${raus}/${unten}`);
});
