// Zerstörbare Welt (E6): gefällte Bäume (Kollision, Schuss, Panzer walzt), Wandlöcher (begehbar, Schuss und Sicht hindurch, Zombie-Wege, Wegfeld, Möbel, Safehouse tabu),
// Server: Kanonentreffer → Loch/Baum, Bordkanone erst nach mehreren Treffern, Stand für später Beitretende, Zurückstellen am Raumende, Einstellungen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt, fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { muendung, schussBahn } from '../gemeinsam/kanone.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { oeffnungenMit, wandBei, lochPlanen, lochSetzen, loecherSchliessen, LOCH_HOEHE, LOCH_MIN } from '../gemeinsam/wandloch.mjs';
import { ausOptionen, grundwerte, laufzeit, GRUPPEN } from '../server/einstellungen.mjs';
import { MK_BAUM_TREFFER, MK_WAND_TREFFER, MK_LOCH_HOCH } from '../server/zerstoerung.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, warte, WELT_ORDNER } from './hilfe.mjs';

const WERTE = ausOptionen({}).fahr;
const fahre = (f, kol, werte, sek) => { for (let t = 0; t < sek - 1e-9; t += 0.05) fahrSchritt(f, { st: 7, la: 0, b: 0, g: 1, l: 0, d: 0.05 }, kol, werte); };
// Außenwand ohne Tür, lang genug, mit freiem Schussfeld davor: { h, hk, wi, w, mx, mz (Wandmitte), nx, nz (nach draußen), ux, uz, L }
function* aussenwaende(welt, abstand = 14) {
  const { innen, kollision: kol } = welt;
  for (const h of innen.haeuser) {
    if (h.plan.halle || h.plan.lager || !h.haustuer) continue;
    for (const [wi, w] of h.plan.waende.entries()) {
      if (!w.aus || (w.oe ?? []).some(o => o[4] === 'tuer')) continue;
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 5) continue;
      if ((w.oe ?? []).some(o => o[0] < L / 2 + 0.3 && o[1] > L / 2 - 0.3)) continue;   // Wandmitte voll: kein Fenster dort (die Pläne setzen Fenster auch in die Mitte, dann fliegt der Schuss in Augenhöhe durch)
      const ux = dx / L, uz = dz / L, mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      for (const s of [1, -1]) {
        const nx = -uz * s, nz = ux * s, px = mx + nx * abstand, pz = mz + nz * abstand;
        // 17.12.: seit Gartendinge Hindernisse sind, fiel die Wahl auf eine Wand, an deren Mitte innen eine Querwand stößt – solche Wände auslassen
        if (h.plan.waende.some((q, j) => { if (j === wi) return false; const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((mx - q.a[0]) * ex + (mz - q.a[1]) * ez) / l2)); return Math.hypot(q.a[0] + ex * t - mx, q.a[1] + ez * t - mz) < 1.3; })) continue;
        if (innen.hausAn(mx + nx * 0.6, mz + nz * 0.6) >= 0 || Math.abs(px) > 230 || Math.abs(pz) > 230) continue;
        if (kol.strahl(px, pz, mx + nx * 0.3, mz + nz * 0.3) < 1 || kol.baumStrahl(px, pz, mx, mz) < 1 || kol.blockiert(px, pz, 4.5)) continue;
        yield { h, hk: h.k, wi, w, mx, mz, nx, nz, ux, uz, L, px, pz };
      }
    }
  }
}

// Wegfeld im Loch offen? Die Zelle genau an der Wandmitte kann seit den neu erzeugten Innenplänen von einem Möbelstück dahinter (Zellmitte bis 0,7 m neben der Mitte) gesperrt sein –
// darum: jede Zelle im 3×3-Block muss so stehen, wie die Kollision es sagt (neu berechnet), und mindestens eine davon ist frei.
function wegfeldOffen(wegfeld, kol, x, z) {
  const c = wegfeld.zelle(x, z), n = wegfeld.n; let frei = 0, stimmt = true;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const k = c + dj * n + di, i = k % n, j = Math.floor(k / n), cx = i - wegfeld.ox + 0.5, cz = j - wegfeld.oz + 0.5;
    if (Math.hypot(cx - x, cz - z) > 1.3) continue;
    const soll = kol.blockiert(cx, cz, ZOMBIE_RADIUS + 0.05, 0, { staemmeFrei: true }) ? 1 : 0; if (wegfeld.gesperrt[k] !== soll && !wegfeld.stamm[k]) stimmt = false; if (!wegfeld.gesperrt[k]) frei++;
  }
  return stimmt && frei > 0;
}

