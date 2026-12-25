// 25.12. A400M und Landebahn (server/landebahn.mjs, gemeinsam/flugrumpf.mjs): neben Wracks landen, durchstarten, räumen, Panzerabwehrtrupp gegen Feindpanzer, Rumpf als feste Deckung
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { LANDEBAHN, SPUREN, versetzt, flugLage, mass, zeitplan, DURCH, LADERAUM } from '../gemeinsam/transportflug.mjs';
import { rumpfTrifft, rumpfStrahl, RUMPF } from '../gemeinsam/flugrumpf.mjs';
import { FAHRZEUGE, wrackHoehe } from '../gemeinsam/fahrzeuge.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Transportflug } from '../server/transportflug.mjs';
import { BAHN, spur } from '../server/landebahn.mjs';
const { ladeWelt } = await import('../server/welt.mjs');
const welt = ladeWelt(path.join(import.meta.dirname, '..', 'client', 'welt_kertsch')), B = LANDEBAHN.kertsch, M = mass(B), Z = zeitplan(M);

test('Ausweichspuren: die eigentliche Bahn zuerst, dieselbe Bewegung nur verschoben', () => {
  assert.deepEqual(SPUREN[0], [0, 0]); assert.equal(versetzt(B, 0), B); assert.equal(versetzt(B, 3), versetzt(B, 3)); const eben = () => 5;
  for (let n = 1; n < SPUREN.length; n++) { const a = flugLage(Z.entladen, B, eben), b = flugLage(Z.entladen, versetzt(B, n), eben), [q, p] = SPUREN[n]; assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(q, p)) < 1e-6); assert.equal(a.w, b.w); const u = -Math.cos(B.winkel) * (b.x - a.x) - Math.sin(B.winkel) * (b.z - a.z); assert.ok(Math.abs(u - p) < 1e-6, 'p zählt in Landerichtung'); }
});

test('Durchstarten: stetig, nie tiefer als 8 m, steigt weg und verschwindet', () => {
  const eben = () => 5; for (const durch of [2, 12, Z.ausrollen - DURCH.spaetestens]) {
    let alt = flugLage(durch - 0.1, B, eben), tief = Infinity, t = durch, vy = null;
    for (; t < durch + 90; t += 0.1) { const l = flugLage(t, B, eben, M, durch); if (!l) break; const v = (l.y - alt.y) / 0.1; assert.ok(Math.hypot(l.x - alt.x, l.z - alt.z) < M.anflugV * 0.1 + 0.2, 'Sprung'); if (vy !== null) assert.ok(Math.abs(v - vy) < 0.6, 'Knick in der Höhe'); vy = v; tief = Math.min(tief, l.y - 5); alt = l; }
    assert.ok(tief > 8, `tiefster Punkt ${tief.toFixed(1)} m`); assert.ok(alt.y > 150 && t < durch + 60, `zuletzt ${alt.y.toFixed(0)} m hoch`);
  }
});

