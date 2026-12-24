// 21.12. Gregor: „die Bots scheinen durch Rauch und Qualm hindurchsehen zu können … die Drachenzähne keine Deckung zu geben … wie finden wir solche Fehler heraus?“
// Jede Schützenart × Deckung × Haltung und jede Rauchart in der echten Welt (Königsdorf). Eine neue Schützenart gehört in SCHUETZEN, eine neue Rauchquelle in RAUCH.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { ladeWelt } = await import('../server/welt.mjs'), { siehtZiel } = await import('../server/gegner_ki.mjs'), { lage } = await import('../server/botkampf.mjs'), { KolonnenSystem } = await import('../server/kolonne.mjs');
const { LageBild } = await import('../server/lagebild.mjs').then(m => ({ LageBild: m.LageBild ?? Object.values(m).find(v => typeof v === 'function' && v.prototype?.gesehen) }));
const { blickFrei, splitterAnteil, SPLITTER } = await import('../server/sicht.mjs'), { Qualm } = await import('../server/qualm.mjs'), { nebelSperrt } = await import('../gemeinsam/nebel.mjs');
const { schussBahn } = await import('../gemeinsam/kanone.mjs'), { ausOptionen } = await import('../server/einstellungen.mjs'), { FZ_BRAND } = await import('../server/fahrschema.mjs'), { TURMWURF } = await import('../gemeinsam/fahrzeuge.mjs');

const w = ladeWelt(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt_koenigsdorf')), g = w.gelaende, k = w.kollision, einst = ausOptionen({ zombies_grund: 0 }); einst.spielart = 'gefecht';
const HALT = { steht: {}, kniet: { geduckt: true }, liegt: { hingelegt: true } };
let uhr = 0;   // ms, eigene Uhr für den Qualm
const raum = { welt: w, einst, lauf: new Map(), zombies: { liste: new Map() }, zeit: null, granaten: { nebel: [], braende: [], windJetzt: () => [0, 0] }, fahr: { liste: [] } };
raum.qualm = new Qualm(raum, () => uhr); raum.nebelSperrt = (a, b, c, d) => nebelSperrt(raum.granaten.nebel, a, b, c, d, raum.qualm.liste());
const kol = Object.assign(Object.create(KolonnenSystem.prototype), { raum, sichtM: 200 }), bild = Object.assign(Object.create(LageBild.prototype), { raum });
// Schützenart → sieht der bei f das Ziel p in der Haltung h?
const SCHUETZEN = {
  'N-Soldat': (f, p, h) => siehtZiel({ id: '9', ...f, ebene: 0, soldat: 'ak', s: {} }, { ...p, ebene: 0, ...h }, { einst, kollision: k, gelaende: g, rnd: () => 0.5, zeit: 100, spieler: new Map(), alle: () => [], nebel: raum.nebelSperrt }),
  Bot: (f, p, h) => { raum.zombies.liste = new Map([['1', { id: '1', ...p, ebene: 0, soldat: 'ak', seite: 'n', ...h }]]); return !!lage(raum, { ...f, ebene: 0, seite: 'bw' })[0]?.sicht; },
  Wache: (f, p, h) => blickFrei(raum, f, { ...p, ...h }),
  Lagebild: (f, p, h) => bild.gesehen('bw', { ...p, ...h, liegt: !!h.hingelegt }, [{ ...f, auge: 1.55 }], 200),
  Panzer: (f, p, h) => kol.sieht({ ...f, k: -5 }, { ...p, ...h, liegt: !!h.hingelegt }),
};
const L = k.hind.liste, nimm = (f, n) => { const v = L.filter(f); return v.filter((_, i) => i % Math.max(1, Math.floor(v.length / n)) === 0).slice(0, n); };
const OBJ = { zahn: nimm(a => a.form === 'zahn', 14), igel: nimm(a => a.form === 'igel', 14), auto: nimm(a => a.art && a.h > 1.3 && a.h < 1.8, 14) }, ABST = { zahn: 1, igel: 1.2, auto: 2.4 };
// Linien Schütze (weit m) → Objekt → Ziel dicht dahinter; mit frei: nur Linien, auf denen sonst nichts steht (ein Stehender wäre zu sehen, wenn es das Objekt nicht gäbe)
function faelle(name, weit) {
  const aus = [];
  for (const a of OBJ[name]) for (let i = 0; i < 12; i++) {
    const u = [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)], p = { x: a.x + u[0] * ABST[name], z: a.z + u[1] * ABST[name] }, f = { x: a.x - u[0] * weit, z: a.z - u[1] * weit };
    if (k.blockiert(p.x, p.z, 0.3) || k.blockiert(f.x, f.z, 0.3) || !k.sichtfrei(f.x, f.z, p.x, p.z, 0) || Math.abs(g.hoeheAn(f.x, f.z, 0) - g.hoeheAn(p.x, p.z, 0)) > 0.6 || Math.abs(g.hoeheAn(a.x, a.z, 0) - g.hoeheAn(p.x, p.z, 0)) > 0.3) continue;
    aus.push([f, p]);
  }
  return aus;
}
const anteil = (F, s, h) => F.filter(([f, p]) => s(f, p, h)).length / F.length;

