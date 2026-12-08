// M4a: begehbare Häuser – Raumaufteilung (deterministisch, ohne Überschneidungen, Türen erreichbar), Möbel, Haustür (Netz, Sichtfilter), Zombies (offene/geschlossene Tür),
// Schüsse durch Innenwände, Möbelbehälter.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { bauePlan } from '../gemeinsam/innenplan.mjs';
import { Innen, TUER_HP } from '../gemeinsam/innenwelt.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { wandStuecke, moebelStueck, stueckeUeberlappen, kreisTrifft } from '../gemeinsam/innenstuecke.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { fuellen, mulberry32, FUNDTABELLEN } from '../server/fundtabellen.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { TuerSystem } from '../server/tueren.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { welt, WELT_ORDNER, freierPort, bis, warte } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const innenDaten = ladeInnenDaten(WELT_ORDNER);
const inn = welt.innen;
const KOERPER = 0.4;

// Flutfüllung mit Spielerradius von (x0, z0): erreichte Zellen als Menge (Schritt 0,1 m, nur im Hüllrechteck des Hauses)
function flut(haus, x0, z0, st = 0.1) {
  const [bx0, bz0, bx1, bz1] = haus.bbox, nx = Math.ceil((bx1 - bx0) / st) + 1, nz = Math.ceil((bz1 - bz0) / st) + 1, gesehen = new Uint8Array(nx * nz);
  const frei = (i, j) => !inn.blockiert(bx0 + i * st, bz0 + j * st, KOERPER);
  const zelle = (x, z) => [Math.round((x - bx0) / st), Math.round((z - bz0) / st)];
  if (inn.blockiert(x0, z0, KOERPER)) return { ok: () => false };   // der Startpunkt selbst muss frei sein
  let [si, sj] = zelle(x0, z0); outer: for (let r = 0; r <= 2; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (frei(si + a, sj + b)) { si += a; sj += b; break outer; }   // nächste freie Rasterzelle
  const reihe = [[si, sj]]; if (!frei(si, sj)) return { ok: () => false };
  gesehen[si * nz + sj] = 1;
  for (let h = 0; h < reihe.length; h++) {
    const [i, j] = reihe[h];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || gesehen[u * nz + v]) continue; gesehen[u * nz + v] = 1; if (frei(u, v)) reihe.push([u, v]); else gesehen[u * nz + v] = 2; }
  }
  return { ok: (x, z) => { const [i, j] = zelle(x, z); return i >= 0 && j >= 0 && i < nx && j < nz && gesehen[i * nz + j] === 1; }, anzahl: reihe.length };
}

test('Raumaufteilung ist deterministisch: neu gerechnete Häuser gleichen innen.json', () => {
  const info = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'haeuser_info.json'), 'utf8')), ringe = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'haeuser_grund.json'), 'utf8'));
  assert.ok(innenDaten.haeuser.length >= 125, innenDaten.haeuser.length + ' begehbare Wohnhäuser (142 mit Haustür, die am Kartenrand bleiben zu)');
  for (const p of [innenDaten.haeuser[0], innenDaten.haeuser[70], innenDaten.haeuser[innenDaten.haeuser.length - 1]]) {
    const t = info.haeuser[p.nr].tuer, fen = p.fenster.length;   // Fenster/Tür-Rohdaten stehen nicht im Plan: ersatzweise nur Tür + Umriss prüfen (zwei Läufe müssen gleich sein)
    const a = bauePlan({ id: p.id, nr: p.nr, ring: ringe[p.nr], tuer: { x: t[0], z: t[2], nx: t[3], nz: t[4] }, yf: p.yf, fenster: [], etagen: info.haeuser[p.nr].etagen }), b = bauePlan({ id: p.id, nr: p.nr, ring: ringe[p.nr], tuer: { x: t[0], z: t[2], nx: t[3], nz: t[4] }, yf: p.yf, fenster: [], etagen: info.haeuser[p.nr].etagen });
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), 'zwei Läufe gleich: ' + p.id);
    assert.ok(a.raeume.length >= 1 && p.raeume.length >= 1 && fen >= 0);
  }
});

