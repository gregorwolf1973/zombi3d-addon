// 18.12. Gregor: „Türen öffnen und durch Fenster steigen soll ohne E gehen“ (client/autozugang.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoZugang, AUTO, drueckt } from '../client/autozugang.mjs';

const tuer = (o = {}) => ({ id: 'h1', x: 0, z: 0, nx: 0, nz: 1, offen: false, ...o });   // Tür in der Ebene z = 0, außen bei z > 0

test('drueckt: nur wer auf die Fläche zuläuft, von beiden Seiten', () => {
  const t = tuer();
  assert.ok(drueckt(t, 0, 1, 0, -1), 'von außen hinein');
  assert.ok(drueckt(t, 0, -1, 0, 1), 'von innen hinaus');
  assert.ok(!drueckt(t, 0, 1, 0, 1), 'weg davon');
  assert.ok(!drueckt(t, 0, 1, 1, 0), 'daran vorbei');
  assert.ok(!drueckt(t, 0, 1, 0, 0), 'steht still');
});

test('Tür: öffnet beim Hinlaufen einmal je Annäherung, nicht im Vorbeigehen, nicht offene/Safehouse-Fenster', () => {
  const a = new AutoZugang(), t = tuer();
  assert.equal(a.schritt(0.05, { x: 0, z: 2, dx: 0, dz: -1, tuer: t }), null, 'noch zu weit');
  assert.equal(a.schritt(0.05, { x: 0, z: 1, dx: 0, dz: -1, tuer: t })?.art, 'tuer');
  assert.equal(a.schritt(0.05, { x: 0, z: 0.9, dx: 0, dz: -1, tuer: t }), null, 'nur einmal (z. B. verbarrikadiert: eine Meldung)');
  a.schritt(0.05, { x: 0, z: AUTO.weg + 0.5, dx: 0, dz: 1, tuer: t });
  assert.equal(a.schritt(0.05, { x: 0, z: 1, dx: 0, dz: -1, tuer: t })?.art, 'tuer', 'nach dem Weggehen wieder');
  const b = new AutoZugang();
  assert.equal(b.schritt(0.05, { x: 0, z: 1, dx: 1, dz: 0, tuer: t }), null, 'seitlich vorbei');
  assert.equal(b.schritt(0.05, { x: 1.2, z: 0.4, dx: 0, dz: -1, tuer: t }), null, 'neben der Tür an der Wand');
  assert.equal(b.schritt(0.05, { x: 0, z: 1, dx: 0, dz: -1, tuer: tuer({ offen: true }) }), null, 'schon offen');
  assert.equal(b.schritt(0.05, { x: 0, z: -1, dx: 0, dz: 1, tuer: tuer({ fenster: true }) }), null, 'Safehouse-Fenster bleibt bei E');
});

test('Tür: selbst mit E geschlossen bleibt zu, bis man weggeht', () => {
  const a = new AutoZugang(), t = tuer();
  a.zuGemacht(t);
  assert.equal(a.schritt(0.05, { x: 0, z: 1, dx: 0, dz: -1, tuer: t }), null);
  a.schritt(0.05, { x: 0, z: 4, dx: 0, dz: 1, tuer: null });
  assert.equal(a.schritt(0.05, { x: 0, z: 1, dx: 0, dz: -1, tuer: t })?.art, 'tuer');
});

test('Fenster: steigt erst nach AUTO.druck s Laufen dagegen durch, Unterbrechen setzt zurück', () => {
  const a = new AutoZugang(), f = { o: { id: 'f1', x: 0, z: 0, nx: 0, nz: -1 }, a: { e: { art: 'fklettern', id: 'f1' } } };
  const lauf = (s, dz = -1) => { let r = null; for (let t = 0; t < s - 1e-9; t += 0.05) r = a.schritt(0.05, { x: 0, z: 0.8, dx: 0, dz, fenster: f }) ?? r; return r; };
  assert.equal(lauf(AUTO.druck - 0.1), null, 'kurz dagegen: noch nichts');
  assert.equal(lauf(0.1, 1), null, 'abgedreht');
  assert.equal(lauf(AUTO.druck - 0.1), null, 'Zeit beginnt neu');
  assert.equal(lauf(0.2)?.art, 'fenster');
  assert.equal(lauf(1), null, 'dasselbe Fenster erst nach dem Weggehen wieder');
});

test('Hinweis: „Weiterlaufen oder E: …“', () => {
  assert.equal(AutoZugang.hinweis('E: Durchs Fenster klettern · X: Fenster schließen'), 'Weiterlaufen oder E: Durchs Fenster klettern · X: Fenster schließen');
});
