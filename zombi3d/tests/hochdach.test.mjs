// 24.12.2026 LVL3 Kertsch: begehbare Hochhausdächer (gemeinsam/hochdach.mjs, server/hochdach.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { HD_EB, HOCHDACH } from '../gemeinsam/hochdach.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { abwurf, flug } from '../gemeinsam/granaten.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt_kertsch');
const welt = ladeWelt(ordner), k = welt.kollision, g = welt.gelaende, H = k.hoch, D = H.nachNr.get(welt.hausInfo.findIndex(h => h.id === 'KRT_114283874'));
const norm = (a, b) => { const v = b.map((c, i) => c - a[i]), l = Math.hypot(...v); return [v.map(c => c / l), l]; };
const schuss = (von, nach, eb, ziele = []) => { const [d, l] = norm(von, nach); return { ...schiesse({ o: von, d, auge: von, reichweite: l + 40, ziele, kollision: k, gelaende: g, ebene: eb }), l }; };

test('44 Dächer: Höhe, Türen und Ausgänge sind frei', () => {
  assert.equal(H.liste.length, 44);
  for (const q of H.liste) {
    assert.ok(q.y > g.terrainAn(q.oben.x, q.oben.z) + 9, `Haus ${q.nr}: Dach zu niedrig`);
    assert.equal(k.blockiert(q.oben.x, q.oben.z, 0.35, HD_EB), false, `Haus ${q.nr}: Ausgang verstellt`);
    assert.equal(k.blockiert(q.unten.x, q.unten.z, 0.3, 1), false, `Haus ${q.nr}: Platz vor der Tür verstellt`);
    assert.equal(welt.innen.haeuser[q.hk].nr, q.nr); assert.ok(H.tuerBei({ x: q.unten.x, z: q.unten.z, ebene: 1 })?.D === q); assert.ok(H.tuerBei({ x: q.oben.x, z: q.oben.z, ebene: HD_EB })?.was === 'hinab');
    assert.equal(H.tuerBei({ x: q.unten.x, z: q.unten.z, ebene: 0 }), null); assert.ok(Math.abs(g.hoeheAn(q.unten.x, q.unten.z, 1) - q.yo) < 0.02);
  }
});

test('niemand läuft über die Brüstung hinaus', () => {
  for (let w = 0; w < 24; w++) {
    const l = { x: D.oben.x, z: D.oben.z, ebene: HD_EB, blick: 0, anim: 'stehen' };
    for (let i = 0; i < 400; i++) bewegeSpieler(l, { dx: Math.sin(w * Math.PI / 12), dz: Math.cos(w * Math.PI / 12), s: 1, d: 0.05, b: 0 }, k);
    assert.equal(l.ebene, HD_EB); assert.ok(H.an(l.x, l.z) === D);
  }
});

test('Schüsse: über die Brüstung hinunter ja, durch Dachhaut, Brüstung und Treppenkopf nein', () => {
  const p = H.posten(D)[3], n = [Math.sin(p.blick), Math.cos(p.blick)], ziel = { x: p.x + n[0] * 60, z: p.z + n[1] * 60 }, yz = g.terrainAn(ziel.x, ziel.z);
  const mann = [{ id: 7, x: ziel.x, z: ziel.z, e: 0, typ: 0, anim: 0 }], von = h => [p.x, D.y + h, p.z];
  const unten = schuss([p.x + n[0] * 0.4, D.y + 1.5, p.z + n[1] * 0.4], [ziel.x, yz + 1.2, ziel.z], HD_EB, mann);
  assert.ok(unten.art === 'zombie' || unten.t > 20, JSON.stringify(unten));                                    // nicht an der eigenen Brüstung hängen geblieben
  const knie = schuss(von(0.6), [ziel.x, yz + 1.2, ziel.z], HD_EB); assert.equal(knie.art, 'wand'); assert.ok(knie.t < 1.6, 'Brüstung deckt');
  const boden = schuss(von(1.5), [p.x - n[0] * 1, D.y - 1, p.z - n[1] * 1], HD_EB); assert.ok(Math.abs(boden.punkt[1] - D.y) < 0.05, 'trifft die Dachhaut');
  const K = D.kaesten[0], kopf = schuss([D.oben.x, D.y + 1.5, D.oben.z], [K.x, D.y + 1.5, K.z], HD_EB); assert.equal(kopf.art, 'wand'); assert.ok(kopf.t < 1.6);
  const drunter = schuss([K.x, D.yo + 1.5, K.z], [K.x + 0.1, D.y + 1, K.z], 1); assert.ok(drunter.punkt[1] < D.y + 0.1, 'nicht von innen durchs Dach');
});

