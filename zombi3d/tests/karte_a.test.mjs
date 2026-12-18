// Karte 1,5 × 1,5 km (0.37.0): Rahmen mit außermittigem Ursprung, Randwand, Kacheln, Gelände, Wegfeld, Hauspläne je Kachel nachladen, Weltdaten des Ausschnitts A.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { rahmen, rahmenSym, rahmenVon, randAbstand } from '../gemeinsam/karte.mjs';
import { kachelListe, kachelNr, kachelZahl, abstandKachel, kachelRadien, INNEN_RADIUS } from '../gemeinsam/kacheln.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Boden } from '../gemeinsam/boden.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { WELT_ORDNER } from './hilfe.mjs';

const A = { groesse: 1500, kachel: 250, xw: -960, zn: -840, nh: 751, raster: 2, zref: 0 };   // Ausschnitt A: Ursprung bleibt, die Karte ist nicht mehr um ihn zentriert

test('Rahmen: ohne xw/zn symmetrisch, sonst außermittig; Zahl und Rahmen sind austauschbar', () => {
  const s = rahmen({ groesse: 500 });
  assert.deepEqual([s.xw, s.xe, s.zn, s.zs, s.ox, s.oz], [-250, 250, -250, 250, 250, 250]);
  const r = rahmen(A);
  assert.deepEqual([r.xw, r.xe, r.zn, r.zs, r.cx, r.cz, r.halb], [-960, 540, -840, 660, -210, -90, 750]);
  assert.deepEqual(rahmenSym(250), s); assert.equal(rahmenVon(r), r); assert.deepEqual(rahmenVon(250), s); assert.deepEqual(rahmenVon(A), r);
  assert.equal(randAbstand(r, 0, 0), 540); assert.equal(randAbstand(r, -958, 0), 2); assert.ok(randAbstand(r, 600, 0) < 0);
});

test('Kacheln: 6 × 6 über den außermittigen Rahmen, Nummer und Abstand stimmen', () => {
  assert.equal(kachelZahl(A), 6);
  const liste = kachelListe(A); assert.equal(liste.length, 36);
  assert.deepEqual([liste[0].x0, liste[0].z0, liste[0].x1, liste[0].z1], [-960, 410, -710, 660], 'Kachel (0, 0): Südwestecke');   // j = 0 ist die südliche Reihe
  const letzte = liste[35]; assert.deepEqual([letzte.x1, letzte.z0], [540, -840]);
  for (const [x, z] of [[0, 0], [180, 47], [-959, 659], [539, -839], [-500, 100]]) {
    const t = liste[kachelNr(A, x, z)]; assert.ok(x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1, `(${x}, ${z}) in Kachel ${t.k}`); assert.equal(abstandKachel(t, x, z), 0);
  }
  assert.equal(kachelNr(A, 5000, 5000), kachelNr(A, 539, 659), 'außerhalb: nächste Randkachel');
  assert.equal(kachelRadien({ sicht: 480 }).innen, INNEN_RADIUS);
});

test('Randwand: ±3 m vor den Rändern des außermittigen Rahmens (nirgends mehr ±250 fest)', () => {
  const k = new Kollision([], rahmen(A));
  for (const [x, z, zu] of [[-958, 0, true], [-956, 0, false], [538, 0, true], [536, 0, false], [0, -838, true], [0, -836, false], [0, 658, true], [0, 656, false], [-600, 600, false], [300, -800, false], [600, 0, true], [0, 700, true]])
    assert.equal(k.blockiert(x, z), zu, `(${x}, ${z})`);
  assert.equal(new Kollision([], 250).blockiert(247.5, 0), true, 'symmetrische Karte wie bisher');
});

