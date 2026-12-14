// 12.12. Haselsträucher in der Stadt (gemeinsam/baeume.mjs haselMarkieren): 3–4 m hoch, Hindernis nur für Fußgänger,
// Fahrzeuge, Schüsse und Blicke gehen hindurch; Explosion → kahl (Gerippe bleibt), Fahrzeug → platt (server/zerstoerung.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ladeWelt } from '../server/welt.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { HASEL } from '../gemeinsam/baeume.mjs';
import { WELT_ORDNER } from './hilfe.mjs';

const welt = ladeWelt(WELT_ORDNER), kol = welt.kollision;
const hasel = [...kol.baeume.keys()].filter(k => kol.baumHasel[k]);

test('Hasel: viele Stadtbäume, 3–4 m, Wald bleibt', () => {
  assert.ok(hasel.length > 1000 && hasel.length < kol.baeume.length * 0.6, `Hasel ${hasel.length} von ${kol.baeume.length}`);
  for (const k of hasel) assert.ok(kol.baeume[k][2] >= HASEL.hMin && kol.baeume[k][2] <= HASEL.hMax, 'Höhe ' + kol.baeume[k][2]);
});

test('Hasel: Fußgänger stoßen an, Fahrzeuge, Schüsse und Blicke nicht', () => {
  const k = hasel.find(k => kol.baeumeBei(kol.baeume[k][0], kol.baeume[k][1], 4).length === 1), [x, z] = kol.baeume[k];
  assert.equal(kol.baumTrifft(x, z, 0.3), true, 'Fußgänger');
  assert.equal(kol.baumTrifft(x, z, 0.3, false, true), false, 'Fahrzeug');
  assert.equal(kol.baumStrahl(x - 3, z, x + 3, z), 1, 'Schuss/Blick');
});

test('Hasel: Granate macht kahl, Fahrzeug walzt platt (bleibt gespeichert)', () => {
  const gesendet = [], raum = { welt, einst: { fahr: { zerst: { baeume: true, loecher: true, lochBreite: 2.5 } } }, broadcast: (a, m) => gesendet.push([a, m]) };
  const z = new ZerstoerSystem(raum);
  const k = hasel[0], [x, y] = kol.baeume[k];
  const aus = z.sprengen(x, y, 0, null, null, 3);
  assert.ok(aus.k?.includes(k) && z.kahl.has(k), 'kahl');
  assert.equal(aus.b.length, 0, 'kein großer Baum fällt bei Radius 0');
  assert.ok(!kol.baumWeg[k], 'Gerippe steht noch');
  const n = z.haselWalzen(x, y, 1, 0, 3, 1.4, 0);
  assert.equal(n, 1); assert.ok(z.platt.has(k) && kol.baumWeg[k], 'platt und weg');
  assert.ok(gesendet.some(([a, m]) => a === 'wz' && m.p?.includes(k)), 'gemeldet');
});
