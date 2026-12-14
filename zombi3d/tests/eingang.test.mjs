// Hauseingänge (gemeinsam/eingang.mjs): fest, Anteile, Lichtquellen passen zu den Lampen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { eingaenge, eingangQuellen, LAMPE_ANTEIL, KUEBEL_ANTEIL } from '../gemeinsam/eingang.mjs';
const O = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt/');
const h = JSON.parse(fs.readFileSync(O + 'haeuser_info.json', 'utf8')).haeuser;
test('fest, Anteile ungefähr wie vorgegeben, Kübel nie auf der Lampenseite', () => {
  const e = eingaenge(h); assert.deepEqual(eingaenge(h), e); assert.ok(e.length > 800);
  const l = e.filter(x => x.lampe).length / e.length, k = e.filter(x => x.kuebel).length / e.length;
  console.log('Eingänge', e.length, 'Lampen', l.toFixed(2), 'Kübel', k.toFixed(2)); assert.ok(Math.abs(l - LAMPE_ANTEIL) < 0.06 && Math.abs(k - KUEBEL_ANTEIL) < 0.06);
  for (const x of e) if (x.lampe && x.kuebel) assert.notEqual(x.lampe, x.kuebel);
  assert.equal(eingangQuellen(h).length, e.filter(x => x.lampe).length);
});
