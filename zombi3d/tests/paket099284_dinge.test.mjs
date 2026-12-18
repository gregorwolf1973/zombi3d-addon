// 0.99.284 Feldbetten, Drohnen, Anhänger, Zapfsäulen: Maße, gültige Zahlen, Budgets
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { feldbettGeometrie } = await import('../client/feldbett.mjs'), { drohneBauen, rumpf } = await import('../client/drohnenmodell.mjs'), { anhaengerGeometrie } = await import('../client/anhaengermodell.mjs'), { zapfsaeule, putzstation } = await import('../client/zapfsaeule.mjs');
const pruefe = (g, name, max) => { for (const k of ['position', 'normal', 'color']) { assert.ok(g.attributes[k], name + ' ' + k); assert.ok(g.attributes[k].array.every(Number.isFinite), name + ' ' + k); } const n = g.attributes.position.count / 3; assert.ok(n > 50 && n < max, `${name}: ${n} Dreiecke`); g.computeBoundingBox(); return g.boundingBox; };
test('Feldbett: jede Art steht auf dem Boden, Liegefläche auf Höhe, einfache Fassung klein', () => {
  for (let art = 0; art < 4; art++) { const b = pruefe(feldbettGeometrie({ art, tropf: art === 3 }), 'Bett ' + art, 6500); assert.ok(b.min.y > -0.02 && b.min.y < 0.03, String(b.min.y)); assert.ok(b.max.y > 0.5 && (art === 3 || b.max.y < 0.75), String(b.max.y)); assert.ok(b.max.z - b.min.z < 2.15); pruefe(feldbettGeometrie({ art, fein: false }), 'einfach ' + art, 420); }
});
test('Drohnen: drei verschiedene Rümpfe, vier Rotoren, unbekannte Art wird FPV', () => {
  for (const a of ['fpv', 'abfang', 'beob']) { const b = pruefe(rumpf(a), a, 6000); assert.ok(b.max.x - b.min.x < 0.9 && b.max.x - b.min.x > 0.35); assert.equal(drohneBauen(a).userData.rotoren.length, 4); } assert.equal(drohneBauen(undefined).name, 'drohne_fpv');
});
test('Anhänger: Maße wie das alte Modell, Räder auf dem Boden', () => {
  for (const f of ['grau', 'blau', 'gruen', 'rot']) for (const fein of [true, false]) { const b = pruefe(anhaengerGeometrie(f, fein), f, fein ? 15000 : 3500); assert.ok(Math.abs(b.max.z - b.min.z - 3.53) < 0.06 && Math.abs(b.max.y - 1.95) < 0.03 && b.min.y > -0.02 && b.min.y < 0.02, JSON.stringify(b)); }
});
test('Zapfsäule und Putzstation', () => { const b = pruefe(zapfsaeule(0x1d5fc4, 2), 'Säule', 4000); assert.ok(b.max.y > 1.8 && b.max.y < 2 && b.min.y > -0.01); pruefe(putzstation(), 'Putzstation', 600); });
