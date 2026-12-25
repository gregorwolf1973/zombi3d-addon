// 25.12. Fehler auf dem Tablet (0.99.396): Stürzte der Hausteil mit der Haustür ein, brach das Zeichnen der Türen in jedem Bild ab (h.haustuer leer, client/innenhaus.mjs tuerAnimieren)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const drei = new URL('../client/lib/three.module.js', import.meta.url).href;
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url: drei, shortCircuit: true, format: 'module' } : n(s, c); } });
globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.document ??= { createElement: () => ({ getContext: () => null, style: {} }), body: { classList: { contains: () => false } } };
const THREE = await import('three'), { InnenHaeuser } = await import('../client/innenhaus.mjs');

test('Türblätter: Haus stürzt samt Haustür ein – kein Absturz, das Blatt ist weg; auch wenn es schon eingestürzt geladen wird', () => {
  const zustand = new Map([['t1', 0], ['t2', 1]]), tuer = (id, x) => ({ id, x, z: 0, nx: 0, nz: 1, haus: true }), haus = (d, alt = null) => ({ plan: { yf: 0 }, haustuer: d, haustuerAlt: alt, zugaenge: [], whg: [] });
  const h1 = haus(tuer('t1', 0)), h2 = haus(null, tuer('t2', 6)), I = Object.create(InnenHaeuser.prototype);
  Object.assign(I, { tuerPlatz: [], tuerNetze: [], tuerDh: [], tuerWinkel: [], tuerWarte: [], gebaut: new Map(), meta: null, baked: null, blatt: new THREE.BoxGeometry(1, 2, 0.05), blattMat: new THREE.MeshBasicMaterial(), scene: new THREE.Scene(), innen: { tuerZustand: id => zustand.get(id) } });
  I.tuerNeu([h1, h2]); assert.equal(I.tuerDh.length, 2); for (const d of I.tuerDh) d.tuerBaked = { x: d.haustuer.x, z: 0, yaw: 0, farbe: [1, 1, 1] };
  I.tuerAnimieren(0.05, { x: 0, z: 0 }); h1.haustuerAlt = h1.haustuer; h1.haustuer = null; zustand.set('t1', 2); for (let i = 0; i < 5; i++) I.tuerAnimieren(0.05, { x: 0, z: 0 });
  const M = new THREE.Matrix4(); I.tuerPlatz[0].m.getMatrixAt(I.tuerPlatz[0].n, M); assert.ok(Math.abs(M.determinant()) < 1e-9, 'Türblatt ausgeblendet'); I.tuerPlatz[1].m.getMatrixAt(I.tuerPlatz[1].n, M); assert.ok(Math.abs(M.determinant()) > 0.5, 'die andere Tür bleibt');
});
