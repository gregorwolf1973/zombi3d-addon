// 21.12. Gregor: „Das Rohr des Panzerturms sollte ein Hindernis sein.“ (gemeinsam/rohr.mjs, gemeinsam/hindernisse.mjs rohrTrifft, gemeinsam/kollision.mjs blockiert)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { rohrStrecke, ROHR_R } from '../gemeinsam/rohr.mjs';
import { TURM } from '../gemeinsam/fahrzeuge.mjs';

const STEH = null, GEDUCKT = { nied: true, geduckt: true }, LIEGT = { liegt: true }, STEIGEN = { steig: 2, nied: true };
// Leopard bei (0, 0), Richtung +z; boden/y0: Höhe des Bodens unter der Figur und am Fahrzeug
function welt(art = 'leopard', boden = 0, y0 = 0) {
  const k = new Kollision([], 2000, []); k.setzeAutos([{ x: 0, z: 0, w: 0, art }]); k.rohrBoden = () => boden; k.rohrY0 = () => y0; k.erdwerke = {};
  return k;
}
const richte = (k, turm, rohr) => k.hind.turmSetzen(0, turm, rohr);

test('Rohrstrecke: Mündung wie gemeinsam/kanone.mjs muendung', () => {
  const T = TURM.leopard, s = rohrStrecke('leopard', 0, 0, 0, 0, 0, 0);
  assert.ok(Math.abs(s.z0 - (T.vor + T.zapfenVor)) < 1e-9 && Math.abs(s.z1 - (T.vor + T.zapfenVor + T.muendung)) < 1e-9 && s.y0 === T.zapfenHoch && s.y1 === T.zapfenHoch);
});

test('Rohr waagerecht in 2,0 m Höhe: frei (Unterkante über 1,8 m)', () => {
  const k = welt(); richte(k, 0, 0);
  assert.equal(k.blockiert(0, 4.4, 0.3, 0, STEH), false);
});

test('Rohr gesenkt, Unterkante 1,3–1,8 m: stehend gesperrt, geduckt und liegend frei', () => {
  const k = welt(); richte(k, 0, -0.14);   // Mündung: 2,03 − 4,25 · sin 0,14 = 1,44 m Mitte, Unterkante 1,30 m
  assert.equal(k.blockiert(0, 3.5, 0.3, 0, STEH), true, 'stehend');
  assert.equal(k.blockiert(0, 3.5, 0.3, 0, { nied: true }), true, 'gehend');
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, GEDUCKT), false, 'geduckt unter der Mündung (Unterkante 1,3 m)');
  assert.equal(k.blockiert(0, 3.5, 0.3, 0, LIEGT), false, 'liegend');
  assert.equal(k.blockiert(0, 3.5, 0.3, 0, STEIGEN), true, 'drüber steigen geht erst unter 1,3 m');
  assert.equal(k.blockiert(2.0, 3.5, 0.3, 0, STEH), false, 'daneben frei');
});

test('Rohr tief, Unterkante unter 1,3 m: nur drüber (Steigen), geduckt nicht, liegend darunter', () => {
  const k = welt(); richte(k, 0, -0.3);   // Mündung auf 0,77 m, Unterkante 0,63 m
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEH), true);
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, GEDUCKT), true, 'geduckt reicht nicht');
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEIGEN), false, 'hinübersteigen');
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, LIEGT), false, 'kriechend darunter (Unterkante ≥ 0,4 m)');
  const k2 = welt(); richte(k2, 0, -0.5);   // Mündung 2,03 − 2,04 = 0 m: Rohr am Boden
  assert.equal(k2.blockiert(0, 4.7, 0.3, 0, LIEGT), true, 'liegend gegen das Rohr am Boden');
});

test('Turm drehen: die Sperre wandert mit', () => {
  const k = welt(); richte(k, 0, -0.3);
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEH), true); assert.equal(k.blockiert(4.7, -0.44, 0.3, 0, STEH), false);
  richte(k, Math.PI / 2, -0.3);   // Turm nach rechts (+x)
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEH), false, 'alte Stelle frei'); assert.equal(k.blockiert(4.7, -0.44, 0.3, 0, STEH), true, 'neue Stelle gesperrt');
  richte(k, Math.PI, -0.3);   // nach hinten über das Heck
  assert.equal(k.blockiert(0, -5.5, 0.3, 0, STEH), true); assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEH), false);
});

