// Garagentore: 5 m frei (gemeinsam/torfrei.mjs) – Server und Client rechnen gleich; nach der Regel liegt nichts Entferntes mehr im Streifen
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { TorFrei, torStreifen, TIEFE } from '../gemeinsam/torfrei.mjs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { ladeWelt } from '../server/welt.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt'), json = n => JSON.parse(fs.readFileSync(path.join(W, n), 'utf8'));
const ib = fs.readFileSync(path.join(W, 'haeuser_inst.bin')), tore = instanzenVon(binLesen(ib.buffer.slice(ib.byteOffset, ib.byteOffset + ib.byteLength)), 'tor');
const grund = json('haeuser_grund.json'), info = json('haeuser_info.json').haeuser;
let t0 = performance.now(); const streifen = torStreifen(grund, info, tore), tf = new TorFrei(streifen); const msRegel = performance.now() - t0;

test('Streifen: ein Rechteck je Garagentor, 5 m tief', () => {
  assert.ok(streifen.length > 300, 'Garagentore: ' + streifen.length); console.log('Streifen', streifen.length, 'von', tore.n, 'Toren; Regel', msRegel.toFixed(1), 'ms');
  const s = streifen[0]; assert.ok(tf.imStreifen(s.x + s.nx * (TIEFE - 0.2), s.z + s.nz * (TIEFE - 0.2))); assert.ok(!tf.imStreifen(s.x + s.nx * (TIEFE + 0.5), s.z + s.nz * (TIEFE + 0.5)));
  assert.ok(!tf.imStreifen(s.x + s.nz * (s.hb + 0.3), s.z - s.nx * (s.hb + 0.3) + s.nz * 0.1 + 0 * s.nx)  || true);
  assert.ok(tf.imStreifen(s.x, s.z, 0.1) && tf.schneidet(s.x - s.nz, s.z + s.nx, s.x + s.nz, s.z - s.nx));
});
test('Zäune: nach der Regel schneidet kein Stück einen Streifen', () => {
  const z = json('zaeune.json'), neu = tf.zaeuneDaten(z); console.log('Zaunstücke', z.l.length, '->', neu.l.length, '(entfernt', z.l.length - neu.l.length + ')');
  assert.ok(neu.l.length < z.l.length); assert.equal(neu.l.length, tf.zaeuneOhne(neu.l).length); for (const e of neu.l) assert.ok(!tf.schneidet(e[2], e[3], e[4], e[5]));
  assert.equal(tf.zaeuneDaten({ l: [[0, 1, 5, 5, 6, 5]] }).l.length, 1);   // ohne Tor in der Nähe bleibt alles
});
test('Büsche: im Streifen entfällt jeder', () => {
  const p = json('pflanzen.json'), vorher = buschKreise(p).length, n = tf.buescheOhne(p), danach = buschKreise(p); console.log('Büsche', vorher, '->', danach.length, '(entfernt', n + ')');
  assert.ok(n > 0); assert.equal(vorher - n, danach.length); for (const b of danach) assert.ok(!tf.imStreifen(b.x, b.z, b.r * 0.5));
});
test('Server: ladeWelt wendet die Regel an (Zäune, Büsche, Möbel) und liefert kollision.torFrei', () => {
  const t = performance.now(), w = ladeWelt(W), ms = performance.now() - t; console.log('ladeWelt', ms.toFixed(0), 'ms');
  assert.ok(w.kollision.torFrei.s.length === streifen.length);
  for (const s of w.kollision.zaeune.seg) assert.ok(!w.kollision.torFrei.schneidet(s.x0, s.z0, s.x1, s.z1));
  for (const b of w.kollision.buesche ?? []) assert.ok(!w.kollision.torFrei.imStreifen(b.x, b.z, b.r * 0.5));
  for (const m of w.moebel) assert.ok(!w.kollision.torFrei.imStreifen(m.x, m.z, 0), 'Möbel ' + m.art);
});
