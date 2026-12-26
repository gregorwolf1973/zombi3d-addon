// 26.12. Begrenzte Wegsuche der Kameraden (server/botweg.mjs pfad … grenze): gleiche Antwort wie die volle Suche, unerreichbare Plätze kosten nur noch einen Bruchteil
import test from 'node:test'; import assert from 'node:assert/strict';
import { ladeWelt } from '../server/welt.mjs'; import { BotWeg } from '../server/botweg.mjs'; import { erreichbar } from '../server/botvor.mjs'; import { mulberry32 } from '../gemeinsam/zufall.mjs';
test('erreichbar: mit und ohne Grenze dieselbe Antwort', () => {
  const w = ladeWelt(new URL('../client/welt/', import.meta.url).pathname), weg = new BotWeg(w), r = mulberry32(5); let n = 0, nein = 0, anders = 0, zVoll = 0, zNeu = 0;
  const voll = (l, q) => { if (weg.frei(l.x, l.z, q.x, q.z)) return true; const p = weg.pfad(l.x, l.z, q.x, q.z, 1); if (!p || p.rest > 1.5) return false; let len = 0, a = l; for (const pt of p.punkte) { len += Math.hypot(pt.x - a.x, pt.z - a.z); a = pt; } return len < Math.hypot(q.x - l.x, q.z - l.z) * 2.2 + 12; };
  for (let i = 0; i < 1500; i++) {
    const l = { x: -500 + r() * 900, z: -400 + r() * 800 }, a = r() * 6.283, d = 8 + r() * 25, q = { x: l.x + Math.cos(a) * d, z: l.z + Math.sin(a) * d }; if (w.kollision.blockiert(l.x, l.z, 0.45) || w.kollision.blockiert(q.x, q.z, 0.45)) continue;
    const t = performance.now(), A = voll(l, q), t1 = performance.now(), B = erreichbar({ bots: { weg } }, l, q); zVoll += t1 - t; zNeu += performance.now() - t1; n++; if (!A) nein++; if (A !== B) anders++;
  }
  assert.ok(n > 500 && nein > 50, `${n}/${nein}`); assert.ok(anders <= 2, `${anders} von ${n} anders`); assert.ok(zNeu < zVoll * 0.6, `${zNeu.toFixed(0)} statt ${zVoll.toFixed(0)} ms`);
});
