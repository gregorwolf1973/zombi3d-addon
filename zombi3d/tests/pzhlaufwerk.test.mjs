// 23.12. Laufwerk der Panzerhaubitze (client/pzhlaufwerk.mjs): Kette geschlossen, steht auf dem Boden, läuft um eine Teilung in sich selbst über
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('../client/lib/three.module.js'), { LAUF, kettenLinie, ketteBauen, laufwerkBauen } = await import('../client/pzhlaufwerk.mjs');
test('Kettenlinie: gleiche Abstände, geschlossen, liegt um alle Räder', () => {
  const { glieder: G, lang, teilung } = kettenLinie(); assert.ok(lang > 14.5 && lang < 16.5, 'Länge ' + lang); assert.ok(Math.abs(teilung - LAUF.teilung) < 0.003);
  G.forEach(([y, z, ty, tz], i) => { const b = G[(i + 1) % G.length], d = Math.hypot(b[0] - y, b[1] - z); assert.ok(d > teilung * 0.9 && d < teilung * 1.02, `Glied ${i}: ${d}`); assert.ok(Math.abs(Math.hypot(ty, tz) - 1) < 1e-6); });
  for (const z of LAUF.rollen) for (const g of G) assert.ok(Math.hypot(g[0] - LAUF.rolle.y, g[1] - z) > LAUF.rolle.r, 'Kette schneidet Laufrolle bei ' + z);
  const unten = G.filter(g => g[0] < 0.055); assert.ok(unten.length > 24 && unten.every(g => g[3] < -0.99), 'unten läuft die Kette nach hinten'); assert.ok(G.filter(g => g[0] > 1.2 && Math.abs(g[1]) < 3.1).every(g => g[3] > 0.9), 'oben nach vorn');
});
test('Kette: Morphziel ist die Lage des nächsten Glieds, Unterkante am Boden', () => {
  const { netz, glieder } = ketteBauen(1, new THREE.MeshBasicMaterial()), p = netz.geometry.attributes.position, q = netz.geometry.morphAttributes.position[0], je = p.count / glieder;
  for (const i of [0, 7, glieder - 1]) for (const k of [0, 5, je - 1]) { const a = i * je + k, b = (i + 1) % glieder * je + k; for (const f of ['getX', 'getY', 'getZ']) assert.equal(q[f](a), p[f](b)); }
  netz.geometry.computeBoundingBox(); const b = netz.geometry.boundingBox; assert.ok(Math.abs(b.min.y) < 0.02, 'Boden ' + b.min.y); assert.ok(b.min.x > 1 && b.max.x < 1.75);
});
test('Laufwerk: Namen passen zu Laufrollen und Kettenantrieb, einfache Fassung ist kleiner', () => {
  const zahl = f => { const s = new THREE.Group(); laufwerkBauen(s, { fein: f }); let n = 0; s.traverse(o => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return [s, n]; };
  const [s, n] = zahl(true), [e, m] = zahl(false); assert.ok(m < n * 0.7, `${m} von ${n}`); assert.ok(n < 60000, 'Dreiecke ' + n);
  for (const o of [s, e]) for (const k of ['l', 'r']) { assert.ok(o.getObjectByName('kette_' + k).userData.glied > 0.1); assert.ok(o.getObjectByName(`rolle_${k}9`)); }
});
