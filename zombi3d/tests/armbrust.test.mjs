// 0.54.0 Armbrust: ein Bolzen je Schuss, fast lautlos, der Bolzen bleibt liegen; Superuser füllt auch Bolzen auf
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAFFEN, MUNITIONSARTEN, WAFFEN_ID } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE, munitionsItem } from '../gemeinsam/gegenstaende.mjs';
import { FUNDTABELLEN } from '../server/fundtabellen.mjs';

test('Armbrust: Waffe, Bolzen und Funde passen zusammen', () => {
  const w = WAFFEN.armbrust;
  assert.equal(w.magazin, 1); assert.ok(w.laerm < 10, 'fast lautlos'); assert.ok(w.schaden * 2 >= 100, 'Kopfschuss tötet');
  assert.ok(MUNITIONSARTEN.includes(w.munition) && WAFFEN_ID.includes('armbrust'));
  assert.equal(GEGENSTAENDE[munitionsItem(w.munition)].name, 'Bolzen'); assert.equal(GEGENSTAENDE.armbrust.typ, 'waffe');
  for (const m of MUNITIONSARTEN) assert.ok(WAFFEN[m] || Object.values(WAFFEN).some(w => w.munition === m), 'je Munitionsart eine Waffe (Anzeige, Superuser): ' + m);   // rakete → RPG-7/Panzerfaust, vog25 → GP-30
  assert.ok(FUNDTABELLEN.haus.includes('armbrust') && FUNDTABELLEN.haus.includes('mun_armbrust'));
});
