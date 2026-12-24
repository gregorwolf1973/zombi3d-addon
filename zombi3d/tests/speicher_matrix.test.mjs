// 24.12. Speicherwachstum im Browser (2,0 → 3,7 GB in 50 min): client/matrixsparen.mjs merkte sich das Elternobjekt selbst, dadurch blieb jede entfernte Gruppe samt Geometrien im Speicher
import test from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: new URL('../client/lib/three.module.js', import.meta.url).href, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { matrixSparen } = await import('../client/matrixsparen.mjs');
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc');

test('entfernte Gruppen samt Geometrien werden freigegeben, Umhängen rechnet neu', async () => {
  matrixSparen(THREE.Object3D); const S = new THREE.Scene(), weg = [];
  const bauen = i => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); g.position.x = i; m.position.y = 2; g.add(m); S.add(g); return g; };
  (() => { for (let i = 0; i < 20; i++) weg.push(new WeakRef(bauen(i))); S.updateMatrixWorld(); S.updateMatrixWorld(); for (const w of weg) S.remove(w.deref()); })();
  for (let i = 0; i < 10; i++) { await new Promise(r => setTimeout(r, 5)); gc(); }
  assert.equal(weg.filter(w => w.deref()).length, 0, 'keine entfernte Gruppe bleibt im Speicher');
  const a = bauen(5), b = bauen(50), m = a.children[0]; S.updateMatrixWorld(); assert.equal(m.matrixWorld.elements[12], 5); b.add(m); S.updateMatrixWorld(); assert.equal(m.matrixWorld.elements[12], 50, 'neues Elternteil');
});
