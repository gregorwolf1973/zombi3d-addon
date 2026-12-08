// Safehouse = Kirche (0.7.0): Startplätze und Kiste liegen in der Halle, sind frei und vom Ausgang erreichbar; das frühere Safehouse-Wohnhaus ist ein normales Haus;
// im Repo steht keine echte Adresse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';

const KIRCHE = 'DEBY_LOD2_4533522', ALT = 'DEBY_LOD2_107585886';
const info = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'haeuser_info.json'), 'utf8'));
const plan = welt.innen.haeuser.map(h => h.plan).find(p => p.halle === true);   // (Läden und Lagerhallen sind Hallen 'gewerbe')
const kirchenNr = info.haeuser.findIndex(h => h.id === KIRCHE);

test('die Kirche ist das Safehouse: Hallenplan mit einem Raum, Haustür, Decke, Lager', () => {
  assert.equal(info.start.haus, KIRCHE); assert.equal(plan.nr, kirchenNr);
  assert.equal(plan.raeume.length, 1, 'eine große Halle, kein Raumraster'); assert.equal(plan.raeume[0].typ, 'halle');
  assert.equal(plan.waende.filter(w => !w.aus).length, 0, 'keine Innenwände');
  assert.ok(plan.tueren.some(t => t.haus), 'Haustür'); assert.equal(plan.zombiePlaetze.length, 0, 'keine Zombies in der Kirche');
  for (const a of ['feldbett', 'lagerkiste', 'barrikade_bretter', 'absperrung']) assert.ok(plan.moebel.some(m => m.art === a), a);
  assert.ok(plan.moebel.filter(m => m.art === 'feldbett').length >= 8, 'mehrere Feldbetten');
});

test('Startplätze und Safehouse-Kiste liegen in der Kirche, frei von Hindernissen', () => {
  assert.ok(welt.start.length >= 10);
  for (const s of welt.start) {
    assert.ok(imPolygon(plan.ring, s.x, s.z), 'Start im Umriss der Kirche'); assert.equal(welt.innen.hausAn(s.x, s.z), welt.innen.nachNr.get(kirchenNr));
    assert.ok(!welt.kollision.blockiert(s.x, s.z, 0.4), 'Startplatz frei');
  }
  const [kx, kz] = welt.kiste; assert.ok(imPolygon(plan.ring, kx, kz), 'Kiste in der Halle'); assert.ok(!welt.kollision.blockiert(kx, kz, 0.3), 'Kiste steht frei');
  assert.ok(Math.hypot(kx - welt.start[0].x, kz - welt.start[0].z) < 12, 'Kiste nahe den Startplätzen');
});

test('von jedem Startplatz und von der Kiste führt ein Weg durch die Haustür nach draußen (Haustür offen gedacht)', () => {
  welt.innen.tuerenIgnorieren = true;
  try {
    const ht = plan.tueren.find(t => t.haus), ziel = [ht.x - ht.nx * 1.6, ht.z - ht.nz * 1.6];   // 1,6 m draußen vor der Tür
    const G = 0.25, [x0, z0, x1, z1] = plan.bbox, nx = Math.ceil((x1 - x0 + 8) / G), nz = Math.ceil((z1 - z0 + 8) / G), ix = x => Math.round((x - x0 + 4) / G), iz = z => Math.round((z - z0 + 4) / G);
    const frei = (i, j) => !welt.kollision.blockiert(x0 - 4 + i * G, z0 - 4 + j * G, 0.38);
    const besucht = new Uint8Array(nx * nz), reihe = [[ix(ziel[0]), iz(ziel[1])]]; besucht[reihe[0][0] * nz + reihe[0][1]] = 1;
    assert.ok(frei(...reihe[0]), 'Punkt vor der Tür frei');
    for (let h = 0; h < reihe.length; h++) { const [i, j] = reihe[h]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || besucht[u * nz + v] || !frei(u, v)) continue; besucht[u * nz + v] = 1; reihe.push([u, v]); } }
    for (const s of [...welt.start, { x: welt.kiste[0], z: welt.kiste[1] }]) assert.equal(besucht[ix(s.x) * nz + iz(s.z)], 1, `Weg von ${s.x},${s.z} nach draußen`);
  } finally { welt.innen.tuerenIgnorieren = false; }
});

test('das frühere Safehouse-Wohnhaus ist ein gewöhnliches Haus (kein Hallenplan, keine Startplätze)', () => {
  const alt = info.haeuser.findIndex(h => h.id === ALT), k = welt.innen.nachNr.get(alt);
  if (k !== undefined) { const p = welt.innen.haeuser[k].plan; assert.ok(!p.halle && !p.lager); }
  for (const s of welt.start) assert.notEqual(welt.innen.hausAn(s.x, s.z), k);
});

test('im Repo steht keine echte Adresse (Straßenname des früheren Safehouses)', () => {
  const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), muster = new RegExp('veil' + 'chenweg', 'i'), treffer = [];
  const lauf = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', '__pycache__'].includes(e.name) || e.name.startsWith('bilder')) continue; const p = path.join(d, e.name); if (e.isDirectory()) lauf(p); else if (/\.(mjs|js|py|md|json|html|css|yaml|yml|txt|sh)$/.test(e.name) && fs.statSync(p).size < 3e6 && muster.test(fs.readFileSync(p, 'utf8'))) treffer.push(path.relative(wurzel, p)); } };
  lauf(wurzel); assert.deepEqual(treffer, []);
});
