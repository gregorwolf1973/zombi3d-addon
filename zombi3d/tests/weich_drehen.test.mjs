import test from 'node:test'; import assert from 'node:assert/strict';
import { weichDrehen, DREH } from '../client/soldatlogik.mjs';
test('11.12. Blick dreht weich: sanfter Anlauf, höchstens eine halbe Drehung je Sekunde, kein Überschwingen, kurzer Weg', () => {
  const e = {}, dt = 1 / 60; assert.equal(weichDrehen(e, 0, dt), 0);
  let alt = 0, max = 0, erster = null;
  for (let i = 0; i < 180; i++) { const b = weichDrehen(e, Math.PI * 0.9, dt), s = b - alt; erster ??= s; max = Math.max(max, s); assert.ok(b <= Math.PI * 0.9 + 1e-9); alt = b; }
  assert.ok(erster < 0.01 && max <= DREH.max * dt + 1e-9, `${erster} ${max}`);
  assert.ok(Math.abs(alt - Math.PI * 0.9) < 0.01, 'angekommen ' + alt);
  const k = { lb: 3, dv: 0 }; assert.ok(weichDrehen(k, -3, dt) > 3, 'über ±π den kurzen Weg');
});
import { kopfSoll, kopfNach, KOPF } from '../client/soldatlogik.mjs';
test('11.12. Kopf: führt beim Drehen, schaut zum Feind, nie nach hinten, höchstens 70°', () => {
  assert.equal(kopfSoll({ koerper: 0, ziel: 3 }), KOPF.max);
  assert.ok(Math.abs(kopfSoll({ koerper: 0, ziel: 0, feind: 0.8 }) - 0.8) < 1e-9);
  assert.equal(kopfSoll({ koerper: 0, ziel: 0, feind: 3 }), 0);
  for (let t = 0; t < 60; t += 0.5) assert.ok(Math.abs(kopfSoll({ koerper: 0, ziel: 0, schaut: true, zeit: t, saat: 5 })) <= KOPF.max);
  const e = {}; assert.ok(Math.abs(kopfNach(e, 1, 1 / 60)) <= KOPF.tempo / 60 + 1e-9);
});
