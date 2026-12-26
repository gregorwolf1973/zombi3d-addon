// 26.12. Gregor: „mache das Fadenkreuz schwarz, es soll auch wackeln, damit ich damit nicht auf weiter Entfernung gut treffen kann“ und „Wenn ich Q4 drücke, werfe ich auch eine Handgranate“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Hueftschwank } from '../client/schwanken.mjs';

const lauf = (e, s = 60) => { const h = new Hueftschwank(3), w = []; for (let t = 0; t < s; t += 1 / 60) { h.schritt(1 / 60, { an: true, art: 'gewehr', ...e }); if (t > 2) w.push([h.x, h.y]); } return w; };
const anteil = (w, m, halb) => w.filter(([x, y]) => Math.abs(x * m) < halb && Math.abs(y * m) < halb * 2).length / w.length;   // Zeit, in der ein Mann (halbe Breite 0,25 m) auf m Meter im Fadenkreuz bleibt

test('Aus der Hüfte: nah trifft man, weit weg wandert das Fadenkreuz vom Mann herunter', () => {
  const w = lauf({}); assert.ok(anteil(w, 10, 0.25) > 0.95, 'auf 10 m'); assert.ok(anteil(w, 60, 0.25) < 0.45, 'auf 60 m ' + anteil(w, 60, 0.25)); assert.ok(Math.max(...w.map(([x]) => Math.abs(x))) < 0.018);
  const weit = v => Math.max(...v.map(([x, y]) => Math.hypot(x, y))); assert.ok(weit(lauf({ anim: 'gehen' })) > weit(w) * 1.3 && weit(lauf({ anim: 'liegen' })) < weit(w) * 0.6, 'im Gehen mehr, liegend weniger');
});
test('Beim Zielen, im Menü und ohne Waffe steht es still; kein Sprung von Bild zu Bild', () => {
  assert.ok(lauf({ zielF: 1 }).every(([x, y]) => x === 0 && y === 0)); const aus = lauf({ an: false }); assert.ok(aus.every(([x, y]) => Math.abs(x) + Math.abs(y) < 1e-6));
  const w = lauf({ anim: 'gehen' }); for (let i = 1; i < w.length; i++) assert.ok(Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]) < 0.005);
});
test('Q-Leiste offen: Die Ziffer gehört nur der Leiste (kein Wurf daneben)', () => {
  const q = fs.readFileSync(new URL('../client/steuerung.mjs', import.meta.url), 'utf8'); assert.match(q, /if \(this\.befehlTaste\?\.\(e\)\) \{ e\.preventDefault\(\); e\.stopImmediatePropagation\(\); return; \}/);
});
test('Nachtsicht durchs Visier: Die Scheiben leuchten nicht, die Röhre misst nur die Welt', () => {
  const lies = n => fs.readFileSync(new URL('../client/' + n, import.meta.url), 'utf8'); assert.match(lies('visierlinie.mjs'), /const h = nv \? 0 :/);
  const s = lies('spiel.mjs'); assert.ok(s.indexOf('nachtsicht.weltMessen(') > 0 && s.indexOf('nachtsicht.weltMessen(') < s.indexOf('ego.rendern(szene.renderer, szene, nv)')); assert.match(lies('nachtsicht.mjs'), /float um = mix\(weltGrob/);
});
