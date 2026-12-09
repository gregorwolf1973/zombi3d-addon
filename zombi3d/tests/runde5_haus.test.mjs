// 0.35.0: Verfolgerkamera im Haus (sieht über Wände hinweg, steiler, Zielen unverändert), weiß gestrichene Räume, Bilder an den Wänden, neue Möbelmaße.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { kameraSetzen, innenNeigung, SICHT_TIEF, INNEN_NEIGUNG, INNEN_MIN } from '../client/kamera.mjs';
import { Steuerung, ZIEL_STEIL } from '../client/steuerung.mjs';
import { weisseRaeume, raumFarben, IMMER_WEISS } from '../gemeinsam/innendeko.mjs';
import { wandBilder, bilderOhneLoecher, BILD_OBEN, BILD_UNTEN } from '../gemeinsam/innenbilder.mjs';
import { GEMAELDE, ATLAS } from '../gemeinsam/gemaelde.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { wandStuecke, stueck, stueckAus, stueckeUeberlappen } from '../gemeinsam/innenstuecke.mjs';
import { lochSetzen, loecherSchliessen } from '../gemeinsam/wandloch.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const three = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'lib', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const { wandGeometrie, Puffer, LAIBUNG } = await import('../client/innengeometrie.mjs');
const { gemaeldeGeometrie } = await import('../client/innendeko.mjs');

const daten = ladeInnenDaten(WELT_ORDNER);
const geschosse = () => daten.haeuser.flatMap(p => [[p, p], ...(p.og ? [[p, p.og]] : [])]);
const inn = welt.innen, kol = welt.kollision, G = welt.gelaende;
const cam = () => ({ position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, ziel: null, lookAt(...z) { this.ziel = z; } });
const stand = (extra = {}) => ({ yaw: 0, pitch: 0.22, abstand: 7, zielF: 0, egoModus: false, ...extra });
const standorte = () => {
  const aus = [];
  for (const h of inn.haeuser) for (const [eb, g] of [[0, h.plan], ...(h.plan.og ? [[1, h.plan.og]] : [])]) for (const r of g.raeume) if (!kol.blockiert(r.x, r.z, 0.3, eb) && inn.hausAn(r.x, r.z) === h.k) aus.push({ h, eb, x: r.x, z: r.z });
  return aus;
};

test('Kamera im Haus: meistens voller Abstand, nur wirklich verdeckende Wände holen sie heran; die Brust bleibt fast immer zu sehen', () => {
  let n = 0, voll = 0, frei = 0;
  for (const o of standorte()) for (let i = 0; i < 8; i++) {
    const y = G.hoeheAn(o.x, o.z, o.eb), st = stand({ yaw: i * Math.PI / 4 + 0.1 }), c = cam(), ohne = cam();
    kameraSetzen(c, G, st, o.x, y, o.z, kol, false, true, o.eb); kameraSetzen(ohne, G, stand({ yaw: st.yaw }), o.x, y, o.z, { innen: inn, strahl: () => 1 }, false, true, o.eb);   // ohne Wand, aber mit Innenwelt: in Großhallen gilt ein größerer Wunschabstand (0.99.49)
    const q = Math.hypot(c.position.x - o.x, c.position.z - o.z) / Math.hypot(ohne.position.x - o.x, ohne.position.z - o.z);
    assert.ok(q <= 1 + 1e-9 && q > 0, 'nie weiter als gewünscht');
    n++; if (q > 0.999) voll++;
    const boden = o.h.plan.yf + o.eb * 2.8;
    if (kol.strahl(o.x, o.z, c.position.x, c.position.z, o.eb, inn.sichtVerdeckt(o.h.k, y + 1.5 - SICHT_TIEF - boden, c.position.y - boden)) >= 1) frei++;
  }
  assert.ok(n > 4000, `${n} Lagen`);
  assert.ok(voll / n > 0.75, `voller Abstand: ${(100 * voll / n).toFixed(1)} %`);
  assert.ok(frei / n > 0.9, `Brust frei: ${(100 * frei / n).toFixed(1)} %`);
});