test('Höhe zählt über dem Boden der Figur (Panzer in der Grube: Rohr knapp über dem Rand)', () => {
  const k = welt('leopard', 0, -1.3); richte(k, 0, 0);   // Rohrachse 0,73 m über dem Gelände, Unterkante 0,59 m
  assert.equal(k.blockiert(0, 4.5, 0.3, 0, STEH), true); assert.equal(k.blockiert(0, 4.5, 0.3, 0, STEIGEN), false);
  const h = welt('leopard', 1.0, 0); richte(h, 0, 0);   // Figur steht auf einem 1 m hohen Wall: Unterkante 0,89 m
  assert.equal(h.blockiert(0, 4.5, 0.3, 0, STEH), true); assert.equal(h.blockiert(0, 4.5, 0.3, 0, STEIGEN), false);
  const g = welt('leopard', -1.0, 0); richte(g, 0, 0);   // Figur im Graben, 1 m tiefer: Unterkante 2,9 m
  assert.equal(g.blockiert(0, 4.5, 0.3, 0, STEH), false);
});

test('Fahrzeuge fahren unter dem Rohr durch; das eigene Fahrzeug (ohne) stört sich nicht', () => {
  const k = welt(); richte(k, 0, -0.3);
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, { fahrzeug: true, panzer: false }), false);
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, { panzer: true }), false);
});

test('abgesprengter Turm: kein Rohr mehr', () => {
  const k = welt(); richte(k, 0, -0.3); k.setzeTurm(0, { x: 20, z: 20, r: 1.5, h: 1 });
  assert.equal(k.blockiert(0, 4.7, 0.3, 0, STEH), false);
});

test('Marder, Rohrachse 2,6 m: kein Hindernis, auch nicht gesenkt', () => {
  const k = welt('marder'); richte(k, 0, 0); assert.equal(k.hind.rohrTrifft(0, 1.4, 0.3, null, () => 0, () => 0, null), false);
  richte(k, 0, -0.17); assert.equal(k.hind.rohrTrifft(0, 1.4, 0.3, null, () => 0, () => 0, null), false);
});

test('Laufen quer zum gesenkten Rohr: stehend aufgehalten, mit Leertaste hinüber, geduckt (Schleichen) bei 1,3–1,8 m darunter durch', () => {
  // von links (x = −3) nach rechts bei z = 4; „quert“ = auf die andere Seite der Rohrachse (x > 0) gekommen, solange die Rohrstrecke (z 0,6 … 4,85) dort verläuft
  const quert = (k, e, n = 40) => { const s = { x: -3, z: 4, blick: 0, anim: 'stehen', ebene: 0 }; for (let i = 0; i < n; i++) { bewegeSpieler(s, { dx: 1, dz: 0, s: 0, b: 0, d: 0.1, ...e }, k); if (s.x > 0.05) return s.z > 0.6 && s.z < 4.85; } return false; };
  const tief = welt(); richte(tief, 0, -0.3);   // dort Unterkante 0,9 m
  assert.equal(quert(tief, {}, 15), false, 'stehend aufgehalten');
  assert.equal(quert(tief, {}), true, 'wer 0,3 s dagegen läuft, steigt hinüber (wie bei niedrigen Möbeln)');
  assert.equal(quert(tief, { sp: 1 }), true, 'Leertaste: drüber');
  assert.equal(quert(tief, { s: 3 }), false, 'geduckt reicht bei 0,9 m nicht');
  assert.equal(quert(tief, { s: 2 }, 150), true, 'kriechend darunter (Unterkante ≥ 0,4 m)');
  const mittel = welt(); richte(mittel, 0, -0.14);   // dort Unterkante 1,4 m
  assert.equal(quert(mittel, {}), false, 'stehend gesperrt');
  assert.equal(quert(mittel, { sp: 1 }), false, 'über 1,3 m nicht zu übersteigen');
  assert.equal(quert(mittel, { s: 3 }), true, 'geduckt frei');
  assert.equal(quert(mittel, { s: 2 }, 150), true, 'kriechend frei');
  const frei = welt(); richte(frei, 0, 0);
  assert.equal(quert(frei, {}), true, 'Rohr in 2 m Höhe: frei');
});