test('Gelände und Bodenraster lesen am außermittigen Rahmen (x = Ost, Zeile 0 = Nord)', () => {
  const nh = A.nh, h = new Float32Array(nh * nh);
  for (let r = 0; r < nh; r++) for (let c = 0; c < nh; c++) h[r * nh + c] = c * 2 - 960 + (r * 2 - 840) * 0.001;   // Höhe = x + kleiner Anteil z
  const g = new Gelaende(h, A);
  for (const [x, z] of [[0, 0], [-900, -800], [500, 600]]) assert.ok(Math.abs(g.terrainAn(x, z) - (x + z * 0.001)) < 1e-3, `(${x}, ${z}) → ${g.terrainAn(x, z)}`);
  const n = 1500, daten = new Uint8Array(n * n); daten[(840 + 100) * n + (960 - 300)] = 3;   // Zelle (x = -300, z = 100)
  assert.equal(new Boden(daten, A).bei(-299.5, 100.5), 'wald'); assert.equal(new Boden(daten, A).bei(-100, 100.5), 'gras');
});

test('Schüsse fliegen bis an den Rand des außermittigen Rahmens, nicht darüber', () => {
  const g = new Gelaende(new Float32Array(A.nh * A.nh), A), k = new Kollision([], rahmen(A));
  const s = schiesse({ o: [500, 2, 0], d: [0.995, -0.0999, 0], auge: [500, 2, 0], reichweite: 80, kollision: k, gelaende: g });
  assert.equal(s.art, 'boden'); assert.ok(s.punkt[0] <= 540 + 0.5, 'Treffer am Rand: ' + s.punkt[0]);
});

test('Wegfeld auf dem außermittigen Rahmen: Zellen, Ursprung, Randwand', () => {
  const k = new Kollision([], { ...rahmen({ groesse: 200, xw: -150, zn: -60 }) }), wf = new Wegfeld(k, rahmen({ groesse: 200, xw: -150, zn: -60 }));
  assert.equal(wf.n, 200); assert.equal(wf.ox, 150); assert.equal(wf.oz, 60);
  assert.equal(wf.zelle(-149.5, -59.5), 0); assert.equal(wf.zelle(49.5, 139.5), 199 * 200 + 199); assert.equal(wf.zelle(60, 0), -1, 'x = 60 liegt außerhalb (xe = 50)');
  assert.equal(wf.gesperrt[wf.zelle(-149.5, 0.5)], 1, 'Randwand im Westen'); assert.equal(wf.gesperrt[wf.zelle(0.5, 0.5)], 0); assert.equal(wf.gesperrt[wf.zelle(0.5, 138.5)], 1, 'Randwand im Süden (zs = 140)');
});

// ---------- Hauspläne je Kachel (Innen.ergaenze) ----------
const innenDir = path.join(WELT_ORDNER, 'innen'), hatKacheln = fs.existsSync(path.join(innenDir, 'index.json'));
test('Hauspläne: index.json und Kachel-Dateien gehören zusammen, jedes Haus liegt in der Kachel seiner Mitte', { skip: !hatKacheln }, () => {
  const meta = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'meta.json'), 'utf8')), index = JSON.parse(fs.readFileSync(path.join(innenDir, 'index.json'), 'utf8'));
  const nrs = new Set(); let lager = 0;
  for (const f of fs.readdirSync(innenDir)) {
    const m = /^k(\d+)\.json$/.exec(f); if (!m) continue;
    const d = JSON.parse(fs.readFileSync(path.join(innenDir, f), 'utf8')); assert.equal(d.kachel, +m[1]);
    for (const p of d.haeuser) { const b = p.bbox; assert.equal(kachelNr(meta, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2), +m[1], `Haus ${p.nr}`); assert.ok(!nrs.has(p.nr)); nrs.add(p.nr); }
    assert.ok(fs.statSync(path.join(innenDir, f)).size < 1.6e6, `${f} klein genug zum Nachladen`);
  }
  assert.equal(index.haeuser.length, nrs.size); for (const [nr, k, x, z, l] of index.haeuser) { assert.ok(nrs.has(nr)); assert.equal(typeof k, 'number'); assert.ok(x === null || Number.isFinite(x), 'Haustür-x'); lager += l; }
  assert.equal(lager, 1, 'genau ein Safehouse');
  assert.ok(!fs.existsSync(path.join(WELT_ORDNER, 'innen.json')), 'keine Gesamtdatei mehr');
});