test('Rumpf der stehenden Maschine: fest, blickdicht und kugelsicher, nur das Heck ist offen, die eigene Fracht fährt durch', () => {
  const F = { x: 100, z: 50, w: 0.7, y: 3, ohne: 4 }, p = (vor, quer, y = 1.5) => ({ x: F.x + Math.sin(F.w) * vor + Math.cos(F.w) * quer, y: F.y + y, z: F.z + Math.cos(F.w) * vor - Math.sin(F.w) * quer });
  const frei = (a, b) => rumpfStrahl(F, a, b) >= 1; assert.ok(rumpfTrifft(F, p(5, 0).x, p(5, 0).z, 0.3)); assert.ok(!rumpfTrifft(F, p(5, 4).x, p(5, 4).z, 0.3)); assert.ok(!rumpfTrifft(F, p(RUMPF.hinten - 1, 0).x, p(RUMPF.hinten - 1, 0).z, 0.3), 'hinter der Rampe frei');
  assert.ok(!frei(p(4, -30), p(4, 30)), 'quer hindurch'); assert.ok(frei(p(-20, -30), p(-20, 30)), 'dahinter vorbei'); assert.ok(!frei(p(40, 0), p(5, 0)), 'von vorn auf die Fracht'); assert.ok(!frei(p(5, 30), p(5, 0)), 'von der Seite auf die Fracht'); assert.ok(frei(p(-50, 0), p(5, 0)), 'von hinten sieht man hinein'); assert.ok(frei(p(5, 0), p(-50, 3)), 'und hinaus');
  assert.ok(frei(p(4, -30, 9), p(4, 30, 9)), 'darüber hinweg'); const oben = rumpfStrahl(F, p(4, -10, 12), p(4, 10, 1)); assert.ok(oben > 0.4 && oben < 0.65, 'von oben auf den Rücken: ' + oben);
  const k = new Kollision([], 1000), g = { terrainAn: () => 3, hoeheAn: () => 3, r: k.r }; k.setzeFlugzeug(F); assert.ok(k.blockiert(p(5, 0).x, p(5, 0).z, 0.3)); assert.ok(!k.blockiert(p(5, 0).x, p(5, 0).z, 0.3, 0, { ohne: 4, fahrzeug: true })); assert.ok(k.blockiert(p(5, 0).x, p(5, 0).z, 0.3, 0, { ohne: 5, fahrzeug: true })); assert.ok(k.autoZwischen(p(4, -30), p(4, 30), g.terrainAn));
  const schuss = () => { const o = p(4, -30), z = p(4, 30), L = Math.hypot(z.x - o.x, z.z - o.z), a = [o.x, o.y, o.z]; return schiesse({ o: a, d: [(z.x - o.x) / L, 0, (z.z - o.z) / L], auge: a, reichweite: 100, kollision: k, gelaende: g }); };
  const s = schuss(); assert.equal(s.art, 'auto'); assert.ok(Math.abs(s.t - (30 - RUMPF.halb)) < 0.05); k.setzeFlugzeug(null); assert.equal(schuss().art, 'nichts'); assert.ok(RUMPF.halb > LADERAUM.halb);
});

test('Sandsackwall, Kisten der Vorposten und Sanitätswagen halten Blick und Kugel auf, darüber hinweg geht es', () => {
  const k = new Kollision([], 1000), g = { terrainAn: () => 0, hoeheAn: () => 0, r: k.r }, wand = [{ x: 0, z: 20, w: Math.PI / 2, l: 6, b: 1.6, h: 1.7 }], a = [0, 1.5, 0], s = d => schiesse({ o: a, d, auge: a, reichweite: 60, kollision: k, gelaende: g });
  for (const setze of ['setzeZusatz', 'setzeVp', 'setzeSan']) {
    assert.equal(s([0, 0, 1]).art, 'nichts'); assert.ok(!k.autoZwischen({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 40 }, g.terrainAn)); k[setze](wand);
    const e = s([0, 0, 1]); assert.equal(e.art, 'auto', setze); assert.ok(Math.abs(e.t - 19.2) < 0.05); assert.ok(k.autoZwischen({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 40 }, g.terrainAn), setze + ' verdeckt'); assert.ok(!k.autoZwischen({ x: 0, y: 3, z: 0 }, { x: 0, y: 3, z: 40 }, g.terrainAn), 'darüber hinweg sieht man'); assert.equal(s([0, 0.05, 0.99875]).art, 'nichts', 'hoher Schuss'); k[setze]([]);
  }
});

