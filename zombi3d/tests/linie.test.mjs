// LVL2 Stufe 5 (server/linie.mjs): Gassen der gebauten Linie, Besatzung der Kampfstände, Feuervorbereitung mit Unterstand und Nebel, Großangriff durch die Gassen,
// Panzer durch die Gasse (Feldweg oder querfeldein), Grabenschutz bei Explosionen, Gegenstoß ins Niemandsland.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { LINIE, gassenPunkte, spPlaetze, spStaende } from '../server/linie.mjs';
import { GRABEN_SCHUTZ } from '../server/einschlag.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const VTG = JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'verteidigung.json'), 'utf8'));
const segAbst = (x, z, p) => { let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u)); } return d; };

test('Gassen und Plätze aus verteidigung.json', () => {
  const G = gassenPunkte(VTG);
  assert.equal(G.length, VTG.gassen.length);
  assert.equal(G.filter(g => g.weg).length, 5);
  for (const g of G) assert.ok(Math.min(...VTG.front.map(([x, z]) => Math.hypot(x - g.x, z - g.z))) < 10, 'auf der Frontlinie');
  const ST = spStaende(VTG);
  assert.ok(ST.every(l => l.length >= 8), 'jeder Stützpunkt hat gebaute Stände: ' + ST.map(l => l.length));
  VTG.stuetzpunkte.forEach((sp, i) => {
    const P = spPlaetze(sp, ST[i]);
    assert.equal(P.length, ST[i].length + ST[i].filter(s => s.art === 'mg').length);
    assert.ok(P.some(p => p.unterstand) && P.some(p => !p.unterstand), sp.name + ': manche in den Unterstand, manche bleiben geduckt im Stand');
  });
});