test('Innen.ergaenze: nachgeladene Häuser gleichen dem Gesamtladen; Türzustände und Sperren werden vorgemerkt', { skip: !hatKacheln }, () => {
  const alle = ladeInnenDaten(WELT_ORDNER), voll = new Innen(alle);
  const teil = new Innen({ version: alle.version, haeuser: [] }), gemeldet = [];
  teil.beiNeu.push(neu => gemeldet.push(neu.length));
  const t = alle.haeuser.find(h => h.tueren.some(q => q.haus && !q.zugang));
  teil.setzeTuer(t.tueren.find(q => q.haus).id, 2);   // Haus noch nicht da: gemerkt
  const nach = new Map(); for (const h of alle.haeuser) { const k = Math.floor(h.nr / 400); (nach.get(k) ?? nach.set(k, []).get(k)).push(h); }
  for (const [, l] of nach) { assert.equal(teil.ergaenze({ haeuser: l }).length, l.length); assert.equal(teil.ergaenze({ haeuser: l }).length, 0, 'zweimal laden ändert nichts'); }
  assert.equal(teil.haeuser.length, voll.haeuser.length); assert.ok(gemeldet.length >= 1);
  assert.equal(teil.tuerZustand(t.tueren.find(q => q.haus).id), 2, 'vorgemerkter Zustand gilt nach dem Laden');
  const sortiere = l => [...l].sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(sortiere(teil.behaelter()).map(b => b.id), sortiere(voll.behaelter()).map(b => b.id));
  assert.equal(teil.moebelListe().length, voll.moebelListe().length);
  const p = alle.haeuser[5], b = p.bbox, x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2;
  assert.equal(teil.haeuser[teil.hausAn(x, z)]?.nr ?? -1, voll.haeuser[voll.hausAn(x, z)]?.nr ?? -1);
});

test('Kollision: ein Haus ohne Plan ist ein massiver Block, mit Plan (ergaenze) gilt der Innenraum', { skip: !hatKacheln }, () => {
  const welt = ladeWelt(WELT_ORDNER), alle = ladeInnenDaten(WELT_ORDNER);
  const ringe = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'haeuser_grund.json'), 'utf8')), p = alle.haeuser.find(h => !h.halle && ringe[h.nr]);
  const k = new Kollision(ringe, rahmen(JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'meta.json'), 'utf8')))), innen = new Innen({ haeuser: [] });
  k.setzeInnen(innen);
  const ort = p.raeume[0], mitte = [ort.x, ort.z];
  assert.equal(k.polys[p.nr].tot ?? false, false);
  innen.ergaenze({ haeuser: [p] }); assert.equal(k.polys[p.nr].tot, true, 'Umriss-Kollision entfällt, sobald der Plan da ist');
  assert.ok(welt.innen.haeuser.length >= 1 && mitte.every(Number.isFinite));
});

// ---------- Weltdaten des Ausschnitts A ----------
const SPERRNAME = new RegExp(['vei', 'lchen', '|ve.?il.?ch'].join(''), 'i');   // Name der Wohnstraße der Spielerin: nirgends in den Weltdaten (Quelltext zerlegt, damit er selbst nicht vorkommt)
const meta = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'meta.json'), 'utf8')), istA = meta.groesse === 1500;
test('Weltdaten A: UTM32 E 683750–685250, N 5305150–5306650, Ursprung E 684710 / N 5305810 bleibt', { skip: !istA }, () => {
  assert.equal(meta.e0, 683750); assert.equal(meta.n0, 5305150); assert.equal(meta.mitteE, 684710); assert.equal(meta.mitteN, 5305810);
  assert.equal(meta.xw, -960); assert.equal(meta.zn, -840); assert.equal(meta.nh, 751); assert.ok(meta.gebaeude > 3000);
  const r = rahmen(meta); assert.equal(r.xe, 540); assert.equal(r.zs, 660);
  assert.equal(fs.readdirSync(WELT_ORDNER).filter(f => /^luftbild_\d+_\d+\.jpg$/.test(f)).length, 36);
  assert.equal(fs.readdirSync(path.join(WELT_ORDNER, 'kacheln')).length, 36);
});

