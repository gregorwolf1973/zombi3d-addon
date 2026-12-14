// 0.99.261 Gregor 14.12.: „Nachts will ich einen Mond, der genau wie die Sonne wandert. Halbmond. Wolken auch nachts, wenn weniger Wolken sind hellere Nacht,
// wenn mehr sind, dunklere Nacht.“ (gemeinsam/tageszeit.mjs mondstand/wolkenNacht/sichtDunkel, gemeinsam/himmel.mjs himmelBild) – Bild UND Sicht der KI
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { licht, mondstand, zeitCfg, sichtDunkel, wolkenNacht } from '../gemeinsam/tageszeit.mjs';
import { himmelBild } from '../gemeinsam/himmel.mjs';
import { LAGEN } from '../gemeinsam/wetter.mjs';

const C = zeitCfg({});
test('Mond: Aufgang im Osten mitten in der Abenddämmerung, Süden um Mitternacht herum, Untergang im Westen mitten in der Morgendämmerung', () => {
  const auf = mondstand(21.25, C), mitte = mondstand(1.75, C), unter = mondstand(6.25, C);
  assert.ok(Math.abs(auf.hoehe) < 0.02 && auf.richtung[0] > 0.9, 'Osten (+x), am Horizont');
  assert.ok(mitte.hoehe > 0.9 && mitte.richtung[2] > 0.5 && Math.abs(mitte.richtung[0]) < 0.1, 'hoch im Süden (+z)');
  assert.ok(Math.abs(unter.hoehe) < 0.02 && unter.richtung[0] < -0.9, 'Westen');
  assert.ok(mondstand(15, C).hoehe < 0, 'tags unter dem Horizont');
  // stetig: kein Sprung der Lichtrichtung in der Nacht
  let vor = licht(22, C).richtung;
  for (let h = 22.05; h < 29.5; h += 0.05) { const r = licht(h % 24, C).richtung; assert.ok(Math.hypot(r[0] - vor[0], r[1] - vor[1], r[2] - vor[2]) < 0.03, 'stetig bei ' + h.toFixed(2)); vor = r; }
  // Halbmond: die helle Seite zeigt am Himmel zur versunkenen Sonne (abends nach Westen, morgens nach unten/Osten der Bahn entgegen)
  const abends = mondstand(23, C), morgens = mondstand(4.5, C); assert.ok(abends.hell[0] < -0.5, 'abends hell nach Westen'); assert.ok(morgens.hell[0] < 0 && morgens.hell[1] < 0, 'morgens ebenso nach Westen unten (zunehmender Halbmond)');
  assert.ok(Math.abs(Math.hypot(...abends.hell) - 1) < 1e-9);
});

test('Wolken machen die Nacht heller oder dunkler; der Mond scheint kaum durch die Decke; am Tag ohne Wirkung', () => {
  const klar = licht(2, C, LAGEN.klar), bed = licht(2, C, LAGEN.bedeckt), trueb = licht(2, C, LAGEN.trueb), ohne = licht(2, C);
  assert.ok(klar.hemiI > ohne.hemiI && ohne.hemiI > bed.hemiI && bed.hemiI > trueb.hemiI, 'Himmelslicht: klar > ohne Angabe > bedeckt > trüb');
  assert.ok(klar.sonnenI > bed.sonnenI && bed.sonnenI > trueb.sonnenI, 'Mondlicht');
  assert.ok(klar.nebelF > trueb.nebelF, 'Sichtweite (Nebel) nachts bei Wolken kürzer');
  assert.ok(trueb.hemiI >= 0.12 - 1e-9, 'nie ganz schwarz');
  assert.deepEqual(licht(13, C, LAGEN.trueb).hemiI, licht(13, C).hemiI, 'am Tag gleich');
  assert.equal(wolkenNacht(undefined), 0);
  assert.ok(sichtDunkel(1, LAGEN.klar) < 1 && sichtDunkel(1, LAGEN.trueb) > 1 && sichtDunkel(1, LAGEN.trueb) <= 1.12 && sichtDunkel(0, LAGEN.trueb) === 0, 'Sicht der KI');
});

test('Wolken auch nachts sichtbar, mit Mond heller als der Himmel', () => {
  const l = licht(1, C, 0.3), b = himmelBild(l);
  assert.ok(b.wolken > 0.45, 'nachts sichtbar: ' + b.wolken.toFixed(2));
  assert.ok(b.farbe.every((v, i) => v > l.himmel[i]), 'heller als der Nachthimmel');
  const ohneMond = himmelBild({ ...l, mondSicht: 0 }); assert.ok(ohneMond.farbe[0] < b.farbe[0], 'ohne Mondlicht dunkler');
});
