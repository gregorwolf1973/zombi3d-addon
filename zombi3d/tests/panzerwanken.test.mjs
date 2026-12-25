// 21.12./25.12. Panzer wackeln (client/panzerwanken.mjs): deutlich sichtbar im Gelände, weniger auf der Straße, am meisten auf Schutt, ruhig im Stand; Turm und Rohr bleiben im Raum auf dem Ziel
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WANKEN, wankZustand, wankSchritt, zielHalten, istFest } from '../client/panzerwanken.mjs';
import { BODEN_ARTEN } from '../gemeinsam/boden.mjs';
const G = 180 / Math.PI, fahre = (v, om, rau, s = wankZustand(3), t = 20, dt = 1 / 60) => { const m = { nick: 0, roll: 0, heben: 0 }; for (let i = 0; i < t / dt; i++) { wankSchritt(s, dt, typeof v === 'function' ? v(i * dt) : v, om, rau); if (i * dt > 3) for (const k in m) m[k] = Math.max(m[k], Math.abs(s[k])); } return m; };
test('Gelände 2 bis 4,5°, Straße deutlich weniger, Schutt mehr, Stand ruhig', () => {
  const g = fahre(11, 0, 1), s = fahre(11, 0, WANKEN.fest), sch = fahre(5, 0, WANKEN.schutt), langsam = fahre(3, 0, 1), st = fahre(0, 0, 1);
  assert.ok(g.nick * G > 2 && g.nick * G < 4.5, 'nick ' + g.nick * G); assert.ok(g.roll * G > 1.7 && g.roll * G < 4, 'roll ' + g.roll * G); assert.ok(g.heben > 0.03 && g.heben < 0.1); assert.ok(s.nick < g.nick * 0.55 && s.nick * G > 0.8, 'Straße ' + s.nick * G);
  assert.ok(sch.nick > g.nick * 0.9, 'Schutt'); assert.ok(langsam.nick * G > 1, 'auch langsam zu sehen ' + langsam.nick * G); assert.ok(st.nick < 1e-6 && st.roll < 1e-6);
});
test('Anfahren hebt den Bug, Bremsen taucht ein und klingt ab; Kurve neigt', () => {
  const s = wankZustand(), F = WANKEN.fest; for (let i = 0; i < 40; i++) wankSchritt(s, 1 / 60, i / 60 * 4, 0, F); assert.ok(s.n > 0.015, 'Bug hoch ' + s.n); for (let i = 0; i < 300; i++) wankSchritt(s, 1 / 60, 10, 0, F); let tief = 0; for (let i = 0; i < 60; i++) { wankSchritt(s, 1 / 60, Math.max(0, 10 - i / 6), 0, F); tief = Math.min(tief, s.n); } assert.ok(tief < -0.03 && tief > -0.12, 'taucht ' + tief); for (let i = 0; i < 300; i++) wankSchritt(s, 1 / 60, 0, 0, F); assert.ok(Math.abs(s.nick) < 1e-3);
  assert.ok(fahre(10, 0.5, F).roll > fahre(10, 0, F).roll + 0.015);
});
test('Rohr: zeigt im Raum genau auf das Ziel, egal wohin der Turm steht; auch bei langsamen Bildern stabil', () => {
  // Wanne = Rx(-nick)·Rz(roll) wie client/haubitzenfeuer.mjs wippeSetzen, Turm = Ry, Rohr = Rx → Richtung des Rohrs
  const rx = (a, [x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)], ry = (a, [x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)], rz = (a, [x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
  const s = wankZustand(5); let ohne = 0; for (let i = 0; i < 400; i++) { wankSchritt(s, 1 / 60, 11, 0.2, 1); for (const rel of [0, 1, 2, 3.1, -1.5, 5.8]) for (const rohr of [-0.3, 0, 0.1]) {
    const soll = ry(rel, rx(rohr, [0, 0, 1])), wanne = v => rx(-s.nick, rz(s.roll, v)), [a, p] = zielHalten(s, rel, rohr), ist = wanne(ry(a, rx(p, [0, 0, 1]))); assert.ok(Math.hypot(...soll.map((q, j) => q - ist[j])) < 1e-9, 'daneben'); assert.ok(Math.abs(a - rel) < 0.1, 'Turm springt nicht'); ohne = Math.max(ohne, Math.hypot(...soll.map((q, j) => q - wanne(soll)[j]))); } }
  assert.ok(ohne > 0.03, 'ohne Ausgleich läge es deutlich daneben'); assert.ok(fahre(t => 11 * Math.abs(Math.sin(t)), 0.6, 1, wankZustand(1), 30, 0.2).nick < 0.2); assert.ok(BODEN_ARTEN.some(istFest) && !istFest('gras') && !istFest('wald'));
});