test('Server Königsdorf: Besatzung, Feuervorbereitung, Angriff durch die Gassen, Grabenschutz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linie-')), port = await freierPort(), fehler = [], alt = console.error;
  fs.writeFileSync(path.join(dir, 'einstellungen.json'), JSON.stringify({ level: 'koenigsdorf', spielart: { art: 'gefecht' } }));
  console.error = (...a) => { fehler.push(a.map(String).join(' ')); };
  const server = await starte({ port, leise: true, vorrat: false, einstellungsDatei: path.join(dir, 'einstellungen.json'), optionen: { bots: 0, spielart: 'gefecht' } });
  after(async () => { console.error = alt; await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 200); });
  const c = await new Client(`ws://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'A' }); c.onMessage('*', () => {});
  assert.ok(await bis(() => [...SpielRaum.alle].some(r => r.lauf.size), 8000));
  const r = [...SpielRaum.alle][0], l = [...r.lauf.values()][0], L = r.linie;
  for (let i = 0; i < 60; i++) r.takten(0.05);
  assert.ok(L.an, 'Linie aktiv (Gefecht, verteidigung.json)');
  // Spieler zum Unterstand von SP 2: der Stützpunkt wird besetzt, die anderen nicht
  const sp2 = VTG.stuetzpunkte[1], u = sp2.unterstand[0]; Object.assign(l, { x: u.x - 15, z: u.z - 10 });
  for (let i = 0; i < 60; i++) r.takten(0.05);
  const S = L.sps[1]; assert.equal(S.zustand, 'aktiv');
  assert.equal(L.sps[3].zustand, 'ruht', 'ferner Stützpunkt bleibt leer');
  const mann = S.plaetze.filter(P => P.mann && !P.mann.tot); assert.ok(mann.length >= S.plaetze.length - 1, `besetzt ${mann.length}/${S.plaetze.length}`);
  assert.ok(mann.every(P => P.mann.seite === SEITE.BW && P.mann.linieSP === S));
  const ew = r.welt.kollision.erdwerke; assert.ok(ew, 'Erdwerke');
  assert.ok(S.plaetze.every(P => ew.drin(P.x, P.z)), 'die Stände liegen im Graben');
  // Grabenschutz: dieselbe Explosion neben dem Graben trifft den Spieler im Graben mit ⅓, daneben im Freien voll
  const P0 = S.plaetze.find(P => ew.drin(P.x, P.z)), lp = [], orig = r.spielerGetroffen.bind(r);
  let ex = null, aus = null;
  for (let w = 0; w < 6.3 && !aus; w += 0.2) { const x = P0.x + Math.sin(w) * 3, z = P0.z + Math.cos(w) * 3, x2 = P0.x + Math.sin(w) * 5.5, z2 = P0.z + Math.cos(w) * 5.5; if (!ew.drin(x, z) && !ew.drin(x2, z2) && r.welt.kollision.sichtfrei(x, z, x2, z2, 0) && r.welt.kollision.sichtfrei(x, z, P0.x, P0.z, 0)) { ex = { x, z }; aus = { x: x2, z: z2 }; } }
  assert.ok(ex, 'Explosionsort neben dem Graben');
  r.spielerGetroffen = (id, n) => { lp.push(n); };
  for (const o of [P0, aus]) { Object.assign(l, { x: o.x, z: o.z, hingelegt: false }); r.einschlaege.sprengen(ex.x, ex.z, { radius: 8, soldat: 0, spieler: 90 }); }
  r.spielerGetroffen = orig;
  assert.equal(lp.length, 2, 'beide Male getroffen');
  assert.ok(Math.abs(lp[0] / lp[1] - GRABEN_SCHUTZ) < 0.05, `im Graben ${lp[0].toFixed(1)}, draußen ${lp[1].toFixed(1)}`);
  Object.assign(l, { x: u.x - 15, z: u.z - 10 });
  // Feuervorbereitung an den Gassen bei SP 2
  const G = gassenPunkte(VTG), nahe = G.filter(g => g.weg).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z)).slice(0, 2);
  const gas = [...nahe, ...G.filter(g => !g.weg).slice(0, 1)].sort((a, b) => a.s - b.s);
  const nebel0 = r.granaten.nebel.length, krater0 = r.einschlaege.liste.length;
  assert.ok(L.vorbereiten(gas)); assert.ok(L.alarm);
  let imUnterstand = 0, schuesse = 0; const anf = r.einschlaege.anfliegen.bind(r.einschlaege); r.einschlaege.anfliegen = (...a) => { schuesse++; return anf(...a); };
  for (let i = 0; i < (LINIE.vor - 2) * 20; i++) { r.takten(0.05); imUnterstand = Math.max(imUnterstand, S.plaetze.filter(P => P.drin).length); }
  assert.ok(schuesse >= 20, `Granaten ${schuesse}`);
  assert.ok(r.granaten.nebel.length - nebel0 >= LINIE.nebelToepfe * gas.length, 'Nebel vor jeder Gasse');
  assert.ok(imUnterstand >= 1, `im Unterstand ${imUnterstand}`);   // wer auf dem Weg dorthin getroffen wird, fehlt
  assert.ok(r.einschlaege.liste.length > krater0, 'neue Trichter');
  for (let i = 0; i < 4 * 20; i++) r.takten(0.05);
  assert.ok(!L.alarm && !L.vorb, 'Feuer verlegt');
  assert.equal(S.plaetze.filter(P => P.drin).length, 0, 'alle wieder aus dem Unterstand heraus');
  const A = r.grossangriff.lauf; assert.ok(A, 'Großangriff läuft');
  assert.equal(A.stellen.length, gas.length, 'eine Stelle je Gasse');
  for (const s of A.stellen) assert.ok(gas.some(g => Math.hypot(g.x - s.auf.x, g.z - s.auf.z) < 1), 'Stelle = Gasse');
  const mitPanzer = A.stellen.filter(s => s.K);
  assert.ok(mitPanzer.length >= A.stellen.length - 1, `Panzer an fast jeder Gasse (${mitPanzer.length}/${A.stellen.length})`);
  for (const s of mitPanzer) {
    const p = s.K.bahn.p.flat();
    if (p?.length) assert.ok(segAbst(s.auf.x, s.auf.z, p) < 25, `Panzerweg durch die Gasse (${segAbst(s.auf.x, s.auf.z, p).toFixed(1)} m)`);
  }
  for (const s of A.stellen) for (const t of s.trupps) assert.ok(jenseits(r.gegner.front, t.ziel) < 5, 'Infanterie greift an der Linie an');
  // Gegenstoß: Ziel im Niemandsland
  const g = r.grossangriff.gegenstoss(A.stellen[0]);
  if (g) assert.ok(A.stellen[0].gegenZiel && jenseits(r.gegner.front, A.stellen[0].gegenZiel) > LINIE.gegenVor * 0.7, 'Gegenstoß bis ins Niemandsland');
  await c.leave();
  assert.deepEqual(fehler, [], 'nichts im Fehlerprotokoll');
});
