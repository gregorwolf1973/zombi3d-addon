// 0.99.286 Straßendinge: gebaute Formen aus der Nähe, einfache ab 45 m; Zweiräder stehen auf dem Boden
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { DINGE, ausForm, dingeBauen } = await import('../client/strassendinge.mjs'), { InstanzSicht } = await import('../client/instanzsicht.mjs');
test('Formen: richtige Größe, Boden 0, Farben vorhanden', () => {
  for (const d of DINGE.filter(d => d.bau || d.form)) { const m = ausForm(d); for (const [n, f] of [['auf', m.auf], ['liegt', m.liegt]]) { f.geo.computeBoundingBox(); const b = f.geo.boundingBox, s = b.getSize(new THREE.Vector3()); assert.ok(Math.abs(b.min.y) < 0.03, `${d.name} ${n} Boden ${b.min.y}`); if (n === 'auf') assert.ok(Math.abs((d.lang ? Math.max(s.x, s.z) : s.y) - (d.lang ?? d.h)) < 0.03, d.name); assert.ok(f.geo.attributes.color && f.geo.attributes.position.array.every(Number.isFinite), d.name); assert.equal(f.geo.groups.length, f.mats.length); } assert.ok(m.auf.geo.attributes.position.count / 3 < 11000, d.name); }
});
test('Abstandsstufen: jedes Ding wird genau einmal gezeichnet', () => {
  assert.ok(!DINGE.some(q => /kiste|stuhl|fernseher/.test(q.name)), '24.12. Gregor: keine Stühle und Kisten auf der Straße');
  const d = DINGE.find(q => q.name === 'roller'), m = ausForm(d); m.nah = ausForm(d); const netze = [], s = new InstanzSicht(), orte = Array.from({ length: 40 }, (_, i) => ({ x: i * 10, y: 0, z: 0, w: 0, art: 0, liegt: false }));
  assert.equal(dingeBauen([m], orte, n => { netze.push(n); s.merken(n); }), 40); for (const [x, weit, soll] of [[0, Infinity, 40], [200, Infinity, 40], [0, 100, 11]]) { s.aktualisieren(x, 0, weit); assert.equal(netze.reduce((a, n) => a + n.count, 0), soll); assert.ok(netze[0].count <= 10); }
});
