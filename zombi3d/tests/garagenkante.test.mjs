// 23.12.2026 Blechkante der Garagen folgt der Dachneigung: an echten Kacheln beider Welten liegt sie an jeder Ecke auf dem Dach (vorher ein waagerechter Rahmen, der an der tiefen Seite in der Luft hing)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { binLesen } from '../gemeinsam/binaer.mjs';
import { garagenVerzeichnis } from '../gemeinsam/garagen.mjs';
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: new URL('../client/lib/three.module.js', import.meta.url).href, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { daecherFaerben, garagenNetz, dachHoehe } = await import('../client/garagen.mjs');

for (const welt of ['welt', 'welt_koenigsdorf']) test(`Blechkante auf dem Dach: ${welt}`, () => {
  const W = new URL(`../client/${welt}/`, import.meta.url), j = n => JSON.parse(fs.readFileSync(new URL(n, W))), verz = garagenVerzeichnis(j('haeuser_grund.json'), j('haeuser_info.json').haeuser);
  let garagen = 0, schraeg = 0, schwebt = 0, vorher = 0;
  for (const d of fs.readdirSync(new URL('kacheln/', W)).filter(n => n.startsWith('h_'))) {
    const b = fs.readFileSync(new URL('kacheln/' + d, W)), bin = binLesen(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), da = !!bin.kopf.flach_pos; if (!da) continue; const pos = bin.feld('flach_pos'), idx = bin.feld('flach_idx');
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
    const tops = new Map(); daecherFaerben(verz, g, true, tops);
    for (const [k, y] of tops) {
      garagen++; const F = tops.flaechen.get(k), p = verz.grund[k], H = p.map(q => dachHoehe(F, q[0], q[1], y)), tief = Math.min(...H); if (y - tief > 0.15) schraeg++;
      const eins = new Map([[k, y]]); eins.flaechen = tops.flaechen; const n = garagenNetz(verz, eins, []); n.computeBoundingBox(); if (n.boundingBox.min.y > tief - 0.12) schwebt++; if (y - 0.13 > tief + 0.09) vorher++;   // die Kante reicht 13 cm unter die Dachhöhe
    }
  }
  console.log(`${welt}: ${garagen} Garagen mit Flachdach, ${schraeg} geneigt, Kante schwebt: vorher ${vorher}, jetzt ${schwebt}`);
  assert.ok(garagen > 0); assert.equal(schwebt, 0);
});
test('ebenes Dach: Kante bleibt waagerecht', () => { const F = [[true, [0, 3, 0], [5, 3, 0], [0, 3, 5]]]; for (const [x, z] of [[0, 0], [5, 5], [-1, 2]]) assert.ok(Math.abs(dachHoehe(F, x, z, 3) - 3) < 1e-9); assert.equal(dachHoehe(undefined, 0, 0, 7), 7); });
