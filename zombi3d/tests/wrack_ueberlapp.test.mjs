// 13.12. Gregor: „Auto steht in Transporter“ – ein Wrack aus dem Spielstand liegt dort, wo ein heiles Auto auf seinem Platz steht: das Auto rückt weiter
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autosAusWracks } from '../server/weltstand.mjs';

test('heiles Auto rückt aus einem Wrack heraus, andere bleiben stehen', () => {
  const auto = (k, art, x, z, w, extra = {}) => ({ k, art, x, z, w, l: art === 'sprinter' ? 5.93 : 4.4, b: art === 'sprinter' ? 2 : 1.8, insassen: [], ...extra });
  const wrack = auto(0, 'opel', 0, 0, 0.3, { platt: true }), sprinter = auto(1, 'sprinter', 0.5, 0.8, 0), fern = auto(2, 'golf', 30, 0, 0);
  const liste = [wrack, sprinter, fern], frei = (x, z) => !liste.some(f => f !== sprinter && Math.hypot(f.x - x, f.z - z) < 2.6);
  const r = { fahr: { liste, aktivieren() {} }, welt: { kollision: { blockiert: (x, z) => !frei(x, z), hind: { liste: [], versetze() {} } /* 22.12. Schleppzug: fahrzeugFrei liest den Partner */ } } };
  assert.equal(autosAusWracks(r), 1);
  assert.ok(Math.hypot(sprinter.x - wrack.x, sprinter.z - wrack.z) > 3, 'Sprinter steht neben dem Wrack: ' + sprinter.x + ' ' + sprinter.z);
  assert.equal(sprinter.w, 0, 'Richtung bleibt'); assert.deepEqual([fern.x, fern.z], [30, 0]); assert.deepEqual([wrack.x, wrack.z], [0, 0]);
});
