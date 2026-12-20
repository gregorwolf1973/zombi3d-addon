// 20.12. Gregor („ein Toter schwebt dort auch“): Gefallene der Kulisse (verteidigung.json tote) liegen überall auf, auch an Gräben und Trichtern (client/gefallene.mjs liegeplatz).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import fs from 'node:fs';
import { ladeWelt } from '../server/welt.mjs';
const { liegeplatz } = await import('../client/gefallene.mjs');
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), g = w.gelaende;

test('kein Toter ragt über Graben- oder Trichterkante', () => {
  const tote = w.vtg?.tote ?? JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'verteidigung.json'))).tote;
  const h = (x, z) => g.hoeheAn(x, z); let vorher = 0, nachher = 0, weg = 0;
  const uneben = (x, z) => { const h0 = h(x, z); let m = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = Math.max(m, Math.abs(h(x + Math.cos(a) * 0.95, z + Math.sin(a) * 0.95) - h0)); } return m; };
  for (const [x, z] of tote) { if (uneben(x, z) > 0.5) vorher++; const [px, pz] = liegeplatz(h, x, z); if (uneben(px, pz) > 0.5) nachher++; weg = Math.max(weg, Math.hypot(px - x, pz - z)); }
  console.log(`Tote ${tote.length}, schief vorher ${vorher}, nachher ${nachher}, weiteste Verschiebung ${weg.toFixed(1)} m`);
  assert.ok(nachher <= Math.max(1, vorher * 0.1), `nachher ${nachher} von ${vorher}`);
  assert.ok(weg <= 3.01);
});
