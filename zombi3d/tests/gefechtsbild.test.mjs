// 26.12. Gefechtsbild (client/gefechtsbild.mjs): Schalter, Shadereinbau, Rechnung von Blitz, Strahlen und Bewegungsunschärfe, Teilchen ohne Browser
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { registerHooks } from 'node:module';
const HIER = path.dirname(new URL(import.meta.url).pathname), DREI = 'file://' + path.join(HIER, '../client/lib/three.module.js');
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const G = await import('../client/gefechtsbild.mjs');
const lies = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Schalter: Ultra hat beide Teile, „Eigene Einstellung“ nur auf Wunsch, andere Stufen keinen', async () => {
  const U = await import('../client/ultra.mjs'), e = (q, g) => U.ultraTeile('', JSON.stringify({ qualitaet: q, grafikEigen: g }));
  assert.ok(e('ultra').gefecht && e('ultra').unschaerfe); assert.ok(!e('eigene').gefecht && !e('eigene').unschaerfe); assert.ok(e('eigene', { gefecht: true }).gefecht); assert.ok(!e('hoch', { gefecht: true }).gefecht);
});
test('Schlussshader: ohne die Teile unverändert, mit ihnen eingesetzt', async () => {
  const { schlussShader } = await import('../client/nachbild.mjs'), { OutputShader } = await import('../client/lib/jsm/shaders/OutputShader.js'), alt = schlussShader(OutputShader.fragmentShader);
  assert.equal(G.schlussErweitern(alt, {}), alt);
  const neu = G.schlussErweitern(alt, { strahlen: true, unschaerfe: true });
  for (const [k] of Object.entries(G.schlussUniforms())) assert.ok(neu.includes(k), k + ' im Shader');
  assert.ok(!G.schlussErweitern(alt, { strahlen: true }).includes('verwischt')); assert.throws(() => G.schlussErweitern('void main() {}', { strahlen: true }));
});
test('Schlussshader bleibt im alten Dialekt (OutputPass zeichnet mit RawShaderMaterial, GLSL 1): sonst ist die ganze Welt schwarz', async () => {
  const { schlussShader } = await import('../client/nachbild.mjs'), { OutputShader } = await import('../client/lib/jsm/shaders/OutputShader.js');
  const neu = G.schlussErweitern(schlussShader(OutputShader.fragmentShader), { strahlen: true, unschaerfe: true });
  assert.ok(!/\b(textureSize|texelFetch|textureLod|round|transpose|inverse)\s*\(|\buint\b/.test(neu));
});
test('Leuchten: die Glocke endet bei null (kein Kreis um den Blitz) und bleibt normiert', () => {
  for (const r of [3, 5, 7, 9, 11]) { const k = G.glockeWeich(r); assert.ok(Math.abs(k[0] + 2 * k.slice(1).reduce((a, b) => a + b, 0) - 1) < 1e-9); assert.ok(k.at(-1) > 0 && k.at(-1) / k[0] < 0.36); }
});
test('Staubbank: dünn und nah an der Kamera durchsichtig (keine Stufe verdeckt mehr als die andere)', () => {
  assert.ok(G.BANK.alpha <= 0.15); assert.ok(G.BANK.nah[0] >= 8 && G.BANK.nah[1] > G.BANK.nah[0]); assert.match(lies('client/grossfeuer.mjs'), /nah: BANK\.nah/);
});
test('Bildfolgen-Shader: Einbau passt auf den Shader in grossfeuer.mjs, Klammern gehen auf', () => {
  const s = lies('client/grossfeuer.mjs').replaceAll('${MAXL}', '4'), hol = n => s.match(new RegExp('const ' + n + ' = `([^`]*)`'))[1], vs = G.flipbookVS(hol('VS')), f = G.flipbookFS(hol('FS'));
  for (const t of [vs, f]) assert.equal([...t].filter(c => c === '{').length, [...t].filter(c => c === '}').length);
  assert.match(vs, /vBlitz = bl/); assert.match(f, /gWeiss > 0\.5/);
});
test('Blitz: grell, klingt ab, endet; stärkere Explosion heller', () => {
  assert.ok(G.blitzStaerke(0, 1) > 7); assert.ok(G.blitzStaerke(0.5, 1) < 2); assert.ok(G.blitzStaerke(1, 1) > 0.05); assert.equal(G.blitzStaerke(G.BLITZ.bis, 1), 0); assert.ok(G.blitzStaerke(0.2, 1.5) > G.blitzStaerke(0.2, 1));
});
test('Unschärfe: nur bei echter Bewegung, nicht bei Sprung, Kamerawechsel oder Zielfernrohr', () => {
  assert.equal(G.unschaerfeAn(0, 0, 70), false); assert.equal(G.unschaerfeAn(0.1, 0, 70), true); assert.equal(G.unschaerfeAn(0, 0.02, 70), true);
  assert.equal(G.unschaerfeAn(30, 0, 70), false); assert.equal(G.unschaerfeAn(0, 1.5, 70), false); assert.equal(G.unschaerfeAn(0.1, 0.02, 20), false);
});
test('Sonnenstrahlen: aus ohne Sonne und weit neben dem Bild, stärker im Staub', () => {
  assert.equal(G.strahlKraft(0, 1, 0, 0), 0); assert.equal(G.strahlKraft(1, 1, 2, 0), 0); assert.ok(G.strahlKraft(1, 1, 0, 0) > 2 * G.strahlKraft(1, 0, 0, 0));
});
test('Zusatzteilchen: Explosion legt Blitz, Fahnen, Staub und Glut an, alles vergeht wieder; der Staub bleibt dünn', () => {
  const schicht = () => ({ p: [], emit(o) { this.p.push({ x: o.pos.x, z: o.pos.z, alpha: o.alpha ?? 1 }); } }), F = { bank: schicht(), spur: schicht(), glut: schicht(), wracks: new Map(), haeuser: new Map(), boden: () => 0, brennt: () => 0 }, Z = new G.GefechtsZusatz(F);
  Z.explosion(0, 0, 0, 1, -0.2); Z.einschlag([5, 0, 5], 3, 0, false); const l = []; Z.lichter(l); assert.equal(l.length, 2); assert.ok(Z.wurf.length > 8 && F.bank.p.length === 2 * G.BANK.je && F.glut.p.length > 10);
  assert.ok(F.bank.p.every(q => q.alpha * 0.5 <= 0.21), 'dünn'); for (let i = 0; i < 200; i++) Z.schritt(0.025, { x: 0, z: 0 });
  assert.equal(Z.wurf.length, 0); assert.equal(Z.blitze.length, 0); assert.ok(F.spur.p.length > 50); assert.ok(Z.staub > 0.3); Z.leeren(); assert.equal(Z.staub, 0);
});
