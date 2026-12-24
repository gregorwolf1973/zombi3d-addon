// Ton-Sammeldatei der PC-Fassung (server/tonpaket.mjs): packen/lesen gleich, Auslieferung mit Teilabruf und 304, beschädigte Datei → ohne Töne weiter
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { packen, ladeTonpaket, tonpaketAusliefern, PAKET_DATEI } from '../server/tonpaket.mjs';

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-tonpaket-'));
const a = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(5000, 3)]), b = Buffer.from('ID3 zweiter Ton, Grüße');
fs.writeFileSync(path.join(ordner, PAKET_DATEI), packen([['sz_a_01.ogg', a], ['musik-größe.mp3', b]]));
const toene = ladeTonpaket(ordner), app = express(); tonpaketAusliefern(app, toene);
const server = http.createServer(app); await new Promise(r => server.listen(0, '127.0.0.1', r));
const hol = (pfad, kopf = {}) => new Promise((ok, fehler) => http.get({ host: '127.0.0.1', port: server.address().port, path: pfad, headers: kopf }, res => {
  const teile = []; res.on('data', t => teile.push(t)); res.on('end', () => ok({ status: res.statusCode, kopf: res.headers, daten: Buffer.concat(teile) }));
}).on('error', fehler));
test.after(() => { server.close(); fs.rmSync(ordner, { recursive: true, force: true }); });

test('Töne kommen unverändert aus der Sammeldatei, einzeln erkennbar ist darin keiner', async () => {
  assert.deepEqual([...toene.keys()], ['sz_a_01.ogg', 'musik-größe.mp3']);
  const r = await hol('/assets/toene/sz_a_01.ogg'); assert.equal(r.status, 200); assert.equal(r.kopf['content-type'], 'audio/ogg'); assert.ok(r.daten.equals(a));
  assert.ok((await hol('/assets/toene/' + encodeURIComponent('musik-größe.mp3'))).daten.equals(b));
  assert.equal((await hol('/assets/toene/fehlt.ogg')).status, 404);
  assert.equal(fs.readFileSync(path.join(ordner, PAKET_DATEI)).indexOf('OggS'), -1);
});
test('Teilabruf und unveränderte Datei', async () => {
  const r = await hol('/assets/toene/musik-gr%C3%B6%C3%9Fe.mp3', { range: 'bytes=4-10' });
  assert.equal(r.status, 206); assert.equal(r.kopf['content-range'], `bytes 4-10/${b.length}`); assert.ok(r.daten.equals(b.subarray(4, 11)));
  assert.equal((await hol('/assets/toene/sz_a_01.ogg', { range: 'bytes=99999-' })).status, 416);
  const e = (await hol('/assets/toene/sz_a_01.ogg')).kopf.etag; assert.equal((await hol('/assets/toene/sz_a_01.ogg', { 'if-none-match': e })).status, 304);
});
test('ohne oder mit abgeschnittener Sammeldatei läuft der Server ohne diese Töne', () => {
  const leer = fs.mkdtempSync(path.join(ordner, 'x-')); assert.equal(ladeTonpaket(leer).size, 0);
  const roh = packen([['x.ogg', a]]); fs.writeFileSync(path.join(leer, PAKET_DATEI), roh.subarray(0, roh.length - 10));
  const alt = console.error; console.error = () => {}; try { assert.equal(ladeTonpaket(leer).size, 0); } finally { console.error = alt; }
});
