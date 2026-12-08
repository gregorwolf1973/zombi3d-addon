// E8: Qualitätsregler (automatische Grafikstufe) und Animations-Detailstufe der Zombies – reine Logik aus client/qualitaetsregler.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualitaetsRegler, AUTO_STUFEN, AUTO_START, festStufe, stufenText, animRate, VOLL_N } from '../client/qualitaetsregler.mjs';
import { QUALITAET, VORGABE } from '../client/einstellungen.mjs';

// sek Sekunden mit fester Bildrate laufen lassen; gibt die Wechsel zurück
function laufen(r, fps, sek) { const w = []; for (let t = 0; t < sek; t += 1 / fps) { const n = r.messen(1 / fps); if (n !== null) w.push(n); } return w; }

test('Regler: bleibt bei guter Bildrate, regelt unter 40 FPS stufenweise herunter', () => {
  const r = new QualitaetsRegler(6, 1);
  assert.deepEqual(laufen(r, 50, 60), [], '50 FPS: weder runter noch hoch');
  const w = laufen(r, 30, 7);
  assert.deepEqual(w, [2], 'nach gut 3 s unter 40 FPS genau eine Stufe');
  assert.deepEqual(laufen(r, 30, 60).at(-1), 5, 'dauerhaft langsam: bis zur untersten Stufe');
  assert.deepEqual(laufen(r, 20, 30), [], 'unterste Stufe: kein weiterer Wechsel');
});

test('Regler: kurze Einbrüche und Aussetzer zählen nicht', () => {
  const r = new QualitaetsRegler(6, 1);
  laufen(r, 60, 5);
  for (let i = 0; i < 10; i++) { assert.deepEqual(laufen(r, 25, 1.5), [], '1,5 s langsam reicht nicht'); laufen(r, 60, 4); }
  assert.equal(r.messen(3), null); assert.equal(r.messen(0), null); assert.equal(r.messen(NaN), null);   // Tab im Hintergrund, unsinnige Werte
  for (let i = 0; i < 30; i++) r.messen(0.8);   // lauter lange Aussetzer (Nachladen): kein Wechsel
  assert.equal(r.stufe, 1);
});

test('Regler: bei Reserve vorsichtig hoch, Pendeln wird gedämpft', () => {
  const r = new QualitaetsRegler(6, 3);
  assert.deepEqual(laufen(r, 60, 10), [], 'vor Ablauf der Wartezeit kein Hochschalten');
  assert.deepEqual(laufen(r, 60, 8), [2], 'nach gut 12 s über 55 FPS eine Stufe hoch');
  const vorher = r.hochNach;
  assert.deepEqual(laufen(r, 30, 8), [3], 'gleich wieder zu langsam: zurück');
  assert.equal(r.hochNach, vorher * 2, 'Wartezeit fürs nächste Hochschalten verdoppelt');
  assert.deepEqual(laufen(r, 60, 20), [], 'nach 20 s noch kein neuer Versuch');
  assert.deepEqual(laufen(r, 60, 10), [2], 'nach der doppelten Wartezeit schon');
  for (let i = 0; i < 12; i++) { laufen(r, 30, 8); laufen(r, 60, r.hochNach + 5); }
  assert.ok(r.hochNach <= 300, 'Wartezeit begrenzt');
  const o = new QualitaetsRegler(6, 0); assert.deepEqual(laufen(o, 120, 60), [], 'oberste Stufe: nicht höher');
});

test('Regler: Startstufe wird begrenzt (auch bei Unsinn aus dem Speicher)', () => {
  assert.equal(new QualitaetsRegler(6, 99).stufe, 5); assert.equal(new QualitaetsRegler(6, -3).stufe, 0); assert.equal(new QualitaetsRegler(6, 'x').stufe, 0);
  assert.equal(new QualitaetsRegler().stufe, AUTO_START);
});

test('Stufen: nach unten nie teurer, Vorgabe ist Automatik, feste Stufen bleiben', () => {
  for (let i = 1; i < AUTO_STUFEN.length; i++) {
    const a = AUTO_STUFEN[i - 1], b = AUTO_STUFEN[i];
    for (const k of ['pixel', 'sicht', 'schattenKarte', 'gras', 'radius', 'effekte', 'anim', 'vollN', 'schattenN']) assert.ok(b[k] <= a[k], `Stufe ${i}: ${k} steigt nicht`);
    assert.ok(b.schattenTakt === 0 || b.schattenTakt >= a.schattenTakt, `Stufe ${i}: Schatten nicht häufiger`);
    assert.ok(a.schattenTakt !== 0 || b.schattenTakt === 0, 'ruhende Schatten kommen weiter unten nicht zurück');
  }
  assert.deepEqual({ pixel: AUTO_STUFEN[AUTO_START].pixel, sicht: AUTO_STUFEN[AUTO_START].sicht }, { pixel: QUALITAET.mittel.pixel, sicht: QUALITAET.mittel.sicht }, 'Start = bisheriges „mittel“');
  assert.equal(VORGABE.qualitaet, 'auto');
  assert.equal(festStufe(QUALITAET.niedrig).schattenN, 0); assert.equal(festStufe(QUALITAET.hoch).schattenTakt, 1); assert.equal(festStufe(QUALITAET.hoch).gras, 1);
  assert.equal(stufenText('auto', 0), 'Auto 6/6'); assert.equal(stufenText('auto', 5), 'Auto 1/6'); assert.equal(stufenText('mittel', 0), 'Mittel');
});

test('Animations-Detailstufe: nächste voll, ferne seltener, außerhalb des Sichtkegels gar nicht', () => {
  assert.equal(animRate(0, 5, true, true), 1); assert.equal(animRate(VOLL_N - 1, 20, true, false), 1);
  assert.equal(animRate(VOLL_N, 20, true, false), 2, 'nah, aber nicht unter den nächsten: jedes 2. Bild');
  assert.equal(animRate(3, 40, true, false), 2); assert.equal(animRate(3, 100, true, false), 4); assert.equal(animRate(3, 130, true, false), 0);
  assert.equal(animRate(0, 3, false, false), 0, 'hinter der Kamera ohne Schatten: ruht');
  assert.equal(animRate(0, 3, false, true), 4, 'Schattenwerfer außerhalb des Bildes: langsam weiter');
  assert.equal(animRate(0, 20, true, false, 0.5), 2, 'niedrige Grafikstufe: Entfernungen schrumpfen'); assert.equal(animRate(7, 5, true, false, 1, 6), 2);
});

test('0.98.0 Stufen tragen die Nachbearbeitung (nach): niedrig 0, mittel 1, hoch 2', () => {
  assert.deepEqual([QUALITAET.niedrig.nach, QUALITAET.mittel.nach, QUALITAET.hoch.nach], [0, 1, 2]);
  assert.equal(AUTO_STUFEN[AUTO_START].nach, QUALITAET.mittel.nach, 'Start der Automatik = mittel');
});
