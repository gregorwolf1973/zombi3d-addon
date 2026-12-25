// 24.12. Gregor: „ich muss springen und mich ducken können (auf einem knie)“ – Eingabe s = 4 (gemeinsam/bewegung.mjs), Taste „<“ (client/steuerung.mjs), Netz-Bit 9 (server/netzfeld.mjs), Leertaste (client/sprung.mjs)
import test from 'node:test'; import assert from 'node:assert/strict';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs'; import { Kollision } from '../gemeinsam/kollision.mjs';
import { TEMPO_DUCKEN, TEMPO_GEHEN, TEMPO_KRIECHEN } from '../gemeinsam/regeln.mjs'; import { Lauf } from '../server/spieler.mjs';
import { Sprung } from '../client/sprung.mjs'; import { ANSCHLAG } from '../gemeinsam/waffen.mjs';
const frei = new Kollision([], 1000);

test('geduckt: im Stand kniend, gehend langsamer als aufrecht und schneller als kriechend, danach wieder aufrecht', () => {
  const z = { x: 0, z: 0, blick: 0, anim: '' }; bewegeSpieler(z, { dx: 0, dz: 0, s: 4, d: 0.1, b: 0 }, frei); assert.equal(z.geduckt, true); assert.equal(z.anim, 'stehen'); assert.ok(!z.hingelegt);
  bewegeSpieler(z, { dx: 1, dz: 0, s: 4, d: 0.1, b: 0 }, frei); assert.ok(Math.abs(z.x - TEMPO_DUCKEN * 0.1) < 1e-9); assert.equal(z.anim, 'gehen'); assert.equal(z.geduckt, true);
  assert.ok(TEMPO_DUCKEN < TEMPO_GEHEN && TEMPO_DUCKEN > TEMPO_KRIECHEN);
  for (const s of [0, 1, 2, 3]) { bewegeSpieler(z, { dx: 0, dz: 0, s: 4, d: 0.1, b: 0 }, frei); bewegeSpieler(z, { dx: 0, dz: 0, s, d: 0.1, b: 0 }, frei); assert.equal(!!z.geduckt, false, `s = ${s}`); }
});
test('der Server nimmt die Eingabe an und wertet den Spieler als geduckt; Unsinn bleibt draußen', () => {
  const l = new Lauf({ x: 0, z: 0, blick: 0 }); l.annehmen([1, 0, 0, 4, 0.05, 0], 0); assert.equal(l.queue.at(-1)?.s, 4);
  l.annehmen([2, 0, 0, 9, 0.05, 0], 0); assert.ok(![9].includes(l.queue.at(-1)?.s));
});
test('kniend schießt man ruhiger als stehend; die Leertaste hebt gut 0,4 m vom Boden ab', () => {
  assert.ok(ANSCHLAG.knien < 1 && ANSCHLAG.knien > 0.3);
  const s = new Sprung(); let m = 0, t = 0; s.schritt(0.016, 0, true, false); for (let i = 0; i < 80; i++) { m = Math.max(m, s.schritt(0.016, 0, true, i === 0)); if (s.luft) t += 0.016; }
  assert.ok(m > 0.4 && m < 0.6, `Höhe ${m}`); assert.ok(t > 0.5 && t < 0.75, `Dauer ${t}`); assert.equal(s.y, 0);
});
