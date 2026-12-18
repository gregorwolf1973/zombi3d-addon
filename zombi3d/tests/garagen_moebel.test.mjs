// 0.99.286 Einrichtung der Garagen: geteilte Formen, bleibt in der Garage, Mitte frei, erst in der Nähe gezeichnet
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { garagenMoebel, garagenNetz, garagenBoden, MOEBEL_WEIT } = await import('../client/garagen.mjs');
const orte = Array.from({ length: 24 }, (_, i) => ({ i: i * 7 + 3, tor: { x: 10 * i, y: 5, z: -3, yaw: i * 0.4, breite: 2.4, hoehe: 2.1 }, o: { links: i % 3 ? 1.5 : 2.4, rechts: 1.5, tiefe: 5.2 + (i % 4) * 0.6, auto: i % 5 === 4 ? 'limousine' : null } }));
test('Einrichtung liegt in der Garage, der Gang in der Mitte bleibt frei', () => {
  const mat = new THREE.MeshStandardMaterial(), g = garagenMoebel(orte, mat), formen = new Set(), b = new THREE.Box3(); assert.equal(g.children.length, orte.length);
  g.children.forEach((lod, k) => { const { o } = orte[k], nah = lod.levels[0].object; for (const m of nah.children) { formen.add(m.geometry); m.geometry.computeBoundingBox(); b.copy(m.geometry.boundingBox).applyMatrix4(m.matrix); assert.ok(b.min.x > -o.links - 0.12 && b.max.x < o.rechts + 0.12 && b.min.z > -o.tiefe - 0.05 && b.max.z < 0, `${k}: ${JSON.stringify(b)}`); assert.ok(b.min.y > 0.02 && b.max.y < 2.3, `${k} Höhe ${b.min.y}…${b.max.y}`); const mitte = (o.rechts - o.links) / 2; if (b.min.z > -o.tiefe + 1.0) assert.ok(b.max.x < mitte - 0.2 || b.min.x > mitte + 0.2, `${k} Gang ${b.min.x}…${b.max.x}`); } assert.equal(lod.levels[1].distance, MOEBEL_WEIT); });
  assert.ok(formen.size <= 12, 'geteilte Formen: ' + formen.size);
});
test('Kachelnetz bleibt klein', () => { const g = garagenNetz({ grund: [] }, new Map(), orte); assert.ok(g.attributes.position.count / 3 / orte.length < 1200, String(g.attributes.position.count / 3 / orte.length)); });
test('0.99.287 Boden liegt über dem Gelände, auch am Hang', () => {
  for (const e of orte) for (const steil of [0, 0.03, -0.05]) { const { tor, o } = e, s = Math.sin(tor.yaw), c = Math.cos(tor.yaw), g = { netzAn: (x, z) => tor.y - 0.02 + steil * ((x - tor.x) * s + (z - tor.z) * c) + 0.015 * Math.sin(x * 3) }, f = garagenBoden(g, tor, o); assert.ok(f.v >= 0.045 && f.h >= 0.045 && f.h <= 0.65);
    for (let k = 0; k <= 8; k++) { const z = -o.tiefe * k / 8, y = f.v + (f.h - f.v) * k / 8; assert.ok(tor.y + y > g.netzAn(tor.x + s * z, tor.z + c * z) + 0.01, `${steil} ${k}`); } }
});
