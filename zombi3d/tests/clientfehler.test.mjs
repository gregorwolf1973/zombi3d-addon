// Fehler im Browser landen als [clientfehler] im Protokoll (client/fehlermelder.js → server/clientfehler.mjs); ein Fehler im Bild hält das Spiel nicht an
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { clientfehlerEinbinden, JE_MINUTE } from '../server/clientfehler.mjs';

const client = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
test('Server: eine Zeile je Meldung, keine Umbrüche, begrenzte Menge, kaputtes JSON still abgelehnt', async () => {
  const app = express(), zeilen = []; let t = 1e6; clientfehlerEinbinden(app, { version: '1.2', schreiben: z => zeilen.push(z), uhr: () => t });
  const s = http.createServer(app); await new Promise(r => s.listen(0, '127.0.0.1', r));
  const post = body => fetch(`http://127.0.0.1:${s.address().port}/clientfehler`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then(r => r.status);
  try {
    assert.equal(await post(JSON.stringify({ art: 'fehler', text: 'TypeError: x\n[Tod] gefälscht', stapel: 'a (spiel.mjs:1:2)', n: 10, s: 7 })), 204);
    assert.equal(zeilen.length, 1); assert.match(zeilen[0], /^\[clientfehler\] 1\.2 fehler: TypeError: x \[Tod\] gefälscht ×10 nach 7 s \| a \(spiel\.mjs:1:2\)/); assert.ok(!zeilen[0].includes('\n'));
    assert.equal(await post('{kaputt'), 400); assert.equal(await post(JSON.stringify({ text: 'x'.repeat(5000) })), 400); assert.equal(zeilen.length, 1);
    for (let i = 0; i < JE_MINUTE + 5; i++) await post(JSON.stringify({ text: 'f' + i }));
    assert.equal(zeilen.length, JE_MINUTE); t += 61_000; await post(JSON.stringify({ text: 'danach' }));
    assert.match(zeilen.at(-2), /weitere Meldungen/); assert.match(zeilen.at(-1), /danach/);
  } finally { s.close(); }
});
test('Client: unbehandelte Fehler, Zusagen und console.error; gleiche nur beim 1. und 10. Mal; keine Parameter aus Adressen', () => {
  const hoerer = {}, post = [], konsole = { error() {} };
  const w = { addEventListener: (a, f) => { (hoerer[a] ??= []).push(f); }, location: { origin: 'https://spiel.example' }, console: konsole, performance: { now: () => 5000 }, fetch: async (u, o) => { post.push([u, JSON.parse(o.body)]); }, Error, Map, String, JSON, Math };
  w.window = w; vm.runInNewContext(fs.readFileSync(path.join(client, 'fehlermelder.js'), 'utf8'), w);
  const f = new Error('kaputt'); f.stack = 'Error: kaputt\n    at bild (https://spiel.example/spiel.mjs?code=geheim:3:4)';
  for (let i = 0; i < 12; i++) hoerer.error[0]({ error: f });
  assert.deepEqual(post.map(p => p[1].n), [1, 10]); assert.equal(post[0][0], 'clientfehler'); assert.match(post[0][1].stapel, /spiel\.mjs/); assert.ok(!JSON.stringify(post).includes('geheim'));
  hoerer.unhandledrejection[0]({ reason: new TypeError('weg') }); konsole.error('THREE.WebGLProgram: Shader Error', 1282); hoerer.webglcontextlost[0]();
  assert.deepEqual(post.slice(2).map(p => p[1].art), ['zusage', 'konsole', 'grafik']); assert.match(post[3][1].text, /Shader Error 1282/);
});
test('Bildschleife fordert das nächste Bild auch nach einem Fehler an', () => {
  const s = fs.readFileSync(path.join(client, 'spiel.mjs'), 'utf8'), b = s.slice(s.indexOf('function bild() {'), s.indexOf('function bildInhalt() {'));
  assert.match(b, /try \{ bildInhalt\(\); \} catch[^]*\n  naechstesBild\(\);\n\}/); assert.equal(s.split('naechstesBild();').length, 2, 'nur an dieser einen Stelle');
  assert.ok(fs.readFileSync(path.join(client, 'index.html'), 'utf8').indexOf('fehlermelder.js') < fs.readFileSync(path.join(client, 'index.html'), 'utf8').indexOf('offline.js'));
});
