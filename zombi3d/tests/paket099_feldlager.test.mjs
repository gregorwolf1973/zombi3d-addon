// 0.99.0 Feldlager (client/feldlager.mjs): Zelte, Feldküche, Tische, Kisten als drei Netze; Dreieckszahlen, gültige Zahlen, Lage über dem Boden, Tarnnetz als Alpha-Fläche
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const three = new URL('../client/lib/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const { baueFeldlager } = await import('../client/feldlager.mjs');
const eben = () => 0;
const alle = d => ['fest', 'stoff', 'netz'].map(k => d[k]);

test('Zelt: weniger als 3500 Dreiecke je Zelt, Tarnnetz klein, alle Zahlen gültig', () => {
  for (const [gross, nr] of [[1, 0], [0, 1], [0, 2], [0, 3]]) {
    const zelte = []; zelte[nr] = [0, 0, 700, gross];   // Leerstellen wie im Server (null) werden übersprungen
    const d = baueFeldlager({ zelte }, eben);
    assert.ok(d.zahl.summe > 800 && d.zahl.summe < 3500, `Zelt ${nr}: ${d.zahl.summe}`);
    assert.ok(d.zahl.netz > 100 && d.zahl.netz < 400, 'Tarnnetz: wenige große Flächen, ' + d.zahl.netz);
    for (const g of alle(d)) for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v));
  }
});

test('Zelt: nichts unter dem Boden, Höhe passend (Netz über dem First), Normalen von Länge 1', () => {
  const d = baueFeldlager({ zelte: [[1000, -500, 300, 1]] }, eben);
  let ymin = 1e9, ymax = -1e9; for (const g of alle(d)) { const p = g.attributes.position.array; for (let i = 1; i < p.length; i += 3) { ymin = Math.min(ymin, p[i]); ymax = Math.max(ymax, p[i]); } }
  assert.ok(ymin > -0.35 && ymin < 0.1, 'Heringe knapp unter dem Boden: ' + ymin);
  assert.ok(ymax > 3.4 && ymax < 5, 'Höhe: ' + ymax);
  const n = d.stoff.attributes.normal.array; for (let i = 0; i < n.length; i += 3) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-3);
  assert.ok(d.netz.attributes.uv.array.every(u => u >= -1e-6 && u <= 1 + 1e-6), 'Tarnnetz: Textur-Koordinaten 0 … 1');
});

test('Feldküche, Tisch, Kisten, Palette: Dreiecke im Rahmen, Rauchquellen am Schornstein und Kessel', () => {
  const k = baueFeldlager({ kueche: [0, 0, 500] }, eben);
  assert.ok(k.zahl.summe > 2500 && k.zahl.summe < 5000, 'Feldküche: ' + k.zahl.summe);
  assert.equal(k.rauch.length, 2); assert.ok(k.rauch.some(q => q.art === 'rauch' && q.p[1] > 2) && k.rauch.some(q => q.art === 'dampf'));
  assert.ok(baueFeldlager({ tische: [[0, 0, 0]] }, eben).zahl.summe < 400);
  assert.ok(baueFeldlager({ kisten: [[0, 0, 0, 1]] }, eben).zahl.summe < 900);
  assert.ok(baueFeldlager({ kisten: [[0, 0, 0, 0]] }, eben).zahl.summe < 500);
});

test('Ganzes Lager wie vom Server: vier Zelte, Küche, zwei Tische, sechs Kisten unter 16000 Dreiecken; Kollision bleibt auf dem Server', () => {
  const m = { zelte: [[0, 0, 0, 1], [900, 0, 0, 0], [1800, 0, 500, 0], [2700, 0, 0, 0]], kueche: [0, 1500, 300], tische: [[900, 1500, 0], [900, 2000, 0]], kisten: [[1800, 1500, 0, 1], [2400, 1500, 0, 0], [2400, 2000, 0, 0], [1800, 2000, 0, 1], [1200, 2000, 0, 0], [3000, 2000, 0, 0]] };
  const d = baueFeldlager(m, (x, z) => 0.03 * x + 0.02 * z);
  assert.ok(d.zahl.summe < 16000, 'Dreiecke: ' + d.zahl.summe);
  const src = readFileSync(new URL('../client/stuetzpunktklient.mjs', import.meta.url), 'utf8');
  assert.ok(/new Feldlager\(/.test(src) && !/class Netzbauer/.test(src), 'Klient ruft das Modul auf');
});
