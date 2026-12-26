// 26.12. Schattenkarten zeichnen nur Stücke in ihrem Feld – und nie zu wenige: Vergleich mit der echten Sonnenkamera von three.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: DREI, shortCircuit: true } : n(q, c)) });
const THREE = await import(DREI), { feldSetzen, feldAbstand, feldNr, feldInnen } = await import('../client/schattenfeld.mjs'), { InstanzSicht } = await import('../client/instanzsicht.mjs'), { schattenWeg } = await import('../client/fernweg.mjs');
const STUFEN = [26, 80, 250], zufall = (() => { let a = 4711; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
const sonne = (halb, mitte, s) => { const k = new THREE.OrthographicCamera(-halb, halb, halb, -halb, 1, 620); k.position.copy(mitte).addScaledVector(s, 300); k.lookAt(mitte); k.updateMatrixWorld(true); k.matrixWorldInverse.copy(k.matrixWorld).invert(); return k; };
const imFeld = (k, x, y, z, r) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(k.matrixWorldInverse); return Math.abs(p.x) - r < k.right && Math.abs(p.y) - r < k.right; };
const RICHTUNGEN = [[0.3, 0.3, -0.9], [-0.8, 0.15, 0.2], [0.05, 0.99, 0.02], [0.5, 0.5, 0.5]].map(v => new THREE.Vector3(...v).normalize());

test('Abstand im Feld stimmt mit der Sonnenkamera überein', () => {
  for (const s of RICHTUNGEN) { const m = new THREE.Vector3(120, 3, -40); feldSetzen(m.x, m.y, m.z, s, STUFEN); const k = sonne(26, m, s);
    for (let i = 0; i < 200; i++) { const x = m.x + (zufall() - 0.5) * 300, y = m.y + zufall() * 10, z = m.z + (zufall() - 0.5) * 300, p = new THREE.Vector3(x, y, z).applyMatrix4(k.matrixWorldInverse); assert.ok(Math.abs(feldAbstand(x, y, z) - Math.max(Math.abs(p.x), Math.abs(p.y))) < 0.01); } }
});
test('kein Stück fehlt in seiner Karte, auch nach 11 m Weg; die feine Karte zeichnet nur wenige', () => {
  for (const s of RICHTUNGEN) {
    const n = 3000, im = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial(), n), M = new THREE.Matrix4(); im.castShadow = true; im.updateMatrixWorld();
    for (let i = 0; i < n; i++) im.setMatrixAt(i, M.makeTranslation((zufall() - 0.5) * 600, zufall() * 3, (zufall() - 0.5) * 600));
    feldSetzen(0, 0, 0, s, STUFEN); const sicht = new InstanzSicht(); sicht.merken(im); sicht.aktualisieren(0, 0); assert.equal(im.count, n);
    const w = zufall() * 6.28, weg = new THREE.Vector3(Math.cos(w) * 11, 0, Math.sin(w) * 11); feldSetzen(weg.x, 0, weg.z, s, STUFEN);
    for (const halb of STUFEN) {
      const k = sonne(halb, weg, s); let soll = 0; for (let i = 0; i < n; i++) { const a = im.instanceMatrix.array; if (imFeld(k, a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14], Math.sqrt(3))) soll = i + 1; }
      const weglassen = schattenWeg(im, k, 2048); im.onBeforeShadow(); assert.ok(weglassen ? soll === 0 : im.count >= soll, `Karte ${halb}: ${im.count} von ${soll}`); if (halb === 26 && s.y > 0.4) assert.ok(im.count < n / 4, 'feine Karte: ' + im.count); im.onAfterShadow(); assert.equal(im.count, n, 'danach wieder alle');
    }
    feldSetzen(200, 0, 0, s, STUFEN); schattenWeg(im, sonne(26, new THREE.Vector3(200, 0, 0), s), 2048); assert.equal(im.userData.feldN, n, 'zu weit gelaufen: alle zeichnen');
  }
});
test('gewanderte Sonne: neu ordnen, bis dahin alles zeichnen', () => {
  const s = RICHTUNGEN[0], t = s.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.05); feldSetzen(0, 0, 0, s, STUFEN); const nr = feldNr(); feldSetzen(0, 0, 0, t, STUFEN); assert.ok(feldNr() > nr);
});
test('Laub nach Rang: gezeichnet wird bis zum größten Laubanteil, kein Blatt zu wenig', async () => {
  const { laubDreiecke } = await import('../client/pflanzen.mjs'), rang = Float32Array.from({ length: 1000 }, (_, i) => (Math.floor(i / 2) + 0.5) / 500);
  assert.equal(laubDreiecke(rang, 1), 1000); assert.equal(laubDreiecke(rang, -1), 0); for (const a of [0.08, 0.3, 0.45, 0.9]) { const n = laubDreiecke(rang, a); assert.ok(rang[n - 1] <= a + 2e-4 && (n === 1000 || rang[n] > a), a + ': ' + n); }
});
test('doppelt gezeichnet wird nur, was der Shader in der gröberen Karte auch abfragt', () => {
  const o = new THREE.Vector3(5, 0, 5);
  for (const s of RICHTUNGEN) { feldSetzen(o.x, o.y, o.z, s, STUFEN); const fein = sonne(26, o, s);
    for (let i = 0; i < 3000; i++) {
      const x = o.x + (zufall() - 0.5) * 60, y = zufall() * 4, z = o.z + (zufall() - 0.5) * 60, r = 0.3 + zufall() * 4; assert.equal(feldInnen(x, y, z, r, 26), false, 'feinste Karte zeichnet immer');
      if (!feldInnen(x, y, z, r, 80)) continue;   // jeder Punkt der Kugel und seines Schattens liegt in der feinen Karte vor der 85-%-Grenze, auch nach 3 m Weg
      const p = new THREE.Vector3(x, y, z).applyMatrix4(fein.matrixWorldInverse); assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) + r + 3 <= 26 * 0.85 + 0.01);
    } assert.equal(feldInnen(o.x, 0, o.z, 2, 80), true); assert.equal(feldInnen(o.x, 0, o.z, 2, 250), true); assert.equal(feldInnen(o.x + 70, 0, o.z + 70, 2, 250), feldAbstand(o.x + 70, 0, o.z + 70, -2) < 56); }
});
