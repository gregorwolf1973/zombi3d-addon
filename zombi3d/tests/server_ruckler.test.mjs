// 24.12. Kürzere Spieltakte: fortsetzbare Wegsuche im Haus (gemeinsam/innenwelt.mjs feldZu) und Speichern nebenher (server/jsonspeicher.mjs TextNebenher). Medikit: tests/neustart.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as IW from '../gemeinsam/innenwelt.mjs'; import { TextNebenher, textSchreiben } from '../server/jsonspeicher.mjs';

const feldZu = Object.values(IW).find(k => typeof k === 'function' && k.prototype?.feldZu).prototype.feldZu;
test('Wegfeld: bis zum Start gerechnet stimmt alles Nähere mit dem ganzen Feld überein; danach geht es dort weiter', () => {
  let s = 3; const z = () => (s = (s * 16807) % 2147483647) / 2147483647, nx = 90, nz = 70, blk = new Uint8Array(nx * nz).map(() => (z() < 0.28 ? 1 : 0)), neu = () => ({ nx, nz, blk, felder: new Map() }), frei = () => { let k; do k = Math.floor(z() * nx * nz); while (blk[k]); return k; };
  for (let r = 0; r < 12; r++) {
    const ziel = frei(), ganz = feldZu(neu(), ziel), G = neu(); let teil = 0;
    for (let q = 0; q < 6; q++) { const von = frei(), f = feldZu(G, ziel, von); assert.equal(f[von], ganz[von]); if (ganz[von] >= 0) for (let i = 0; i < f.length; i++) { if (ganz[i] >= 0 && ganz[i] < ganz[von]) assert.equal(f[i], ganz[i]); else if (f[i] >= 0) assert.equal(f[i], ganz[i]); } if (f.some((w, i) => w !== ganz[i])) teil++; }
    assert.deepEqual(feldZu(G, ziel), ganz); if (r === 0) assert.ok(teil > 0, 'es wurde wirklich nur ein Teil gerechnet');
  }
});
test('Speichern nebenher: der neueste Text gewinnt, sofortiges Schreiben wird nicht überholt', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nebenher-')), f = path.join(d, 'neu', 'welt.json'), n = new TextNebenher(f), fertig = async () => { while (n.offen) await new Promise(r => setTimeout(r, 2)); };
  n.schreiben('eins'); n.schreiben('zwei'); n.schreiben('drei'); assert.ok(n.offen); await fertig(); assert.equal(fs.readFileSync(f, 'utf8'), 'drei');
  n.schreiben('alt '.repeat(200000)); n.verwerfen(); textSchreiben(f, 'sofort'); await fertig(); assert.equal(fs.readFileSync(f, 'utf8'), 'sofort'); assert.deepEqual(fs.readdirSync(path.dirname(f)), ['welt.json']);
  n.schreiben('weg'); n.verwerfen(); fs.rmSync(f); await fertig(); assert.equal(fs.existsSync(f), false, 'nach dem Löschen kommt nichts wieder');
});
