// LVL4 Wetrowsk: Endkampf an der Raketenstellung (server/raketenstellung.mjs, gemeinsam/raketenstellung.mjs) in der echten Welt – Stellung zugänglich, Ladungen, Beschuss, Raketenstart
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { stellungPlan, stellungKaesten, stellungMauern } from '../gemeinsam/raketenstellung.mjs';
import { RaketenStellung, RAKETEN } from '../server/raketenstellung.mjs';
import { SchiffSystem } from '../server/schiff.mjs';
import { EinsatzSystem } from '../server/einsatz.mjs';
import { feldzugText } from '../gemeinsam/feldzug.mjs';

const lade = n => ladeWelt(fileURLToPath(new URL('../client/welt_' + n, import.meta.url)));
const welt = lade('wetrowsk'), k = welt.kollision, g = welt.gelaende, P = stellungPlan(g.terrasse);
function raumBauen(w = welt, level = 'wetrowsk') {
  const log = [], r = { welt: w, einst: { spielart: 'gefecht', level, truppen: { siegRunden: 3, auftraege: true, schiffMin: 10 } }, lauf: new Map(), clients: [], log,
    zombies: { liste: new Map(), treffer: (z, s) => { z.lp -= s; z.tot = z.lp <= 0; } }, gegner: { soldaten: () => [], trupps: [], spieler: () => new Map(), trupp: () => 0 }, broadcast: (a, d) => log.push([a, d]), clientSenden: (id, a, d) => log.push([a, d, id]),
    einschlaege: { ausloesen: (...a) => log.push(['knall', a]), sprengen: (x, z) => log.push(['sprengen', [x, z]]) }, aufgaben: { rnd: () => 0.5, proRunde: 5, runde: 3, erfuellt: 15, geaendert: false }, punkte: null, neuesSpiel: () => log.push(['neu']) };
  r.aufgaben.raum = r; r.schiff = new SchiffSystem(r); r.stellung = new RaketenStellung(r); r.stellung.verstaerkung = () => log.push(['welle']); r.einsatz = new EinsatzSystem(r); return r;
}
const spieler = (r, id, p) => { const l = { x: p.x, z: p.z, ebene: 0, seite: 'bw', lp: 100, queue: [] }; r.lauf.set(id, l); return l; };

test('Nur eines von beiden: in Wetrowsk die Raketenstellung (der Frachter ist Kulisse), in Kertsch das Schiff', () => {
  const w = raumBauen(), o = raumBauen(lade('kertsch'), 'kertsch');
  assert.equal(w.stellung.da, true); assert.equal(w.schiff.da, false); assert.equal(o.schiff.da, true); assert.equal(o.stellung.da, false);
  assert.equal(w.einsatz.text.zeile, feldzugText('wetrowsk').zeile);
});

test('Ladungsstellen frei und von beiden Zufahrten zu Fuß erreichbar', () => {
  const S = 0.5, gesehen = new Set(), schl = (x, z) => Math.round(x / S) + ',' + Math.round(z / S), frei = (x, z) => !k.blockiert(x, z, 0.35);
  for (const start of [[384, -646], [456, -646]]) {
    gesehen.clear(); const offen = [start]; gesehen.add(schl(...start)); assert.ok(frei(...start), 'Zufahrt frei');
    while (offen.length) { const [x, z] = offen.pop(); for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S]]) { const a = x + dx, b = z + dz, q = schl(a, b); if (gesehen.has(q) || a < 370 || a > 485 || b < -712 || b > -620 || !frei(a, b)) continue; gesehen.add(q); offen.push([a, b]); } }
    for (const p of P.stellen) { assert.ok(frei(p.x, p.z), 'Stelle frei: ' + p.name); assert.ok([0, S, -S].some(d => gesehen.has(schl(p.x + d, p.z))), `${p.name} von ${start} erreichbar`); }
  }
});

test('Hindernisse stehen auf dem Boden der Terrasse, dazwischen Gassen von mindestens 2,5 m, der Bunkerrücken steckt im Hang', () => {
  const y0 = g.terrainAn(P.cx, P.zf + 8), K = stellungKaesten(P);
  for (const q of K) { for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const u = a * q.l / 2, v = b * q.b / 2, x = q.x + u * Math.sin(q.w) + v * Math.cos(q.w), z = q.z + u * Math.cos(q.w) - v * Math.sin(q.w); assert.ok(Math.abs(g.terrainAn(x, z) - y0) < 0.25, `steht eben: ${x.toFixed(1)}, ${z.toFixed(1)}`); } assert.ok(k.blockiert(q.x, q.z, 0.2)); }
  const R = [...K.map(q => { const quer = Math.abs(Math.sin(q.w)) > 0.5, dx = (quer ? q.l : q.b) / 2, dz = (quer ? q.b : q.l) / 2; return [q.x - dx, q.x + dx, q.z - dz, q.z + dz]; }), ...stellungMauern(P).map(m => [Math.min(...m.ring.map(p => p[0])), Math.max(...m.ring.map(p => p[0])), Math.min(...m.ring.map(p => p[1])), Math.max(...m.ring.map(p => p[1]))])];
  R.forEach((a, i) => R.slice(i + 1).forEach(b => { const d = Math.hypot(Math.max(0, a[0] - b[1], b[0] - a[1]), Math.max(0, a[2] - b[3], b[2] - a[3])); assert.ok(d === 0 || d >= 2.5, `Gasse ${d.toFixed(2)} m zwischen ${a.map(Math.round)} und ${b.map(Math.round)}`); }));
  assert.ok(g.terrainAn(P.cx, P.bunker.z0) > y0 + P.bunker.h, 'hinten höher als das Dach'); assert.equal(k.blockiert(P.cx, P.zf - 3, 0.35), true);
});

