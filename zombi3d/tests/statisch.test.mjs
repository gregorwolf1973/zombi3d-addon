// Dateiauslieferung (Zweig startwahl): Modelle (.glb) gehen komprimiert raus, Packen blockiert nicht, ETag/304 und unkomprimierter Rückfall bleiben.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import express from 'express';
import { ausliefern } from '../server/statisch.mjs';

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-statisch-'));
const glb = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(200000, 7), Buffer.from('ende')]);
fs.writeFileSync(path.join(ordner, 'modell.glb'), glb);
fs.writeFileSync(path.join(ordner, 'text.json'), JSON.stringify({ a: 'x'.repeat(5000) }));
fs.writeFileSync(path.join(ordner, 'bild.jpg'), Buffer.alloc(3000, 9));
const app = express(); ausliefern(app, '/', ordner);
const server = http.createServer(app); await new Promise(r => server.listen(0, '127.0.0.1', r));
const hol = (pfad, kopf = {}) => new Promise((ok, fehler) => http.get({ host: '127.0.0.1', port: server.address().port, path: pfad, headers: kopf }, res => {
  const teile = []; res.on('data', t => teile.push(t)); res.on('end', () => ok({ status: res.statusCode, kopf: res.headers, daten: Buffer.concat(teile) }));
}).on('error', fehler));
test.after(() => { server.close(); fs.rmSync(ordner, { recursive: true, force: true }); });

test('Modell kommt mit Brotli, kleiner und inhaltsgleich', async () => {
  const r = await hol('/modell.glb', { 'accept-encoding': 'gzip, br' });
  assert.equal(r.status, 200); assert.equal(r.kopf['content-encoding'], 'br'); assert.equal(r.kopf['content-type'], 'model/gltf-binary');
  assert.ok(r.daten.length < glb.length / 10); assert.deepEqual(zlib.brotliDecompressSync(r.daten), glb);
  assert.equal(Number(r.kopf['content-length']), r.daten.length); assert.match(r.kopf.vary, /Accept-Encoding/i);
});
test('nur gzip erlaubt: gzip; gar nichts erlaubt: roh', async () => {
  const g = await hol('/modell.glb', { 'accept-encoding': 'gzip' });
  assert.equal(g.kopf['content-encoding'], 'gzip'); assert.deepEqual(zlib.gunzipSync(g.daten), glb);
  const roh = await hol('/modell.glb', { 'accept-encoding': 'identity' });
  assert.equal(roh.kopf['content-encoding'], undefined); assert.deepEqual(roh.daten, glb);
});
test('ETag: zweite Anfrage 304, nach Änderung neuer Inhalt', async () => {
  const a = await hol('/text.json', { 'accept-encoding': 'br' });
  const b = await hol('/text.json', { 'accept-encoding': 'br', 'if-none-match': a.kopf.etag });
  assert.equal(b.status, 304); assert.equal(b.daten.length, 0);
  fs.writeFileSync(path.join(ordner, 'text.json'), JSON.stringify({ a: 'neu', b: 'y'.repeat(7000) })); fs.utimesSync(path.join(ordner, 'text.json'), new Date(), new Date(Date.now() + 5000));
  const c = await hol('/text.json', { 'accept-encoding': 'br', 'if-none-match': a.kopf.etag });
  assert.equal(c.status, 200); assert.notEqual(c.kopf.etag, a.kopf.etag); assert.equal(JSON.parse(zlib.brotliDecompressSync(c.daten)).a, 'neu');
});
test('gleichzeitige Anfragen teilen sich einen Packlauf und liefern dasselbe', async () => {
  fs.writeFileSync(path.join(ordner, 'zwei.glb'), glb);
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => hol('/zwei.glb', { 'accept-encoding': 'br' })));
  assert.equal(a.kopf.etag, b.kopf.etag); assert.deepEqual(a.daten, c.daten);
});
test('Bilder bleiben unkomprimiert, fehlende Datei 404, Punktdateien gesperrt', async () => {
  const j = await hol('/bild.jpg', { 'accept-encoding': 'br' }); assert.equal(j.status, 200); assert.equal(j.kopf['content-encoding'], undefined);
  assert.equal((await hol('/fehlt.glb', { 'accept-encoding': 'br' })).status, 404);
  fs.writeFileSync(path.join(ordner, '.geheim.json'), '{}'); assert.equal((await hol('/.geheim.json', { 'accept-encoding': 'br' })).status, 404);
});
