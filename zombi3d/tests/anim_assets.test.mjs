// Optionale Mixamo-Animationen: der Server nennt assets/anim/*.glb in /info und liefert sie aus; ohne Ordner bleibt die Liste leer (UAL-Rückfall im Client).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

const opt = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 };
test('/info: anim leer ohne Asset-Ordner, mit Ordner die GLB-Namen; Auslieferung unter /assets/anim', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-anim-'));
  const p1 = await freierPort(), s1 = await starte({ port: p1, leise: true, assetDir: path.join(dir, 'gibtsnicht'), optionen: opt });
  try { assert.deepEqual((await (await fetch(`http://127.0.0.1:${p1}/info`)).json()).anim, []); } finally { await s1.gracefullyShutdown?.(false); }
  fs.mkdirSync(path.join(dir, 'anim')); fs.writeFileSync(path.join(dir, 'anim', 'soldat.glb'), 'x');
  const p2 = await freierPort(), s2 = await starte({ port: p2, leise: true, assetDir: dir, optionen: opt });
  try {
    assert.deepEqual((await (await fetch(`http://127.0.0.1:${p2}/info`)).json()).anim, ['soldat']);
    assert.equal((await fetch(`http://127.0.0.1:${p2}/assets/anim/soldat.glb`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${p2}/assets/anim/lena.glb`)).status, 404);
  } finally { await s2.gracefullyShutdown?.(false); fs.rmSync(dir, { recursive: true, force: true }); }
});
