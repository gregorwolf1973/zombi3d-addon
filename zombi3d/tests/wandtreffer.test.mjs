// 22.12. Schüsse an Hauswänden (client/einschuesse.mjs wandTreffer, lochPunkt; client/effekte.mjs wandEinschlag) und Visier beim Zielen (client/visierlinie.mjs VisierFolge)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { Einschuesse, EINSCHUSS, lochPunkt } = await import('../client/einschuesse.mjs'), { Effekte } = await import('../client/effekte.mjs'), { STUECK } = await import('../client/dreckspray.mjs');
const { VisierFolge, visierLage, neueLage } = await import('../client/visierlinie.mjs');

// Wand in der Ebene z = 0 (4 m breit, 5 m hoch), zum Schützen bei +z; mt = Wandart, stil = [Zustand, Holz OG, Klinker, Ton], fa = Hallenart
function wand(name, { mt = 0, stil = [1, 0, 0, 0], fa = 0, ton = [200, 190, 170] } = {}) {
  const g = new THREE.BufferGeometry(), v4 = a => new THREE.BufferAttribute(new Float32Array([...a, ...a, ...a, ...a]), 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-2, 0, 0, 2, 0, 0, 2, 5, 0, -2, 5, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 4, 0, 4, 5, 0, 5]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array([...ton, ...ton, ...ton, ...ton]), 3, true)); g.setAttribute('wm', v4([0, 0, 5, mt])); g.setAttribute('aStil', v4(stil)); g.setAttribute('aFa', new THREE.BufferAttribute(new Float32Array(4).fill(fa), 1));
  const m = new THREE.Mesh(g); m.name = name; return m;
}
const e = netz => { const q = new Einschuesse(new THREE.Scene(), 20); q.netzeAn = () => [netz]; return q; };

test('Wandtreffer: Stoff und Farbe wie im Wand-Shader', () => {
  const stoff = (n, o, y = 1.5) => e(wand(n, o)).wandTreffer([0.3, y, 0], [0, 0, -1])?.stoff;
  assert.equal(stoff('wand', {}), 'putz'); assert.equal(stoff('wand', { mt: 11 }), 'holz', 'Rückseite (+10) zählt mit'); assert.equal(stoff('wand', { mt: 2 }), 'blech');
  assert.equal(stoff('wand', { stil: [1, 1, 0, 0] }, 1.5), 'putz'); assert.equal(stoff('wand', { stil: [1, 1, 0, 0] }, 3.5), 'holz', 'Holz erst im Obergeschoss');
  assert.equal(stoff('wand', { stil: [1, 0, 1, 0] }, 0.5), 'klinker', 'Sockel'); assert.equal(stoff('wand', { stil: [1, 0, 1, 0] }, 2), 'putz'); assert.equal(stoff('wand', { stil: [1, 0, 2, 0] }, 2), 'klinker');
  assert.equal(stoff('wand', { fa: 1 }), 'blech'); assert.equal(stoff('wand', { fa: 2 }), 'stein'); assert.equal(stoff('dach', {}), 'ziegel');
  const t = e(wand('wand', {})).wandTreffer([0.3, 1.5, -0.2], [0, 0, -1]);
  assert.ok(Math.abs(t.p[2]) < 1e-6, 'Punkt liegt auf der gezeichneten Wand'); assert.ok(t.n[2] > 0.99, 'Normale zum Schützen'); assert.ok(Math.abs(t.farbe[0] - (200 / 255) ** 2.2) < 0.01);
  assert.equal(e(wand('wand', {})).wandTreffer([9, 1.5, 0], [0, 0, -1]), null, 'neben der Wand: nichts');
});

