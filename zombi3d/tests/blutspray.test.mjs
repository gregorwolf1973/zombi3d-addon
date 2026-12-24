// 24.12. (Gregor: „echtere Blutspritzer und Blutwolke beim Treffer“): client/blutspray.mjs, Flugrichtung in 'zt'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { flugRichtung } from '../gemeinsam/regeln.mjs';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });

test('Flugrichtung: vom Schützen zum Getroffenen', () => {
  const w = flugRichtung(10, 5, 10, 25) / 100; assert.ok(Math.abs(Math.sin(w)) < 0.01 && Math.cos(w) > 0.99);
  const q = flugRichtung(0, 0, 8, 0) / 100; assert.ok(Math.sin(q) > 0.99);
});

test('Treffer: Fächer am Austritt, Wolke zieht in Schussrichtung und vergeht, Tropfen landen', async () => {
  const { BlutSpray, BLUT } = await import('../client/blutspray.mjs'), B = new BlutSpray({ add() {} }); let gelandet = 0; B.landen = () => gelandet++;
  const art = t => { const aus = []; for (let k = 0; k < B.n; k++) if (B.leben[k] > 0 && B.art[k * 4 + 1] === t) aus.push([B.ort[k * 3], B.ort[k * 3 + 1], B.ort[k * 3 + 2]]); return aus; };
  B.treffer(0, 1.3, 0, 1, 0, 0, 1);
  assert.equal(art(BLUT.FAECHER).length, 2, 'Austritt und Rückspritzer'); assert.ok(art(BLUT.FAECHER)[0][0] > 0 && art(BLUT.FAECHER)[1][0] < 0); assert.ok(art(BLUT.WOLKE).length >= 3 && art(BLUT.TROPFEN).length >= 10);
  for (let i = 0; i < 25; i++) B.aktualisieren(0.02);
  assert.equal(art(BLUT.FAECHER).length, 0, 'der Fächer steht nur einen Wimpernschlag'); const w = art(BLUT.WOLKE); assert.ok(w.length >= 3, 'die Wolke steht noch'); assert.ok(w.reduce((s, p) => s + p[0], 0) / w.length > 0.3, 'hinter dem Getroffenen');
  for (let i = 0; i < 100; i++) B.aktualisieren(0.02);
  assert.equal(art(BLUT.WOLKE).length + art(BLUT.TROPFEN).length, 0, 'nach 2,5 s ist alles weg'); assert.ok(gelandet > 0, 'Tropfen hinterlassen Flecken'); assert.equal(B.netz.visible, false);
  for (let i = 0; i < 60; i++) B.treffer(0, 1.3, 0, 1, 0, 0, 3); assert.ok(B.leben.every(Number.isFinite), 'Dauerfeuer überschreibt den ältesten');
});
