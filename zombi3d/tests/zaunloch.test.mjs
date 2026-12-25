// 25.12. Gregor: „in die Zäune und Betonwände möchte ich mit einer Grapi, Granate, PZF usw. ein Loch machen können, damit ich durch kann“ (gemeinsam/zaeune.mjs aufsprengen, client/zaunloch.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { Zaeune, LOCH, LIEGT, SPRENGWEITE, ZK, ZS, ZA_MAUER, ZA_HECKE } from '../gemeinsam/zaeune.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
const { lochKrim } = await import('../client/krimzaun.mjs'), { lochZaun, offeneEnden } = await import('../client/zaunloch.mjs'), { ZerstoerKlient } = await import('../client/zerstoerung.mjs');

const reihe = (sub, h, art = 0) => Array.from({ length: 6 }, (_, i) => [art, h, 0, i * 2.5, 0, i * 2.5 + 2.5, 0, sub, null, null]);   // Zaun entlang z bei x = 0
const eben = { terrainAn: () => 0, hoeheAn: () => 0 }, kol = l => { const k = new Kollision([], 1000); k.setzeZaeune(new Zaeune({ l })); return k; };

test('Eine Explosion am Betonzaun öffnet genau das getroffene Stück: man kommt hindurch, sieht hindurch und schießt hindurch', () => {
  const k = kol(reihe(ZK.BETON, 2.2)), z = k.zaeune; assert.ok(k.blockiert(0, 6.2, 0.3)); assert.equal(z.strahl(-5, 6.2, 5, 6.2).t < 1, true);
  assert.equal(z.aufsprengen(1.2, 6.2, ...SPRENGWEITE.granate), 1); assert.deepEqual([...z.weg], [0, 0, LOCH, 0, 0, 0]); assert.deepEqual(z.neu, [2]);
  for (let x = -1; x <= 1; x += 0.1) assert.ok(!k.blockiert(x, 6.2, 0.35), 'Weg frei'); assert.equal(z.strahl(-5, 6.2, 5, 6.2).t, 1); assert.equal(z.strahl(-5, 6.2, 5, 6.2, true).t, 1); assert.ok(k.blockiert(0, 9, 0.3), 'das Nachbarstück steht');
});

test('Am Stoß zweier Platten fallen beide; zu weit weg oder hoch darüber passiert nichts; Masten hält nur die kleine Sprengung aus', () => {
  let z = new Zaeune({ l: reihe(ZK.BETON, 2.2) }); assert.equal(z.aufsprengen(-1, 5.1, ...SPRENGWEITE[1]), 2); assert.deepEqual([...z.weg], [0, LOCH, LOCH, 0, 0, 0]);
  z = new Zaeune({ l: reihe(ZK.BETON, 2.2) }); assert.equal(z.aufsprengen(2, 6, ...SPRENGWEITE.granate), 0, '2 m entfernt'); assert.equal(z.aufsprengen(1, 6, ...SPRENGWEITE.granate, { ueber: 6 }), 0, 'auf dem Dach daneben'); assert.equal(z.aufsprengen(1, 6, ...SPRENGWEITE.granate, { ueber: 1.5 }), 1);
  for (const [sub, h, art] of [[0, 1.4, 0], [ZK.BLECH, 1.8, 0], [ZK.TOR, 2, 0], [ZS.HOCH, 4, 0], [0, 1.8, ZA_MAUER], [0, 2, ZA_HECKE]]) { const q = new Zaeune({ l: reihe(sub, h, art) }); assert.equal(q.aufsprengen(1, 6.2, ...SPRENGWEITE.granate), 1, `${art}/${sub}`); assert.equal(q.weg[2], LOCH); }
  const m = new Zaeune({ l: [[0, 8, 0, 0, 0.3, 0, 0, ZS.MAST]] }); assert.equal(m.aufsprengen(0.5, 0, ...SPRENGWEITE.granate), 0); assert.equal(m.aufsprengen(0.5, 0, ...SPRENGWEITE[2], { stark: true }), 1); assert.equal(m.weg[0], LIEGT, 'Mast kippt um, statt zu zerspringen');
  z.stellen(); assert.ok(z.weg.every(v => v === 0), '„Welt neu beginnen“');
});