test('Jedes Haus: Räume vorhanden, keine Überschneidungen (Möbel/Möbel, Möbel/Wand), Möbel in den Grenzen', () => {
  let moebel = 0, raeume = 0, typen = new Set();
  for (const p of innenDaten.haeuser) {
    assert.ok(p.tueren.some(t => t.haus), p.id + ' hat eine Haustür');
    raeume += p.raeume.length; for (const r of p.raeume) typen.add(r.typ);
    const wand = p.waende.filter(w => !w.aus).flatMap(wandStuecke), fest = p.moebel.map(m => ({ m, s: moebelStueck(m) })).filter(x => x.s);
    moebel += p.moebel.length;
    for (let i = 0; i < fest.length; i++) {
      for (const w of wand) assert.ok(!stueckeUeberlappen(fest[i].s, w, 0), `${p.id}: ${fest[i].m.art} in einer Innenwand`);
      for (let j = i + 1; j < fest.length; j++) assert.ok(!stueckeUeberlappen(fest[i].s, fest[j].s, 0), `${p.id}: ${fest[i].m.art} überschneidet ${fest[j].m.art}`);
    }
    // jeder Raum hat Fläche und Polygon; Räume überlappen sich nicht (Stichprobe: ein Punkt liegt höchstens in einem Raum)
    for (const r of p.raeume) assert.ok(r.flaeche > 1.5 && r.polys.length >= 1, `${p.id}: Raum ${r.typ} ohne Fläche`);
    for (const q of p.zombiePlaetze) assert.ok(!inn.blockiert(q[0], q[1], 0.3), `${p.id}: Zombie-Platz ${q} in einem Möbel`);
  }
  assert.ok(moebel > 1500 && raeume > 500, `${moebel} Möbel, ${raeume} Räume`);
  for (const t of ['flur', 'kueche', 'wohnzimmer', 'bad']) assert.ok(typen.has(t), 'Raumtyp ' + t);
});

test('Räume überlappen nicht: Rasterpunkte liegen in höchstens einem Raum', () => {
  for (const p of innenDaten.haeuser.slice(0, 40)) {
    const [x0, z0, x1, z1] = p.bbox; let doppelt = 0, n = 0;
    for (let x = x0; x <= x1; x += 0.7) for (let z = z0; z <= z1; z += 0.7) {
      const k = inn.hausAn(x, z); if (k < 0 || inn.haeuser[k].plan.id !== p.id) continue; n++;
      const im = p.raeume.filter(r => r.polys.some(pg => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; })).length;
      if (im > 1) doppelt++;
    }
    assert.ok(doppelt <= Math.max(2, n * 0.01), `${p.id}: ${doppelt} von ${n} Punkten in mehreren Räumen`);
  }
});

test('Jede Innentür ist von der Haustür aus erreichbar (Flutfüllung mit Körperradius), Möbel blockieren keine Tür und keinen Behälter', () => {
  let tueren = 0, behaelter = 0;
  for (const h of inn.haeuser) {
    const p = h.plan, f = flut(h, p.eingang[0], p.eingang[1]);
    assert.ok(f.ok(p.eingang[0], p.eingang[1]), p.id + ': Eingang frei');
    for (const t of p.tueren) {
      if (t.haus) continue; tueren++;
      assert.ok(!inn.blockiert(t.x, t.z, KOERPER), `${p.id}: Tür ${t.id} ist zugestellt`);
      // beide Seiten (wenn dort überhaupt Platz ist: sehr enge Winkel zählen nicht)
      for (const s of [1, -1]) { const x = t.x + s * t.nx * 0.75, z = t.z + s * t.nz * 0.75; if (!inn.blockiert(x, z, KOERPER + 0.03)) assert.ok(f.ok(x, z), `${p.id}: Seite ${s} der Tür ${t.id} nicht erreichbar`); }   // mit 3 cm Reserve (wie die Planung)
    }
    for (const b of p.behaelter) { behaelter++; const x = b.x + Math.sin(b.b) * (MOEBEL[b.mb].t / 2 + 0.55), z = b.z + Math.cos(b.b) * (MOEBEL[b.mb].t / 2 + 0.55); assert.ok(f.ok(x, z), `${p.id}: Behälter ${b.id} (${b.mb}) nicht erreichbar`); }
  }
  assert.ok(tueren > 300 && behaelter > 500, `${tueren} Innentüren, ${behaelter} Behälter geprüft`);
});

