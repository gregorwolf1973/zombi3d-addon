// 0.99.35 Gregor 7.12.: Bildrate begrenzen – die Automatik der Grafikstufe hält die Grenze mit der besten Stufe, statt bei 30 Bildern/s herunterzuschalten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualitaetsRegler } from '../client/qualitaetsregler.mjs';
import { VORGABE } from '../client/einstellungen.mjs';

const lauf = (R, fps, s) => { let n = null; for (let t = 0; t < s; t += 1 / fps) { const m = R.messen(1 / fps); if (m !== null) n = m; } return R.stufe; };

test('Vorgabe: keine Begrenzung', () => assert.equal(VORGABE.bildrate, 0));
test('ohne Grenze: 30 Bilder/s schalten herunter', () => { const R = new QualitaetsRegler(5, 2); assert.ok(lauf(R, 30, 10) > 2); });
test('Grenze 30: gehaltene 30 Bilder/s schalten hinauf, 22 herunter, Grenze aus stellt die Vorgabe wieder her', () => {
  const R = new QualitaetsRegler(5, 2); R.grenze(30);
  assert.ok(lauf(R, 30, 40) < 2, 'hinauf'); const s = R.stufe;
  assert.ok(lauf(R, 22, 10) > s, 'herunter');
  R.grenze(0); assert.equal(R.o.runterFps, 40); assert.equal(R.o.hochFps, 55);
});
test('Grenze 60 ändert nichts an den Schwellen', () => { const R = new QualitaetsRegler(5, 2); R.grenze(60); assert.equal(R.o.runterFps, 40); assert.equal(R.o.hochFps, 55); });