test('Welt hat Drachenzähne, Igel und Autos zum Prüfen', () => { for (const n of Object.keys(OBJ)) assert.ok(faelle(n, 35).length > 15, `${n}: ${faelle(n, 35).length} Linien`); });

for (const [art, s] of Object.entries(SCHUETZEN)) test(`${art}: hinter Drachenzahn, Igel und Auto zählt die Haltung`, () => {
  for (const n of Object.keys(OBJ)) {
    const F = faelle(n, 35), q = Object.fromEntries(Object.entries(HALT).map(([hn, h]) => [hn, anteil(F, s, h)])), t = `${art}/${n}: ${JSON.stringify(q)}`;
    assert.ok(q.steht > 0.4, 'stehend zu sehen – ' + t); assert.ok(q.liegt < 0.05, 'liegend verdeckt – ' + t); if (n !== 'zahn' && art !== 'Panzer') assert.ok(q.kniet < 0.1, 'kniend verdeckt – ' + t);
  }
});

// Rauchquellen: setzen(Ort) → ab wann/bis wann dicht (s). quer = seitlicher Abstand der Linie, bei dem noch / nicht mehr gesperrt wird
const leer = () => { uhr += 1e6; raum.granaten.nebel.length = 0; raum.granaten.braende.length = 0; raum.fahr.liste = []; raum.qualm.neuStart(); };
const wrack = art => (x, z, alter) => { raum.fahr.liste = [{ x, z, art, flags: FZ_BRAND, brandAb: uhr - alter * 1000 }]; }, panzerArt = Object.keys(TURMWURF)[0];
const RAUCH = {
  Rauchgranate: { setze: (x, z, t) => raum.granaten.nebel.push({ x, z, t, w: [0, 0] }), dicht: [2, 6, 20, 38], frei: [46], innen: 3, aussen: 12 },
  Autowrack: { setze: wrack('kombi'), dicht: [1, 10, 40], frei: [89], innen: 1, aussen: 3.5 },
  Panzerwrack: { setze: wrack(Number.isNaN(Number(panzerArt)) ? panzerArt : Number(panzerArt)), dicht: [1, 60, 300], frei: [605], innen: 1.2, aussen: 4.5 },
  Brandflaeche: { setze: (x, z, t) => raum.granaten.braende.push({ x, z, t, ebene: 0 }), dicht: [10, 30], frei: [], innen: 1.2, aussen: 6 },
  'Einschlag groß': { setze: (x, z, t) => { raum.qualm.staub(x, z, 3); uhr += t * 1000; }, dicht: [1, 10, 30], frei: [43], innen: 5, aussen: 17 },
};
// freie Wiese: von allen fünf Schützen auf 30 m zu sehen
const wiese = (() => { for (let x = -500; x < 500; x += 17) for (let z = -500; z < 500; z += 17) { const f = { x: x - 15, z }, ok = q => Object.values(SCHUETZEN).every(s => s({ x: x - 15, z: z + q }, { x: x + 15, z: z + q }, {})); if (!k.blockiert(f.x, f.z, 0.3) && [0, 5, 17, -3].every(ok)) return { x, z }; } return null; })();