test('Kamera: Stürze verdecken nur in ihrem Höhenband, Geländer nur unten, fremde Häuser in voller Höhe', () => {
  const h = inn.haeuser.find(q => q.sturz.length && q.sturz.some(s => !s.aus)), s = h.sturz.find(q => !q.aus), filter = inn.sichtVerdeckt(h.k, 1.2, 1.2), flach = (a, b) => inn.sichtVerdeckt(h.k, a, b)(h, s, 0.5);
  assert.equal(filter(h, s, 0.5), false, 'unter dem Sturz hindurch'); assert.equal(flach(2.3, 2.3), true, 'im Sturz'); assert.equal(flach(3, 3), false, 'darüber hinweg');
  const wand = h.wand.find(q => !q.aus && !q.oben);
  assert.equal(inn.sichtVerdeckt(h.k, 2, 2)(h, wand, 0.5), true); assert.equal(inn.sichtVerdeckt(h.k, 2.8, 2.8)(h, wand, 0.5), false);
  const og = inn.haeuser.find(q => q.wand1.some(w => w.oben)), gelaender = og.wand1.find(w => w.oben);
  assert.equal(inn.sichtVerdeckt(og.k, 1.2, 4)(og, gelaender, 0.1), false); assert.equal(inn.sichtVerdeckt(og.k, 0.5, 0.9)(og, gelaender, 0.5), true);
  const fremd = inn.sichtVerdeckt(h.k + 1, 9, 9); assert.equal(fremd(h, wand, 0.5), true); assert.equal(fremd(h, s, 0.5), false);
});

test('Neigung im Haus: um 0,85, mit der Maus verstellbar, beim Zielen und in Ego wie bisher; draußen unverändert', () => {
  assert.ok(Math.abs(innenNeigung(0.22) - INNEN_NEIGUNG) < 1e-9 && INNEN_NEIGUNG >= 0.75 && INNEN_NEIGUNG <= 0.9);
  assert.equal(innenNeigung(-0.9), INNEN_MIN); assert.ok(innenNeigung(0.5) > innenNeigung(0.22) && innenNeigung(0) < innenNeigung(0.22) && innenNeigung(1.35) <= 1.35);
  const winkel = (st, drin, dt) => { const c = cam(); kameraSetzen(c, { hoeheAn: () => 0 }, st, 0, 0, 0, null, false, drin, 0, dt); return Math.atan2(c.position.y - 1.5, Math.hypot(c.position.x - (st.egoModus ? 0 : 0.6 + 0.25 * (st.zielF ?? 0)), c.position.z)); };
  assert.ok(Math.abs(winkel(stand(), true) - INNEN_NEIGUNG) < 1e-6);
  assert.ok(Math.abs(winkel(stand(), false) - 0.22) < 1e-6);
  assert.ok(Math.abs(winkel(stand({ zielF: 1 }), true) - 0.55) < 1e-6, 'Zielen im Haus wie bisher');
  assert.ok(Math.abs(winkel(stand({ zielF: 1, pitch: 0.9 }), true) - 0.9) < 1e-6);
  // weich beim Betreten und Verlassen
  const st = stand(); winkel(st, false, 0.016);
  const eins = winkel(st, true, 0.05); assert.ok(eins > 0.25 && eins < 0.6, 'erster Schritt: ' + eins);
  for (let i = 0; i < 100; i++) winkel(st, true, 0.05); assert.ok(Math.abs(winkel(st, true, 0.05) - INNEN_NEIGUNG) < 1e-3);
  const raus = winkel(st, false, 0.05); assert.ok(raus < INNEN_NEIGUNG && raus > 0.5);
  // steiler Blick im Haus gilt als Draufsicht (Schuss auf den Punkt unter dem Fadenkreuz), nicht beim Zielen, nicht in Ego, nicht draußen
  const sicht = s => Object.getOwnPropertyDescriptor(Steuerung.prototype, 'draufsicht').get.call(s);
  const a = stand(); winkel(a, true); assert.ok(a.innenSteil && sicht(a)); assert.ok(!sicht({ ...a, zielen: true }) && !sicht({ ...a, egoModus: true }));
  const b = stand(); winkel(b, false); assert.ok(!b.innenSteil && !sicht(b)); assert.ok(sicht(stand({ pitch: ZIEL_STEIL + 0.1 })));
  const c = stand({ pitch: -0.3 }); winkel(c, true); assert.ok(!c.innenSteil, 'mit der Maus nach oben: gewöhnlicher Blick');
});