test('Bäume: gefällt = kein Hindernis für Figur und Schuss; Panzer walzt Bäume nur mit der Einstellung, Autos nie', () => {
  const kol = new Kollision([], 250, [[0, 20, 8], [40, 0, 8]]); kol.setzeAutos([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 60, z: 0, w: 0, art: 'opel' }]);
  assert.ok(kol.blockiert(0.2, 20, 0.4) && kol.baumStrahl(-5, 20, 5, 20) < 1);
  assert.deepEqual(kol.baeumeBei(1, 21, 2.5), [0]); assert.deepEqual(kol.baeumeBei(10, 20, 2.5), []);
  // Panzer: mit baumWalzen fährt er durch, ohne bleibt er stehen
  let f = { art: 'leopard', k: 0, x: 0, z: 0, w: 0, v: 0, lenk: 0 }; fahre(f, kol, { ...WERTE, baumWalzen: false }, 5); assert.ok(f.v === 0 && f.z < 20, 'ohne Einstellung hält der Baum den Panzer auf: ' + f.z);
  f = { art: 'leopard', k: 0, x: 0, z: 0, w: 0, v: 0, lenk: 0 }; fahre(f, kol, WERTE, 6); assert.ok(f.z > 30, 'Panzer walzt über den Baum: ' + f.z);
  assert.ok(!fahrzeugFrei(kol, 'opel', 1, 40, -1.5, 0, true), 'ein Auto walzt keine Bäume');
  assert.equal(kol.baumFaellen(0), true); assert.equal(kol.baumFaellen(0), false, 'nur einmal'); assert.equal(kol.baumFaellen(99), false);
  assert.ok(!kol.blockiert(0.2, 20, 0.4) && kol.baumStrahl(-5, 20, 5, 20) === 1, 'gefällt: frei für Figur und Schuss'); assert.deepEqual(kol.baeumeBei(1, 21, 2.5), []);
  assert.ok(kol.blockiert(40, 0.2, 0.4), 'der andere Baum steht'); kol.baeumeStellen(); assert.ok(kol.blockiert(0.2, 20, 0.4), 'wieder aufgestellt');
});

test('Öffnungen: Loch verschmilzt mit Türen, Löchern und Fenstern daneben (0.99.38)', () => {
  const oe = [[5, 6.1, 0.75, 2.1, 'fenster'], [1, 2.1, 0, 2.1, 'tuer'], [8, 9, 0.75, 2.4, 'fenster']];
  assert.deepEqual(oeffnungenMit(oe, [[3, 5.5]]), [[1, 2.1, 0, 2.1, 'tuer'], [3, 6.1, 0, LOCH_HOEHE, 'loch'], [8, 9, 0.75, 2.4, 'fenster']], 'Fenster im Loch geht ganz darin auf');
  assert.deepEqual(oeffnungenMit(oe, [[1.5, 4], [3.5, 4.5]]).map(o => [o[0], o[1], o[4]]), [[1, 6.1, 'loch'], [8, 9, 'fenster']], 'Tür + zwei Löcher = ein Loch, Fenster 0,5 m daneben gehört dazu');
  assert.deepEqual(oeffnungenMit(oe, [[6.5, 7.6]]).map(o => [o[0], o[1], o[3], o[4]]), [[1, 2.1, 2.1, 'tuer'], [5, 9, 2.4, 'loch']], 'beide nahen Fenster; Loch so hoch wie das höhere Fenster');
  assert.deepEqual(oeffnungenMit(oe, [[2.6, 3.8]]).map(o => o[4]), ['tuer', 'loch', 'fenster', 'fenster'], 'Fenster weiter weg bleibt');
  assert.deepEqual(oeffnungenMit(oe, [[4.9, 6.2]]).map(o => o[4]), ['tuer', 'loch', 'fenster'], 'Fenster ganz im Loch verschwindet');
  assert.deepEqual(oe[0], [5, 6.1, 0.75, 2.1, 'fenster'], 'Eingabe bleibt unverändert');
});

