// 25.12. Patronengurt der MGs (client/gurt.mjs) und ausgeworfene Hülsen (client/huelsen.mjs), ohne Browser
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const drei = new URL('../client/lib/three.module.js', import.meta.url).href;
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url: drei, shortCircuit: true, format: 'module' } : n(s, c); } });
const THREE = await import('three'), { GURT, gurtBauen, gurtBeleben, gurtLegen } = await import('../client/gurt.mjs'), { Huelsen, HUELSEN, AUSWURF } = await import('../client/huelsen.mjs'), { WAFFEN } = await import('../gemeinsam/waffen.mjs');
const M = new THREE.Matrix4(), ort = (m, i) => { m.getMatrixAt(i, M); return [M.elements[12], M.elements[13], M.elements[14]]; }, gross = (m, i) => { m.getMatrixAt(i, M); return Math.hypot(M.elements[0], M.elements[1], M.elements[2]); };

test('Gurt: eine Patrone je Schuss, nach einer Teilung liegt er wieder gleich, Ende läuft durch', () => {
  for (const f of Object.keys(GURT)) {
    const g = new THREE.Group(), o = gurtBauen(g, f), P = o.children[0], n = P.count, lage = () => Array.from({ length: n }, (_, i) => [...ort(P, i), gross(P, i)]);
    assert.ok(n >= 8 && n <= 14, f + ': ' + n); const a = lage(); gurtLegen(o, f, 1); const b = lage(); for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) assert.ok(Math.abs(a[i][q] - b[i][q]) < 1e-5, `${f} Patrone ${i}`);
    gurtLegen(o, f, 0.5); const h = lage(), mitte = Math.floor(n / 2), d = Math.hypot(h[mitte][1] - a[mitte][1], h[mitte][2] - a[mitte][2]); assert.ok(d > GURT[f].teilung * 0.35 && d < GURT[f].teilung * 0.65, `${f}: halbe Teilung ${d.toFixed(4)}`);
    for (let i = 1; i < n; i++) if (a[i][3] && a[i - 1][3]) { const e = Math.hypot(a[i][1] - a[i - 1][1], a[i][2] - a[i - 1][2]); assert.ok(e > GURT[f].teilung * 0.8 && e < GURT[f].teilung * 1.05, `${f}: Abstand ${e.toFixed(4)}`); }
    gurtLegen(o, f, 0, 3); assert.equal(lage().filter(q => q[3] > 0).length, 4 - (a[0][3] ? 0 : 1), f + ': bei 3 Schuss Rest nur noch das Gurtende');
  }
});
test('Gurt: läuft beim Feuern weiter, je Waffe eigene Kopie', () => {
  const g = new THREE.Group(); gurtBauen(g, 'mg5'); const a = g.clone(true), b = g.clone(true), A = gurtBeleben(a, 0.086, true), B = gurtBeleben(b, 0.086, true), P = a.getObjectByName('gurt_patronen'), Q = b.getObjectByName('gurt_patronen'), q0 = ort(Q, 4); assert.ok(A && B);
  P.onBeforeRender(); A.schuss(); const p0 = ort(P, 4), t0 = performance.now(); while (performance.now() - t0 < 30); P.onBeforeRender(); const p1 = ort(P, 4); assert.ok(Math.hypot(p1[1] - p0[1], p1[2] - p0[2]) > 0.002, 'bewegt sich'); assert.ok(A.lage > 0.2 && A.lage < 1);
  while (performance.now() - t0 < 160) P.onBeforeRender(); assert.equal(A.lage, 1); Q.onBeforeRender(); assert.deepEqual(ort(Q, 4), q0, 'die andere Waffe bleibt stehen'); assert.equal(gurtBeleben(new THREE.Group()), null);
});
test('Hülsen: jede Schusswaffe mit Hülse wirft aus, sie fallen auf den Boden und verschwinden', () => {
  for (const art of ['pistole', 'gewehr', 'ak', 'g28', 'scharf', 'schrot', 'mg3', 'mg5', 'pkm']) assert.ok(AUSWURF[art] && WAFFEN[art], art); for (const art of ['rpg7', 'panzerfaust', 'armbrust', 'gl40']) assert.ok(!AUSWURF[art], art);
  const s = new THREE.Scene(), T = new Huelsen(s, { zahl: 40, boden: () => 0.2 }), w = new THREE.Object3D(); w.userData.datei = 'ak'; w.position.set(3, 1.5, 4); s.add(w);
  assert.ok(T.schuss(w)); assert.equal(T.liste.length, 1); const h = T.liste[0]; assert.ok(h.v.z > 2 && h.v.y > 1, 'AK: nach rechts oben'); for (let i = 0; i < 150; i++) T.aktualisieren(0.02);
  assert.ok(h.liegt && Math.abs(h.p.y - 0.2 - h.r) < 1e-6, 'liegt auf dem Boden'); assert.ok(Math.hypot(h.p.x - 3, h.p.z - 4) < 4); assert.equal(T.netze.flasche.count, 1);
  const achse = new THREE.Vector3(1, 0, 0).applyQuaternion(h.q); assert.ok(Math.abs(achse.y) < 0.01, 'liegt flach'); for (let i = 0; i < 900; i++) T.aktualisieren(0.02); assert.equal(T.liste.length, 0); assert.ok(!T.netze.flasche.visible);
});
test('Hülsen: Schrotflinte und G22 erst beim Repetieren, MG mit Gurtglied, Obergrenze, zu weit weg keine', () => {
  const s = new THREE.Scene(), T = new Huelsen(s, { zahl: 20, boden: () => 0 }), w = new THREE.Object3D(), k = new THREE.Object3D(); s.add(w, k); w.position.y = 1.4;
  w.userData.datei = 'scharf'; T.schuss(w); assert.equal(T.liste.length, 0); for (let i = 0; i < 26; i++) T.aktualisieren(0.02); assert.equal(T.liste.length, 0, 'noch im Lauf'); for (let i = 0; i < 4; i++) T.aktualisieren(0.02); assert.equal(T.liste.length, 1); assert.ok(AUSWURF.scharf.verzug < WAFFEN.scharf.pause && AUSWURF.schrot.verzug < WAFFEN.schrot.pause);
  w.userData.datei = 'mg3'; T.schuss(w); assert.deepEqual(T.liste.slice(1).map(h => h.form), ['flasche', 'glied']); assert.ok(T.liste[1].v.y < -1, 'MG3: Hülse nach unten'); for (let i = 0; i < 60; i++) T.schuss(w); assert.ok(T.liste.length <= 20);
  k.position.set(HUELSEN.weit + 5, 0, 0); assert.equal(T.schuss(w, { kamera: k }), false);
});