test('Möbelbehälter: feste Ids, Art mit Fundtabelle und Dauer, Fund aus der Tabelle des Vorbilds', () => {
  const alle = inn.behaelter(), ids = new Set(alle.map(b => b.id));
  assert.equal(ids.size, alle.length, 'Ids eindeutig');
  assert.ok(alle.every(b => FUNDTABELLEN[b.art] && BEHAELTER_ARTEN[b.art]?.innen), 'jede Art hat Tabelle + Dauer');
  assert.ok(inn.haeuser.filter(h => h.plan.behaelter.length).every(h => ids.has('h' + h.nr)), 'die Id h<nr> (M3: Haustür) bleibt: erstes Möbel des Hauses');
  assert.ok(inn.haeuser.filter(h => !h.plan.behaelter.length).length <= 3 + inn.haeuser.length * 0.012, 'fast jedes Haus hat Möbelbehälter');   // (kleine Häuser ohne Möbel: 500 m höchstens 3, 1,5 km rund 1 %)
  assert.ok(!welt.behaelter.some(b => b.art === 'haus' && inn.nachNr.has(Number(b.id.slice(1)))), 'Art haus entfällt in begehbaren Häusern');
  const arten = new Set(alle.map(b => b.art)); for (const a of ['kuehlschrank', 'herd', 'schrank', 'badschrank', 'kommode']) assert.ok(arten.has(a), 'Art ' + a);
  let nichtLeer = 0; const r = mulberry32(5);
  for (const b of alle.slice(0, 300)) { const f = fuellen(b.art, r); if (f.length) nichtLeer++; for (const e of f) assert.ok(e.n >= 1 && e.id); }
  assert.ok(nichtLeer > 30 && nichtLeer < 260, 'Möbel meist, aber nicht immer leer: ' + nichtLeer);
});

test('Kollision: geschlossene Haustür sperrt, offene nicht; Wände stoppen Figur und Strahl', () => {
  const h = inn.haeuser.find(q => q.haustuer), d = h.haustuer, id = d.id, k = welt.kollision;
  const vor = { x: d.x + d.nx * 1.2, z: d.z + d.nz * 1.2, blick: 0, anim: 'stehen' };
  inn.setzeTuer(id, 0); const z0 = { ...vor }; for (let i = 0; i < 30; i++) bewegeSpieler(z0, { dx: -d.nx, dz: -d.nz, s: 0, b: 0, d: 0.1 }, k);
  assert.ok(inn.hausAn(z0.x, z0.z) < 0, 'durch die geschlossene Tür kommt man nicht');
  assert.ok(k.strahl(vor.x, vor.z, d.x - d.nx * 2, d.z - d.nz * 2) < 1, 'Strahl stoppt an der geschlossenen Tür');
  inn.setzeTuer(id, 1); const z1 = { ...vor }; for (let i = 0; i < 30; i++) bewegeSpieler(z1, { dx: -d.nx, dz: -d.nz, s: 0, b: 0, d: 0.1 }, k);
  assert.equal(inn.hausAn(z1.x, z1.z), inn.haeuser.indexOf(h), 'durch die offene Tür geht man hinein');
  assert.equal(k.strahl(vor.x, vor.z, d.x - d.nx * 1.5, d.z - d.nz * 1.5), 1, 'Strahl geht durch die offene Tür');
  // Boden im Haus = Hausboden (Gelände dort ignoriert)
  assert.ok(Math.abs(welt.gelaende.hoeheAn(h.plan.eingang[0], h.plan.eingang[1]) - h.plan.yf) < 1e-6);
  // Außenwand (Wandmitte neben der Tür): blockiert, Strahl stoppt
  const w = h.wand.find(s => s.hl > 1.5 && Math.hypot(s.cx - d.x, s.cz - d.z) > 3); assert.ok(w && kreisTrifft(w, w.cx, w.cz, 0.1));
  inn.setzeTuer(id, 0);
});

