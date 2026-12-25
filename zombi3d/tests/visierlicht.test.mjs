// 23.12. Visiergläser leuchten nicht selbst (client/visierlinie.mjs visierLicht): sonst läuft das Fenster unter Nachtsicht hell zu
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('../client/lib/three.module.js'), { visierLicht } = await import('../client/visierlinie.mjs');
test('Tönung folgt dem Umgebungslicht, bei Tag unverändert', () => {
  const u = { uHell: { value: 9 }, uSchein: { value: 9 } }, vorn = { color: new THREE.Color() }, vis = { holo: { holoGlas: { uniforms: u }, glasVorn: vorn } };
  visierLicht(vis, 0, false); assert.deepEqual([u.uHell.value, u.uSchein.value], [1, 1]); assert.equal(vorn.color.getHex(), 0x8fb3bf);
  visierLicht(vis, 1, true); assert.equal(u.uHell.value, 0); assert.ok(u.uSchein.value < 0.2); assert.equal(vorn.color.getHex(), 0);
  visierLicht(vis, 0, false); assert.equal(vorn.color.getHex(), 0x8fb3bf); visierLicht({}, 0.5, true);   // Waffen ohne Holo-Visier
});
test('25.12. MG5: Zieloptik ohne Rotpunkt obendrauf, Auge dicht am Okular; Armbrust behält ihren Rotpunkt', async () => {
  const { visierAnbauen, visierStufe } = await import('../client/visierlinie.mjs'), mg = new THREE.Group(), v = visierAnbauen(mg, 'mg5');
  assert.equal(mg.getObjectByName('rotpunkt'), undefined); assert.equal(mg.getObjectByName('vis_rot_hinten'), undefined); assert.equal(v.augen, 0.065);
  const oben = new THREE.Box3().setFromObject(mg).max.y; assert.ok(oben < 0.24, 'nichts über dem Rohr: ' + oben.toFixed(3));   // Achse 0,21 + Okular 0,0235
  visierStufe(v, 0); assert.equal(v.hinten.name, 'vis_hinten'); visierLicht(v, 0.5, true);
  const ab = new THREE.Group(); visierAnbauen(ab, 'armbrust'); assert.ok(ab.getObjectByName('rotpunkt'));
});
