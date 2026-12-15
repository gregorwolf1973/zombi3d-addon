// 0.99.264 Gregor 14.12. „Mündungsfeuer verbessern“ (Vorbilder MG3-Blüte, Pistolen-Feuerball): Form je Waffe, Blüten-Geometrie
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, weiter) { return s === 'three' ? { url: ${JSON.stringify(pathToFileURL(path.join(hier, '../client/lib/three.module.js')).href)}, shortCircuit: true } : weiter(s, c); }`));
const { flammenForm, blueteGeo, BLUETE } = await import('../client/blitztextur.mjs');

test('Form je Waffe: MG Blüte, Gewehre kleine Blüte, Pistole/Schrot Feuerball, mit Dämpfer Glimmen, Raketen bleiben', () => {
  assert.equal(flammenForm('mg3'), 'mg'); assert.equal(flammenForm('pkm'), 'mg');
  for (const a of ['gewehr', 'ak', 'scharf']) assert.equal(flammenForm(a), 'gewehr');
  assert.equal(flammenForm('pistole'), 'pistole'); assert.equal(flammenForm('schrot'), 'pistole');
  assert.equal(flammenForm('gewehr', true), 'glimmen'); assert.equal(flammenForm('pistole', true), 'glimmen');
  assert.equal(flammenForm('rpg7'), null); assert.equal(flammenForm('panzerfaust', true), null);
});

test('Blüte: n Blätter quer um die Laufachse (+x), leicht nach vorn, je zwei Flächen', () => {
  for (const [form, n] of [['mg', 6], ['gewehr', 4]]) {
    const g = blueteGeo(BLUETE[form].blaetter, 7, BLUETE[form].vor), p = g.attributes.position;
    assert.equal(BLUETE[form].blaetter, n); assert.equal(p.count, n * 2 * 4); assert.equal(g.index.count, n * 2 * 6);
    let vorn = 0, quer = 0;
    for (let i = 0; i < p.count; i++) { vorn = Math.max(vorn, p.getX(i)); quer = Math.max(quer, Math.hypot(p.getY(i), p.getZ(i))); }
    assert.ok(quer > vorn && quer <= 1.2, `${form}: mehr quer als nach vorn (${quer.toFixed(2)} / ${vorn.toFixed(2)})`);
    assert.ok(vorn > 0.1, 'nach vorn geneigt');
  }
});