test('Drei Sprengladungen, Zünder, Brand: Sieg', () => {
  const r = raumBauen(), V = r.stellung, l = spieler(r, 'a', P.stellen[0]); r.einsatz.phase = 'endkampf';
  assert.equal(V.ladungStart('a', 0), false, 'vor dem Endkampf nicht'); r.einsatz.schritt(0.1); assert.equal(V.phase, 'kampf'); assert.match(r.einsatz.eintrag(r.aufgaben).text, /Zerstört die Raketenstellung.*Start in 10:00 min/);
  assert.equal(V.ladungStart('a', 2), false, 'zu weit weg');
  P.stellen.forEach((p, i) => { l.x = p.x; l.z = p.z; assert.equal(V.ladungStart('a', i), true); assert.equal(l.aktion.dauer, RAKETEN.laden); l.aktion = null; V.ladungFertig('a', i); assert.equal(V.ladungStart('a', i), false, 'nur einmal'); });
  assert.equal(V.phase, 'zuender'); assert.match(r.einsatz.eintrag(r.aufgaben).text, /Weg von der Stellung/);
  for (let t = 0; t < RAKETEN.zuender + 1; t++) r.einsatz.schritt(1); assert.equal(V.phase, 'brennt'); assert.equal(r.log.filter(e => e[0] === 'sprengen').length, 3); assert.deepEqual([l.x, l.z], [P.stellen[2].x, P.stellen[2].z], 'niemand wird versetzt');
  for (let t = 0; t < RAKETEN.brennt + 1; t++) r.einsatz.schritt(1); assert.equal(r.einsatz.phase, 'sieg'); assert.equal(r.einsatz.ergebnis.titel, feldzugText('wetrowsk').sieg.titel);
  V.neuStart(); assert.equal(V.phase, 'liegt'); assert.deepEqual(V.zeile(), [0, 0, [100, 100, 100], 0]);
});

test('Beschuss: nur Treffer von Spielern; alle drei zerschossen → sofort Sprengung; Ladung und Beschuss gemischt → Zünder', () => {
  const r = raumBauen(), V = r.stellung, l = spieler(r, 'a', P.stellen[0]), y = g.terrainAn(P.cx, P.zf + 8) + 1.5; r.einsatz.phase = 'endkampf';
  const F = P.fahrzeuge[0]; assert.equal(V.treffer(F.x, y, F.z, 'kanone', 'a'), false, 'vor dem Endkampf ohne Wirkung'); r.einsatz.schritt(0.1);
  assert.equal(V.treffer(F.x, y, F.z, 'kanone', null), false, 'Treffer der KI zählen nicht'); assert.equal(V.treffer(F.x + 6, y, F.z, 'kanone', 'a'), false, 'daneben');
  V.treffer(F.x, y, F.z, 'mk', 'a'); assert.equal(V.zustand[0], 97);
  for (const f of [P.fahrzeuge[0], P.fahrzeuge[1]]) for (let i = 0; i < 3; i++) V.treffer(f.x, y, f.z + f.l / 2, 'rakete', 'a');
  assert.deepEqual(V.zustand.slice(0, 2), [0, 0]); assert.equal(V.phase, 'kampf'); assert.equal(V.ladungStart('a', 0), false, 'schon zerstört');
  const q = P.fahrzeuge[2]; for (let i = 0; i < 3; i++) V.treffer(q.x, y, q.z, 'kanone', 'a'); assert.equal(V.phase, 'brennt', 'sofort');
  V.neuStart(); V.starten(); for (let i = 0; i < 3; i++) V.treffer(q.x, y, q.z, 'kanone', 'a'); for (const i of [0, 1]) { l.x = P.stellen[i].x; l.z = P.stellen[i].z; V.ladungFertig('a', i); } assert.equal(V.phase, 'zuender');
});

test('Zeit abgelaufen: Die Raketen starten, Niederlage', () => {
  const r = raumBauen(); spieler(r, 'a', P.stellen[0]); r.einsatz.phase = 'endkampf'; for (let t = 0; t < 601 && r.stellung.phase !== 'gestartet'; t++) r.einsatz.schritt(1);
  assert.equal(r.stellung.phase, 'gestartet'); for (let t = 0; t < RAKETEN.start + 1; t++) r.einsatz.schritt(1);
  assert.equal(r.einsatz.phase, 'niederlage'); assert.equal(r.einsatz.ergebnis.grund, 'Die Raketen sind gestartet. Wir kamen zu spät.'); assert.ok(r.log.filter(e => e[0] === 'welle').length >= 6, 'Verstärkung kommt laufend');
});
