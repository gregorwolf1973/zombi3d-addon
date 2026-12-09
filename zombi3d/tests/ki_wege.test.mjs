// Zombies finden nur, was sie sehen oder hören: Geräusch, letzte Sichtstelle, Hordenziel – nie die echte Position eines nicht wahrgenommenen Spielers.
// Dazu die eigenen Wege (server/ki_weg.mjs), das Raster mit Kanten (server/wegfeld.mjs) und das Erkennen von Hängern.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laermHoeren, NACHWISSEN } from '../server/zombie_ki.mjs';
import { haengt, wegeVon, lenke, DREH } from '../server/ki_weg.mjs';
import { gangFrei } from '../server/ki_gang.mjs';
import { grundwerte } from '../server/einstellungen.mjs';
import { imPolygon, randAbstand, Kollision, UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { BotWeg } from '../server/botweg.mjs';
import { zombieGehen } from '../server/zombie_ki.mjs';
import { welt, offenerPlatz, sys, spieler, lauf, jaeger, entf, mulberry } from './ki_hilfe.mjs';

const k = welt.kollision, inn = welt.innen;
const frei = (x, z) => !k.blockiert(x, z, 0.5) && inn.hausAn(x, z) < 0;
// massive Häuser mit freien Punkten links und rechts, ohne Sichtlinie
const haeuser = k.polys.filter(p => !p.tot && p.x1 - p.x0 > 8 && p.x1 - p.x0 < 22)
  .map(p => ({ p, a: { x: p.x0 - 4, z: (p.z0 + p.z1) / 2 }, b: { x: p.x1 + 4, z: (p.z0 + p.z1) / 2 } })).filter(h => frei(h.a.x, h.a.z) && frei(h.b.x, h.b.z) && !k.sichtfrei(h.a.x, h.a.z, h.b.x, h.b.z));
const kommtAn = (s, sp, z, p, sek, r = 2.5) => { let da = false; lauf(s, sp, sek, () => {}, () => { if (entf(z, p) < r && k.sichtfrei(z.x, z.z, p.x, p.z)) da = true; assert.ok(!k.blockiert(z.x, z.z, 0.3, 0, UEBER_STAEMME), 'in der Wand'); }); return da; };

test('Geräusch hinter einem Haus: der Zombie geht dorthin, nicht zum (näheren, unbemerkten) Spieler', () => {
  let geschafft = 0; const faelle = haeuser.slice(0, 8);
  for (const { a, b } of faelle) {
    const s = sys(), z = s.spawn(a.x, a.z); z.punkt = { x: b.x, z: b.z, e: 0 }; z.blick = Math.PI;
    const sp = spieler({ x: a.x - 60, z: a.z, versteckt: null });
    if (kommtAn(s, sp, z, b, 40)) geschafft++;
    assert.ok(entf(z, sp.get('s0')) > 30, 'nicht zum Spieler');
  }
  assert.ok(geschafft >= faelle.length - 1, `${geschafft} von ${faelle.length} angekommen`);
});

test('Unerreichbarer Punkt (mitten in einem massiven Haus) wird verworfen', () => {
  const h = haeuser.find(q => { const x = (q.p.x0 + q.p.x1) / 2; return imPolygon(q.p.ring, x, q.a.z) && randAbstand(q.p.ring, x, q.a.z) > 5; });
  const s = sys(), z = s.spawn(h.a.x, h.a.z); z.punkt = { x: (h.p.x0 + h.p.x1) / 2, z: h.a.z, e: 0 };
  lauf(s, spieler({ x: h.a.x - 80, z: h.a.z }), 15);
  assert.equal(z.punkt, null); assert.ok(entf(z, h.a) < 20);
});

for (const suchen of [true, false]) test(`Ziel aus den Augen (Gründlich suchen ${suchen ? 'an' : 'aus'}): er läuft an die letzte Sichtstelle, nicht zur echten Position`, () => {
  const { a, b } = haeuser.find(h => frei(h.a.x - 12, h.a.z) && k.sichtfrei(h.a.x - 12, h.a.z, h.a.x, h.a.z)), s = sys({ suchen }), z = jaeger(s, a.x - 12, a.z), zuletzt = { x: a.x, z: a.z, e: 0 };
  z.zuletzt = { ...zuletzt }; z.verloren = NACHWISSEN + 0.1;
  const sp = spieler({ x: b.x + 25, z: b.z });
  let naechst = Infinity; lauf(s, sp, 12, () => {}, () => { naechst = Math.min(naechst, entf(z, zuletzt)); });
  assert.equal(z.ziel, null, 'aufgegeben'); assert.ok(naechst < 2.5, 'war an der letzten Stelle: ' + naechst.toFixed(1)); assert.ok(entf(z, sp.get('s0')) > 15, 'nicht beim Spieler');
});

test('Horde zieht zum letzten Lärm (ohne Lärm zum bekannten Gebiet) und schwenkt bei neuem Lärm um', () => {
  const o = offenerPlatz(20), s = sys();
  assert.deepEqual(s.hordenZiel(), { x: welt.start[0].x, z: welt.start[0].z, e: 0 });
  s.sichtung(5, 6); assert.equal(s.hordenZiel().x, 5);
  s.merkeLaerm(o.x, o.z); assert.equal(s.hordenZiel().x, o.x, 'Lärm geht vor');
  const sp = spieler({ x: o.x + 100, z: o.z + 60 });
  s.spawnPunkt = () => ({ x: o.x - 14, z: o.z }); assert.ok(s.horde(sp, 6, true) > 3);
  const horde = [...s.liste.values()], h = horde[0].horde; assert.ok(horde.every(z => z.horde === h), 'gemeinsames Ziel');
  const vorher = horde.map(z => entf(z, o)); lauf(s, sp, 5);
  assert.ok(horde.filter((z, i) => entf(z, o) < vorher[i] - 3 || entf(z, o) < 7).length >= horde.length - 1, 'unterwegs zum Lärm');
  // Zombie-Lärm (ohne merker) lenkt nicht um, Spieler-Lärm schon
  const neu = { x: o.x, z: o.z + 15 };
  laermHoeren(horde, neu.x, neu.z, 60, mulberry(1), null, true, 0); assert.equal(h.ziel.z, o.z);
  laermHoeren(horde, neu.x, neu.z, 60, mulberry(1), null, true, 0, s); assert.deepEqual([h.ziel.x, h.ziel.z], [neu.x, neu.z]); assert.equal(s.laermZuletzt.z, neu.z);
  assert.ok(horde.every(z => z.horde === h && !z.punkt), 'bleiben in der Horde');
  lauf(s, sp, 12); assert.ok(horde.filter(z => entf(z, neu) < 12).length >= horde.length - 1, 'am neuen Ziel');
  s.neuStart(); assert.equal(s.laermZuletzt, null); assert.equal(s.gebiet, null);
});

test('Leiser Lärm, den keiner hört, wird nicht gemerkt; lauter schon; Jäger ohne Sicht folgt dem Lärm', () => {
  const s = sys(); laermHoeren([], 1, 2, 10, mulberry(1), null, false, 0, s); assert.equal(s.laermZuletzt, null);
  laermHoeren([], 3, 4, 60, mulberry(1), null, false, 0, s); assert.equal(s.laermZuletzt.x, 3);
  const z = { x: 0, z: 0, ziel: 's0', verloren: 5, zuletzt: { x: 50, z: 0 } };
  laermHoeren([z], 8, 0, 20, mulberry(1), null, true, 0, s); assert.equal(z.zuletzt.x, 8); assert.ok(z.verloren < 2);
});

test('Ziel in einem Haus mit offener Tür: auch von hinten kommen die Zombies hinein', () => {
  const offen = [...inn.tueren.values()].filter(t => t.haus && !t.fenster);
  try {
    for (const t of offen) inn.setzeTuer(t.id, 1);
    const plaetze = inn.zombiePlaetze().filter(p => !p.ebene && !k.blockiert(p.x, p.z, 0.4));
    let n = 0, da = 0;
    for (let i = 0; i < plaetze.length && n < 8; i += 11) {
      const p = plaetze[i], d = inn.haeuser[inn.hausAn(p.x, p.z)]?.haustuer; if (!d) continue;
      const von = [22, 18, 26].map(r => ({ x: p.x - d.nx * r, z: p.z - d.nz * r })).find(q => frei(q.x, q.z)); if (!von) continue;
      n++; const s = sys(), z = s.spawn(von.x, von.z); z.punkt = { x: p.x, z: p.z, e: 0 };
      if (kommtAn(s, new Map(), z, p, 60)) da++;
    }
    assert.ok(n >= 5 && da >= n - 1, `${da} von ${n}`);
  } finally { inn.tuerenZurueck(); }
});

test('Raster: zwischen verbundenen Zellen passt der Körper durch; Wege führen um das Haus', () => {
  const wf = welt.wegfeld, w = wegeVon(wf); w.neuerTick();
  const { a, b } = haeuser[0], r = w.suche(a.x, a.z, b.x, b.z); assert.equal(r.art, 'da');
  let v = r.punkte[0];
  for (const p of r.punkte.slice(1)) { assert.ok(!k.blockiert((v.x + p.x) / 2, (v.z + p.z) / 2, 0.3), 'Kante frei'); v = p; }
  assert.ok(!gangFrei(k, a.x, a.z, b.x, b.z), 'geradeaus steht das Haus');
  const baum = welt.kollision.baeume.find(([x, z]) => frei(x - 3, z) && frei(x + 3, z));
  assert.ok(!gangFrei(k, baum[0] - 3, baum[1], baum[0] + 3, baum[1]), 'Baum zählt');
  w.rest = 0; assert.equal(w.suche(a.x, a.z, b.x, b.z), undefined, 'Budget je Tick');
});

test('Hänger: unter 0,3 m in 1 s → neuer Weg und seitlich ausweichen; wer läuft, hängt nicht', () => {
  const z = { id: '3', x: 0, z: 0, tickNr: 0, pf: {} }; let n = 0;
  for (let i = 0; i < 25; i++) { z.tickNr++; if (haengt(z, 0.05, 3)) n++; }
  assert.equal(n, 1); assert.ok(z.seitT > 0 && z.pfZwang > 0 && z.pf === null && Math.abs(z.seitR) === 1);
  for (let i = 0; i < 40; i++) { z.tickNr++; z.x += 0.15; assert.ok(!haengt(z, 0.05, 3)); } assert.equal(z.haengtN, 0);
});

test('Drehrate begrenzt; Horden-Abstand ab Werk 360 s', () => {
  const z = { blick: 0 }; const f = lenke(z, 3, 0.05); assert.ok(Math.abs(z.blick - DREH * 0.05) < 1e-9 && f < 0.5);
  assert.equal(lenke(z, z.blick + 0.1, 0.05), 1);
  assert.ok(Object.values(grundwerte().zombies.level).every(l => l.hordeAbstand === 360));
});

test('Umgestürzter Baum: Zombies steigen langsam darüber, Wegfeld kennt den Stand, Bots gehen herum, niemand bleibt stecken', () => {
  const kol = new Kollision([], 40, [[0, 0, 10]]), wf = new Wegfeld(kol, 40), c = wf.zelle(0.5, 4.5);
  assert.equal(wf.gesperrt[wf.zelle(0.5, 0.5)], 1, 'stehender Stamm sperrt'); kol.baumFaellen(0, 0); wf.neuBerechnen(0, 3.5, 6);   // liegt von (0,0) nach (0,7)
  assert.equal(wf.gesperrt[wf.zelle(0.5, 0.5)], kol.baumStumpf[0], 'frei, außer der Baum ist auf 1 m abgeknickt (0.99.44: der Stumpf bleibt)'); assert.equal(wf.gesperrt[c], 0, 'Zombies: darüber'); assert.equal(wf.stamm[c], 1);
  const bw = new BotWeg({ wegfeld: wf }); assert.ok(bw.zu(c) && !bw.frei(-4, 4, 4, 4), 'Bots: herum'); assert.ok(bw.pfad(-4, 4, 4, 4).punkte.every(p => !kol.blockiert(p.x, p.z, 0.3)));
  const z = { id: '1', x: -3, z: 4, ebene: 0 }; let langsam = 0, hub = 0;
  for (let i = 0; i < 200 && z.x < 3; i++) { const x = z.x; zombieGehen(z, Math.PI / 2, 0.1, { kollision: kol }); if (z.x - x < 0.06) langsam++; hub = Math.max(hub, kol.stammHub(z.x, z.z)); }
  assert.ok(z.x >= 3 && Math.abs(z.z - 4) < 0.01, 'geradewegs hinüber: ' + z.x); assert.ok(langsam > 5 && hub > 0.4, `langsam ${langsam}, Hub ${hub}`);
  // Baum fällt auf jemanden: Spieler und Bots kommen aus jeder Lage wieder heraus, aber nicht quer hindurch
  for (const [x0, z0] of [[0, 4], [0.2, 4], [-0.4, 2], [0, 7.3]]) {
    const weg = x0 < 0 ? -1 : 1; let x = x0, zz = z0; for (let i = 0; i < 60; i++) [x, zz] = kol.bewege(x, zz, x + weg * 0.08, zz + 0.01, 0.3);
    assert.ok(!kol.blockiert(x, zz, 0.3) && x * weg > 0.6, `aus (${x0}, ${z0}) heraus: ${x.toFixed(2)}, ${zz.toFixed(2)}`);
  }
  // 0.96.0 liegende Stämme (Radius ≤ STAMM_STEIG_R) sperren niemanden mehr: auch Spieler/Bots gehen hindurch (der Client hebt die Figur an), kein „nicht tiefer hinein“ mehr
  let x = -3; for (let i = 0; i < 60; i++) [x] = kol.bewege(x, 4, x + 0.08, 4, 0.3); assert.ok(x > 0.6, 'Figuren steigen über den Stamm: ' + x);
  assert.ok(!kol.blockiert(0, 4, 0.35, 0, UEBER_STAEMME));
});

test('Auf der echten Karte: Zombies kommen durch ein Gewirr umgestürzter Bäume ans Ziel', () => {
  const baeume = k.baeume, wf = welt.wegfeld, s = sys();
  const mitte = baeume.map(([x, z]) => ({ x, z })).find(p => frei(p.x + 2, p.z) && [0, 1, 2, 3, 4, 5].some(d => frei(p.x + d, p.z + d)) && baeume.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < 10).length >= 6);
  const nah = baeume.map((b, i) => [i, Math.hypot(b[0] - mitte.x, b[1] - mitte.z)]).filter(([, d]) => d < 14);
  try {
    nah.forEach(([i], n) => { k.baumFaellen(i, n * 2.4); wf.neuBerechnen(baeume[i][0], baeume[i][1], 7); });
    const ziel = [0, 1, 2, 3, 4, 5, 7, 9, 12].flatMap(d => [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ x: mitte.x + a * d, z: mitte.z + b * d }))).find(p => frei(p.x, p.z));   // (1,5-km-Karte: nach dem Fällen ist die Mitte oft zu)
    let n = 0, da = 0;
    for (let i = 0; i < 16 && n < 8; i++) {
      const w = i / 16 * Math.PI * 2, x = ziel.x + Math.sin(w) * 20, z = ziel.z + Math.cos(w) * 20; if (!frei(x, z)) continue;
      n++; const o = s.spawn(x, z); o.punkt = { x: ziel.x, z: ziel.z, e: 0 };
      let ok = false; lauf(s, new Map(), 45, () => {}, () => { if (entf(o, ziel) < 2.5) ok = true; }); if (ok) da++; s.liste.clear();
    }
    assert.ok(n >= 4 && da >= n - 1, `${da} von ${n}`);
  } finally { k.baeumeStellen(); for (const [i] of nah) wf.neuBerechnen(baeume[i][0], baeume[i][1], 9); }
});