test('Weiße Räume: etwa 4 von 10, Bad und Küche immer, ausgebrannt und Hallen nie, neutral und für alle gleich', () => {
  let n = 0, weiss = 0;
  for (const [p, g] of geschosse()) {
    const w = weisseRaeume(p, g), f = raumFarben(p, g);
    assert.deepEqual(w, weisseRaeume(JSON.parse(JSON.stringify(p)), g === p ? undefined : p.og)); assert.deepEqual(f.map(q => q.weiss), w);
    g.raeume.forEach((r, i) => {
      if (p.halle || p.zustand === 'ausgebrannt') return assert.equal(w[i], false, p.id);
      n++; if (w[i]) { weiss++; assert.ok(f[i].wand[0] === f[i].wand[1] && f[i].wand[1] === f[i].wand[2] && f[i].wand[0] > 0.8, 'neutral und hell'); }
      if (IMMER_WEISS.has(r.typ)) assert.equal(w[i], true, `${p.id}: ${r.typ}`);
    });
  }
  assert.ok(weiss / n > 0.35 && weiss / n < 0.45, `Anteil ${(100 * weiss / n).toFixed(1)} %`);
});

test('Wandgeometrie: weiße Flächen liegen vor weißen Räumen (auch Innenseiten der Außenwände), zusammen bleibt alles erhalten', () => {
  let geprueft = 0, aussen = 0;
  for (const p of daten.haeuser.filter(q => !q.halle && q.zustand === 'bewohnt').slice(0, 25)) {
    const f = raumFarben(p), raum = (x, z) => p.raeume.findIndex(r => r.polys.some(pg => imPolygon(pg, x, z)));
    const farbe = { raum, weiss: r => f[r].weiss, von: r => f[Math.max(0, r)].wand }, W = new Puffer(), rest = wandGeometrie(p, farbe, W), ganz = wandGeometrie(p, farbe);
    assert.equal(rest.attributes.position.count + W.p.length / 3, ganz.attributes.position.count, p.id);
    for (let i = 0; i < W.p.length; i += 18) {   // je Rechteck 6 Ecken
      const nx = W.n[i], ny = W.n[i + 1], nz = W.n[i + 2]; if (ny || Math.abs(W.c[i] - LAIBUNG[0]) < 1e-6 && Math.abs(W.c[i + 2] - LAIBUNG[2]) < 1e-6) continue;   // 0.99.50 verputzte Laibungen der Außenwände
      let x = 0, z = 0; for (let j = 0; j < 18; j += 3) { x += W.p[i + j] / 6; z += W.p[i + j + 2] / 6; }
      const r = raum(x + nx * 0.16, z + nz * 0.16); if (r < 0) continue;   // Türlaibungen, Randstücke
      if (f[r].weiss) geprueft++; else aussen++;
    }
  }
  assert.ok(geprueft > 150 && aussen / (geprueft + aussen) < 0.08, `${geprueft} richtig, ${aussen} an anderen Räumen (Enden, Ecken)`);
});