test('Geschosse: Betonzaun und Mauer halten jedes auf, Latten und Blech nur das des Spielers und erst, wenn es scharf ist', () => {
  const bahn = (k, opt, y = 1.2, dy = 0) => schussBahn({ m: [-30, y, 6.2], d: [Math.sqrt(1 - dy * dy), dy, 0], reichweite: 100, kollision: k, gelaende: eben, ...opt });
  const beton = kol(reihe(ZK.BETON, 2.2)), blech = kol(reihe(ZK.BLECH, 1.8)), hecke = kol(reihe(0, 2, ZA_HECKE)); assert.equal(bahn(beton, {}).art, 'luft', 'ohne Angabe wie bisher');
  for (const zaun of ['hart', 'alle']) { const b = bahn(beton, { zaun }); assert.equal(b.zaun, 2); assert.ok(Math.abs(b.punkt[0]) < 0.01); assert.equal(bahn(beton, { zaun }, 2.5).art, 'luft', 'darüber hinweg'); }
  assert.equal(bahn(blech, { zaun: 'hart' }).art, 'luft'); assert.equal(bahn(blech, { zaun: 'alle' }).zaun, 2); assert.equal(bahn(blech, { zaun: 'alle', zaunAb: 31 }).art, 'luft', 'noch nicht scharf'); assert.equal(bahn(beton, { zaun: 'alle', zaunAb: 31 }).zaun, 2, 'Beton hält auch das nicht scharfe auf'); assert.equal(bahn(hecke, { zaun: 'alle' }).art, 'luft');
  assert.equal(bahn(beton, { zaun: 'alle', zombies: [{ id: 'z', x: -5, z: 6.2 }] }).zaun, undefined, 'davor steht jemand'); beton.zaeune.fallen(2, LOCH); assert.equal(bahn(beton, { zaun: 'alle' }).art, 'luft', 'durch das Loch');
});

test('Bild: Lücke in der Mitte frei, Reste an beiden Enden, nichts schwebt, auch am Hang', () => {
  class Netz { constructor() { this.e = []; } viereck(e) { this.e.push(e); } } const hang = (x, z) => 0.18 * z + 0.05 * x;
  for (const [sub, h, art] of [[ZK.BETON, 2.2], [ZK.BLECH, 1.8], [ZK.TOR, 2], [ZK.WELLE, 1.1], [ZK.STAB, 1], [0, 1.4, 'latten'], [0, 1.4, 'jaeger'], [0, 1.4, 'matte'], [0, 1.5, 'maschen']]) for (let nr = 0; nr < 6; nr++) {
    const z = new Zaeune({ l: reihe(sub, h) }), s = z.seg[nr], b = new Netz(); z.fallen(nr, LOCH); const offen = offeneEnden(z, nr); assert.deepEqual(offen, [false, false]);
    if (sub) lochKrim(b, s, nr, hang(s.x0, s.z0), hang(s.x1, s.z1), hang, offen); else lochZaun({ blatt: b, holz: b, hell: b }, s, nr, hang(s.x0, s.z0), hang(s.x1, s.z1), hang, { art, P0: 2, offen });
    const wer = `${sub}/${art ?? ''} Nr. ${nr}`; assert.ok(b.e.length > 12, wer); let oben = 0; for (const e of b.e) for (const p of e) assert.ok(p.every(Number.isFinite), wer);
    const mitte = (s.z0 + s.z1) / 2; for (const e of b.e) { const hoch = e.map(p => p[1] - hang(p[0], p[2])); if (e.some(p => Math.abs(p[2] - mitte) > 1)) oben = Math.max(oben, ...hoch); for (const [i, p] of e.entries()) if (Math.abs(p[2] - mitte) < 0.45) assert.ok(hoch[i] < 0.45, `${wer}: ${hoch[i].toFixed(2)} m hoch mitten in der Lücke`); }
    assert.ok(oben > h * 0.75, `${wer}: Reste nur ${oben.toFixed(2)} m hoch`);
    // jedes zusammenhängende Teil berührt den Boden oder ein anderes, das ihn berührt
    const punkte = c => Array.from({ length: 49 }, (_, i) => { const u = (i % 7) / 6, v = Math.floor(i / 7) / 6; return [0, 1, 2].map(j => (c[0][j] * (1 - u) + c[1][j] * u) * (1 - v) + (c[3][j] * (1 - u) + c[2][j] * u) * v); }), P = b.e.map(punkte), nah = (i, j) => P[i].some(p => P[j].some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.12)), fest = b.e.map(e => e.some(p => p[1] - hang(p[0], p[2]) < 0.06)); for (let n = 1; n;) { n = 0; b.e.forEach((e, i) => { if (!fest[i] && b.e.some((_, j) => fest[j] && nah(i, j))) { fest[i] = true; n++; } }); }
    assert.deepEqual(b.e.filter((_, i) => !fest[i]).map(e => e[0].map(v => +v.toFixed(2))), [], wer + ': Teile schweben');
  }
  const z = new Zaeune({ l: reihe(ZK.BETON, 2.2) }); z.fallen(1, LOCH); z.fallen(2, LOCH); assert.deepEqual(offeneEnden(z, 2), [true, false]);
});

test('Bildschirm: Nachricht mit zl öffnet, ohne zl wirft um; wer später beitritt, bekommt denselben Stand', () => {
  const k = kol(reihe(ZK.BETON, 2.2)), staub = [], K = new ZerstoerKlient({ netz: { ereignis: {} }, kollision: k, gelaende: eben, effekte: { staub: { ausstossen: (...a) => staub.push(a) }, funken: { ausstossen() {} } } });
  K.anwenden({ b: [], l: [], z: [1, 2], zl: [2], neu: 1 }); assert.deepEqual([...k.zaeune.weg], [0, LIEGT, LOCH, 0, 0, 0]); assert.ok(staub.length >= 5); K.anwenden({ b: [], l: [], z: [3], zl: [3], neu: 0 }); assert.deepEqual([...k.zaeune.weg], [0, 0, 0, LOCH, 0, 0]);
});
