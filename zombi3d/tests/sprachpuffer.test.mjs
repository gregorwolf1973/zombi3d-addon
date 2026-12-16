// 16.12. Sprachfunk abgehackt: mitwachsender Puffer, Vorrang der Mitspieler, wartende Funksprüche, Aufnahme-Worklet in ganzen Blöcken
import test from 'node:test';
import assert from 'node:assert/strict';
import { SprachPuffer, Vorrang, ZIEL_MIN, ZIEL_MAX, LEISE, DAUER_MS } from '../gemeinsam/sprachpuffer.mjs';
import { FunkSchlange, WARTE_MS } from '../gemeinsam/funkschlange.mjs';
import { WORKLET_CODE } from '../gemeinsam/sprache_kodierung.mjs';

const D = 0.02;
// Pakete (Ankunftszeiten in s) abspielen: Summe der Lücken innerhalb des Redeflusses, Überlappungen, verworfene
function lauf(p, zeiten) {
  let ende = null, luecke = 0, ueber = 0, weg = 0;
  for (const t of zeiten) { const q = p.plan(t, D); if (!q) { weg++; continue; } assert.ok(q.start >= t); if (ende !== null) { const d = q.start - ende; if (d > 1e-6) luecke += d; if (d < -1e-6) ueber++; } ende = q.start + D / q.rate; }
  return { luecke, ueber, weg };
}
const fluss = (n, ab = 0) => Array.from({ length: n }, (_, i) => ab + i * D);
const haenger = (z, von, bis) => z.map(t => t >= von && t < bis ? bis : t);   // alles zwischen von und bis kommt erst bei bis an

test('Puffer: gleichmäßige und leicht schwankende Pakete laufen lückenlos', () => {
  const p = new SprachPuffer(); assert.deepEqual(lauf(p, fluss(500)), { luecke: 0, ueber: 0, weg: 0 }); assert.ok(p.ziel <= ZIEL_MIN + 1e-9);
  assert.deepEqual(lauf(new SprachPuffer(), fluss(500).map((t, i) => t + 0.1 * Math.abs(Math.sin(i * 1.7)))), { luecke: 0, ueber: 0, weg: 0 }); });
test('Puffer: nach dem ersten Hänger wächst er, der zweite gleich lange ist nicht mehr zu hören; nie Überlappung', () => {
  const p = new SprachPuffer(), z = haenger(haenger(fluss(500), 2, 2.35), 4, 4.35), a = lauf(p, z.filter(t => t < 3.9));
  assert.ok(a.luecke > 0.1 && a.luecke < 0.4, 'erster Hänger reißt einmal: ' + a.luecke); assert.equal(a.ueber + a.weg, 0); assert.equal(p.risse, 1); assert.ok(p.ziel > 0.3, 'gewachsen: ' + p.ziel);
  assert.deepEqual(lauf(p, z.filter(t => t >= 3.9)), { luecke: 0, ueber: 0, weg: 0 }); assert.equal(p.risse, 1);
});
test('Puffer: 1 s Hänger verliert höchstens ein paar Pakete, holt auf und schrumpft langsam', () => {
  const p = new SprachPuffer(), a = lauf(p, haenger(fluss(3000), 2, 3)); assert.equal(a.ueber, 0); assert.ok(a.weg <= 12, 'verworfen ' + a.weg); assert.ok(p.ziel < ZIEL_MAX && p.ziel >= ZIEL_MIN);
  assert.ok(p.naechste - 2999 * D < p.ziel + 0.12, 'Rückstand aufgeholt');
});
test('Puffer: eine Sprechpause ist kein Riss', () => { const p = new SprachPuffer(); lauf(p, [...fluss(100), ...fluss(100, 10)]); assert.equal(p.risse, 0); assert.ok(p.ziel <= ZIEL_MIN + 1e-9); });
test('Vorrang: sofort leise, danach weich zurück; Dauerrauschen verliert den Vorrang bis zur nächsten Pause', () => {
  const v = new Vorrang(); assert.equal(v.schritt([], 0), 1); assert.equal(v.schritt(['a'], 100), LEISE); assert.ok(v.spricht);
  const f = v.schritt([], 200); assert.ok(f > LEISE && f < 0.6); for (let i = 0; i < 10; i++) v.schritt([], 300 + i * 100); assert.equal(v.faktor, 1); assert.ok(!v.spricht);
  v.schritt(['a'], 5000); v.schritt(['a'], 5000 + DAUER_MS); assert.ok(!v.spricht, 'offenes Mikrofon rauscht'); v.schritt(['a', 'b'], 5100 + DAUER_MS); assert.ok(v.spricht, 'ein anderer spricht');
  v.schritt([], 6000 + DAUER_MS); v.schritt(['a'], 6100 + DAUER_MS); assert.ok(v.spricht, 'nach der Pause wieder');
});
test('Funkschlange: halten schiebt wartende Sprüche auf, aber nicht endlos', () => {
  const s = new FunkSchlange(); s.ein('x', 0); for (let i = 0; i < 20; i++) s.halten(250); assert.equal(s.naechster(WARTE_MS + 4000), 'x', '5 s gehalten: noch nicht verfallen');
  s.leeren(); s.ein('y', 0); for (let i = 0; i < 400; i++) s.halten(250); assert.equal(s.naechster(2 * WARTE_MS + 1), null, 'höchstens 10 s länger');
});
test('Aufnahme-Worklet: sammelt 128er-Blöcke, kein Wert geht verloren', () => {
  let K; const aus = []; new Function('AudioWorkletProcessor', 'registerProcessor', WORKLET_CODE)(class { constructor() { this.port = { postMessage: b => aus.push(...b) }; } }, (_n, k) => { K = k; });
  const w = new K(); let n = 0; for (let i = 0; i < 40; i++) w.process([[Float32Array.from({ length: 128 }, () => n++)]]); assert.equal(aus.length, 4096, 'vier volle Blöcke, der Rest wartet'); assert.ok(aus.every((v, i) => v === i));
});