test('Wandloch: begehbar, Schuss und Sicht hindurch, Zombies finden den Weg, Möbel gehen zu Bruch, Safehouse bleibt heil, Schließen stellt alles zurück', () => {
  const welt = ladeWelt(WELT_ORDNER), { innen, kollision: kol, gelaende: gel, wegfeld } = welt;
  const W = aussenwaende(welt, 6).next().value; assert.ok(W, 'Außenwand mit freiem Vorfeld gefunden');
  const { h, hk, wi, mx, mz, nx, nz } = W, aussen = [mx + nx * 2, mz + nz * 2], drin = [mx - nx * 1.2, mz - nz * 1.2];
  const stuecke0 = h.wand.length, moebel0 = h.moebel.length, oe0 = JSON.stringify(h.plan.waende[wi].oe);
  assert.ok(kol.blockiert(mx, mz, 0.4) && kol.strahl(...aussen, ...drin) < 1 && !kol.sichtfrei(...aussen, ...drin), 'vorher: Wand');
  assert.equal(wegfeld.gesperrt[wegfeld.zelle(mx, mz)], 1);
  const auge = [aussen[0], gel.hoeheAn(...aussen) + 1.5, aussen[1]], schuss = () => schiesse({ o: auge, d: [-nx, 0, -nz], auge, reichweite: 3.2, kollision: kol, gelaende: gel });
  assert.equal(schuss().art, 'wand');
  // planen: Mitte der Wand, eingestellte Breite, auf cm gerundet
  const tr = wandBei(innen, mx + nx * 0.15, mz + nz * 0.15); assert.ok(tr && tr.hk === hk && tr.wi === wi, 'Wand am Einschlagpunkt');
  const p = lochPlanen(innen, mx + nx * 0.15, mz + nz * 0.15, 2.5); assert.ok(p && p.hk === hk && p.wi === wi && Math.abs(p.u1 - p.u0 - 2.5) < 0.011 && Math.abs((p.u0 + p.u1) / 2 - W.L / 2) < 0.02, 'Loch geplant: ' + JSON.stringify(p));
  assert.equal(lochPlanen(innen, W.px, W.pz), null, 'kein Haus getroffen');   // draußen vor der Wand (frei geprüft)
  const loch = lochSetzen(innen, p.hk, p.wi, p.u0, p.u1); wegfeld.neuBerechnen(loch.x, loch.z, loch.b / 2 + 2);
  assert.ok(loch.aus && loch.r1 === -1 && loch.r2 >= 0 && Math.hypot(loch.nx - nx, loch.nz - nz) < 1e-6, 'Außenloch, Normale nach draußen');
  // begehbar: von draußen nach drinnen in kleinen Schritten, mit Körperradius
  let [x, z] = aussen; for (let i = 0; i < 80; i++) [x, z] = kol.bewege(x, z, x - nx * 0.05, z - nz * 0.05);
  assert.ok(innen.hausAn(x, z) === hk && Math.hypot(x - aussen[0], z - aussen[1]) > 2.6, 'durch das Loch ins Haus gegangen: ' + [x, z]);
  assert.ok(!kol.blockiert(mx, mz, 0.4) && kol.strahl(...aussen, ...drin) === 1 && kol.sichtfrei(...aussen, ...drin), 'Loch: frei für Figur, Schuss und Sicht');
  assert.notEqual(schuss().art, 'wand', 'Schuss fliegt durch das Loch');
  // 0.99.38: das Loch schluckt Fenster daneben und wird dabei breiter (loch.b bleibt die geplante Breite) – neben der tatsächlichen Öffnung im Plan prüfen
  const wd = h.plan.waende[wi], lo = wd.oe.find(o => o[4] === 'loch'), beide = [lo[0] - 0.3, lo[1] + 0.3].filter(u => u > 0.2 && u < W.L - 0.2);
  assert.ok(beide.length && beide.every(u => kol.blockiert(wd.a[0] + W.ux * u, wd.a[1] + W.uz * u, 0.2)), 'neben dem Loch steht die Wand noch');
  assert.ok(wegfeldOffen(wegfeld, kol, mx, mz), 'Wegfeld der Zombies: Loch offen');
  assert.ok(h.moebel.length <= moebel0 && moebel0 - h.moebel.length <= loch.moebel.length, 'Möbelstücke im Durchgang sind weg');
  assert.equal(innen.moebelListe().filter(m => m.haus === hk).length + loch.moebel.length, h.plan.moebel.length + (h.plan.og?.moebel.length ?? 0), 'Möbelliste ohne die zerstörten');
  // Rampe vor dem Loch wie vor der Haustür: an der Wand Hausboden, 2 m davor Gelände
  const rx = mx + nx * 0.3, rz = mz + nz * 0.3; assert.ok(Math.abs(gel.hoeheAn(rx, rz) - h.plan.yf) < Math.abs(gel.terrainAn(rx, rz) - h.plan.yf) * 0.3 + 0.02, 'Rampe zum Hausboden');
  assert.equal(gel.hoeheAn(...aussen), gel.terrainAn(...aussen));
  // Zombies: Haustür zu → Weg von draußen und von drinnen führt durch das Loch; das Wegfeld zielt vor das Loch
  innen.setzeTuer(h.haustuer.id, 0);
  const spieler = { x: drin[0], z: drin[1] }, ziel = innen.lenken(mx + nx * 4, mz + nz * 4, spieler.x, spieler.z);
  assert.ok(ziel && ziel.tuer === null && Math.hypot(ziel.x - loch.x, ziel.z - loch.z) < 1.6, 'Zombie draußen steuert das Loch an (nicht die geschlossene Haustür): ' + JSON.stringify(ziel));
  const fz = innen.feldZiel(spieler); assert.ok(Math.hypot(fz.x - (loch.x + nx * 1.4), fz.z - (loch.z + nz * 1.4)) < 0.01, 'Wegfeld-Ziel vor dem Loch');
  const weg = innen.route(hk, innen.raumAn(hk, ...drin), -1); assert.ok(weg.length === 1 && weg[0].tuer === loch, 'Raumgraph: durch das Loch nach draußen');
  // zweites Loch daneben verschmilzt; Safehouse und Treppenwände bleiben heil
  const kirche = innen.haeuser.find(q => q.plan.halle || q.plan.lager), kw = kirche.plan.waende.find(q => q.aus && Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > 5);
  assert.equal(lochPlanen(innen, (kw.a[0] + kw.b[0]) / 2, (kw.a[1] + kw.b[1]) / 2), null, 'Safehouse: kein Loch');
  let treppe = 0; for (const q of innen.haeuser) if (q.treppe) { const T = q.treppe, sx = T.x + T.uz * (T.B / 2 + 0.06), sz = T.z - T.ux * (T.B / 2 + 0.06); if (wandBei(innen, sx, sz, 0.2)) { treppe++; assert.equal(lochPlanen(innen, sx, sz), null, 'Treppenwand bleibt'); } if (treppe > 5) break; }
  assert.ok(treppe > 0);
  const d = innen.haeuser.find(q => q.haustuer && q !== h).haustuer; assert.deepEqual(lochPlanen(innen, d.x, d.z), { hk: d.hk, tuer: d.id }, 'Treffer auf die Haustür: sie zerbricht, kein Loch');
  const kurz = lochPlanen(innen, d.x - d.nz * 1.0, d.z + d.nx * 1.0); if (kurz) { const w = innen.haeuser[kurz.hk].plan.waende[kurz.wi], t = w.oe.find(o => o[4] === 'tuer'); assert.ok(kurz.u1 - kurz.u0 >= LOCH_MIN && (kurz.u1 <= t[0] - 0.24 || kurz.u0 >= t[1] + 0.24), 'Loch neben der Haustür lässt den Türrahmen stehen'); }
  // schließen
  const zu = loecherSchliessen(innen); assert.equal(zu.length, 1);
  assert.ok(h.wand.length === stuecke0 && h.moebel.length === moebel0 && JSON.stringify(h.plan.waende[wi].oe) === oe0 && h.loecher.length === 0 && h.eing.length === 1, 'Ausgangszustand');
  assert.ok(kol.blockiert(mx, mz, 0.4) && kol.strahl(...aussen, ...drin) < 1);
});

