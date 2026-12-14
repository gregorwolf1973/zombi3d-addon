// 13.12. Laubkarte je Kachel (gemeinsam/laubkarte.mjs): Dichte unter Laubbäumen, Fahrbahnabstand, Wandabstand
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laubKachel, laubQuelle, LAUB_RAND } from '../gemeinsam/laubkarte.mjs';
import { dekodieren } from '../gemeinsam/bodenkarte.mjs';

const t = { x0: 0, z0: 0, ka: 100 };
const strassen = { strassen: [{ t: 'residential', b: 6, gl: 2, gr: 2, p: [-50, 50, 150, 50] }], parken: [] };
const bei = (k, x, z, c) => { const n = k.fenster.n, i = Math.floor((x - k.fenster.x0) / k.fenster.px), j = Math.floor((z - k.fenster.z0) / k.fenster.px); return k.daten[(j * n + i) * 4 + c]; };
test('Baumdichte: Laubbaum voll, Kiefer fast nichts, nach außen weich', () => {
  const art = (x) => (x < 50 ? 0 : 5), q = laubQuelle([[30, 20, 14], [70, 20, 14]], art);
  const k = laubKachel({ strassen, quelle: q, halb: 400, t });
  assert.equal(k.fenster.n, 100 + 2 * LAUB_RAND);
  assert.ok(bei(k, 30.5, 20.5, 0) > 240, 'unter dem Laubbaum: ' + bei(k, 30.5, 20.5, 0));
  assert.ok(bei(k, 70.5, 20.5, 0) < 40, 'unter der Kiefer: ' + bei(k, 70.5, 20.5, 0));
  const a = bei(k, 30.5, 23.5, 0), b = bei(k, 30.5, 26.5, 0), c = bei(k, 30.5, 45.5, 0);
  assert.ok(a > b && b > c && c < 5, `fällt nach außen ab: ${a} ${b} ${c}`);
});
test('Abstände: Fahrbahn negativ drinnen, Wand ≥ 0', () => {
  const k = laubKachel({ strassen, quelle: new Float32Array(0), ringe: [[[20, 10], [30, 10], [30, 20], [20, 20]]], zaeune: [[0, 1.5, 60, 0, 60, 30]], halb: 400, t });
  assert.ok(dekodieren(bei(k, 40.5, 50.5, 1)) < -2.3, "Fahrbahnmitte");
  assert.ok(dekodieren(bei(k, 40.5, 40.5, 1)) > 2, 'neben der Straße');
  assert.ok(dekodieren(bei(k, 25.5, 5.5, 3)) > 4 - 0.1 - 1 && dekodieren(bei(k, 25.5, 9.5, 3)) < 1.1, 'Hauswand');
  assert.ok(dekodieren(bei(k, 60.5, 15.5, 3)) < 0.6, 'Zaun');
  assert.ok(dekodieren(bei(k, 45.5, 25.5, 3)) > 3.9, 'weit weg');
});
test('Bäume vom Nachbarn ragen herein', () => {
  const k = laubKachel({ strassen, quelle: laubQuelle([[-3, 50, 14]], () => 0), halb: 400, t });
  assert.ok(bei(k, 0.5, 50.5, 0) > 100, 'Krone reicht über den Kachelrand');
});
