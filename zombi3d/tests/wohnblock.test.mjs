// 25.12.2026 LVL3 Kertsch: Treppenhäuser mit Wohnungen in den Hochhäusern (gemeinsam/wohnblock.mjs, Türen server/tueren.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { BLOCK, blockRahmen } from '../gemeinsam/wohnblock.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { TuerSystem } from '../server/tueren.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { starte } from '../server/index.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { TREPPE } from '../server/auflauern.mjs';
import { freierPort, bis } from './hilfe.mjs';

const welt = ladeWelt(path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt_kertsch')), { kollision: k, gelaende: g, innen } = welt, H = k.hoch, bloecke = innen.haeuser.filter(h => h.plan.block);

test('44 Hochhäuser: über zwei Treppen von der Haustür zur Dachtür und zurück', () => {
  assert.equal(bloecke.length, 44); assert.equal(H.liste.length, 44);
  for (const h of bloecke) {
    const R = blockRahmen(h.plan), l = { ebene: 0, blick: 0, anim: 'stehen' }; [l.x, l.z] = R.p(0.1, 0.8);
    const nach = (u, t) => { for (let i = 0; i < 200; i++) { const [x, z] = R.p(u, t), dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < 0.12) return; bewegeSpieler(l, { dx: dx / d, dz: dz / d, s: 0, b: 0, d: 0.05 }, k); } assert.fail(`Haus ${h.nr}: ${u}/${t} nicht erreicht, steht bei ${R.zu(l.x, l.z)} Ebene ${l.ebene}`); };
    const hoch = () => g.hoeheAn(l.x, l.z, l.ebene) - h.plan.yf;
    nach(BLOCK.t1, 1.2); nach(BLOCK.t1, 6); assert.equal(l.ebene, 1); nach(0, 6.2); assert.ok(Math.abs(hoch() - GESCHOSS_H) < 0.02); assert.equal(H.tuerBei(l), null, 'auf dem Absatz geht es noch nicht aufs Dach');
    nach(0, 3.7); assert.ok(hoch() > GESCHOSS_H * 1.4 && hoch() < GESCHOSS_H * 1.6, 'mitten auf der zweiten Treppe'); nach(0, 1.2); assert.ok(Math.abs(hoch() - 2 * GESCHOSS_H) < 0.02); nach(1.7, 1.2); assert.equal(H.tuerBei(l)?.was, 'hinauf');
    nach(0, 1.2); nach(0, 6.2); nach(BLOCK.t1, 6); nach(BLOCK.t1, 1.2); assert.equal(l.ebene, 0); nach(0, 1);
  }
});

test('zwei oder drei Wohnungen je Etage, jedes Zimmer erreichbar, Nummern fortlaufend', () => {
  for (const h of bloecke) {
    const R = blockRahmen(h.plan), nummern = []; h.gitter = null;
    for (const [e, pl] of [[0, h.plan], [1, h.plan.og]]) {
      const [x, z] = R.p(0.1, 6.3), von = innen.raumAn(h.k, x, z, e), G = innen.gitterBauen(h, e), zelle = (a, b) => Math.round((a - G.x0) / G.ST) * G.nz + Math.round((b - G.z0) / G.ST), feld = innen.feldZu(G, zelle(x, z)); assert.equal(pl.raeume[von - e * 100].typ, 'treppenhaus');
      nummern.push(...h.whg[e].map(d => d.whg)); assert.ok(h.whg[e].length >= 2 && h.whg[e].length <= 3, `Haus ${h.nr}`);
      pl.raeume.forEach((r, i) => { const weg = innen.route(h.k, von, i + e * 100); if (r.zu) { assert.equal(r.typ, 'leer'); assert.ok(!weg?.length); return; } if (i + e * 100 !== von) assert.ok(weg?.length, `Haus ${h.nr} ${r.typ}`); });
      for (const d of pl.tueren) for (const s of [1, -1]) if (!d.haus) { let da = false; for (const a of [0.5, 0.65, 0.8, 0.95]) da ||= feld[zelle(d.x + d.nx * a * s, d.z + d.nz * a * s)] >= 0; assert.ok(da, `Haus ${h.nr}: Tür ${d.id} Seite ${s}`); }
    }
    assert.deepEqual([...nummern].sort((a, b) => a - b), nummern.map((_, i) => i + 1), `Haus ${h.nr}`); h.gitter = null;
  }
});

