// 16.12. Werbeblocker sperrten client/werbung/ (Filter „.org/werbung/“): Bildordner dürfen nicht wie Werbung heißen. Transporter-Folie liegt auf der Karosserie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const C = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client');

test('Kein Ordner im Client heißt wie ein Werbeordner; alle Plakatbilder sind da', () => {
  for (const d of fs.readdirSync(C, { recursive: true, withFileTypes: true })) if (d.isDirectory()) assert.ok(!/^(werbung|ads?|banners?|anzeigen?|sponsor(en)?|reklame)$/i.test(d.name), d.name);
  const q = fs.readFileSync(path.join(C, 'werbung.mjs'), 'utf8');
  for (const [, b] of q.matchAll(/bild: '([a-z_]*[a-z])'/g)) assert.ok(fs.existsSync(path.join(C, 'aushang', b + '.jpg')), b);
  assert.ok(!/['"`]werbung\//.test(q + fs.readFileSync(path.join(C, 'weltobjekte.mjs'), 'utf8')));
});
test('Transporter-Folie: beide Seiten knapp vor der Karosserie, Bild vorhanden', async () => {
  const THREE = await import('three'), { werbeTeil, WERBE_MOTIVE } = await import('../client/weltobjekte.mjs');
  for (const m of WERBE_MOTIVE) assert.ok(fs.existsSync(path.join(C, 'aushang/transporter_' + m + '.jpg')), m);
  globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
  const kasten = new THREE.BoxGeometry(1.9, 2.4, 5.8).translate(0, 1.2, 0), { geo } = werbeTeil('sprinter', 0, [{ geo: kasten, mat: null, m: new THREE.Matrix4() }]), p = geo.attributes.position;
  let links = 0, rechts = 0; for (let i = 0; i < p.count; i++) { const x = p.getX(i); assert.ok(Math.abs(Math.abs(x) - 0.97) < 0.002, 'x ' + x); x > 0 ? rechts++ : links++; } assert.equal(links, rechts);
});

// 18.12. Gregor: „die Plakate an umgefahrenen Zäunen bleiben stehen“ – jede Zaunplane kennt ihr Zaunstück; fällt es, verschwindet sie
test('Zaunplanen: kennen ihr Zaunstück und verschwinden, wenn es umfällt', async () => {
  const THREE = await import('three'), { werbeOrte, Werbung } = await import('../client/werbung.mjs'), { ZA_ZAUN } = await import('../gemeinsam/zaeune.mjs');
  const seg = Array.from({ length: 30 }, (_, i) => ({ art: ZA_ZAUN, h: 1.2, x0: i * 40, z0: 7, x1: i * 40 + 2, z1: 7, dx: 2, dz: 0 }));
  const o = werbeOrte({ strassen: { strassen: [{ t: 'residential', p: [0, 0, 1200, 0], b: 6, gl: 2, gr: 2 }] }, zaeune: { seg }, frei: () => true });
  assert.ok(o.plane.length > 0, 'Planen gefunden');
  for (const p of o.plane) { const s = seg[p.zk]; assert.ok(Math.abs((s.x0 + s.x1) / 2 - p.x) < 0.01, 'zk zeigt auf das Stück unter der Plane'); }
  const w = Object.create(Werbung.prototype), pos = new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 5, 0, 0, 6, 0, 0, 6, 1, 0, 5, 1, 0]), 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', pos);
  Object.assign(w, { zaeune: { version: 0, weg: new Uint8Array(2) }, zaunV: 0, gebaut: new Map([[1, { netz: { geometry: geo }, zl: [[0, 0, 4], [1, 4, 8]] }]]) });
  w.zaeune.weg[1] = 1; w.zaeune.version = 1; w.zaeunePruefen();
  assert.equal(pos.getX(1), 1, 'stehender Zaun: Plane bleibt');
  assert.ok([4, 5, 6, 7].every(v => pos.getX(v) === 5 && pos.getY(v) === 0), 'umgefallener Zaun: Plane auf einen Punkt');
});