test('Weltdaten A: Safehouse (Kirche) und seine Fahrzeuge liegen wie bisher, Karte lädt, Läden sind begehbar', { skip: !istA }, () => {
  const welt = ladeWelt(WELT_ORDNER), lager = welt.innen.haeuser.find(h => h.plan.lager);
  assert.ok(lager, 'Safehouse'); assert.ok(Math.hypot(lager.haustuer.x - 180.7, lager.haustuer.z - 47.6) < 1, 'Kirche an der alten Stelle');
  assert.ok(welt.start.every(s => Math.hypot(s.x - 180, s.z - 47) < 30));
  const laeden = welt.innen.haeuser.filter(h => h.plan.thema);
  assert.ok(laeden.length >= 8, 'begehbare Läden: ' + laeden.length);
  assert.ok(new Set(laeden.map(h => h.plan.thema)).size >= 4, 'verschiedene Arten');
  assert.ok(laeden.every(h => h.plan.halle === 'gewerbe' && h.plan.moebel.some(m => m.art === 'ladenregal')), 'Regale mit Waren');
  assert.ok(welt.innen.behaelter().some(b => b.art === 'laden'), 'Warenregal als Behälter');
  assert.ok(welt.autos.length > 400 && welt.autos.length < 1100, 'Autos: ' + welt.autos.length);
  const x = welt.autos.map(a => a.x), z = welt.autos.map(a => a.z); assert.ok(Math.min(...x) > -960 && Math.max(...x) < 540 && Math.min(...z) > -840 && Math.max(...z) < 660);
  assert.ok(welt.innen.haeuser.length > 1300, 'begehbare Häuser: ' + welt.innen.haeuser.length);
  assert.ok(welt.behaelter.filter(b => b.art === 'laden').length > 20);
});

test('Weltdaten A: Straßen, Laternen, Parkplätze, Orte im Rahmen; keine Wohnstraße in den Daten', { skip: !istA }, () => {
  const st = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'strassen.json'), 'utf8')), r = rahmen(meta);
  const innen = (x, z) => x >= r.xw - 12 && x <= r.xe + 12 && z >= r.zn - 12 && z <= r.zs + 12;
  assert.ok(st.strassen.length > 600 && st.laternen.length > 400 && st.parken.length > 40);
  for (const s of st.strassen) assert.ok(s.p.some((v, i) => i % 2 === 0 && innen(v, s.p[i + 1])), 'Straße berührt den Rahmen');   // lange Strecken ragen über den Rand hinaus
  for (const [x, z] of st.laternen) assert.ok(x >= r.xw && x <= r.xe && z >= r.zn && z <= r.zs);
  const arten = new Set(st.orte.map(o => o.art)); for (const a of ['markt', 'tankstelle', 'schule', 'kirche', 'feuerwehr', 'rathaus', 'apotheke']) assert.ok(arten.has(a), 'Ort ' + a);
  for (const o of st.orte) assert.ok(innen(o.x, o.z));
  const namen = new Set(st.strassen.map(s => s.n).filter(Boolean));
  assert.ok(namen.size >= 10 && namen.size <= 40, 'Straßennamen nur aus der Freigabeliste: ' + namen.size);
  for (const f of fs.readdirSync(WELT_ORDNER, { recursive: true })) { if (!/\.(json|bin)$/.test(String(f))) continue; const t = fs.readFileSync(path.join(WELT_ORDNER, String(f))).toString('latin1'); assert.ok(!SPERRNAME.test(t), `${f}: keine Wohnstraße der Spielerin`); }
});