test('Wohnungstür: zu sperrt sie Weg, Sicht und Schuss, je Etage für sich; E schaltet um, Bots und Soldaten öffnen sie im Gehen', () => {
  const h = bloecke[0], d = h.whg[1].find(q => innen.naechsteTuer(q.x + q.nx, q.z + q.nz, 2.4, 1) === q), unten = h.whg[0].find(q => Math.hypot(q.x - d.x, q.z - d.z) < 1), vor = { x: d.x + d.nx, z: d.z + d.nz }, hinter = { x: d.x - d.nx, z: d.z - d.nz }, y = h.plan.og.yf + 1.4;
  for (const l of h.whg) for (const q of l) innen.setzeTuer(q.id, 0);
  const sperrt = e => k.blockiert(d.x, d.z, 0.3, e), sieht = () => k.sichtfrei(vor.x, vor.z, hinter.x, hinter.z, 1);
  assert.ok(sperrt(1)); assert.equal(sieht(), false); assert.ok(innen.strahlHoch(vor.x, vor.z, hinter.x, hinter.z, y, y) < 1); assert.equal(innen.naechsteTuer(vor.x, vor.z, 2.4, 1), d); assert.equal(innen.naechsteTuer(vor.x, vor.z, 2.4, 0), unten);
  const lauf = new Map(), raum = { welt, lauf, zombies: { liste: new Map() }, clients: [], clientSenden: () => {} }, T = new TuerSystem(raum), l = { ...vor, ebene: 0 }; lauf.set('a', l);
  assert.equal(T.umschalten('a', d.id), false, 'von der anderen Etage aus nicht'); l.ebene = 1; assert.equal(T.umschalten('a', d.id), true); assert.equal(sperrt(1), false); assert.ok(sieht()); assert.ok(!unten || k.blockiert(unten.x, unten.z, 0.3, 0), 'unten bleibt sie zu');
  assert.equal(T.umschalten('a', d.id), true); assert.ok(sperrt(1)); T.wohnungstueren(); assert.ok(sperrt(1), 'für einen Menschen geht sie nicht von selbst auf');
  const bot = { ...vor, ebene: 1, bot: {} }; lauf.set('b', bot); T.wohnungstueren(); assert.ok(sperrt(1), 'wer steht, öffnet nicht'); bot.x -= d.nx * 0.2; bot.z -= d.nz * 0.2; T.wohnungstueren(); assert.equal(sperrt(1), false); lauf.delete('b');
  innen.setzeTuer(d.id, 0); const z = { ...vor, ebene: 1 }; raum.zombies.liste.set(1, z); T.wohnungstueren(); z.x -= d.nx * 0.2; z.z -= d.nz * 0.2; T.wohnungstueren(); assert.equal(sperrt(1), false, 'Soldat');
  innen.setzeTuer(d.id, 2); assert.equal(T.umschalten('a', d.id), false, 'zerbrochen'); innen.tuerenZurueck(); assert.equal(innen.tuerZustand(d.id) < 2, true);
});

test('Schützen stehen an Fenstern der Wohnungen, nicht auf Treppe, Podest oder in leeren Nachbaraufgängen', () => {
  let n = 0; for (const h of bloecke) for (const e of [0, 1]) for (const p of stellungsPosten(innen, h, e, k)) {
    n++; const r = (e ? h.plan.og : h.plan).raeume[innen.raumAn(h.k, p.x, p.z, e) - e * 100]; assert.ok(!r.zu, `Haus ${h.nr}`); if (e) assert.equal(innen.hochImHaus(h, p.x, p.z), null); assert.ok(Math.abs(g.hoeheAn(p.x, p.z, e) - h.plan.yf - e * GESCHOSS_H) < 0.02);
  } assert.ok(n > 300, String(n));
});