test('Sicht: vom Boden sieht man den Stehenden am Rand, nicht den in der Dachmitte; zwei Dächer sehen einander', () => {
  const p = H.posten(D).find(q => { const x = q.x + Math.sin(q.blick) * 70, z = q.z + Math.cos(q.blick) * 70; return welt.innen.hausAn(x, z) < 0 && k.sichtfrei(q.x, q.z, x, z, HD_EB, 0); });
  assert.ok(p, 'mindestens ein Platz mit freiem Blick'); const x = p.x + Math.sin(p.blick) * 70, z = p.z + Math.cos(p.blick) * 70;
  assert.equal(k.sichtfrei(x, z, p.x, p.z, 0, HD_EB), true); assert.equal(k.sichtfrei(x, z, D.oben.x, D.oben.z, 0, HD_EB), false); assert.equal(k.sichtfrei(x, z, p.x, p.z, 0, 0), false);
  const auge = [x, g.terrainAn(x, z) + 1.5, z], hoch = schuss(auge, [p.x, D.y + 1.2, p.z], 0, [{ id: 3, x: p.x, z: p.z, e: HD_EB, typ: 0, anim: 0 }]); assert.equal(hoch.art, 'zombie');
  let n = 0; for (const a of H.liste) for (const b of H.liste) if (a !== b && k.sichtfrei(H.posten(a)[0].x, H.posten(a)[0].z, H.posten(b)[0].x, H.posten(b)[0].z, HD_EB, HD_EB)) n++; assert.ok(n > 20, `nur ${n}`);
});

test('Granaten: auf dem Dach bleibt sie oben liegen, über die Brüstung fällt sie auf die Straße', () => {
  const p = H.posten(D).find(q => welt.innen.hausAn(q.x + Math.sin(q.blick) * 14, q.z + Math.cos(q.blick) * 14) < 0), n = [Math.sin(p.blick), Math.cos(p.blick)];
  const wurf = d => { const q = abwurf('granate', p.x, p.z, D.y, d, HD_EB); for (let i = 0; i < 400; i++) flug(q, 1 / 60, k, g); return q; };
  const innen = wurf([-n[0] * 0.5, 0.2, -n[1] * 0.5]), aussen = wurf([n[0] * 0.8, 0.3, n[1] * 0.8]);
  assert.equal(innen.ebene, HD_EB); assert.ok(Math.abs(innen.y - D.y) < 0.2); assert.equal(aussen.ebene, 0); assert.ok(aussen.y < D.y - 10, `y ${aussen.y}`);
});

test('Hochhausdach: Wegweiser zur Tür von jeder Stelle, hinauf nur mit Blick zur Tür', async () => {
  const { hochdachAngebot, hochdachWeg, pfeilZu } = await import('../client/dachweg.mjs');
  assert.deepEqual([[0, 1], [-1, 0], [0, -1], [1, 0]].map(([dx, dz]) => pfeilZu(dx, dz, Math.PI)), ['↓', '←', '↑', '→'], 'Blick nach Norden (−z): Osten liegt rechts');
  for (const D of H.liste) {
    for (const q of H.posten(D)) { const v = { x: q.x, z: q.z, ebene: HD_EB }, m = Math.hypot(D.oben.x - q.x, D.oben.z - q.z); assert.match(hochdachWeg(H, v, 0), new RegExp(`^[↑↖←↙↓↘→↗] Treppenhaus nach unten: ${Math.max(1, Math.round(m))} m$`)); }
    const u = { x: D.unten.x, z: D.unten.z, ebene: 1 }, zu = Math.atan2(D.tuer.x - u.x, D.tuer.z - u.z);
    assert.match(hochdachAngebot(H, u, null, zu)?.hinweis ?? '', /hinauf/); assert.equal(hochdachAngebot(H, u, null, zu + Math.PI), null, 'Rücken zur Tür'); assert.equal(hochdachAngebot(H, u, null, zu + Math.PI / 2), null, 'seitlich zur Tür');
    assert.match(hochdachAngebot(H, { x: D.oben.x, z: D.oben.z, ebene: HD_EB }, null, 1.234)?.hinweis ?? '', /hinunter/); assert.equal(hochdachWeg(H, u, 0), null);
  }
});
