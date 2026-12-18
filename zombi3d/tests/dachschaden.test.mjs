// 16.12.2026 Zerschossene Dächer (client/dachschaden.mjs): Form des Schadens, stehende Reste, Teile bleiben im Haus und unter der Dachhaut
import test from 'node:test'; import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { dachLoch, sdWert, schnittlinie, hausDachBauen, schuttBoden, SD_NULL, SD_TEILER } = await import('../client/dachschaden.mjs');
const ring = [[0, 0], [12, 0], [12, 8], [0, 8]], TR = 5, FI = 9;   // Satteldach, First längs x bei z = 4, Überstand 0,4 m
const netz = () => ({ p: [], n: [], uv: [], c: [], dreieck(a, b, c) { this.p.push(a, b, c); }, viereck(a, b, c, d) { this.p.push(a, b, c, a, c, d); }, balken(a, b) { this.p.push(a, b, b); } });
const y = z => FI - Math.abs(z - 4) * (FI - TR) / 4, ein = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const dach = [[-0.4, 4, -1], [4, 8.4, 1]].flatMap(([a, b, s]) => { const n = ein([0, 4, s * 4]), P = (x, z) => [x, y(z), z]; return [{ p: [P(-0.4, a), P(12.4, a), P(12.4, b)], n, farbe: [0.5, 0.3, 0.2] }, { p: [P(-0.4, a), P(12.4, b), P(-0.4, b)], n, farbe: [0.5, 0.3, 0.2] }]; });
const wand = [[0, -1], [12, 1]].flatMap(([x, s]) => [{ p: [[x, 0, 0], [x, 0, 8], [x, TR, 8]], n: [s, 0, 0] }, { p: [[x, 0, 0], [x, TR, 8], [x, TR, 0]], n: [s, 0, 0] }, { p: [[x, TR, 0], [x, TR, 8], [x, FI, 4]], n: [s, 0, 0] }]);
const flaeche = f => { let weg = 0, n = 0; for (let x = 0.25; x < 12; x += 0.5) for (let z = 0.25; z < 8; z += 0.5) { n++; if (f(x, z) > 0) weg++; } return weg / n; };
test('Loch nimmt einen Teil, Einsturz fast alles; bei allen Spielern gleich', () => {
  for (let nr = 1; nr < 60; nr++) {
    const l = flaeche(dachLoch({ ring, nr, dach: 0.5 })), w = flaeche(dachLoch({ ring, nr, dach: 1 }));
    assert.ok(l > 0.05 && l < 0.5, `Loch ${nr}: ${l}`); assert.ok(w > 0.4 && w < 1, `Einsturz ${nr}: ${w}`);
    assert.equal(dachLoch({ ring, nr, dach: 1 })(3.3, 2.2), dachLoch({ ring, nr, dach: 1 })(3.3, 2.2));
  }
});
test('Abstand im Farbkanal: 0 bleibt „heil“, Rand bei 128', () => { assert.equal(sdWert(0), SD_NULL); assert.equal(sdWert(1), SD_NULL + SD_TEILER); assert.equal(sdWert(-99), 1); assert.equal(sdWert(99), 255); });
test('Schnittlinie vereinigt benachbarte Dreiecke', () => { assert.deepEqual(schnittlinie([[[0, 0], [4, 0], [4, 2]], [[0, 0], [4, 2], [0, 2]]], 1), [[0, 4]]); });
test('Sparren, Giebel, Dachboden und Schutt liegen im Haus und nicht über der Dachhaut', () => {
  for (const d of [0.5, 1]) for (let nr = 1; nr < 25; nr++) {
    const N = { teile: netz(), ziegel: netz(), boden: netz(), mauer: netz() }, e = { ring, nr, dach: d, decke: TR - 0.2 }; e.f = dachLoch(e);
    const r = hausDachBauen(e, dach, wand, [{ x: 12.02, y: 6, z: 4, yaw: Math.PI / 2, sx: 1, sy: 1.2 }], N);
    assert.ok(r.steil && Math.abs(r.traufe - TR) < 0.3, 'Dachboden an der Mauerkrone'); assert.ok(N.teile.p.length > 50 && N.mauer.p.length > 50 && N.boden.p.length >= 6);
    for (const [art, n] of Object.entries(N)) for (const p of n.p) if (Array.isArray(p)) {
      assert.ok(p.every(Number.isFinite)); assert.ok(p[0] > -1.6 && p[0] < 13.6 && p[2] > -1.6 && p[2] < 9.6, `${art} ${nr} außerhalb: ${p}`);
      if (art === 'mauer') assert.ok(p[1] < y(p[2]) - 0.1, `Mauer drückt durchs Dach: ${p}`); if (art === 'boden') assert.ok(p[1] <= y(p[2]) + 0.01 && p[0] >= 0 && p[0] <= 12);
    }
    const t = N.mauer.p.filter(p => Math.abs(p[0] - 11.76) < 0.01), mitte = t.some((p, i) => i % 3 === 0 && t[i + 2] && Math.min(p[2], t[i + 1][2], t[i + 2][2]) < 3.6 && Math.max(p[2], t[i + 1][2], t[i + 2][2]) > 4.4 && Math.min(p[1], t[i + 1][1], t[i + 2][1]) > 6.05 && Math.max(p[1], t[i + 1][1], t[i + 2][1]) < 7.15);
    assert.ok(!mitte, 'Fensteröffnung in der Giebelwand bleibt frei');
  }
});
test('17.12. Schutt hängt nie mitten im Raum: Hausboden oder Zwischendecke', () => {
  const eg = { zg: 0, innen: { yf: 0.4, decken: 1 } }, og = { zg: 0, innen: { yf: 0.1, decken: 2 } };
  assert.ok(Math.abs(schuttBoden(1.45, 3.9, eg) - 3.02) < 1e-9, 'Flachdach 3,9 m: auf der Decke'); assert.ok(schuttBoden(0.5, 2.8, eg) < 0.45, 'Dach niedriger als die Decke: auf dem Boden');
  assert.equal(schuttBoden(5.9, 9, og), 5.9); assert.ok(Math.abs(schuttBoden(3.4, 5.8, og) - 2.72) < 1e-9, 'niedriger Flügel: Boden des Obergeschosses');
  assert.ok(Math.abs(schuttBoden(1.65, 4.1, { zg: 0 }) - 0.1) < 1e-9, 'Halle ohne Innenraum: auf dem Boden'); assert.equal(schuttBoden(5.4, 9, { zg: 0 }), 5.4); assert.equal(schuttBoden(1.5, 4, {}), 1.5);
});
