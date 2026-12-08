// 0.60.0 Helden in der Verwaltung abwählbar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ausOptionen } from '../server/einstellungen.mjs';
import { HELDEN_STANDARD, HELDEN_NAMEN, heldenErlaubt } from '../gemeinsam/regeln.mjs';

test('abgewählte Helden fehlen in der Auswahl; ist keiner übrig, gelten alle', () => {
  assert.deepEqual(ausOptionen({}).heldenAus, []);
  const e = ausOptionen({ helden_aus: ['susi', 'kai'] });
  assert.deepEqual([...e.heldenAus].sort(), ['kai', 'susi']);
  const l = heldenErlaubt(e.heldenAus); assert.ok(!l.includes('susi') && !l.includes('kai') && l.length === HELDEN_STANDARD.length - 2);
  assert.equal(heldenErlaubt(HELDEN_STANDARD).length, HELDEN_STANDARD.length);
  assert.ok(HELDEN_STANDARD.every(n => HELDEN_NAMEN[n]));
});