test('Feindgebiet: ab und zu wartet oben im Treppenhaus einer, ungesehen, wartet und schlägt dann los', { timeout: 100000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-')), ed = path.join(dir, 'einstellungen.json'); fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 0, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.auflauern, G = raum.gegner, zs = raum.zombies, inn = raum.welt.innen; raum.takten = () => {}; raum.transportflug.ueberspringen(a.sessionId);
    raum.einst.truppen = { ...raum.einst.truppen, auftraege: false, grund: 0, jeSpieler: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gegenwehr: 0, feindhaeuser: false, auflauern: 'mittel', dachschuetzen: false, hoechstens: 40, stufe: 'normal' }; G.t = 1e9;
    const leeren = () => { for (const z of [...zs.liste.values()]) if (z.soldat) zs.liste.delete(z.id); G.trupps = []; G.besetzt.clear(); A.neuStart(); }, setzen = (h, u, t, e = 0) => { const [x, z] = blockRahmen(h.plan).p(u, t); Object.assign(l, { x, z, ebene: e, lp: 100, unten: false, fz: null, anBord: false, suUnsichtbar: false, schutzT: 0, anim: 'gehen', schleicht: false }); l.queue.length = 0; };
    const feindlich = inn.haeuser.filter(h => h.plan.block && [[0.1, 1], [0, -2.5]].every(q => { const [x, z] = blockRahmen(h.plan).p(...q); return jenseits(G.front, { x, z }) > 20; })); assert.ok(feindlich.length > 5, String(feindlich.length)); let w = 0; A.rnd = () => w;
    const betreten = h => { setzen(h, 0, -2.5); A.t = 0; A.schritt(0.05); setzen(h, 0.1, 1); A.t = 0; A.schritt(0.05); return A.posten.length; };
    leeren(); w = 0.99; assert.equal(betreten(feindlich[0]), 0, 'meistens niemand'); assert.ok(TREPPE.anteil.mittel < 0.5);
    for (const [i, h] of feindlich.slice(1, 7).entries()) {
      leeren(); if (i % 2) A.rnd = (n => () => n++ === 2 ? 0.9 : 0.1)(0); else A.rnd = () => 0; assert.equal(betreten(h), 1, `Haus ${h.nr}`); A.rnd = () => 0.5; const t = A.posten[0], z = [...zs.liste.values()].find(q => q.trupp === t);
      assert.equal(t.zahl, 1); assert.equal(z.ebene, 1); assert.equal(inn.hausAn(z.x, z.z), h.k); assert.equal(inn.hochImHaus(h, z.x, z.z) !== null, i % 2 === 1, 'Absatz und Dachpodest im Wechsel'); assert.ok(!inn.blockiert(z.x, z.z, 0.3, 1)); assert.ok(z.s.deckung == null);
      for (let k = 0; k < 15; k++) { setzen(h, 0.1, 1); raum.schritt(0.05); } assert.equal(t.art, 'auflauern', 'er wartet'); assert.equal(betreten(h), 1, 'nicht noch einer');
      let los = false; for (let k = 0; k < 160 && !los; k++) { const f = Math.min(1, k / 60); if (f < 1) setzen(h, BLOCK.t1, 1.4 + f * 4.4, f > 0.55 ? 1 : 0); else setzen(h, 0.2, 6.2, 1); raum.schritt(0.05); los = t.art !== 'auflauern'; } assert.ok(los, `Haus ${h.nr}, Platz ${i % 2}: schlägt los`);
    }
    leeren(); A.rnd = () => 0; G.besetzt.add(feindlich[1].nr); assert.equal(betreten(feindlich[1]), 0, 'besetztes Haus'); leeren(); A.rnd = () => 0; raum.einst.truppen.auflauern = 'aus'; assert.equal(betreten(feindlich[1]), 0, 'abgeschaltet');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
