// 21.12. Panzer wackeln (client/panzerwanken.mjs): spürbar im Gelände, weniger auf der Straße, ruhig im Stand; das Rohr bleibt im Raum stabil
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wankZustand, wankSchritt, rohrAusgleich, istFest } from '../client/panzerwanken.mjs';
import { BODEN_ARTEN } from '../gemeinsam/boden.mjs';
const fahre = (v, om, fest, s = wankZustand(3), t = 20, dt = 1 / 60) => { const m = { nick: 0, roll: 0, heben: 0 }; for (let i = 0; i < t / dt; i++) { wankSchritt(s, dt, typeof v === 'function' ? v(i * dt) : v, om, fest); if (i * dt > 3) for (const k in m) m[k] = Math.max(m[k], Math.abs(s[k])); } return m; }, G = 180 / Math.PI;
test('Gelände: 0,8 bis 2,5°, Straße deutlich weniger, Stand ruhig', () => {
  const g = fahre(11, 0, false), s = fahre(11, 0, true), st = fahre(0, 0, false); assert.ok(g.nick * G > 0.8 && g.nick * G < 2.5, 'nick ' + g.nick * G); assert.ok(g.roll * G > 0.5 && g.roll * G < 2); assert.ok(g.heben < 0.05); assert.ok(s.nick < g.nick * 0.55); assert.ok(st.nick < 1e-6 && st.roll < 1e-6);
});
test('Anfahren hebt den Bug, Bremsen taucht ein und klingt ab; Kurve neigt', () => {
  const s = wankZustand(); for (let i = 0; i < 40; i++) wankSchritt(s, 1 / 60, i / 60 * 4, 0, true); assert.ok(s.n > 0.01, 'Bug hoch ' + s.n); for (let i = 0; i < 300; i++) wankSchritt(s, 1 / 60, 10, 0, true); let tief = 0; for (let i = 0; i < 60; i++) { wankSchritt(s, 1 / 60, Math.max(0, 10 - i / 6), 0, true); tief = Math.min(tief, s.n); } assert.ok(tief < -0.02, 'taucht ' + tief); for (let i = 0; i < 300; i++) wankSchritt(s, 1 / 60, 0, 0, true); assert.ok(Math.abs(s.nick) < 1e-3);
  assert.ok(fahre(10, 0.5, true).roll > fahre(10, 0, true).roll + 0.01);
});
test('Rohr: im Raum ruhig, egal wohin der Turm zeigt; auch bei langsamen Bildern stabil', () => {
  const s = wankZustand(5); for (let i = 0; i < 400; i++) { wankSchritt(s, 1 / 60, 11, 0.2, false); for (const rel of [0, 1, 2, 3.1, -1.5]) { const roh = Math.sin(rel) * s.roll + Math.cos(rel) * s.nick; assert.ok(Math.abs(roh - rohrAusgleich(s, rel)) < 1e-9); } }
  assert.ok(fahre(t => 11 * Math.abs(Math.sin(t)), 0.6, false, wankZustand(1), 30, 0.2).nick < 0.12); assert.ok(BODEN_ARTEN.some(istFest) && !istFest('gras') && !istFest('wald'));
});
