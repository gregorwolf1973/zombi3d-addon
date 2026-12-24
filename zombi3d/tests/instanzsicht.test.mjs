// 23.12. Instanz-Netze über die ganze Karte: Stücke unter 2 Bildpunkten fallen weg (mit Zielfernrohr später), dünne Dinge nicht in die groben Schattenkarten
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: DREI, shortCircuit: true } : n(q, c)) });
const THREE = await import(DREI), { InstanzSicht, stueckMasse, bildFaktor, WINZIG_PX } = await import('../client/instanzsicht.mjs'), { schattenWeg } = await import('../client/fernweg.mjs');

const netz = (geo, orte, skala = 1) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), orte.length), M = new THREE.Matrix4(); orte.forEach((x, i) => m.setMatrixAt(i, M.makeScale(skala, skala, skala).setPosition(x, 0, 0))); return m; };
const kamera = fov => { const k = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 2000); k.updateProjectionMatrix(); return k; };

test('Kleines verschwindet mit der Entfernung, mit Zielfernrohr bleibt es weiter sichtbar', () => {
  const ziegel = netz(new THREE.BoxGeometry(0.24, 0.07, 0.115), [5, 60, 200, 700]), haufen = netz(new THREE.BoxGeometry(4, 1, 4), [5, 60, 200, 700]), s = new InstanzSicht(); s.merken(ziegel); s.merken(haufen);
  const normal = bildFaktor(kamera(60), 1080), zoom = bildFaktor(kamera(60 / 6), 1080);
  s.aktualisieren(0, 0, Infinity, normal); assert.equal(ziegel.count, 2); assert.equal(haufen.count, 4);
  s.aktualisieren(0, 0, Infinity, zoom); assert.ok(ziegel.count >= 3, 'Zoom'); s.aktualisieren(0, 0, Infinity, 0); assert.equal(ziegel.count, 4, 'ohne Faktor alles');
  const m = stueckMasse(ziegel)[0]; assert.ok(Math.abs(m - Math.sqrt(0.24 * 0.115)) < 1e-6); assert.ok(m * normal / 200 < WINZIG_PX);
});
test('Nahe und ferne Form schließen lückenlos aneinander', () => {
  const orte = Array.from({ length: 200 }, (_, i) => i), nah = netz(new THREE.BoxGeometry(2, 2, 2), orte), fern = netz(new THREE.BoxGeometry(2, 2, 2), orte), s = new InstanzSicht(); nah.userData.vonBis = [0, 45]; fern.userData.vonBis = [45, 1e6]; s.merken(nah); s.merken(fern);
  s.aktualisieren(0, 0, Infinity, bildFaktor(kamera(60), 1080)); assert.ok(nah.count >= 45 && nah.count + fern.count >= 200 && nah.count + fern.count <= 201);
});
test('Schatten: Dünnes nur in der feinen Karte, Großes überall', () => {
  const karte = halb => new THREE.OrthographicCamera(-halb, halb, halb, -halb, 1, 600), brett = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 2)), wand = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.2)); brett.updateMatrixWorld(); wand.updateMatrixWorld();
  assert.equal(schattenWeg(brett, karte(26), 2048), false); assert.equal(schattenWeg(brett, karte(80), 2048), false); assert.equal(schattenWeg(brett, karte(250), 2048), true); assert.equal(schattenWeg(wand, karte(250), 2048), false);
});
