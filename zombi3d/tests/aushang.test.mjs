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
  for (const [, b] of q.matchAll(/bild: '([a-z_]+)'/g)) assert.ok(fs.existsSync(path.join(C, 'aushang', b + '.jpg')), b);
  assert.ok(!/['"`]werbung\//.test(q + fs.readFileSync(path.join(C, 'weltobjekte.mjs'), 'utf8')));
});
test('Transporter-Folie: beide Seiten knapp vor der Karosserie, Bild vorhanden', async () => {
  const THREE = await import('three'), { werbeTeil, WERBE_MOTIVE } = await import('../client/weltobjekte.mjs');
  for (const m of WERBE_MOTIVE) assert.ok(fs.existsSync(path.join(C, 'aushang/transporter_' + m + '.jpg')), m);
  globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
  const kasten = new THREE.BoxGeometry(1.9, 2.4, 5.8).translate(0, 1.2, 0), { geo } = werbeTeil('sprinter', 0, [{ geo: kasten, mat: null, m: new THREE.Matrix4() }]), p = geo.attributes.position;
  let links = 0, rechts = 0; for (let i = 0; i < p.count; i++) { const x = p.getX(i); assert.ok(Math.abs(Math.abs(x) - 0.97) < 0.002, 'x ' + x); x > 0 ? rechts++ : links++; } assert.equal(links, rechts);
});