test('freie Wiese gefunden', () => assert.ok(wiese));
for (const [art, s] of Object.entries(SCHUETZEN)) test(`${art}: dichter Rauch sperrt, dünner und verzogener nicht`, () => {
  const { x, z } = wiese, sieht = q => s({ x: x - 15, z: z + q }, { x: x + 15, z: z + q }, {});
  for (const [n, R] of Object.entries(RAUCH)) {
    for (const t of R.dicht) for (const q of [0, R.innen]) { leer(); R.setze(x, z, t); assert.equal(sieht(q), false, `${art} sieht durch ${n} (${t} s, ${q} m neben der Mitte)`); }
    for (const t of R.frei) { leer(); R.setze(x, z, t); assert.equal(sieht(0), true, `${n} nach ${t} s wieder frei`); }
    leer(); R.setze(x, z, R.dicht[1]); assert.equal(sieht(R.aussen), true, `${n}: ${R.aussen} m daneben frei`);
  }
  leer(); assert.equal(sieht(0), true);
});
test('zwei dünne Schwaden hintereinander sperren zusammen', () => {
  const D = [{ x: 5, z: 0, r: 1, d: 0.8 }]; assert.equal(nebelSperrt([], 0, 0, 20, 0, D), false); assert.equal(nebelSperrt([], 0, 0, 20, 0, [...D, { x: 12, z: 0, r: 1, d: 0.8 }]), true);
});

test('Splitter: Deckung zählt, daneben nicht', () => {
  const mittel = (n, h, weit, r) => { const F = faelle(n, weit); return F.reduce((a, [f, p]) => a + splitterAnteil(w, f.x, f.z, { ...p, ...h }, r), 0) / F.length; };
  for (const [n, max] of [['zahn', 0.45], ['auto', 0.35], ['igel', 0.7]]) for (const h of ['kniet', 'liegt']) assert.ok(mittel(n, HALT[h], 4, 5) < max, `${n} ${h}: ${mittel(n, HALT[h], 4, 5).toFixed(2)}`);
  assert.ok(mittel('zahn', {}, 4, 5) > mittel('zahn', HALT.liegt, 4, 5), 'stehend mehr als liegend');
  assert.ok(mittel('zahn', HALT.liegt, 4, 10) >= SPLITTER.schwer, 'schweres Geschoss kommt eher durch');
  const { x, z } = wiese; for (const h of Object.values(HALT)) assert.equal(splitterAnteil(w, x - 4, z, { x, z, ...h }), 1, 'freies Feld voll');
  const a = OBJ.zahn[0]; assert.equal(splitterAnteil(w, a.x + 1.3, a.z, { x: a.x + 1, z: a.z, hingelegt: true }), 1, 'direkt daneben voll');
});
test('Kanone: Haltung zählt beim direkten Treffer', () => {
  const { x, z } = wiese, y = g.terrainAn(x, z), trifft = (h, hoch) => { const m = [x - 12, g.terrainAn(x - 12, z) + hoch, z], ziel = y + hoch, l = Math.hypot(12, ziel - m[1]); return schussBahn({ m, d: [12 / l, (ziel - m[1]) / l, 0], reichweite: 25, kollision: k, gelaende: g, zombies: [{ id: 'a', x, z, ...h }] }).id === 'a'; };
  assert.ok(trifft({}, 1.7)); assert.ok(!trifft(HALT.kniet, 1.7)); assert.ok(trifft(HALT.kniet, 1.1)); assert.ok(!trifft(HALT.liegt, 1.1)); assert.ok(trifft(HALT.liegt, 0.45));
});
test('Rechenzeit: 20 000 Blicke unter 1,5 s', () => {
  const F = faelle('zahn', 35), ab = performance.now(); for (let i = 0; i < 20000; i++) { const [f, p] = F[i % F.length]; blickFrei(raum, f, p); }
  const ms = performance.now() - ab; console.log(`blickFrei: ${(ms / 20).toFixed(1)} µs je Blick`); assert.ok(ms < 1500, `${ms} ms`);
});
