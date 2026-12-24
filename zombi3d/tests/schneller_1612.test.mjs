// 16.12. Schneller zeichnen bei gleichem Bild: client/fernweg.mjs, client/matrixsparen.mjs, Ergänzungen in client/lib/three.module.js
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import(DREI), { unsichtbarFern, stueckMass, WINZIG } = await import('../client/fernweg.mjs');

const kamera = () => { const k = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000); k.position.set(0, 2, 0); k.updateMatrixWorld(); k.updateProjectionMatrix(); return k; };
const netz = (groesse, z, mat = new THREE.MeshStandardMaterial()) => { const m = new THREE.Mesh(new THREE.BoxGeometry(groesse, groesse, groesse), mat); m.position.z = -z; m.updateMatrixWorld(); m.geometry.computeBoundingSphere(); return m; };

test('Fernweg: Winziges fällt weg, Nahes, Großes und Leuchtendes bleibt; im Zielfernrohr ist alles wieder da', () => {
  const k = kamera(), weg = (m, fern = 5000) => unsichtbarFern(m, k, 1080, fern);
  assert.equal(weg(netz(0.1, 5)), false); assert.equal(weg(netz(0.1, 400)), true); assert.equal(weg(netz(10, 400)), false);
  assert.equal(weg(netz(0.1, 400, new THREE.MeshBasicMaterial())), false, 'Leuchtspur, Lampe');
  assert.equal(weg(netz(0.1, 400, new THREE.MeshStandardMaterial({ emissive: 0xffaa55 }))), false);
  k.fov = 5; k.updateProjectionMatrix(); assert.equal(weg(netz(0.1, 400)), false, 'ZF ×12'); assert.ok(WINZIG <= 2);
});
test('Fernweg: ganz im Dunst verschwindet nur Kleines, Häuser behalten ihren Umriss', () => {
  const k = kamera(); assert.equal(unsichtbarFern(netz(3, 600), k, 1080, 500), true); assert.equal(unsichtbarFern(netz(3, 450), k, 1080, 500), false); assert.equal(unsichtbarFern(netz(40, 600), k, 1080, 500), false);
});
test('Fernweg: Instanzgruppen zählen ihr größtes Stück; oft geänderte Gruppen werden nie ausgeblendet', () => {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 3), M = new THREE.Matrix4();
  [0.1, 3, 0.5].forEach((s, i) => im.setMatrixAt(i, M.makeScale(s, s, s).setPosition(i, 0, -500))); im.instanceMatrix.needsUpdate = true; assert.ok(Math.abs(stueckMass(im) - 3) < 1e-6);
  im.count = 1; assert.ok(Math.abs(stueckMass(im) - 0.1) < 1e-6); for (let i = 0; i < 20; i++) { im.instanceMatrix.needsUpdate = true; stueckMass(im); } assert.equal(stueckMass(im), Infinity);
});
test('Matrixrechnung sparen: dieselben Lagen wie three.js; Unsichtbares rechnet nach, sobald es erscheint', async () => {
  const lauf = () => {
    let saat = 5; const z = () => (saat = (saat * 16807) % 2147483647) / 2147483647, s = new THREE.Scene(), L = [s], aus = [];
    for (let i = 0; i < 200; i++) { const o = z() < 0.5 ? new THREE.Mesh() : new THREE.Object3D(); o.position.set(z(), z(), z()); if (z() < 0.1) o.matrixAutoUpdate = false; L[Math.floor(z() * L.length)].add(o); L.push(o); }
    for (let b = 0; b < 40; b++) {
      for (let k = 0; k < 10; k++) { const o = L[1 + Math.floor(z() * 200)], w = z(); if (w < 0.3) o.position.x += z(); else if (w < 0.45) o.rotation.y += z(); else if (w < 0.55) o.scale.setScalar(1 + z()); else if (w < 0.65) { if (!o.matrixAutoUpdate) o.matrix.makeTranslation(z(), z(), z()); } else if (w < 0.85) o.visible = !o.visible; else { const p = L[Math.floor(z() * 200)]; let q = p, ok = true; while (q) { if (q === o) ok = false; q = q.parent; } if (ok) p.add(o); } }
      for (let k = 0; k < 4; k++) { const o = L[1 + Math.floor(z() * 200)]; o.updateWorldMatrix(true, z() < 0.4); aus.push(...o.matrixWorld.elements); }   // 24.12. Zwischenrufe (getWorldPosition u. a.)
      s.updateMatrixWorld(); for (const o of L) if (o.visible) aus.push(...o.matrixWorld.elements);
    }
    s.updateMatrixWorld(true); for (const o of L) aus.push(...o.matrixWorld.elements);   // ausdrücklich gerufen: auch Unsichtbares
    return aus;
  };
  const alt = lauf(); (await import('../client/matrixsparen.mjs')).matrixSparen(THREE.Object3D); assert.deepEqual(lauf(), alt);
});
test('three.js: unsere Ergänzungen sind drin (beim nächsten Update der Bibliothek wieder einsetzen)', () => {
  const lib = readFileSync(new URL('../client/lib/three.module.js', import.meta.url), 'utf8');
  for (const s of ['z3dFernWeg( object, camera )', 'z3dTiefe( object )', 'object.z3dBindung', 'z3dWerfer.push( object )', 'z3dLichtNr', 'a.material.z3dProg', 'if ( pointLight.color != vec3( 0.0 ) ) {', 'if ( spotLight.color != vec3( 0.0 ) ) {', 'value.z3dAus === true', 'u.z3dHalter === v']) assert.ok(lib.includes(s), s);
});
test('Soldaten: nah jedes Bild, fern jedes zweite, hinter dem Betrachter jedes vierte, im Zielfernrohr wieder jedes', async () => {
  const { haltungTakt } = await import('../client/soldatlogik.mjs');
  assert.equal(haltungTakt(20, 20), 1); assert.equal(haltungTakt(100, 90), 2); assert.equal(haltungTakt(100, -5), 4); assert.equal(haltungTakt(5, -5), 1); assert.equal(haltungTakt(100, 90, 10), 1);
});
test('Matrixrechnung sparen: ein Zwischenruf updateWorldMatrix und handgesetzte Matrizen lassen nicht die ganze Szene neu rechnen (24.12.)', async () => {
  (await import('../client/matrixsparen.mjs')).matrixSparen(THREE.Object3D);
  const s = new THREE.Scene(), kinder = []; for (let i = 0; i < 50; i++) { const g = new THREE.Group(), m = new THREE.Mesh(); g.position.x = i; g.matrixAutoUpdate = i % 2 === 0; g.add(m); s.add(g); kinder.push(m); }
  s.updateMatrixWorld(); const P = THREE.Matrix4.prototype, alt = P.multiplyMatrices; let n = 0; P.multiplyMatrices = function (a, b) { n++; return alt.call(this, a, b); };
  try {
    kinder[3].getWorldPosition(new THREE.Vector3()); kinder[8].updateWorldMatrix(true, true); n = 0; s.updateMatrixWorld(); assert.equal(n, 0, 'nichts hat sich bewegt');
    kinder[8].position.y = 1; kinder[8].updateWorldMatrix(true, false); n = 0; s.updateMatrixWorld(); assert.equal(n, 1, 'nur das bewegte Teil');
    kinder[5].parent.matrix.makeTranslation(0, 7, 0); n = 0; s.updateMatrixWorld(); assert.equal(n, 2, 'von Hand gesetzte Matrix samt Kind'); assert.equal(kinder[5].matrixWorld.elements[13], 7);
  } finally { P.multiplyMatrices = alt; }
});
