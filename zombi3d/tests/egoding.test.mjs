// 18.12. Gegenstände in der Ego-Hand (client/egoding.mjs): Ablauf Werfen/Heilen, Abbruch
import test from 'node:test'; import assert from 'node:assert/strict';
const { EgoDing, IN_HAND, WURF_DINGE } = await import('../client/egoding.mjs');
const { GRANATEN_ARTEN } = await import('../gemeinsam/granaten.mjs');

test('Werfen: Granate sichtbar bis zum Abwurf, dann weg; Waffe gesenkt und zurück', () => {
  const d = new EgoDing(); d.werfen('granate', 0.5);
  const a = d.schritt(0.2); assert.ok(a.sichtbar); assert.ok(a.senken > 0.5); assert.ok(a.griffe.L, 'linke Hand hält');
  const b = d.schritt(0.35); assert.equal(b.sichtbar, false, 'nach dem Abwurf nicht mehr in der Hand');
  let n = 0; while (d.schritt(0.05) && n < 100) n++; assert.ok(n < 100); assert.equal(d.an, false);
});
test('Heilen: Spritze in der rechten Hand, Abbruch beendet in höchstens 0,3 s', () => {
  const d = new EgoDing(); d.heilen('spritze', 2); const a = d.schritt(0.5); assert.ok(a.griffe.R && !a.griffe.L);
  d.abbrechen(); let t = 0; while (d.schritt(0.02)) t += 0.02; assert.ok(t <= 0.32, 'Abbruch dauerte ' + t);
  d.heilen('unbekannt', 2); assert.equal(d.an, false, 'ohne Eintrag nichts');
});
test('Wurfarten passen zu den Granatenarten, jede hat einen Eintrag', () => {
  assert.deepEqual(WURF_DINGE, GRANATEN_ARTEN);
  for (const id of [...WURF_DINGE, 'verband', 'medikit', 'spritze']) assert.ok(IN_HAND[id], id);
});