test('Einstellungen: Bäume fällbar, Wandlöcher, Lochbreite (Verwaltung → Fahrzeuge)', () => {
  const l = laufzeit(grundwerte()), g = GRUPPEN.find(q => q.id === 'fahrzeuge');
  assert.ok(['baeumeFaellen', 'wandLoecher', 'lochBreite'].every(k => g.felder.some(f => f.k === k)));
  assert.deepEqual(l.fahr.zerst, { baeume: true, loecher: true, lochBreite: 2.5, einsturz: 40 }); assert.equal(l.fahr.baumWalzen, true);
  const aus = ausOptionen({ baeume_faellen: false, wand_loecher: false, loch_breite: 9 }).fahr; assert.deepEqual(aus.zerst, { baeume: false, loecher: false, lochBreite: 4, einsturz: 40 }); assert.equal(aus.baumWalzen, false);
});

// ---------- gegen den echten Server ----------
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 0.5 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.wz = []; raum.fz = []; raum.td = []; raum.onMessage('wz', m => { if (!m.ew) raum.wz.push(m); });   /* 25.12. ew = Vorwarnung vor dem Einsturz (server/einsturz.mjs), kommt für sich */ raum.onMessage('fzEinst', m => raum.fz.push(m)); raum.onMessage('td', m => raum.td.push(...m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
function setze(sr, f, x, z, w = 0) { f.x = x; f.z = z; f.w = w; f.turm = w; f.rohr = 0; f.v = 0; f.kuehl = 0; sr.welt.kollision.hind.versetze(f.k, x, z, w); sr.fahr.aktivieren(f); }
async function einsteigen(c, sr, f) { const l = sr.lauf.get(c.sessionId), p = sr.fahr.platzNeben(f); l.x = p.x; l.z = p.z; l.schutzT = 99; c.send('einsteigen', f.k); assert.ok(await bis(() => l.fz === f.k), 'eingestiegen in ' + f.art); return l; }

test('Server: Leopard-Kanone reißt ein Loch und fällt Bäume, Bordkanone erst nach mehreren Treffern, Panzer walzt, Stand für Nachzügler, Raumende stellt zurück', async () => {
  const a = await eintreten('Kanonier'), sr = matchMaker.getLocalRoomById(a.roomId), welt = sr.welt, { innen, kollision: kol, gelaende: gel } = welt;
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  assert.equal(a.fz.at(-1)?.baumWalzen, true, 'fzEinst nennt baumWalzen (Vorhersage)');
  const leo = sr.fahr.liste.find(f => f.art === 'leopard'), marder = sr.fahr.liste.find(f => f.art === 'marder');
  // Wand, die der Leopard aus 14 m gerade trifft
  let W = null;
  for (const c of aussenwaende(welt)) {
    const w = Math.atan2(-c.nx, -c.nz), f = { art: 'leopard', k: leo.k, x: c.px, z: c.pz, w, turm: w, rohr: 0 }; if (!fahrzeugFrei(kol, 'leopard', leo.k, c.px, c.pz, w)) continue;
    const mu = muendung(f, gel.terrainAn(c.px, c.pz)), b = schussBahn({ m: mu.m, d: mu.d, reichweite: 400, kollision: kol, gelaende: gel, k: leo.k });
    if (b.art === 'haus' && b.punkt[1] < c.h.plan.yf + 2.5 && lochPlanen(innen, b.punkt[0], b.punkt[2])?.wi === c.wi) { W = { ...c, w }; break; }
  }
  assert.ok(W, 'Schussposition vor einer Hauswand gefunden');
  setze(sr, leo, W.px, W.pz, W.w); const la = await einsteigen(a, sr, leo);
  assert.ok(kol.blockiert(W.mx, W.mz, 0.4));
  const r1 = sr.fahr.feuern(a.sessionId); assert.equal(r1.bahn.art, 'haus');
  assert.ok(await bis(() => a.wz.length === 1), "Nachricht 'wz'"); assert.ok(a.wz[0].neu === 1 && a.wz[0].l.length === 1 && a.wz[0].l[0][0] === innen.haeuser[W.hk].nr && a.wz[0].l[0][1] === W.wi, 'Loch gemeldet: ' + JSON.stringify(a.wz[0]));
  assert.ok(sr.zerst.loecher.length === 1 && !kol.blockiert(W.mx, W.mz, 0.4) && wegfeldOffen(welt.wegfeld, kol, W.mx, W.mz), 'Server: Loch offen, Wegfeld frei');
  for (const id of sr.zerst.loecher[0].behaelter) assert.ok(!sr.behaelter.liste.has(id), 'Behälter des zerstörten Möbels ist weg');
  // zweiter Schuss fliegt durch das Loch (trifft etwas dahinter, nicht mehr diese Außenwand)
  leo.kuehl = 0; const r2 = sr.fahr.feuern(a.sessionId); assert.ok(Math.hypot(r2.bahn.punkt[0] - W.px, r2.bahn.punkt[2] - W.pz) > 14.3, 'Granate fliegt durch das Loch: ' + r2.bahn.art);
  // Haustür: Treffer zerbricht sie
  const d = W.h.haustuer; innen.setzeTuer(d.id, 0); assert.equal(sr.zerst.lochReissen(d.x, W.h.plan.yf + 1, d.z, 2.5), null); assert.equal(innen.tuerZustand(d.id), 2, 'Haustür zerbrochen');
  // Einstellung aus: kein Loch
  const n0 = sr.zerst.loecher.length; sr.einst.fahr.zerst.loecher = false;
  const andere = [...aussenwaende(welt, 6)].find(c => c.hk !== W.hk); sr.zerst.einschlag({ art: 'haus', punkt: [andere.mx + andere.nx * 0.15, andere.h.plan.yf + 1, andere.mz + andere.nz * 0.15] }, 'kanone', [-andere.nx, 0, -andere.nz]);
  assert.equal(sr.zerst.loecher.length, n0, 'Wandlöcher aus'); sr.einst.fahr.zerst.loecher = true;
  // Bordkanone: erst der sechste Treffer an derselben Stelle reißt ein (schmaleres) Loch
  const treffer = { art: 'haus', punkt: [andere.mx + andere.nx * 0.15, andere.h.plan.yf + 1, andere.mz + andere.nz * 0.15] };
  for (let i = 1; i < MK_WAND_TREFFER; i++) sr.zerst.einschlag(treffer, 'mk', [-andere.nx, 0, -andere.nz]);
  assert.equal(sr.zerst.loecher.length, n0); sr.zerst.einschlag(treffer, 'mk', [-andere.nx, 0, -andere.nz]);
  assert.ok(sr.zerst.loecher.length === n0 + 1 && sr.zerst.loecher.at(-1).b < 2 && sr.zerst.loecher.at(-1).b >= LOCH_MIN, 'Bordkanone: Loch nach mehreren Treffern, schmaler');
  { const L = sr.zerst.loecher.at(-1), z = sr.zerst.lochZeile(L); assert.ok(L.b <= 1.35 && L.hoch === MK_LOCH_HOCH && z[4] === Math.round(MK_LOCH_HOCH * 100), '24.12. kleines Loch der Bordkanone: ' + JSON.stringify(z)); assert.equal(sr.zerst.lochZeile(sr.zerst.loecher[0]).length, 4, 'Kanone: volle Höhe'); }
  // Bäume: Kanone fällt alle im Umkreis, Bordkanone nach vier Treffern
  const frei = k => { const b = kol.baeume[k]; return innen.hausAn(b[0], b[1]) < 0; }, ks = kol.baeume.map((_, k) => k).filter(frei), k1 = ks[0], k2 = ks.find(k => Math.hypot(kol.baeume[k][0] - kol.baeume[k1][0], kol.baeume[k][1] - kol.baeume[k1][1]) > 12);
  const b1 = kol.baeume[k1], b2 = kol.baeume[k2], y1 = gel.terrainAn(b1[0], b1[1]), nah = kol.baeumeBei(b1[0], b1[1] - 0.4, 2.5);
  await warte(200); a.wz.length = 0; sr.zerst.einschlag({ art: 'baum', punkt: [b1[0], y1 + 1.5, b1[1] - 0.4] }, 'kanone', [0, 0, 1]);
  assert.ok(nah.includes(k1) && nah.every(k => kol.baumWeg[k]) && (kol.baumStumpf[k1] || !kol.baumTrifft(b1[0], b1[1], 0.1)), 'Kanone fällt die Bäume am Einschlag (0.99.44: abgeknickt bleibt der Stumpf)');
  assert.ok(await bis(() => a.wz.length === 1) && a.wz[0].b.length === nah.length && a.wz[0].b.some(e => e[0] === k1) && a.wz[0].neu === 1, 'Bäume gemeldet');
  for (let i = 1; i < MK_BAUM_TREFFER; i++) sr.zerst.einschlag({ art: 'baum', punkt: [b2[0], 1, b2[1] - 0.35] }, 'mk', [0, 0, 1]);
  assert.equal(kol.baumWeg[k2], 0); sr.zerst.einschlag({ art: 'baum', punkt: [b2[0], 1, b2[1] - 0.35] }, 'mk', [0, 0, 1]); assert.equal(kol.baumWeg[k2], 1, 'Bordkanone: vierter Treffer fällt den Baum');
  assert.equal(sr.zerst.baeume.get(k2), 0, 'Fallrichtung = Schussrichtung');
  // Panzer walzt: Baum unter der Wanne fällt in Fahrtrichtung (rückwärts: nach hinten)
  a.send('aussteigen'); await bis(() => la.fz === null);
  const k3 = ks.find(k => !kol.baumWeg[k] && k !== k1 && k !== k2), b3 = kol.baeume[k3];
  setze(sr, marder, b3[0], b3[1] - 1, 0); marder.v = -2; sr.fahr.wirkung(marder);
  assert.equal(kol.baumWeg[k3], 1, 'Panzer walzt den Baum um'); assert.equal(sr.zerst.baeume.get(k3), Math.round(Math.PI * 100));
  sr.einst.fahr.baumWalzen = false; const k4 = ks.find(k => !kol.baumWeg[k]), b4 = kol.baeume[k4]; setze(sr, marder, b4[0], b4[1] - 1, 0); marder.v = 2; sr.fahr.wirkung(marder); assert.equal(kol.baumWeg[k4], 0, 'Einstellung aus: Baum bleibt'); sr.einst.fahr.baumWalzen = true; marder.v = 0;
  // Nachzügler bekommt den ganzen Stand
  const b = await eintreten('Spaeter', a); assert.ok(await bis(() => b.wz.length === 1));
  assert.ok(b.wz[0].neu === 0 && b.wz[0].l.length === sr.zerst.loecher.length && b.wz[0].b.length === sr.zerst.baeume.size && b.wz[0].b.length >= 3, 'Stand beim Beitritt: ' + JSON.stringify(b.wz[0]));
  assert.deepEqual(b.wz[0].l[0], [innen.haeuser[W.hk].nr, W.wi, Math.round(sr.zerst.loecher[0].u0 * 100), Math.round(sr.zerst.loecher[0].u1 * 100)]);
  // Raumende: Welt wieder ganz
  await a.leave(); await b.leave(); assert.ok(await bis(() => !matchMaker.getLocalRoomById(sr.roomId), 8000), 'Raum beendet');
  assert.ok(!kol.baumWeg.some(v => v) && innen.haeuser.every(h => !h.loecher.length) && kol.blockiert(W.mx, W.mz, 0.4), 'Bäume stehen, Wände sind zu');
  await warte(50);
});
