// 20.12. Gregor: Baumstümpfe 0,2–2 m hoch, vom Panzer überfahren höchstens 0,5 m (gemeinsam/baeume.mjs stumpfHoehe, gemeinsam/kollision.mjs, server/zerstoerung.mjs walzen).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { stumpfHoehe, STUMPF_H } from '../gemeinsam/baeume.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision;

test('Höhe je Baum fest, 0,2–2 m, gut gestreut; gestaucht höchstens 0,5 m', () => {
  const h = Array.from({ length: 2000 }, (_, i) => stumpfHoehe(i));
  assert.ok(Math.min(...h) >= 0.2 && Math.max(...h) <= 2.0);
  assert.ok(h.filter(v => v < 0.6).length > 300 && h.filter(v => v > 1.6).length > 300, 'gestreut');
  assert.equal(stumpfHoehe(17), stumpfHoehe(17));
  assert.ok(h.every((v, i) => stumpfHoehe(i, true) <= STUMPF_H.platt + 1e-9));
});
test('hoher Stumpf sperrt, niedriger lässt drübersteigen, Panzer staucht', () => {
  const frei = i => k.baumR[i] > 0.12 && !k.baumHasel[i] && !k.baumWeg[i];
  const hoch = k.baeume.findIndex((b, i) => frei(i) && stumpfHoehe(i) > 1.5), tief = k.baeume.findIndex((b, i) => frei(i) && stumpfHoehe(i) < 0.6);
  for (const i of [hoch, tief]) { k.baumWeg[i] = 1; k.baumStumpf[i] = 1; }
  const auf = i => k.baumTrifft(k.baeume[i][0], k.baeume[i][1], 0.3, true);
  assert.equal(auf(hoch), true, 'hoher Stumpf sperrt auch beim Übersteigen');
  assert.equal(auf(tief), false, 'niedriger Stumpf: drübersteigen');
  assert.ok(k.niedrigAn(k.baeume[tief][0], k.baeume[tief][1]), 'langsam (Kletterzone)');
  assert.deepEqual(k.stuempfeBei(k.baeume[hoch][0], k.baeume[hoch][1], 1), [hoch]);
  assert.equal(k.stumpfStauchen(hoch), true); assert.equal(k.stumpfStauchen(hoch), false);
  assert.equal(auf(hoch), false, 'gestaucht: übersteigbar');
  k.baeumeStellen(); assert.equal(k.stumpfPlatt[hoch], 0);
});

// 20.12. Gregor: „Alle Panzer sollen über Baumstümpfe und umgefallene Baumstücke aller Art hinweg fahren können“ – unabhängig von der Einstellung baumWalzen
test('Panzer fahren immer über Baumstümpfe, Schlammstümpfe und liegende Stämme; Räder nicht', async () => {
  const { Hindernisse } = await import('../gemeinsam/hindernisse.mjs'), { stumpfHindernisse } = await import('../gemeinsam/schlamm.mjs');
  const hoch = k.baeume.findIndex((b, i) => k.baumR[i] > 0.12 && !k.baumHasel[i] && !k.baumWeg[i] && stumpfHoehe(i) > 1.5);
  k.baumWeg[hoch] = 1; k.baumStumpf[hoch] = 1;
  const [x, z] = k.baeume[hoch], r = 0.3, PZ = { panzer: true, baeumeFrei: false, fahrzeug: true }, RAD = { panzer: false, baeumeFrei: false, fahrzeug: true };
  assert.equal(k.baumTrifft(x, z, r, false, true, true), false, 'Panzer: Baumstumpf zählt nicht');
  assert.equal(k.baumTrifft(x, z, r, false, true, false), true, 'Räder: Baumstumpf sperrt');
  assert.equal(k.blockiert(x, z, r, 0, PZ), false, 'Panzer ohne baumWalzen: frei über dem Stumpf');
  assert.equal(k.blockiert(x, z, r, 0, RAD), true, 'Räder: gesperrt');
  const stehend = k.baeume.findIndex((b, i) => i !== hoch && k.baumR[i] > 0.12 && !k.baumHasel[i] && !k.baumWeg[i]);
  assert.equal(k.baumTrifft(k.baeume[stehend][0], k.baeume[stehend][1], r, false, true, true), true, 'stehende Bäume bleiben ein Hindernis ohne baumWalzen');
  // liegender Stamm
  // liegender Stamm: Baum mit freiem Mittelpunkt suchen (nicht in einem Haus o. Ä.)
  let q = -1, s, px, pz;
  for (let i = 0; i < k.baeume.length && q < 0; i++) {
    if (i === hoch || i === stehend || k.baumR[i] <= 0.2 || k.baumHasel[i] || k.baumWeg[i]) continue;
    const t = k.stammLegen(i, 0.5), mx = t.x0 + (t.x1 - t.x0) / 2, mz = t.z0 + (t.z1 - t.z0) / 2;
    if (k.blockiert(mx, mz, 0.2, 0, { ...PZ, baeumeFrei: true, staemmeFrei: true })) { k.stammWeg(i); continue; }
    q = i; s = t; px = mx; pz = mz; k.baumWeg[i] = 1;
  }
  assert.ok(q >= 0); assert.equal(k.stammTrifft(px, pz, 0.2), true, 'Stamm liegt dort');
  assert.equal(k.blockiert(px, pz, 0.2, 0, PZ), false, 'Panzer fahren über den Stamm');
  const [bx, bz] = k.bewege(px - s.ux * 6, pz - s.uz * 6, px + s.ux * 6, pz + s.uz * 6, 0.2, 0, PZ); assert.ok(Math.hypot(bx - (px + s.ux * 6), bz - (pz + s.uz * 6)) < 0.01, 'Panzer kommt über den Stamm hinweg');
  // Schlammstumpf (Hindernis sperre:stumpf)
  const H = new Hindernisse(stumpfHindernisse([[5000, 5000, 0.3, 1.5, 0, 0.5]]));
  assert.ok(H.trifft(5000, 5000, 0.3, null)); assert.ok(H.trifft(5000, 5000, 0.3, { panzer: false, fahrzeug: true }));
  assert.ok(!H.trifft(5000, 5000, 0.3, { panzer: true, fahrzeug: true }), 'Panzer: Schlammstumpf frei');
  k.baeumeStellen();
});