// ---------- Bahn in der echten Welt ----------
const boden = (x, z) => welt.gelaende.terrainAn(x, z);
function flug(fz = []) {
  const post = []; welt.kollision.setzeAutos(fz.map(f => ({ x: f.x, z: f.z, w: f.w, art: f.art })), []);
  fz.forEach((f, k) => { const D = FAHRZEUGE[f.art]; Object.assign(f, { k, l: D.l, b: D.b, kl: D.kl ?? D.l, kv: D.kv ?? 0, v: 0, insassen: [], flags: 0 }); if (f.platt) welt.kollision.hind.liste[k].h = wrackHoehe(f.art, k, true); });
  const raum = { einst: { spielart: 'gefecht', level: 'kertsch' }, clients: [], lauf: new Map(), welt, broadcast: (...a) => post.push(a), aufgaben: { runde: 1 }, gegner: null, zombies: { liste: new Map() }, einschlaege: { knall: [], ausloesen(...a) { this.knall.push(a); } },
    fahr: { liste: fz, wrackSchieben(f, x, z, w) { Object.assign(f, { x, z, w }); welt.kollision.hind.versetze(f.k, x, z, w); }, hinstellen(f, x, z, w) { this.wrackSchieben(f, x, z, w); } } };
  return { raum, post, T: new Transportflug(raum, () => 0.99) };
}
const H = flugLage(Z.oeffnen, B, boden), an = (vor, quer) => ({ x: H.x + Math.sin(H.w) * vor + Math.cos(H.w) * quer, z: H.z + Math.cos(H.w) * vor - Math.sin(H.w) * quer }), wrack = (vor, quer, art = 't80') => ({ art, ...an(vor, quer), w: 1, platt: true });

test('Ohne Hindernis landet sie auf der eigentlichen Bahn, ein Wrack im Weg lässt sie daneben landen', () => {
  let { T } = flug(); assert.equal(T.pruefung.waehlen(), 0); let daneben = 0;
  for (const [vor, quer] of [[-60, 0], [0, 0], [-120, 1], [10, 2]]) {
    const w = wrack(vor, quer); ({ T } = flug([w])); assert.deepEqual(T.pruefung.imWeg(B), [w]); const n = T.pruefung.waehlen(); if (n === null) continue; daneben++; assert.ok(n > 0); assert.deepEqual(T.pruefung.imWeg(versetzt(B, n)), []);
    assert.ok(T.starten()); assert.equal(T.versatz, n); const h = T.lage(Z.entladen), [q, p] = SPUREN[n]; assert.ok(Math.abs(Math.hypot(h.x - H.x, h.z - H.z) - Math.hypot(q, p)) < 0.01); assert.equal(T.uhr()[3], n);
  }
  assert.ok(daneben >= 3, `nur ${daneben} von 4`);
  const faehrt = { ...wrack(-60, 0), platt: false }; ({ T } = flug([faehrt])); faehrt.v = 4; assert.equal(T.pruefung.waehlen(), 0, 'fahrende Fahrzeuge zählen nicht');
});

test('Alles versperrt: Pioniere räumen – ungesehen gleich, vor den Augen eines Spielers mit Vorwarnung und Sprengung', () => {
  const reihe = () => Array.from({ length: 16 }, (_, i) => ({ ...wrack(-45, -30 + i * 5), w: H.w }));
  let fz = reihe(), { T, raum } = flug(fz); assert.equal(T.pruefung.waehlen(), null); assert.ok(T.starten()); assert.equal(T.versatz, 0); assert.deepEqual(T.pruefung.imWeg(B), []); assert.equal(raum.einschlaege.knall.length, 0);
  for (const f of fz) assert.ok(!welt.kollision.innen || welt.innen.hausAn(f.x, f.z) < 0);
  fz = reihe(); ({ T, raum } = flug(fz)); raum.lauf.set('a', { ...an(-45, 45), bot: false }); assert.ok(T.starten()); assert.ok(T.pruefung.spreng); assert.ok(T.pruefung.imWeg(B).length > 0); for (let t = 0; t < BAHN.sprengS + 1; t += 0.25) T.schritt(0.25);
  assert.ok(raum.einschlaege.knall.length > 0); assert.deepEqual(T.pruefung.imWeg(B), []); assert.equal(T.f.durch, undefined, 'startet deshalb nicht durch');
});