// unabhängige Prüfung eines Bildes gegen den Plan
function pruefeBild(p, g, q) {
  const w = g.waende[q.wi], dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, motiv = GEMAELDE[q.m], wo = `${p.id} Wand ${q.wi}`;
  assert.ok(!w.h && q.u0 >= 0.1 && q.u1 <= L - 0.1, wo + ': Wandende');
  assert.ok(Math.abs(q.b / q.h / (motiv.w / motiv.h) - 1) < 0.01, wo + ': verzerrt');
  assert.ok(q.y - q.h / 2 >= g.yf + BILD_UNTEN - 0.002 && q.y + q.h / 2 <= g.yf + BILD_OBEN + 0.002, wo + ': Höhe');
  for (const o of w.oe0 ?? w.oe ?? []) assert.ok(q.u1 <= o[0] - 0.15 || q.u0 >= o[1] + 0.15, `${wo}: vor ${o[4]}`);
  assert.ok(Math.abs(Math.abs(-(q.x - w.a[0]) * uz + (q.z - w.a[1]) * ux) - w.d / 2) < 0.003, wo + ': nicht auf der Wand');
  const raum = g.raeume[q.raum];
  for (const s of [-q.b / 2, 0, q.b / 2]) assert.ok(raum.polys.some(pg => imPolygon(pg, q.x + ux * s + q.nx * 0.14, q.z + uz * s + q.nz * 0.14)), wo + ': außerhalb des Raums');
  const davor = stueck(q.x + q.nx * 0.07, q.z + q.nz * 0.07, ux, uz, q.b / 2, 0.05);
  g.waende.forEach((v, i) => { if (i !== q.wi) assert.ok(!wandStuecke({ ...v, oe: v.oe0 ?? v.oe }).some(s => stueckeUeberlappen(davor, s)), `${wo}: Wand ${i} davor`); });
  const tief = stueck(q.x + q.nx * 0.2, q.z + q.nz * 0.2, ux, uz, q.b / 2, 0.18);
  for (const m of g.moebel) {
    const k = MOEBEL[m.art]; if (k.flach) continue;
    const oben = (m.y ?? 0) + (m.u ? k.t : k.h); if (oben <= q.y - g.yf - q.h / 2) continue;
    assert.ok(!stueckeUeberlappen(tief, stueckAus(m.x, m.z, m.w, k.b, m.u ? k.h : k.t)), `${wo}: ${m.art} davor`);
  }
  for (const f of g.fenster) if (f.nx * q.nx + f.nz * q.nz > 0.7 && Math.abs((f.x - q.x) * q.nx + (f.z - q.z) * q.nz) < 0.9) assert.ok(Math.abs((f.x - q.x) * ux + (f.z - q.z) * uz) >= q.b / 2 + (f.b + 0.55) / 2, wo + ': vor dem Fenster (Bretter)');
}

test('Bilder: fest je Haus, nur an freier Wand (nie vor Fenstern, Türen, hohen Möbeln, Ecken), unverzerrt; Atlas und Quellen vorhanden', () => {
  let n = 0; const motive = new Set();
  for (const [p, g] of geschosse()) {
    const l = wandBilder(p, g); assert.deepEqual(l, wandBilder(JSON.parse(JSON.stringify(p)), g === p ? undefined : JSON.parse(JSON.stringify(p.og))), p.id);
    if (p.zustand === 'ausgebrannt' || p.halle || p.lager) assert.equal(l.length, 0, p.id);
    for (const q of l) { pruefeBild(p, g, q); motive.add(q.m); n++; }
    l.forEach((a, i) => l.slice(i + 1).forEach(b => assert.ok(a.nx * b.nx + a.nz * b.nz < 0.7 || Math.hypot(a.x - b.x, a.z - b.z) > (a.b + b.b) / 2, p.id + ': Bilder übereinander')));
  }
  assert.ok(n > 500 && n < 30000, `${n} Bilder`); assert.equal(motive.size, GEMAELDE.length); assert.ok(GEMAELDE.length >= 15);
  for (const g of GEMAELDE) assert.ok(g.x >= 0 && g.y >= 0 && g.x + g.w <= ATLAS && g.y + g.h <= ATLAS, g.name);
  const wurzel = path.join(WELT_ORDNER, '..', '..'), jpg = fs.statSync(path.join(wurzel, 'client', 'grafik', 'gemaelde.jpg'));
  assert.ok(jpg.size > 50e3 && jpg.size < 400e3, `Atlas ${jpg.size} Bytes`);
  const credits = fs.readFileSync(path.join(wurzel, 'CREDITS.md'), 'utf8');
  for (const name of ['Courbet', 'Bierstadt', 'Waldmüller', 'Church', 'Cole', 'Gogh', 'Beers', 'Mielich', 'Rembrandt', 'Cézanne', 'Bosschaert', 'Kalf', 'Vallayer-Coster']) assert.ok(credits.includes(name), name);
});

