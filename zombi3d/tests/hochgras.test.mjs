// 26.12. Hohes Gras am Straßenrand (gemeinsam/hochgras.mjs): Anzahl je Karte, Lage, Sichtschutz für beide Seiten, Server = Client; dazu dünneres Laub in Kertsch
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { hochgrasBauen, tarnfelder, Hochgras } from '../gemeinsam/hochgras.mjs';
import { FRUCHT } from '../gemeinsam/felder.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { sichtweite } from '../server/gegner_ki.mjs';
import { Kollision, imPolygon } from '../gemeinsam/kollision.mjs';
import { baumArt, nadelSetzen, KRONE } from '../gemeinsam/baeume.mjs';
const ord = w => new URL('../client/' + w + '/', import.meta.url), J = (w, n) => JSON.parse(fs.readFileSync(new URL(n, ord(w)), 'utf8'));
const WELTEN = { welt_kertsch: [90, 130], welt_koenigsdorf: [15, 30], welt: [4, 12] }, bau = w => hochgrasBauen(J(w, 'meta.json'), { strassen: J(w, 'strassen.json').strassen, ringe: J(w, 'haeuser_grund.json') });
const kertsch = ladeWelt(ord('welt_kertsch').pathname), boden = () => 0, p = (x, y, z) => ({ x, y, z });

test('viele Streifen in Kertsch, wenige in Königsdorf, ganz wenige in Geretsried, keine in Wetrowsk', () => {
  for (const [w, [von, bis]] of Object.entries(WELTEN)) { const n = bau(w).felder.length; assert.ok(n >= von && n <= bis, `${w}: ${n}`); }
  assert.equal(bau('welt_wetrowsk'), null);
});
test('Streifen sind 3 bis 4 m breit und stehen auf keiner Fahrbahn, keinem Haus und keinem geparkten Auto', () => {
  for (const w of Object.keys(WELTEN)) {
    const hg = bau(w), ringe = J(w, 'haeuser_grund.json').filter(r => r?.length), autos = J(w, 'behaelter.json').autos ?? [];
    for (const F of hg.felder) { assert.ok(F.b >= 1.5 && F.b <= 2 && F.a >= 6); for (let i = -4; i <= 4; i++) for (const v of [-F.b, 0, F.b]) { const [x, z] = hg.welt(F, F.a * i / 4, v); assert.ok(!ringe.some(r => imPolygon(r, x, z)), `${w}: Haus bei ${x.toFixed(0)}/${z.toFixed(0)}`); } }
    for (const a of autos) assert.equal(hg.fruchtAn(a.x, a.z), null);
    for (const s of J(w, 'strassen.json').strassen) for (let i = 0; i + 3 < s.p.length; i += 2) for (let t = 0; t < 1; t += 0.1) { const x = s.p[i] + (s.p[i + 2] - s.p[i]) * t, z = s.p[i + 1] + (s.p[i + 3] - s.p[i + 1]) * t; assert.equal(hg.fruchtAn(x, z), null, `${w}: Straße bei ${x.toFixed(0)}/${z.toFixed(0)}`); }
  }
});
test('der Server rechnet dieselben Streifen wie der Client', () => {
  const c = bau('welt_kertsch'), s = kertsch.hochgras; assert.equal(s.felder.length, c.felder.length); assert.equal(kertsch.kollision.hochgras, s);
  for (let i = 0; i < c.felder.length; i += 7) assert.deepEqual(s.felder[i].dichte, c.felder[i].dichte);
});
test('im hohen Gras: liegend und geduckt viel später gesehen, stehend nicht; Felder wirken weiter', () => {
  const F = kertsch.hochgras.felder.find(f => kertsch.hochgras.dichteAn(f, f.x, f.z) > 0.8), ctx = { einst: { truppen: {} }, boden: kertsch.boden, innen: kertsch.innen, felder: kertsch.tarnfelder, tageszeit: null }, q = { figur: 'bw_m5', anim: 'kriechen', hingelegt: true, x: F.x, z: F.z };
  const im = sichtweite(q, ctx), ohne = sichtweite(q, { ...ctx, felder: null }); assert.ok(im < ohne * 0.45, `${im} zu ${ohne}`);
  assert.equal(kertsch.tarnfelder.tarnung({ x: F.x, z: F.z }), FRUCHT[F.art].steht); const W = kertsch.felder.felder.find(f => f.art === 'weizen'); assert.equal(kertsch.tarnfelder.tarnung({ x: W.x, z: W.z }), kertsch.felder.tarnung({ x: W.x, z: W.z })); assert.equal(kertsch.tarnfelder.fruchtAn(W.x, W.z), 'weizen');
  kertsch.tarnfelder.walzen(F.x, F.z, 1.4); assert.equal(kertsch.tarnfelder.tarnung(q), 1, 'niedergewalzt'); assert.equal(tarnfelder(null, null), null);
});
test('hinter dem Streifen: geduckt und liegend verdeckt, stehend zu sehen; gilt in beide Richtungen, Schüsse gehen durch, niedergewalzt frei', () => {
  const hg = new Hochgras([['gras', 0, 0, 12, 1.8, 0]], { strassen: [], ringe: [], autos: [] }), k = new Kollision([], 500, []); k.hochgras = hg;
  const steht = p(0, 1.6, -8), liegt = p(0, 0.35, 5), kniet = p(0, 0.8, 5), auf = p(0, 1.6, 5);
  assert.ok(k.buschZwischen(steht, liegt, boden), 'liegend'); assert.ok(!k.buschZwischen(steht, auf, boden), 'stehend');
  assert.ok(k.buschZwischen(p(0, 1, -5), kniet, boden) && k.buschZwischen(p(0, 1, 5), p(0, 0.8, -5), boden), 'beide Richtungen gleich');
  assert.ok(!k.buschZwischen(p(20, 1, -5), p(20, 0.5, 5), boden), 'am Streifen vorbei'); assert.ok(k.sichtfrei(0, -8, 0, 5, 0), 'Schüsse gehen durch');
  for (let x = -3; x <= 3; x += 0.5) for (let z = -2; z <= 2; z += 0.5) hg.walzen(x, z, 1.2); assert.equal(hg.dichteAn(hg.felder[0], 0, 0) > 0.5 && k.buschZwischen(steht, liegt, boden), false, 'niedergewalzt');
});
test('dünnes Laub (Kertsch): eine Laubkrone allein verdeckt nicht mehr, zwei hintereinander schon', () => {
  assert.ok(kertsch.kollision.laubDuenn); nadelSetzen(0.5); const orte = []; for (let x = 20; x < 200 && orte.length < 2; x += 0.37) if (baumArt(x, 0) < 5 && (!orte.length || baumArt(x, 0) === baumArt(orte[0], 0) && x > orte[0] + 6)) orte.push(x);
  const h = 6, y = KRONE[baumArt(orte[0], 0)][0] * h + 1.2, sicht = (l, duenn) => { const k = new Kollision([], 500, l.map(x => [x, 0, h, 0.2])); k.belaubt = true; k.laubDuenn = duenn; return k.kroneZwischen(p(orte[0] - 15, y, 0.8), p(orte[1] + 15, y, 0.8), boden); };
  assert.ok(sicht([orte[0]], false)); assert.ok(!sicht([orte[0]], true)); assert.ok(sicht(orte, true));
});
