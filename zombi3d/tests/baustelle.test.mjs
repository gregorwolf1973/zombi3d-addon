// 13.12. Baustelle Lorenzareal (gemeinsam/baustelle.mjs, Daten aus tools/baustelle_bauen.py)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BS, bsTeile, BS_INNEN, bsOeffnungen } from '../gemeinsam/baustelle.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { zaunArten, ZU_BAU } from '../gemeinsam/zaunarten.mjs';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';

const WELT_ORDNER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt');
delete process.env.Z3D_OHNE_BAUSTELLE;   // hier mit Baustelle (die übrigen Tests laufen ohne, tests/hilfe.mjs)
const welt = ladeWelt(WELT_ORDNER), k = welt.kollision, json = n => JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, n), 'utf8'));
const drin = (ring, x, z) => { let d = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } return d; };
const mitte = r => {   // ein Punkt sicher im Umriss (L-förmige Blöcke: Schwerpunkt liegt draußen) – erster Rasterpunkt innen, 1 m vom Rand
  const xs = r.map(p => p[0]), zs = r.map(p => p[1]), m = [xs.reduce((a, b) => a + b) / r.length, zs.reduce((a, b) => a + b) / r.length];
  if (drin(r, ...m)) return m;
  for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 0.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 0.5) if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => drin(r, x + a, z + b))) return [x, z];
  return m;
};

test('Baustelle: Blöcke, Kräne und Geräte sind in der Kollision, mit Oberkante', () => {
  assert.ok(BS.bloecke.length >= 15 && BS.kraene.length >= 3, `${BS.bloecke.length} Blöcke, ${BS.kraene.length} Kräne`);
  assert.ok(Array.isArray(k.bsTeile) && k.bsTeile.length === bsTeile().length, 'auf dem Server eingebaut');
  k.bsTeile.forEach((t, i) => {
    const p = k.polys[k.bsNr + i], [x, z] = mitte(t.ring);
    assert.ok(p && Number.isFinite(p.top) && p.top > t.y0, `Teil ${i} (${t.art}) mit Oberkante`);
    if (t.art !== 'kran' && !BS_INNEN.includes(i)) assert.ok(k.blockiert(x, z), `Teil ${i} (${t.art}) blockiert in der Mitte`);
  });
  const hoch = BS.bloecke.map(b => b.g); assert.ok(Math.min(...hoch) >= 4 && Math.max(...hoch) <= 7, 'Geschosse ' + hoch);
});

test('Baustelle: keine Bäume, Pflanzen, Autos oder Behälter in den Blöcken', () => {
  const ringe = BS.bloecke.map(b => b.ring), inBlock = (x, z) => ringe.some(r => drin(r, x, z));
  for (const b of json('baeume.json')) assert.ok(!inBlock(b[0], b[1]), 'Baum ' + b);
  const bh = json('behaelter.json');
  for (const a of bh.autos ?? []) assert.ok(!inBlock(a.x ?? a[0], a.z ?? a[1]), 'Auto');
  for (const s of welt.start) assert.ok(!inBlock(s.x, s.z), 'Startplatz');
});

test('Bauzaun: eigene Unterart, kurze Stücke, nicht in Blöcken', () => {
  const seg = k.zaeune.seg, bau = seg.map((s, i) => [s, i]).filter(([s]) => s.bau);
  assert.ok(bau.length > 200, bau.length + ' Bauzaunstücke');
  const arten = zaunArten(seg, []);
  for (const [s, i] of bau) {
    assert.equal(arten[i], ZU_BAU);
    assert.ok(Math.sqrt(s.l2) <= 2.6 && s.h === 2.0);
    for (const b of BS.bloecke) assert.ok(!drin(b.ring, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2), 'Zaun im Block');
  }
});

test('Rohbau: vier Blöcke begehbar (EG + 1. OG), kahl, Türen offen, Treppe erreichbar', () => {
  const innen = welt.innen; assert.ok(innen, 'Innenwelt geladen');
  const BAUSTOFFE = new Set(['schubkarre', 'fliesen', 'zementsaecke', 'gipsplatten', 'kuebel', 'bretter']);
  for (const bi of BS_INNEN) {
    const nr = k.bsNr + bi, hk = innen.nachNr.get(nr); assert.ok(hk !== undefined, `Block ${bi}: Plan geladen`);
    const h = innen.haeuser[hk], p = h.plan;
    assert.ok(p.rohbau && p.og && p.treppe, `Block ${bi}: Rohbau mit OG und Treppe`);
    assert.ok(k.polys[nr].tot, `Block ${bi}: Umriss ersetzt durch die Wände`);
    assert.equal(p.behaelter.length + p.og.behaelter.length, 0, `Block ${bi}: keine Behälter`);
    for (const m of [...p.moebel, ...p.og.moebel]) assert.ok(BAUSTOFFE.has(m.art) && MOEBEL[m.art], `Block ${bi}: nur Baustoffe (${m.art})`);
    assert.ok(p.moebel.length + p.og.moebel.length <= 6, `Block ${bi}: nur wenige Baustoffe`);
    for (const [, t] of innen.tueren) if (t.hk === hk) assert.ok(t.offen && t.kaputt, `Block ${bi}: Tür ${t.id} offen`);
    innen.tuerenZurueck(); assert.ok(h.haustuer.kaputt, `Block ${bi}: auch nach neuem Spiel offen`);
    assert.ok(innen.route(hk, -1, 100), `Block ${bi}: von draußen ins Obergeschoss`);
    const t = bsOeffnungen(bi).tuer, ax = t.x + t.nx * 1.0, az = t.z + t.nz * 1.0, ix = t.x - t.nx * 0.8, iz = t.z - t.nz * 0.8;
    assert.ok(!k.blockiert(ax, az, 0.3) && !k.blockiert(ix, iz, 0.3), `Block ${bi}: vor und hinter der Haustür frei`);
    assert.ok(Math.abs(p.yf - (k.bsTeile[bi].y0 + 0.4)) < 0.02, `Block ${bi}: Boden auf dem Sockel`);
  }
});
test('plan.block heißt Hochhaus mit Treppenhaus: die Rohbauten der Baustelle tragen es nicht (0.99.390–397 brach dort das Bild ab)', () => {
  const roh = welt.innen.haeuser.filter(h => /^bs\d/.test(h.plan.id)); assert.ok(roh.length >= 4, 'Rohbauten eingebaut: ' + roh.length);
  for (const h of welt.innen.haeuser) if (h.plan.block) assert.ok(h.plan.og?.treppe2?.dachtuer, h.plan.id);
});