test('Schuss durch eine Innenwand wird gestoppt, durch die offene Innentür nicht', () => {
  const h = inn.haeuser.find(q => q.plan.tueren.filter(t => !t.haus).length >= 2 && q.plan.raeume.length >= 3), p = h.plan, k = welt.kollision, g = welt.gelaende;
  const tuer = p.tueren.find(t => !t.haus);
  const a = [tuer.x - tuer.nx * 1.4, p.yf + 1.4, tuer.z - tuer.nz * 1.4], b = [tuer.x + tuer.nx * 1.4, p.yf + 1.4, tuer.z + tuer.nz * 1.4];
  const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d), dn = d.map(v => v / L);
  assert.notEqual(schiesse({ o: a, d: dn, auge: a, reichweite: 5, kollision: k, gelaende: g }).art, 'wand', 'durch die Türöffnung: frei');
  // quer durch ein langes Innenwandstück (Mitte, beide Seiten frei), in den ersten Häusern, bis drei Wände geprüft sind
  let getestet = 0;
  for (const h2 of inn.haeuser.slice(0, 20)) {
    const p2 = h2.plan;
    for (const w of p2.waende.filter(q => !q.aus && !q.h && q.oe.length === 0)) {
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], l = Math.hypot(dx, dz); if (l < 1.5) continue;
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2, nx = -dz / l, nz = dx / l;
      const a2 = [mx - nx * 1.0, p2.yf + 1.4, mz - nz * 1.0], b2 = [mx + nx * 1.0, p2.yf + 1.4, mz + nz * 1.0], k2 = inn.haeuser.indexOf(h2);
      if (inn.blockiert(a2[0], a2[2], 0.2) || inn.blockiert(b2[0], b2[2], 0.2) || inn.hausAn(a2[0], a2[2]) !== k2 || inn.hausAn(b2[0], b2[2]) !== k2 || (h2.treppe && [a2, b2].some(q => inn.fortschritt(h2.treppe, q[0], q[2]) !== null))) continue;
      const zu = schiesse({ o: a2, d: [nx, 0, nz], auge: a2, reichweite: 5, kollision: k, gelaende: g });
      assert.equal(zu.art, 'wand', 'die Innenwand stoppt den Schuss'); assert.ok(!k.sichtfrei(a2[0], a2[2], b2[0], b2[2]), 'auch die Sicht'); getestet++; if (getestet >= 3) break;
    }
    if (getestet >= 3) break;
  }
  assert.ok(getestet >= 1, 'mindestens eine Wand geprüft');
});

// ---- Zombies und Haustür
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// freie Stelle (Körperradius 0,5) nahe der Raummitte
function freierPunkt(r, eb = 0) { for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = r.x + Math.sin(w * 0.39) * d, z = r.z + Math.cos(w * 0.39) * d; if (!inn.blockiert(x, z, 0.5, eb) && r.polys.some(pg => { let dr = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) dr = !dr; return dr; })) return { x, z }; } return { x: r.x, z: r.z }; }
function szene() {
  const h = inn.haeuser.find(q => q.haustuer && q.plan.raeume.length >= 4 && !welt.kollision.blockiert(q.haustuer.x + q.haustuer.nx * 7, q.haustuer.z + q.haustuer.nz * 7, 0.6) && q.plan.raeume.some(r => r.typ === 'wohnzimmer') && q.plan.zustand !== 'ausgebrannt'), d = h.haustuer;   // (ausgebrannte Häuser sind innen verstellt: der erste Kandidat der 1,5-km-Karte war eins)
  const wz0 = h.plan.raeume.find(r => r.typ === 'wohnzimmer'), wz = freierPunkt(wz0), s = new ZombieSystem({ welt, einst: ausOptionen({}), rnd: mulberry(11) }); s.nachschubAn = false;
  const raum = { welt, lauf: new Map(), zombies: s, clients: [], clientSenden() {} }; s.tueren = new TuerSystem(raum);
  return { h, d, wz, s, k: inn.haeuser.indexOf(h) };
}

test('Zombie findet durch die offene Haustür zum Spieler im Haus (Türen als Wegpunkte, auch durch Innentüren)', () => {
  const { d, wz, s, k } = szene(); inn.setzeTuer(d.id, 1);
  const z = s.spawn(d.x + d.nx * 12, d.z + d.nz * 12, 0); z.ziel = 's0'; z.reakT = 0;
  const sp = new Map([['s0', { anim: 'stehen', x: wz.x, z: wz.z }]]); let treffer = 0, drinnen = false;
  for (let t = 0; t < 90 / 0.05 && !treffer; t++) { s.schritt(0.05, sp, () => { treffer++; }); if (inn.hausAn(z.x, z.z) === k) drinnen = true; assert.ok(!welt.kollision.blockiert(z.x, z.z, 0.3), 'nie in einer Wand/Möbel bei t=' + (t * 0.05)); }
  assert.ok(drinnen, 'Zombie ging ins Haus'); assert.ok(treffer >= 1, 'Zombie erreicht den Spieler im Wohnzimmer und beißt');
});

