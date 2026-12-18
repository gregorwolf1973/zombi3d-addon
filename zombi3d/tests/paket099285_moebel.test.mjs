// 0.99.285 gebaute Wohnmöbel: jede Art und Variante, Maße nach Katalog, gültige Attribute, Budget; Zeichner nimmt die Formen nur, wenn gewünscht
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { moebelFormen, formName, FORM_ARTEN } = await import('../client/wohnmoebel.mjs'), { MOEBEL } = await import('../gemeinsam/moebelkatalog.mjs'), { KLASSEN } = await import('../gemeinsam/moebelstoffe.mjs'), { MoebelZeichner } = await import('../client/innenmodelle.mjs');
const F = moebelFormen();
test('jede Art mit allen Varianten gebaut, Maße wie im Katalog, steht auf dem Boden', () => {
  for (const art of FORM_ARTEN) { const k = MOEBEL[art]; for (const v of k.varianten ?? [k.modell]) {
    const n = formName(art, v), g = F.get(n); assert.ok(g, n); g.computeBoundingBox(); const b = g.boundingBox, frei = { pflanze: 0.4, karton: 0.4, spuele: 0.3, klo: 0.15, karton_leer: 0.35, bretter: 0.35, laptop: 0.2, werkbank: 0.2, schlafsack: 0.2, kiste_offen: 0.2 }[art] ?? 0.13;
    assert.ok(b.min.y > -0.012 && b.min.y < 0.02, `${n} Boden ${b.min.y}`); assert.ok(Math.abs(b.max.y - k.h) < frei, `${n} Höhe ${b.max.y}`); assert.ok(Math.abs(b.max.x - b.min.x - k.b) < frei && Math.abs(b.max.z - b.min.z - k.t) < frei, `${n} ${b.max.x - b.min.x} × ${b.max.z - b.min.z}`);
  } }
});
test('Attribute gültig, Stoffklassen bekannt, je Stück höchstens 12000 Dreiecke, zusammen unter 260000', () => {
  let s = 0; for (const [n, g] of F) { const z = g.attributes.position.count; s += z / 3; assert.ok(z / 3 < 12000, n + ' ' + z / 3); for (const a of ['position', 'normal', 'color', '_stoff']) { assert.equal(g.attributes[a].count, z, n + a); assert.ok(g.attributes[a].array.every(Number.isFinite), n + ' ' + a); } for (let i = 0; i < z; i += 50) { const k = Math.round(g.attributes._stoff.getX(i) * 255); assert.ok(k >= 0 && k < KLASSEN.length, n); } } assert.ok(s < 260000, String(s));
});
test('Ablageflächen auf Kataloghöhe (Deko liegt auf)', () => { for (const art of ['esstisch', 'couchtisch', 'kommode', 'nachttisch', 'schreibtisch', 'fernsehschrank', 'kschrank']) { const k = MOEBEL[art], g = F.get(formName(art, k.modell)), p = g.attributes.position; let o = -1; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < k.b * 0.6 && p.getY(i) > o) o = p.getY(i); assert.ok(Math.abs(o - k.h) < 0.004, art + ' ' + o); }
  { const p = F.get(formName('werkbank', 'workbench')).attributes.position; let n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - MOEBEL.werkbank.h) < 0.002) n++; assert.ok(n > 30, 'Werkbankplatte auf Kataloghöhe: ' + n); } });
test('Zeichner: Form statt Datei, ohne Formen die Datei', () => {
  const alt = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); alt.add(m); alt.updateMatrixWorld(true); const l = [{ art: 'stuhl', v: 'chair', x: 1, z: 2, w: 0, haus: 0 }];
  for (const formen of [true, false]) { const s = new THREE.Scene(), z = new MoebelZeichner(s, new Map([['chair', alt]]), l, [0], ['bewohnt'], 4, formen); z.setzen(new Set([0])); const sicht = s.children.filter(o => o.visible && o.count && o.name !== 'moebelschatten'); assert.equal(s.children.filter(o => o.name === 'moebelschatten' && o.count).length, formen ? 1 : 0); assert.equal(sicht.length, 1); assert.equal(sicht[0].geometry.attributes._stoff !== undefined, formen); }
});
