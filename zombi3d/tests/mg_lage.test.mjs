// 24.12.2026 Gregor: „Die Schützen in Geretsried sollen ihr MG auch auflegen oder sich hinlegen zum Schießen, so wie in Königsdorf.“ (server/gegner_ki.mjs mgLage/haltung)
// und „Der Konvoi macht kein Geräusch, Motor?“ (client/fahrklang.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { Kollision } from '../gemeinsam/kollision.mjs';
import { haltung, istMg, MG_PRUEF_S } from '../server/gegner_ki.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { ZA, zombieMerkmal, MERKMAL_KRIECHT, MERKMAL_AUFGELEGT } from '../gemeinsam/regeln.mjs';

const flach = { hoeheAn: () => 0, terrainAn: () => 0, verdeckt: () => false };
const MG = Object.keys(GEGNER).filter(k => istMg({ soldat: k })), AK = Object.keys(GEGNER).find(k => GEGNER[k].waffe === 'ak');
function lage(soldat, { autos = [], deckung = null, gelaende = flach, mehr = {}, ziel = {} } = {}) {
  const kollision = new Kollision([], 250, []); if (autos.length) kollision.setzeAutos(autos);
  const z = { id: 5, typ: 0, x: 0, z: 0, blick: 0, ebene: 0, soldat, ziel: 's0', anim: ZA.angreifen, s: { sieht: true, deckung, feuerT: 0 }, ...mehr };
  const ctx = { kollision, gelaende, zeit: 10, spieler: new Map([['s0', { x: 0, z: 40, ebene: 0, anim: 'stehen', ...ziel }]]), alle: () => [z], einst: { truppen: {} }, rnd: () => 0.5 };
  haltung(z, ctx); return { z, ctx };
}

test('MG-Schützen beider Seiten legen sich auf freier Fläche zum Schießen hin', () => {
  assert.ok(MG.length >= 2, 'MG-Schützen: ' + MG); assert.ok(MG.some(k => GEGNER[k].seite === 'bw') && MG.some(k => GEGNER[k].seite !== 'bw'), 'beide Seiten');
  for (const k of MG) { const { z } = lage(k); assert.equal(z.hingelegt, true, k + ' liegt'); assert.equal(z.geduckt, false); assert.ok(zombieMerkmal(z) & MERKMAL_KRIECHT, 'im Netz als liegend'); }
});

test('Auto als Deckung davor: er bleibt oben und legt das MG auf', () => {
  const autos = [{ x: 0, z: 2, w: Math.PI / 2, art: 'golf' }];
  const { z } = lage(MG[0], { autos, deckung: { x: 0, z: 0, r: 2 } });
  assert.equal(z.hingelegt, false, 'liegt nicht hinter dem Auto'); assert.equal(z.aufgelegt, true, 'aufgelegt'); assert.ok(zombieMerkmal(z) & MERKMAL_AUFGELEGT, 'im Netz als aufgelegt, auch beim Schießen');
});

test('Kuppe dazwischen: liegend nichts zu sehen, also kniet er', () => {
  const huegel = { ...flach, verdeckt: a => a.y < 0.6 }; const { z } = lage(MG[0], { gelaende: huegel }); assert.equal(z.hingelegt, false); assert.equal(z.geduckt, true); assert.ok(!z.aufgelegt, 'ohne Deckung nichts zum Auflegen');
});

test('Ohne Ziel, in der Stellung und bei anderen Waffen bleibt alles wie vorher', () => {
  assert.equal(lage(MG[0], { mehr: { ziel: null, anim: ZA.gehen } }).z.hingelegt, false, 'gehend');
  const st = lage(MG[0], { mehr: { linieSP: { x: 0, z: 0 }, aufgelegt: true } }).z; assert.equal(st.aufgelegt, true, 'Königsdorfer Linie: Auflegen bleibt Sache der Linie');
  assert.equal(lage(AK).z.hingelegt, false, 'Sturmgewehr ohne Beschuss legt sich nicht hin');
});

test('Die Lage wird nur alle MG_PRUEF_S neu geprüft (kein Auf und Nieder)', () => {
  const { z, ctx } = lage(MG[0]); ctx.gelaende = { ...flach, verdeckt: () => true }; ctx.zeit += MG_PRUEF_S - 0.5; haltung(z, ctx); assert.equal(z.hingelegt, true, 'liegt noch');
  ctx.zeit += 1; haltung(z, ctx); assert.equal(z.hingelegt, false, 'dann neu entschieden');
});

test('Motor: der Konvoi im Schritt ist auf 60 m gut zu hören, Diesel weiter als Pkw', async () => {
  globalThis.window ??= { matchMedia: () => ({ matches: false }) }; globalThis.location ??= { search: '' };
  const { motorLaut, motorArt, MOTOREN, LEERLAUF_S, FahrKlang } = await import('../client/fahrklang.mjs');
  assert.equal(motorArt('golf'), 'pkw'); const lkw = ['unimog', 'laster', 'bus'].find(a => motorArt(a) === 'schwer'); assert.ok(lkw);
  assert.ok(motorLaut(lkw, 60, 1.4) > 0.15, 'Lkw 60 m: ' + motorLaut(lkw, 60, 1.4)); assert.ok(motorLaut(lkw, 60, 1.4) > 4 * motorLaut('golf', 60, 1.4)); assert.equal(motorLaut(lkw, 200, 10), 0); assert.ok(MOTOREN >= 1);
  // im Stand weiter: nur, was die KI gefahren hat, und nur LEERLAUF_S lang; Wracks sofort still
  const k = new FahrKlang({}), f = v => ({ v, flags: 0, insassen: [], art: lkw });
  assert.equal(k.laeuft(f(0), 1, 0), false, 'abgestellt'); assert.equal(k.laeuft(f(1.4), 1, 1000), true); assert.equal(k.laeuft(f(0), 1, 60000), true, 'tuckert im Stand'); assert.equal(k.laeuft(f(0), 1, 2000 + LEERLAUF_S * 1000), false);
});