test('Bild-Geometrie: Vorderseite zeigt in den Raum, rechts bleibt rechts, Kopf oben', () => {
  const [p, g] = geschosse().find(([p, g]) => wandBilder(p, g).length), l = wandBilder(p, g), geo = gemaeldeGeometrie(l), pos = geo.attributes.position.array, uv = geo.attributes.uv.array, nor = geo.attributes.normal.array;
  assert.equal(geo.attributes.position.count, l.length * 30);   // Vorderseite + 4 Kanten
  l.forEach((q, k) => {
    const v = k * 30, ecken = [...Array(6).keys()].map(i => ({ x: pos[(v + i) * 3], y: pos[(v + i) * 3 + 1], z: pos[(v + i) * 3 + 2], u: uv[(v + i) * 2], v: uv[(v + i) * 2 + 1] }));
    assert.ok(Math.abs(nor[v * 3] - q.nx) < 1e-6 && Math.abs(nor[v * 3 + 2] - q.nz) < 1e-6);
    // Umlaufsinn passt zur Normalen (sonst unsichtbar)
    const [a, b, c] = ecken, e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
    assert.ok((e1[1] * e2[2] - e1[2] * e2[1]) * q.nx + (e1[0] * e2[1] - e1[1] * e2[0]) * q.nz > 0);
    const rechts = e => (e.x - q.x) * q.nz - (e.z - q.z) * q.nx;
    for (const e of ecken) for (const f of ecken) { if (rechts(e) > rechts(f) + 0.1) assert.ok(e.u > f.u, 'seitenverkehrt'); if (e.y > f.y + 0.1) assert.ok(e.v > f.v, 'kopfüber'); }
  });
});

test('Wandlöcher: nur die Bilder an der Lochstelle verschwinden, die übrigen bleiben genau hängen', () => {
  const frisch = new Innen(JSON.parse(JSON.stringify(daten)));
  let versucht = 0;
  for (const h of frisch.haeuser) {
    if (h.plan.halle || versucht >= 12) continue;
    const vorher = wandBilder(h.plan); if (vorher.length < 3) continue;
    const q = vorher[0]; assert.ok(lochSetzen(frisch, h.k, q.wi, q.u0 - 0.4, q.u1 + 0.4)); versucht++;
    const nachher = wandBilder(h.plan); assert.deepEqual(nachher, vorher, 'Plätze ändern sich durch das Loch nicht');
    const sicht = bilderOhneLoecher(nachher, h.plan); assert.ok(!sicht.some(b => b.wi === q.wi && b.u0 === q.u0), 'Bild über dem Loch ist weg');
    for (const b of vorher) { const nah = h.plan.waende[b.wi].oe.some(o => o[4] === 'loch' && b.u1 > o[0] - 0.45 && b.u0 < o[1] + 0.45); assert.equal(sicht.some(s => s.wi === b.wi && s.u0 === b.u0), !nah); }
  }
  assert.ok(versucht >= 10); loecherSchliessen(frisch);
  for (const h of frisch.haeuser) assert.deepEqual(bilderOhneLoecher(wandBilder(h.plan), h.plan), wandBilder(h.plan));
});

test('Möbel: Betten 0,72 m hoch (weiter auch unter Fenstern), Kühlschrank 0,6 m breit; Pläne ohne neue unerreichbare Stellen, Behälter-Ids eindeutig', () => {
  assert.equal(MOEBEL.bett.h, 0.72); assert.equal(MOEBEL.einzelbett.h, 0.72); assert.ok(MOEBEL.bett.vorFenster && MOEBEL.einzelbett.vorFenster); assert.equal(MOEBEL.kuehlschrank.b, 0.6);
  const ids = geschosse().flatMap(([, g]) => g.behaelter.map(b => b.id)); assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(geschosse().flatMap(([p, g]) => (g.warnungen ?? []).filter(w => w.startsWith('UNERREICHBAR')).map(w => p.id + ' ' + w)), []);   // (Häuser mit unerreichbaren Stellen bleiben in der 1,5-km-Karte zu: tools/innen_vorbereiten.mjs)
  let bett = 0; for (const [, g] of geschosse()) for (const m of g.moebel) if (m.art === 'bett' || m.art === 'einzelbett') if (g.fenster.some(f => stueckeUeberlappen(stueckAus(m.x, m.z, m.w, MOEBEL[m.art].b, MOEBEL[m.art].t), stueck(f.x, f.z, -f.nz, f.nx, f.b / 2 + 0.15, 0.45)))) bett++;
  assert.ok(bett > 10, `${bett} Betten unter einem Fenster`);
});
