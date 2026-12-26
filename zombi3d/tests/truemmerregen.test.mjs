// 16.12. Dreckregen nach einem Einschlag: Ablauf (client/truemmerregen.mjs), Klänge (client/ersatztoene.mjs) und wer ihn auf den Helm bekommt (client/truemmer.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regenPlan, REGEN } from '../client/truemmerregen.mjs';
import { ERSATZ } from '../client/ersatztoene.mjs';
import { TON_KATALOG, TON_VORGABE } from '../gemeinsam/toene.mjs';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { Truemmer } = await import('../client/truemmer.mjs');

test('Ablauf: nah dicht und auf den Helm, am Rand wenig, weit weg nur Prasseln, ganz fern nichts', () => {
  for (const s of [1, 2, 3]) {
    const nah = regenPlan(s, 3, Math.random), rand = regenPlan(s, REGEN.weit[s - 1] * 0.95, Math.random), fern = regenPlan(s, REGEN.weit[s - 1] + 10, Math.random);
    assert.ok(nah.kopf.length >= 2 && nah.klumpen.length > rand.klumpen.length && nah.kopf.length >= rand.kopf.length);
    assert.ok(fern.prasseln && !fern.klumpen.length && !fern.kopf.length); assert.equal(regenPlan(s, 400, Math.random).prasseln, null);
    for (const k of [...nah.klumpen, ...nah.kopf]) assert.ok(k.t >= REGEN.beginn[s - 1] && k.t <= REGEN.ende[s - 1] && k.vol > 0.3 && k.hoch > 0.5);
  }
  assert.ok(regenPlan(3, 3, Math.random, true).klumpen.length < regenPlan(3, 3, Math.random).klumpen.length, 'Tablet: weniger');
});
test('Klänge: in der Verwaltung regelbar, hörbar, ohne Übersteuern', () => {
  for (const id of ['erdregen', 'erdklumpen', 'helmTreffer']) {
    assert.ok(TON_KATALOG.some(t => t.id === id) && TON_VORGABE[id], id);
    const d = ERSATZ[id](24000), max = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(d.every(Number.isFinite) && max > 0.2 && max < 1.7, id + ' ' + max.toFixed(2));
  }
});
// 26.12. Gregor: „einige Töne klingen wie Glockenspiel“
test('Kein Glockenspiel: Tonhöhen eng beieinander, der Helmton klingt nicht nach', () => {
  for (let i = 0; i < 40; i++) { const p = regenPlan(3, 3, Math.random), h = [...p.kopf, ...p.klumpen].map(k => k.hoch); assert.ok(Math.min(...h) >= 0.85 && Math.max(...h) <= 1.15, `${Math.min(...h)}–${Math.max(...h)}`); }
  const sr = 24000, d = ERSATZ.helmTreffer(sr), pegel = (a, b) => Math.sqrt(d.slice(a * sr | 0, b * sr | 0).reduce((s, v) => s + v * v, 0) / ((b - a) * sr)); assert.ok(pegel(0.06, 0.09) < pegel(0, 0.02) * 0.2, 'nach 60 ms ist der Schlag vorbei');
  assert.ok(TON_VORGABE.helmTreffer.dateien.length >= 6 && TON_VORGABE.erdklumpen.dateien.length >= 8, 'genug verschiedene Aufschläge');
});
test('Im Freien mit Helm: Helmtöne; ohne Helm keine; im Haus nur Prasseln', () => {
  const lauf = kopf => {
    const gespielt = [], t = Object.create(Truemmer.prototype);
    Object.assign(t, { spaeter: [], kamera: { position: { x: 3, y: 2, z: 0 } }, gelaende: { terrainAn: () => 0 }, kopf: () => kopf, ton: () => ({ spiele: (id, p, v, h, o) => gespielt.push([id, !!o?.eigen]), hoererOrt: () => [3, 1.7, 0] }) });
    t.regenHoeren([0, 0, 0], 2, 3); for (const e of t.spaeter) e.fn(); return gespielt;
  };
  const a = lauf({ frei: true, helm: true }), b = lauf({ frei: true, helm: false }), c = lauf({ frei: false, helm: true });
  assert.ok(a.some(g => g[0] === 'helmTreffer' && g[1]) && a.some(g => g[0] === 'erdklumpen') && a.filter(g => g[0] === 'erdregen').length === 1);
  assert.ok(!b.some(g => g[0] === 'helmTreffer') && b.some(g => g[0] === 'erdklumpen' && g[1])); assert.deepEqual(c, [['erdregen', false]]);
});
