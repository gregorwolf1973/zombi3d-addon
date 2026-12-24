// Plattgewalzte Fahrzeuge (0.26.1): fester Zufall je Fahrzeug (alle Spieler gleich), Dach stärker eingedrückt als der Motorblock, Räder, Trümmer, Übergang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walzPlan, walzPunkt, deckel, radPlan, truemmerPlan, walzFortschritt, glasBand, WALZ_DAUER, SPLITTER_JE, BROCKEN_JE, FLECKEN_JE } from '../gemeinsam/walzen.mjs';
import { FAHRZEUGE, WEICH, WALZBAR, WRACK_HOEHE, mitMassen, wrackWeich } from '../gemeinsam/fahrzeuge.mjs';

const netz = (L, B, H) => { const l = []; for (let x = -B / 2; x <= B / 2; x += B / 8) for (let y = 0; y <= H; y += H / 8) for (let z = -L / 2; z <= L / 2; z += L / 16) l.push([x, y, z]); return l; };
const werte = (k, a) => { const f = FAHRZEUGE[a], p = walzPlan(k, f.l, f.b, f.h); return netz(f.l, f.b, f.h).map(q => walzPunkt(p, ...q)); };

test('Form: fest je Fahrzeug, bei allen gleich, von Fahrzeug zu Fahrzeug verschieden', () => {
  assert.deepEqual(werte(7, 'opel'), werte(7, 'opel'));
  assert.notDeepEqual(werte(7, 'opel'), werte(8, 'opel'));
});

test('Alle weichen Fahrzeuge: flach, uneben, Dach tiefer als Motorblock, nichts unter dem Boden', () => {
  for (const art of Object.keys(WALZBAR)) for (let k = 0; k < 12; k++) {
    const f = FAHRZEUGE[art], p = walzPlan(k, f.l, f.b, f.h);
    assert.ok(p.kabine < p.motor - 0.08, `${art} ${k}: Dach ${p.kabine} Motor ${p.motor}`);
    const w = werte(k, art), oben = Math.max(...w.map(q => q[1]));
    assert.ok(oben > 0.3 && oben < 1.25 && oben < f.h * 0.65, `${art} ${k}: Höhe ${oben}`);
    assert.ok(w.every(q => q[1] > 0 && q[3] >= 0 && q[3] <= 1 && Math.abs(q[0]) < f.b * 0.85 && Math.abs(q[2]) < f.l * 0.6), art);
    // uneben: die Resthöhe des Dachs schwankt deutlich
    const dach = []; for (let x = -f.b / 3; x <= f.b / 3; x += 0.2) for (let z = -f.l / 6; z <= f.l / 8; z += 0.2) dach.push(walzPunkt(p, x, f.h, z)[1]);
    assert.ok(Math.max(...dach) - Math.min(...dach) > 0.08, `${art} ${k}: eben`);
  }
  // Mittel über viele Autos: Resthöhe ungefähr wie die Deckung im Spiel
  let s = 0; for (let k = 0; k < 40; k++) s += deckel(walzPlan(k, 4.4, 1.8, 1.45), 0, 0); assert.ok(Math.abs(s / 40 - WRACK_HOEHE * 0.75) < 0.2, String(s / 40));
});

test('Räder stehen schräg, sind platt oder liegen daneben; Achspaare nur gestaucht', () => {
  const raeder = [[-0.8, 1.3, true], [0.8, 1.3, true], [-0.8, -1.3, true], [0.8, -1.3, true]].map(([x, z, einzeln]) => ({ x, y: 0.33, z, r: 0.33, einzeln }));
  let ab = 0, schraeg = 0, platt = 0;
  for (let k = 0; k < 60; k++) {
    const p = walzPlan(k, 4.4, 1.8, 1.45), l = radPlan(p, raeder); assert.deepEqual(l, radPlan(p, raeder));
    assert.ok(l.filter(r => r.ab).length <= 1);
    for (const r of l) { if (r.ab) { ab++; assert.ok(Math.abs(r.x) > 1.2 && r.y < 0.15 && Math.abs(r.sturz) > 1.3); } else if (r.hoch < 0.7) platt++; else if (Math.abs(r.sturz) > 0.2) schraeg++; }
  }
  assert.ok(ab > 15 && schraeg > 40 && platt > 60, `${ab} ${schraeg} ${platt}`);
  const paar = radPlan(walzPlan(1, 5, 2, 1.8), [{ x: 0, y: 0.4, z: -1.5, r: 0.4, einzeln: false }])[0];
  assert.ok(!paar.ab && Math.abs(paar.x) < 1e-9 && paar.hoch < 0.7);
});

test('Trümmer fest je Fahrzeug, rund um das Wrack; Übergang läuft von einer Seite durch', () => {
  const t = truemmerPlan(3, 4.4, 1.8); assert.deepEqual(t, truemmerPlan(3, 4.4, 1.8)); assert.notDeepEqual(t, truemmerPlan(4, 4.4, 1.8));
  assert.deepEqual([t.splitter.length, t.brocken.length, t.flecken.length], [SPLITTER_JE, BROCKEN_JE, FLECKEN_JE]);
  for (const q of [...t.splitter, ...t.brocken]) assert.ok((Math.abs(q.x) > 0.9 || Math.abs(q.z) > 2.2) && Math.abs(q.x) < 4 && Math.abs(q.z) < 5);
  assert.equal(walzFortschritt(0, 0), 0); assert.equal(walzFortschritt(WALZ_DAUER, 1), 1);
  assert.ok(walzFortschritt(0.45, 0) > walzFortschritt(0.45, 0.5) && walzFortschritt(0.45, 0.5) > walzFortschritt(0.45, 1), 'zuerst die Seite des Panzers');
  let vor = 0; for (let s = 0; s <= WALZ_DAUER + 0.01; s += 0.05) { const f = walzFortschritt(s, 0.5); assert.ok(f >= vor); vor = f; }
  for (const art of Object.keys(WEICH)) { const [a, b] = glasBand(art); assert.ok(a > 0.3 && b > a && b <= 1); }
});

test('24.12. Gregor „der Marder fährt nicht über die Anhänger“: Planenanhänger sind für Panzer weich, heil wie plattgewalzt, und haben kein Glas', () => {
  for (const art of ['anh_grau', 'anh_blau', 'anh_gruen', 'anh_rot']) {
    assert.ok(mitMassen([{ x: 0, z: 0, w: 0, art }])[0].weich, art); assert.ok(wrackWeich(art, true), art + ' platt'); assert.ok(glasBand(art)[0] > 1, art + ' ohne Glas');
  }
  for (const art of ['bus', 'feuerwehr']) assert.ok(!mitMassen([{ x: 0, z: 0, w: 0, art }])[0].weich, art + ' hält auch einen Panzer auf');
});
