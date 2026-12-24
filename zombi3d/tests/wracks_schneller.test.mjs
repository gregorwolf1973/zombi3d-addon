// 24.12. Viele Wracks, weniger Rechenzeit: client/zusammenlegen.mjs (gleiche Werkstoffe zu einem Netz) und die Höhenkarte in client/wrackboden.mjs (statt Strahltests)
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import(DREI), { zusammenlegen } = await import('../client/zusammenlegen.mjs'), { wannenKarte } = await import('../client/wrackboden.mjs'), { FAHRZEUGE } = await import('../gemeinsam/fahrzeuge.mjs');

const A = new THREE.MeshStandardMaterial({ name: 'a' }), B = new THREE.MeshStandardMaterial({ name: 'b' });
function fahrzeug() {
  const klon = new THREE.Group(), turm = new THREE.Group(), rohr = new THREE.Group(), dazu = (e, geo, mat, x, y, z, spiegel = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = x; m.scale.set(spiegel, 1, 1); m.castShadow = true; e.add(m); return m; };
  dazu(klon, new THREE.BoxGeometry(2, 1, 4), A, 0, 0.8, 0); dazu(klon, new THREE.CylinderGeometry(0.4, 0.4, 0.3), A, 1, 0.4, 1, -1); dazu(klon, new THREE.BoxGeometry(1, 0.2, 1).toNonIndexed(), A, 0, 1.5, 1.2); dazu(klon, new THREE.SphereGeometry(0.3), B, 0, 1.4, -1);
  { const q = new THREE.BoxGeometry(0.4, 0.4, 0.4), P = q.attributes.position, N = q.attributes.normal, d = new Float32Array(P.count * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < P.count; i++) d.set([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)], i * 6);   // verschränkter Puffer wie aus manchen GLB
    const b = new THREE.InterleavedBuffer(d, 6); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); dazu(klon, g, A, -0.8, 1.2, -1.5); }
  const zu = dazu(klon, new THREE.BoxGeometry(9, 9, 9), A, 0, 0, 0); zu.visible = false; turm.position.set(0, 1.4, 0); turm.name = 'turm'; dazu(turm, new THREE.BoxGeometry(1, 0.6, 1), A, 0, 0.3, 0); dazu(turm, new THREE.BoxGeometry(0.2, 0.2, 0.2), A, 0.3, 0.7, 0); turm.add(rohr); dazu(rohr, new THREE.BoxGeometry(0.1, 0.1, 3), B, 0, 0.3, 1.5); klon.add(turm);
  return { klon, turm, rohr };
}
const dreiecke = wurzel => { const aus = [], v = new THREE.Vector3(); wurzel.updateWorldMatrix(true, true); wurzel.traverseVisible(m => { if (!m.isMesh || !m.layers.mask) return; const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, neg = m.matrixWorld.determinant() < 0;
  for (let i = 0; i < n; i += 3) { const e = [0, 1, 2].map(j => { v.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(m.matrixWorld); return v.toArray().map(q => (Math.round(q * 1e3) / 1e3 + 0).toFixed(3)).join(); }); if (neg) [e[1], e[2]] = [e[2], e[1]]; const k = e.indexOf([...e].sort()[0]); aus.push(m.material.name + ' ' + [...e.slice(k), ...e.slice(0, k)].join(' ')); } }); return aus.sort(); };

test('Zusammenlegen: dieselben Dreiecke, weniger Netze; der Turm dreht weiter; zurueck() stellt alles wieder her', () => {
  const { klon, turm } = fahrzeug(), g = new THREE.Group(); g.position.set(3, 1, 2); g.rotation.y = 0.7; g.add(klon); const vor = dreiecke(g), zahl = () => { let n = 0; g.traverseVisible(m => { if (m.isMesh) n++; }); return n; }, n0 = zahl();
  const e = zusammenlegen(klon, [turm]); assert.ok(e); assert.deepEqual(dreiecke(g), vor); assert.equal(n0, 8); assert.equal(zahl(), 4, 'Wanne A, Turm A, zwei einzelne B');
  turm.rotation.y = 1; const gedreht = dreiecke(g); e.zurueck(); assert.deepEqual(dreiecke(g), gedreht); turm.rotation.y = 0; assert.deepEqual(dreiecke(g), vor); assert.equal(zahl(), n0);
});
test('Zusammenlegen: gleiche Fahrzeuge teilen sich das Netz; das letzte gibt es frei', () => {
  const a = fahrzeug().klon, b = a.clone(true), ea = zusammenlegen(a), eb = zusammenlegen(b); assert.equal(ea.netze[0].geometry, eb.netze[0].geometry); let frei = 0; ea.netze[0].geometry.addEventListener('dispose', () => frei++); ea.zurueck(); assert.equal(frei, 0); eb.zurueck(); assert.equal(frei, 1);
});
test('Zusammenlegen: Normalen zeigen wie vorher, auch bei gespiegelten Teilen', () => {
  const { klon } = fahrzeug(), e = zusammenlegen(klon), g = e.netze[0].geometry, p = g.attributes.position, n = g.attributes.normal, ix = g.index, [a, b, c, q] = [0, 1, 2, 3].map(() => new THREE.Vector3()); let falsch = 0;
  for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); q.fromBufferAttribute(n, ix.getX(i)); b.sub(a); c.sub(a); b.cross(c); if (b.length() > 1e-6 && b.dot(q) < 0) falsch++; } assert.equal(falsch, 0);
});
test('Wannenkarte: dieselbe Höhe wie ein Strahl von oben, Turm und Rohr zählen nicht', () => {
  const { klon, turm, rohr } = fahrzeug(), g = new THREE.Group(), innen = new THREE.Group(); g.position.set(40, 5, -7); g.rotation.set(0.05, 1.1, 0.03, 'YXZ'); g.add(innen); innen.add(klon); g.updateMatrixWorld(true);
  const o = { art: 'leopard', g, innen, klon, turm, rohr }, K = wannenKarte(o); turm.visible = false; const strahl = new THREE.Raycaster(), inv = g.matrixWorld.clone().invert(); let treffer = 0;
  for (let i = 0; i < 300; i++) {
    const x = K.mitteX((i * 0.37) % 2.6 - 1.3), z = K.mitteZ((i * 0.71) % 5 - 2.5), y = K.hoehe(x, z), von = new THREE.Vector3(x, 9, z).applyMatrix4(g.matrixWorld), d = new THREE.Vector3(0, -1, 0).transformDirection(g.matrixWorld);
    strahl.set(von, d); const t = strahl.intersectObject(klon, true).find(h => { for (let q = h.object; q; q = q.parent) if (!q.visible) return false; return true; }), sy = t ? t.point.clone().applyMatrix4(inv).y : null;
    if (sy === null || y === null) { assert.equal(y, sy, `${x} ${z}`); continue; } treffer++; assert.ok(Math.abs(sy - y) < 1e-3, `${x} ${z}: ${y} statt ${sy}`);
  }
  assert.ok(treffer > 100); assert.ok(FAHRZEUGE.leopard);
});