test('Einschussloch: Feld je Stoff, oben bleibt oben, Rand läuft weich aus', () => {
  const q = e(wand('wand', { fa: 2 })); q.setzen([0.3, 1.5, 0], [0, 0, -1], 'wand', 'putz'); assert.equal(q.form.getX(0), EINSCHUSS.form.stein);
  const m = new THREE.Matrix4(); q.mesh.getMatrixAt(0, m); assert.ok(new THREE.Vector3(0, 1, 0).transformDirection(m).y > 0.97, 'Krater nicht verdreht (Licht von oben)');
  for (let f = 0; f < 8; f++) {
    const [h, a] = lochPunkt(f, 0, 0); assert.ok(a > 0.8 && h < 0.35, `Feld ${f}: dunkler Kern (${h.toFixed(2)}, ${a.toFixed(2)})`);
    for (let w = 0; w < 6.28; w += 0.3) assert.ok(lochPunkt(f, Math.cos(w), Math.sin(w))[1] < 0.12, `Feld ${f}: am Rand durchsichtig`);
  }
});

test('Einschlag an der Wand: passende Stücke, alle vor der Wand', () => {
  const art = stoff => { const f = new Effekte(new THREE.Scene()); f.hoehe = () => 0; f.einschlag([0, 1.5, 0], [0, 0, -1], false, 'wand', { p: [0, 1.5, 0], n: [0, 0, 1], stoff, farbe: [0.5, 0.5, 0.5], bruch: [0.4, 0.4, 0.4] }); const D = f.dreck, s = new Set(); let mitZ = 0, n = 0; for (let k = 0; k < D.n; k++) if (D.leben[k] > 0) { s.add(D.art[k * 4 + 1]); n++; mitZ += D.v[k * 3 + 2]; } return { s, z: mitZ / n }; };
  const p = art('putz'), b = art('blech'), h = art('holz'), k = art('klinker');
  assert.ok(p.s.has(STUECK.schleier.nr) && p.s.has(STUECK.stein.nr) && !p.s.has(STUECK.funke.nr)); assert.ok(b.s.has(STUECK.funke.nr) && !b.s.has(STUECK.stein.nr)); assert.ok(h.s.has(STUECK.span.nr) && !h.s.has(STUECK.funke.nr)); assert.ok(k.s.has(STUECK.funke.nr) && k.s.has(STUECK.stein.nr));
  for (const q of [p, b, h, k]) assert.ok(q.z > 0.3, 'fliegt zum Schützen, nicht in die Wand');
});

test('Visier: wer beim Anlegen schießt, hat die Visierlinie trotzdem in der Bildmitte; der Ruck im Anschlag bleibt sichtbar', () => {
  const g = new THREE.Group(), hinten = new THREE.Object3D(), vorn = new THREE.Object3D(); vorn.position.set(0, 0, -0.3); g.add(hinten, vorn); const vis = { hinten, vorn, augen: 0.1 }, F = new VisierFolge(), M = new THREE.Matrix4(), dt = 1 / 60;
  const lage = (x, y, dreh) => { g.position.set(x, y, -0.5); g.rotation.set(0, dreh, 0); g.updateMatrixWorld(true); }, mitte = K => new THREE.Vector3().setFromMatrixPosition(hinten.matrixWorld).applyMatrix4(K), ab = K => { const p = mitte(K); return Math.hypot(p.x, p.y); };
  lage(-0.15, -0.12, 0.2); for (let i = 0; i < 20; i++) F.schritt(vis, i / 40, true, dt, M);                                   // Feuerstoß beginnt beim Anlegen
  lage(-0.05, -0.08, 0.05); let K; for (let i = 0; i < 20; i++) K = F.schritt(vis, Math.min(1, 0.5 + i / 30), true, dt, M); assert.ok(ab(K) < 0.004, 'Visier in der Mitte: ' + ab(K));
  for (let i = 0; i < 30; i++) F.schritt(vis, 1, false, dt, M); lage(-0.05, -0.05, 0.05); K = F.schritt(vis, 1, true, dt, M); assert.ok(ab(K) > 0.02, 'Rückstoß sichtbar'); lage(-0.05, -0.08, 0.05);
  for (let i = 0; i < 30; i++) K = F.schritt(vis, 1, false, dt, M); assert.ok(ab(K) < 1e-4, 'danach genau');
  assert.ok(visierLage(vis, neueLage()).z < 0);
});
