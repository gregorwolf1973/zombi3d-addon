// 24.12. Motoraufnahmen (client/fahrklang.mjs): Klangart je Fahrzeug, Überblendung der drei Stufen, Rückfall auf den erzeugten Motor
import test from 'node:test'; import assert from 'node:assert/strict';
import { TON_VORGABE, TON_KATALOG, toeneZuordnen, tonWahl } from '../gemeinsam/toene.mjs';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (q, c, n) => (q === 'three' ? { url: DREI, shortCircuit: true } : n(q, c)) });
globalThis.window ??= { matchMedia: () => ({ matches: false }) }; globalThis.location ??= { search: '' };
const { motorArt, motorAnteile, motorStufe, FahrKlang } = await import('../client/fahrklang.mjs');

test('Klangart: Ketten schwer/leicht, Radpanzer und Raketenwerfer wie Lkw, Transporter wie Pkw', () => {
  for (const [art, k] of Object.entries({ leopard: 'schwer', t80: 'schwer', pzh: 'schwer', bueffel: 'schwer', haubitze: 'schwer', marder: 'leicht', puma: 'leicht', lynx: 'leicht', btr82: 'lkw', boxer: 'lkw', grad: 'lkw', kamaz: 'lkw', unimog: 'lkw', skyranger: 'lkw', bus: 'lkw', feuerwehr: 'lkw', golf: 'pkw', sprinter: 'pkw', rtw: 'pkw', iveco: 'pkw', bwpkw: 'pkw' })) assert.equal(motorArt(art), k, art);
});
test('Überblendung: im Stand nur Leerlauf, bei vollem Tempo nur „schnell“, dazwischen immer gleiche Leistung', () => {
  for (const art of ['leopard', 'marder', 'unimog', 'golf']) {
    assert.equal(motorStufe(art, 0), 0); assert.equal(motorStufe(art, 40), 2); let alt = -1; for (let v = 0; v < 25; v += 0.5) { const p = motorStufe(art, v); assert.ok(p >= alt); alt = p; const w = motorAnteile(p); assert.ok(Math.abs(w.reduce((s, q) => s + q * q, 0) - 1) < 1e-9, art + ' ' + v); }
  }
  assert.deepEqual(motorAnteile(0).map(q => +q.toFixed(6)), [1, 0, 0]); assert.deepEqual(motorAnteile(2).map(q => +q.toFixed(6)), [0, 0, 1]);
});
test('Zuordnung: drei Stufen in fester Reihenfolge, Panzer mit Ketten; ohne Dateien oder bei „erzeugt“ kein Eintrag', () => {
  for (const id of ['motorSchwer', 'motorLeicht', 'motorLkw', 'motorPkw']) { const d = TON_VORGABE[id].dateien; assert.ok(TON_KATALOG.some(t => t.id === id)); assert.match(d[0], /_leer\.ogg$/); assert.match(d[1], /_langsam\.ogg$/); assert.match(d[2], /_schnell\.ogg$/); assert.equal(d.length, /Schwer|Leicht/.test(id) ? 4 : 3); assert.deepEqual(toeneZuordnen({}, d)[id].dateien, d); assert.equal(toeneZuordnen({}, [])[id], undefined); assert.equal(tonWahl(id, { fassung: 'erzeugt' }).dateien.length, 0); }
  const k = new FahrKlang({ satz: () => null }); assert.equal(k.proben('leopard'), null); assert.equal(new FahrKlang({}).proben('golf'), null); assert.equal(new FahrKlang({ satz: () => [1, 2, 3, 4] }).proben('leopard').length, 4);
});