test('Wrack erst im Anflug: durchstarten, neuer Anflug daneben; höchstens zweimal', () => {
  const w = wrack(-60, 0), { T, post } = flug([w]); const wo = { x: w.x, z: w.z }; Object.assign(w, { x: 1e6, z: 1e6 }); T.fluege = 1; T.erster = false; T.runde = 1; T.warte = 0; assert.ok(T.starten()); for (let t = 0; t < 10; t += 0.25) T.schritt(0.25); assert.equal(T.f.durch ?? null, null);
  Object.assign(w, wo); for (let t = 0; t < 2; t += 0.25) T.schritt(0.25); assert.ok(T.f.durch > 9 && T.f.durch < 12.5); assert.ok(post.some(([a, m]) => a === 'a4' && m[0] === 't' && m[4] === Math.round(T.f.durch * 10)), 'die Bildschirme erfahren es');
  for (let t = 0; t < 120 && T.f?.durch != null; t += 0.25) T.schritt(0.25); assert.equal(T.f, null); assert.equal(T.fluege, 0, 'zählt nicht als Landung'); for (let t = 0; t < BAHN.runde + 2; t += 0.25) T.schritt(0.25);
  assert.ok(T.f && T.versatz > 0, 'kommt wieder, daneben'); for (let t = T.f.t; t < Z.entladen + 1; t += 0.25) T.schritt(0.25); assert.equal(T.f.durch ?? null, null); assert.ok(welt.kollision.flug, 'steht, Rumpf ist fest'); for (let t = T.f.t; t < Z.wenden + 1; t += 0.25) T.schritt(0.25); assert.equal(welt.kollision.flug, null, 'rollt wieder');
});

test('Feindpanzer am Halteplatz: sie wartet, Trupp Luchs greift an, danach landet sie', () => {
  const pz = { ...wrack(-60, 25), platt: false }, { T, raum } = flug([pz]), trupps = [], soldaten = [], drohnen = [];
  raum.gegner = { front: { x: 0, z: 0, d: 0 }, trupps, spieler: () => new Map(), soldaten: () => soldaten, trupp(sp, n, a, h, l, seite, ort, waffen) { const t = { seite }; trupps.push(t); for (const w of waffen) soldaten.push({ trupp: t, waffe: w }); assert.equal(seite, 'bw'); assert.ok(Math.hypot(ort.x - pz.x, ort.z - pz.z) >= BAHN.ab[0] - 1); return n; } };
  raum.vorposten = { hx2: { feindFz: f => f.art === 't80' && !f.platt && f.x < 1e5, unterwegs: () => 0, start: (vp, f) => drohnen.push(f) } }; T.erster = false; T.runde = 1; T.fluege = 0; T.warte = 1;
  for (let t = 0; t < 40; t += 0.25) T.schritt(0.25); assert.equal(T.f, null, 'landet nicht'); assert.equal(trupps.length, 2); assert.ok(trupps.every(t => t.jagt && Math.hypot(t.punkt.x - pz.x, t.punkt.z - pz.z) < 0.1)); assert.equal(soldaten.filter(z => z.waffe === 'pzabw').length, 4); assert.equal(drohnen.length, 0);
  for (let t = 0; t < BAHN.drohneAb; t += 0.25) T.schritt(0.25); assert.ok(drohnen.length >= 1, 'danach auch Drohnen'); assert.equal(T.rufen(), 'wartet'); pz.platt = true; for (let t = 0; t < 2; t += 0.25) T.schritt(0.25); assert.ok(T.f, 'Bahn frei, sie kommt'); assert.ok(trupps.every(t => !t.jagt && !t.punkt));
  pz.platt = false; for (let t = 0; t < 2; t += 0.25) T.schritt(0.25); assert.ok(T.f.durch != null, 'ein neuer Panzer im Anflug: durchstarten');
});
