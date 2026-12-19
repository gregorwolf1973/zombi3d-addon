// 18.12.2026 PC-Fassung: Lizenzschlüssel (server/lizenz.mjs) – mit eigenem Testschlüsselpaar, der echte private Schlüssel liegt nicht im Repo
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { lizenzPruefen, lizenzErzeugen, LizenzDatei, OEFFENTLICH } from '../server/lizenz.mjs';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

test('Lizenz: gültiger Schlüssel ergibt die Nummer, auch mit Leerzeichen und Umbruch', () => {
  const k = lizenzErzeugen(42, privateKey);
  assert.match(k, /^G3D-[A-Za-z0-9_-]{92}$/);
  assert.deepEqual(lizenzPruefen(k, pub), { nr: 42 });
  assert.deepEqual(lizenzPruefen(' ' + k.slice(0, 40) + '\n' + k.slice(40) + ' ', pub), { nr: 42 });
});

test('Lizenz: verändert, fremd signiert oder Unsinn → ungültig', () => {
  const k = lizenzErzeugen(7, privateKey), roh = Buffer.from(k.slice(4), 'base64url');
  roh[3] ^= 1; assert.equal(lizenzPruefen('G3D-' + roh.toString('base64url'), pub), null);   // Nummer verfälscht
  assert.equal(lizenzPruefen(k, OEFFENTLICH), null);                                          // mit dem Testschlüssel signiert, Spiel prüft mit dem echten
  for (const x of ['', null, 'G3D-', 'abc', 'G3D-' + 'A'.repeat(92)]) assert.equal(lizenzPruefen(x, pub), null);
});

test('Lizenz: Datei im Datenordner wird gespeichert und beim Start wieder gelesen', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lz-')), f = path.join(d, 'lizenz.txt');
  const a = new LizenzDatei(f, pub); assert.equal(a.gueltig, false);
  assert.equal(a.eintragen('falsch'), null); assert.equal(fs.existsSync(f), false);
  assert.deepEqual(a.eintragen(lizenzErzeugen(3, privateKey)), { nr: 3 });
  assert.equal(new LizenzDatei(f, pub).stand.nr, 3);
  fs.rmSync(d, { recursive: true });
});
