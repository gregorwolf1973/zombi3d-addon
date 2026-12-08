// 0.99.23 Paket 3 (Gregor)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { funkZeigen, funkWichtig, FUNK_UMKREIS } from '../gemeinsam/funkfilter.mjs';
import { funkSenden } from '../server/funksenden.mjs';

test('Funkfilter: alles / wichtig (wichtige immer, sonst nur mit Ort im Umkreis) / aus; Nicht-Funk immer', () => {
  const gross = '📻 Funk: „Achtung, Großangriff! Feind greift mit Panzern und Infanterie an 3 Stellen der Linie an!“', klein = '📻 Funk: „Streife 2: Feindkontakt! Ende.“';
  assert.ok(funkWichtig(gross) && !funkWichtig(klein));
  assert.ok(funkZeigen(gross, 'wichtig') && funkZeigen(gross, 'wichtig', 5000));
  assert.ok(!funkZeigen(klein, 'wichtig'), 'ohne Ort: aus'); assert.ok(funkZeigen(klein, 'wichtig', FUNK_UMKREIS - 1)); assert.ok(!funkZeigen(klein, 'wichtig', FUNK_UMKREIS + 1));
  assert.ok(funkZeigen(klein, 'alles') && !funkZeigen(gross, 'aus'));
  for (const t of ['📻 Artillerie: „Lade nach – feuerbereit in 3 Minuten.“', '📻 Gregor hat Hilfe gerufen: Der Bus kommt', 'Bot-Modus an']) assert.ok(funkZeigen(t, 'aus'), t);
  const gesendet = []; const c = { send: (n, m) => gesendet.push([n, m]) };
  funkSenden(c, klein, { x: 10.4, z: -3.6 }); funkSenden(c, gross);
  assert.deepEqual(gesendet, [['funk', [klein, 10, -4]], ['meldung', gross]]);
});
