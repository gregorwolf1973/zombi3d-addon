// 16.12. Autos mit Türen und Kofferraum zum Öffnen, 30 % mehr Autos, Kofferräume am richtigen Auto
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ladeWelt } from '../server/welt.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { mitMassen, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { ZUSATZAUTOS, TUEREN, kofferraeumeZuordnen } from '../gemeinsam/zusatzautos.mjs';
import { TuerSchwung } from '../client/autotueren.mjs';
import { BehaelterSystem } from '../server/behaelter.mjs';
import { WELT_ORDNER } from './hilfe.mjs';
const roh = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'behaelter.json'), 'utf8')), welt = ladeWelt(WELT_ORDNER), n = welt.autos.length - ZUSATZAUTOS.length;

test('rund 30 % mehr Autos, ganz hinten angehängt', () => {
  const q = ZUSATZAUTOS.length / roh.autos.length; assert.ok(q > 0.28 && q < 0.32, String(q));
  // 18.12. (gemeinsam/autozaun.mjs): Autos mit einer Ecke im Gartenzaun rücken höchstens 1,9 m weg – nur wenige, alle anderen stehen genau an ihrem Platz
  let gerueckt = 0; ZUSATZAUTOS.forEach((a, i) => { const w = welt.autos[n + i], d = Math.hypot(w.x - a[0], w.z - a[1]); if (d > 1e-9) gerueckt++; assert.ok(d < 1.9, `Auto ${n + i} um ${d} m verschoben`); assert.equal(w.art, a[3]); });
  assert.ok(gerueckt < ZUSATZAUTOS.length * 0.05, 'verschoben: ' + gerueckt);
  assert.ok(ZUSATZAUTOS.filter(a => a[3] === 'stufenheck').length > 120); assert.ok(ZUSATZAUTOS.some(a => a[4])); assert.ok(ZUSATZAUTOS.every(a => !a[4] || a[3] === 'stufenheck'));
  assert.equal(FAHRKLASSE.rostlaube, undefined);
});
test('kein zusätzliches Auto steht in Haus, Baum, Zaun oder anderem Auto', () => {
  const k = welt.kollision, alt = k.hind, l = mitMassen(welt.autos), nur = new Hindernisse(l.slice(0, n)); k.hind = null;
  try { for (const a of l.slice(n)) { const ux = Math.sin(a.w), uz = Math.cos(a.w); for (let u = -a.l / 2; u <= a.l / 2 + 1e-6; u += a.l / 8) for (let q = -a.b / 2; q <= a.b / 2 + 1e-6; q += a.b / 4) { const x = a.x + ux * u + uz * q, z = a.z + uz * u - ux * q; assert.ok(!k.blockiert(x, z, 0.05), `fest bei ${a.x}, ${a.z}`); assert.ok(!nur.trifft(x, z, 0.1), `Auto bei ${a.x}, ${a.z}`); } } } finally { k.hind = alt; }
});
test('jeder Kofferraum gehört genau einem Auto und liegt dort', () => {
  const b = welt.behaelter.filter(b => b.art === 'auto'), ids = new Set(b.map(b => b.id)); assert.equal(ids.size, b.length); assert.equal(b.length, roh.behaelter.filter(b => b.art === 'auto').length + ZUSATZAUTOS.length);
  for (const e of b) { const a = welt.autos[Number(e.id.slice(1))]; assert.ok(Math.hypot(a.x - e.x, a.z - e.z) < 0.01, e.id); }
  const [c] = kofferraeumeZuordnen([{ id: 'a7', art: 'auto', x: 5, z: 5, b: 0 }], [[90, 90], [5, 5.1]], [{ x: 90, z: 90, art: 'golf' }, { x: 8, z: 9, w: 1, art: 'opel' }]); assert.deepEqual(c, { id: 'a1', art: 'auto', x: 8, z: 9, b: 1 });
});
test('das Fahrnetz der KI verliert keine Kante', () => {
  const kanten = w => fahrNetz(w).knoten.reduce((s, k) => s + k.nach.size, 0), mit = kanten(welt), alt = welt.autos, k = welt.kollision;
  welt.autos = alt.slice(0, n); k.setzeAutos(welt.autos); const ohne = kanten(welt); welt.autos = alt; k.setzeAutos(alt); const jetzt = kanten(welt); assert.equal(jetzt, ohne); assert.ok(mit > 0);
});
test('Modell: alle Türknoten da, wenige Dreiecke', () => {
  const glb = d => { const s = fs.readFileSync(path.join(WELT_ORDNER, '../modelle/fahrzeuge/', d + '.glb')); return JSON.parse(s.subarray(20, 20 + s.readUInt32LE(12))); }, dreiecke = j => j.meshes.reduce((s, m) => s + m.primitives.reduce((t, p) => t + j.accessors[p.indices].count / 3, 0), 0);
  const j = glb('stufenheck'); for (const t of TUEREN) assert.equal(j.nodes.find(k => k.name === t)?.extras.auf.length, 2, t);
  assert.ok(dreiecke(j) < 14000); assert.ok(dreiecke(glb('stufenheck_lod')) < 4000); assert.ok(dreiecke(glb('rostlaube')) < 5000); assert.ok(j.nodes.filter(k => /^rad_/.test(k.name)).length === 4);
});
test('Schwung: auf, offen, zu; Grundstellung bleibt', () => {
  const knoten = TUEREN.map((name, i) => ({ name, userData: { auf: [i === 4 ? 'x' : 'y', i === 4 ? 1.1 : -1] }, rotation: { x: 0, y: 0 } })), modell = { traverse: f => knoten.forEach(f) }, s = new TuerSchwung(modell, 1); let zu = 0;
  assert.equal(knoten[0].rotation.y, -1); s.auf(16, 1, 0); for (let t = 0; t < 0.9; t += 0.1) assert.equal(s.schritt(0.1, t, () => zu++), 1); assert.ok(Math.abs(knoten[4].rotation.x - 1.1) < 1e-9);
  for (let t = 1; t < 2; t += 0.1) s.schritt(0.1, t, () => zu++); assert.ok(Math.abs(knoten[4].rotation.x) < 1e-9); assert.equal(zu, 1); assert.equal(knoten[0].rotation.y, -1); assert.equal(s.schritt(0.1, 3), 0);
});
test('Durchsuchen meldet den Kofferraum an alle', () => {
  const raus = []; BehaelterSystem.prototype.deckel.call({ raum: { broadcast: (n, m) => raus.push([n, m]) } }, { id: 'a12', art: 'auto' }, 3); BehaelterSystem.prototype.deckel.call({ raum: { broadcast: () => assert.fail() } }, { id: 'k1', art: 'kiste' }, 3);
  assert.deepEqual(raus, [['at', [12, 16, 3000]]]);
});
