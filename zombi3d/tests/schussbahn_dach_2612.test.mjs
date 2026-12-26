// 26.12. Gregor: „Schütze auf einem eingestürzten Dach?“ und „BW-Soldaten feuern auf ein Wrack, weil dahinter ein Lkw steht“ – Panzerschützen prüfen die Flugbahn, laufen zu einer freien Stelle
// oder lassen vom Ziel ab (server/gegner_ki.mjs panzerJagd, server/kriegswaffen.mjs frei); auf Häusern mit eingestürztem Teil stehen keine Schützen mehr (server/hochdach.mjs, server/einsturz.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { soldatDenken, neuerSoldatZustand, JAGD_FREI } from '../server/gegner_ki.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { KriegsWaffen } from '../server/kriegswaffen.mjs';
import { HochdachSystem } from '../server/hochdach.mjs';
import { EinsturzSystem } from '../server/einsturz.mjs';

const SCHUETZE = Object.keys(GEGNER).find(a => a.startsWith('b_') && GEGNER_WAFFEN[GEGNER[a].waffe]?.rakete) ?? Object.keys(GEGNER).find(a => GEGNER_WAFFEN[GEGNER[a].waffe]?.rakete);
const quer = (a, b, w) => { const n = 60; for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (Math.abs(x - w.x) < w.b && Math.abs(z - w.z) < 1.2) return true; } return false; };
function lage({ wrackBreit = null, zwei = false } = {}) {
  const lkw = { x: 0, z: 70, v: 0, seite: 'n' }, frei = { x: 60, z: 60, v: 0, seite: 'n' }, wrack = wrackBreit ? { x: 0, z: 40, b: wrackBreit } : null;
  const z = { id: 7, typ: 0, x: 0, z: 0, ebene: 0, blick: 0, soldat: SCHUETZE, seite: 'bw', lp: 100, s: neuerSoldatZustand(() => 0.5) }, raketen = [];
  const ctx = { zeit: 0, dt: 0.05, rnd: () => 0.5, einst: { spielart: 'gefecht', truppen: {} }, spieler: new Map(), panzer: zwei ? [lkw, frei] : [lkw], kollision: new Kollision([], 400, []), tageszeit: { dunkel: () => 0 }, alle: () => [z], deckung: { rest: 4 },
    rakete: (q, ziel) => raketen.push({ von: { x: q.x, z: q.z }, ziel }), raketeFrei: (o, p) => !wrack || !quer(o, p, wrack) };
  return { z, ctx, raketen, wrack, lauf(s) { for (let t = 0; t < s; t += 0.05) { ctx.zeit += 0.05; ctx.deckung.rest = 4; soldatDenken(z, ctx, 0.05); } } };
}
test('freie Bahn: er schießt wie bisher', () => { const L = lage(); L.lauf(8); assert.ok(L.raketen.length >= 1); });
test('Wrack im Weg: kein Schuss darauf, er läuft zu einer freien Stelle und schießt von dort', () => {
  const L = lage({ wrackBreit: 2.5 }); L.lauf(20); assert.ok(L.raketen.length >= 1, 'kein Schuss'); for (const r of L.raketen) assert.ok(!quer(r.von, r.ziel, L.wrack), `durchs Wrack von ${r.von.x.toFixed(1)}, ${r.von.z.toFixed(1)}`);
});
test('keine freie Stelle: kein Schuss, das Ziel ist eine Weile gesperrt; ein anderes Fahrzeug wird bekämpft', () => {
  const L = lage({ wrackBreit: 80 }); L.lauf(20); assert.equal(L.raketen.length, 0); assert.ok(L.z.s.pzSperre, 'gesperrt');
  const M = lage({ wrackBreit: 26, zwei: true }); M.lauf(JAGD_FREI.sperre); assert.ok(M.raketen.some(r => r.ziel.x === 60), 'zweites Fahrzeug nicht beschossen'); assert.ok(M.raketen.every(r => !quer(r.von, r.ziel, M.wrack)));
});
test('Flugbahn: Wrack davor sperrt, das Ziel selbst und ein Wrack daneben nicht; ein flaches Hindernis lässt sie durch', () => {
  const kasten = (k, x, z, h) => ({ k, x, z, h }), bauen = liste => { const kol = new Kollision([], 400, []); kol.hind = { liste, strahl: (x0, z0, x1, z1, gilt) => { let best = 1; for (const a of liste) { const t = (a.z - 1.5 - z0) / (z1 - z0), x = x0 + (x1 - x0) * t; if (t > 0 && t < best && Math.abs(x - a.x) < 2 && gilt(t, a)) best = t; } return best; } };
    const f = liste.map(a => ({ k: a.k, x: a.x, z: a.z, w: 0, l: 6, b: 2.5, h: a.h, art: 'kamaz' })); return new KriegsWaffen({ welt: { kollision: kol, gelaende: { hoeheAn: () => 0, terrainAn: () => 0 } }, fahr: { liste: f }, einst: {} }); };
  const z = { x: 0, z: 0, ebene: 0 }, ziel = { x: 0, z: 70 };
  assert.equal(bauen([kasten(0, 0, 70, 3)]).frei(z, ziel), true, 'nur das Ziel'); assert.equal(bauen([kasten(0, 0, 70, 3), kasten(1, 0, 40, 2)]).frei(z, ziel), false, 'Wrack davor');
  assert.equal(bauen([kasten(0, 0, 70, 3), kasten(1, 8, 40, 2)]).frei(z, ziel), true, 'Wrack daneben'); assert.equal(bauen([kasten(0, 0, 70, 3), kasten(1, 0, 40, 0.5)]).frei(z, ziel), true, 'plattgewalzt');
});
test('Dach: Haus mit eingestürztem Teil wird nicht besetzt, der Einsturz räumt das ganze Dach', () => {
  const X = new HochdachSystem({ welt: { gelaende: { einsturz: { haeuser: new Map([[5, {}]]) } } } }); assert.equal(X.heil({ nr: 5 }), false); assert.equal(X.heil({ nr: 6 }), true);
  const tot = [], zs = [{ id: 1, x: 20, z: 5, ebene: 9, lp: 100, dachP: { D: { nr: 0 } } }, { id: 2, x: 20, z: 5, ebene: 9, lp: 100, dachP: { D: { nr: 1 } } }, { id: 3, x: 3, z: 5, ebene: 0, lp: 100 }, { id: 4, x: 20, z: 5, ebene: 1, lp: 100 }];
  const ring = [[0, 0], [26, 0], [26, 10], [0, 10]], T = { n: 2, bei: x => (x < 13 ? 0 : 1) }, raum = { welt: { gelaende: { einsturz: { ringe: [ring], T: () => T } } }, lauf: new Map(), zombies: { liste: new Map(zs.map(z => [z.id, z])), treffer: z => tot.push(z.id) } };
  new EinsturzSystem({ raum, einst: {} }).verschuetten(0, 0); assert.deepEqual(tot, [1, 3]); assert.equal(zs[0].ebene, 9, 'liegt auf dem Dach');
});