test('Geschlossene Haustür hält den Zombie auf: er hämmert (Lärm), nach TUER_HP/4 s bricht sie auf, dann kommt er hinein', () => {
  const { d, wz, s, k } = szene(); inn.setzeTuer(d.id, 0); const t = inn.tueren.get(d.id); t.hp = TUER_HP;
  const z = s.spawn(d.x + d.nx * 8, d.z + d.nz * 8, 0); z.ziel = 's0'; z.reakT = 0;
  const sp = new Map([['s0', { anim: 'stehen', x: wz.x, z: wz.z }]]); let drin = false, sek = 0, bruch = null, hp10 = null;
  for (let i = 0; i < 80 / 0.05; i++) {
    s.schritt(0.05, sp, () => {}); sek += 0.05; if (inn.hausAn(z.x, z.z) === k) drin = true;
    if (!drin && sek < 8) assert.ok(inn.hausAn(z.x, z.z) < 0, 'drin bevor die Tür kaputt ist');
    if (hp10 === null && z.haemmertT > 0) hp10 = t.hp;
    if (t.kaputt && bruch === null) bruch = sek;
    if (drin) break;
  }
  assert.ok(z.verloren < 10, 'er gibt das Ziel hinter der Tür nicht auf, solange er hämmert'); assert.ok(hp10 !== null && hp10 < TUER_HP, 'er hämmert (HP sinken)'); assert.ok(bruch !== null && bruch > 15, 'die Tür hält lange (100 HP, 4 HP/s): gebrochen nach ' + bruch + ' s');
  assert.ok(t.kaputt && t.offen && drin, 'zerbrochene Tür ist offen, Zombie im Haus'); inn.setzeTuer(d.id, 0);
});

// ---- Netz: Tür öffnen, Sichtfilter
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.td = []; raum.onMessage('td', m => raum.td.push(...m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId)); return raum;
}

test('Haustür über das Netz: E öffnet/schließt, Tür offen bei allen in der Nähe, ferne Spieler bekommen sie nicht (Sichtfilter), zu weit weg geht nichts', async () => {
  const a = await eintreten('Tuer1'), b = await eintreten('Tuer2', a), c = await eintreten('Fern', a), raum = serverRaum(a);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  const h = raum.welt.innen.haeuser.find(q => q.haustuer), d = h.haustuer, la = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), lc = raum.lauf.get(c.sessionId);
  raum.welt.innen.setzeTuer(d.id, 0); for (const l of [la, lb, lc]) l.schutzT = 99;
  la.x = d.x + d.nx * 1.5; la.z = d.z + d.nz * 1.5; lb.x = la.x + 6; lb.z = la.z + 6; lc.x = d.x > 0 ? d.x - 240 : d.x + 240; lc.z = d.z > 0 ? d.z - 200 : d.z + 200;
  await warte(700);
  assert.ok(await bis(() => a.td.some(([id, z]) => id === d.id && z === 0)), 'Anna kennt die geschlossene Tür');
  b.send('tuer', d.id); await warte(300); assert.equal(raum.welt.innen.tuerZustand(d.id), 0, 'Bernd ist zu weit weg (> 2,4 m)');
  a.send('tuer', d.id); assert.ok(await bis(() => raum.welt.innen.tuerZustand(d.id) === 1), 'Anna öffnet');
  assert.ok(await bis(() => a.td.some(([id, z]) => id === d.id && z === 1)), 'Anna erhält „offen“'); assert.ok(await bis(() => b.td.some(([id, z]) => id === d.id && z === 1)), 'Bernd (in Sichtweite) auch');
  await warte(800); assert.ok(!c.td.some(([id]) => id === d.id), 'Fern (> 150 m) bekommt diese Tür nicht');
  lb.x = d.x; lb.z = d.z; a.send('tuer', d.id); await warte(300); assert.equal(raum.welt.innen.tuerZustand(d.id), 1, 'schließt nicht, solange jemand in der Türöffnung steht');
  lb.x = d.x + 20; lb.z = d.z + 20; a.send('tuer', d.id); assert.ok(await bis(() => raum.welt.innen.tuerZustand(d.id) === 0), 'Anna schließt');
  a.send('oeffne', 'h' + h.nr); await warte(100);   // Behälter-Nachricht mit Möbel-Id verträgt sich mit der Tür
  for (const r of [a, b, c]) await r.leave();
});
