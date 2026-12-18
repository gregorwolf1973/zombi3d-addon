// Militärfahrzeuge aus der Nähe (17.12.): Kanten-Attribute, Räder, Anbauteile
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('../client/lib/three.module.js'), { kantenGeometrie, panzerLack, LACKDATEN, lackWerkstoff } = await import('../client/panzerlack.mjs'), { reifenBauen, rolleBauen, PLAN } = await import('../client/panzerteile.mjs'), { sitzplaetze, DECK } = await import('../gemeinsam/vorruecken.mjs');
test('Kanten: Würfel hat nur vorspringende Kanten, die Diagonalen bleiben glatt, Abstände stimmen', () => {
  const g = kantenGeometrie(new THREE.BoxGeometry(2, 2, 2), new THREE.Matrix4()), A = g.attributes.aKa, D = g.attributes.aKd; assert.equal(A.count, 36); let scharf = 0, glatt = 0;
  for (let t = 0; t < 12; t++) for (const a of [A.getX(t * 3), A.getY(t * 3), A.getZ(t * 3)]) { if (a > 0.9) scharf++; else { assert.equal(a, 0); glatt++; } } assert.deepEqual([scharf, glatt], [24, 12]);
  for (let i = 0; i < 36; i++) { const w = [D.getX(i), D.getY(i), D.getZ(i)]; assert.equal(w.filter(v => v > 0).length, 1); assert.ok(Math.max(...w) <= 2.001); }
});
test('Kanten: ein Innenwinkel wird zur Kehle (Schweißnaht)', () => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.computeVertexNormals();
  const A = kantenGeometrie(g, new THREE.Matrix4()).attributes.aKa.array; assert.equal([...A].filter(v => v === -127).length, 6); assert.equal([...A].filter(v => v === 127).length, 0);
});
test('Räder: Maße bleiben, Außenseite stimmt', () => {
  for (const s of [1, -1]) { const g = reifenBauen({ r: 0.6, b: 0.4, s }); g.computeBoundingBox(); const b = g.boundingBox; assert.ok(b.max.y > 0.59 && b.max.y < 0.63, String(b.max.y)); assert.ok(s > 0 ? b.max.x > 0.2 && b.max.x < 0.25 : b.min.x < -0.2 && b.min.x > -0.25);
    const q = rolleBauen({ r: 0.39, b: 0.35, s }); q.computeBoundingBox(); assert.ok(q.boundingBox.max.y < 0.41 && q.boundingBox.max.y > 0.38); }
});
test('Anbauteile: Aufgesessene haben Platz, jede Art kennt den Werkstoff', () => {
  for (const art of Object.keys(PLAN)) assert.ok(LACKDATEN[art], art);
  for (const art of Object.keys(DECK)) for (const [was, auf, x, z, , l = 0.4] of PLAN[art].rumpf) { if (auf !== 'o' || !['plane', 'kiste', 'kanister', 'rucksack', 'luke'].includes(was)) continue;
    for (const [lang, quer] of sitzplaetze(art)) { const dx = Math.max(0, Math.abs(quer - x) - (was === 'plane' ? l / 2 : 0.2)); assert.ok(Math.hypot(dx, lang - z) > 0.4, `${art} ${was} bei ${x}/${z} liegt auf dem Platz ${quer}/${lang}`); } }
});
test('Anbauteile: liegen auf der gemessenen Fläche, das Grundmaß des Fahrzeugs bleibt', () => {
  const s = new THREE.Group(), w = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 8), new THREE.MeshStandardMaterial({ name: 'lack' })); w.position.y = 0.9; s.add(w);
  panzerLack(s, 'boxer', { f: 1, x: 0, y: 0, z: 0 }); const a = s.getObjectByName('anbau_rumpf'); assert.ok(a); a.geometry.computeBoundingBox(); const b = a.geometry.boundingBox; assert.ok(b.min.y > 0.6 && b.max.y > 1.6 && b.max.y < 2.1, JSON.stringify(b)); assert.ok(b.max.x < 2.1 && b.min.x > -2.1);
  assert.equal(s.userData.grundmass.max.z, 4); for (const k of ['aPz', 'aKd', 'aKa']) assert.ok(w.geometry.attributes[k] && a.geometry.attributes[k], k); assert.ok(w.material.userData.panzerlack);
});
test('Werkstoff: alle Ersetzungen greifen im Standard-Shader', () => {
  const S = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: S.vertexShader, fragmentShader: S.fragmentShader }, m = lackWerkstoff(new THREE.MeshStandardMaterial()); m.onBeforeCompile(sh);
  for (const t of ['panzerAlter(diffuseColor', 'plBlank), 0.97', '0.75, plBlank', 'plBeule(-vViewPosition']) assert.ok(sh.fragmentShader.includes(t), t); assert.ok(sh.vertexShader.includes('vPz = aPz'));
});
