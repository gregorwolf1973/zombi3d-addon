// Fahren (0.16.0): Fahrschritt (Tempo, Stufen, Lenkung, Kette), Kollision (Haus, Baum, Fahrzeug), Gelände, Ein-/Aussteigen, Schlüssel, Walzen, Kanone mit Lärm,
// zwei Spieler im Leopard, Abgleich Server ↔ Vorhersage (client/fahrnetz.mjs gegen den echten Server).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt, fahrzeugFrei, lageAufGelaende, tempoNaechste, tempoDeckel, tempoStufenKmh, tempoText, VMAX_VORGABE, winkelDiff, FAHRWERK, UEBER_AUTO , tempoStufeFuer, tempoWunschLesen } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, TURM, wrackHoehe, WRACK_HOEHE, BRAND_RAUCH } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_PLATT, FZ_BRAND, FZ_RUSS } from '../server/fahrschema.mjs';
import { muendung, zielWinkel, schussBahn, flaechenSchaden } from '../gemeinsam/kanone.mjs';
import { fuellen, mulberry32 } from '../server/fundtabellen.mjs';
import { ausOptionen, grundwerte, laufzeit, GRUPPEN, LEVEL_FELDER } from '../server/einstellungen.mjs';
import { FahrNetz } from '../client/fahrnetz.mjs';
import { register } from 'node:module';
import { freierPort, bis, warte, offenerPlatz, WELT_ORDNER } from './hilfe.mjs';

const WERTE = ausOptionen({}).fahr, V60 = 60 / 3.6;
const flach = (autos = [], ringe = [], baeume = []) => { const k = new Kollision(ringe, 250, baeume); k.setzeAutos(autos); return k; };
const neu = (art, k = 0, x = 0, z = 0, w = 0) => ({ art, k, x, z, w, v: 0, lenk: 0 });
const fahre = (f, kol, e, sek, gel = null) => { let anstoss = 0; for (let t = 0; t < sek - 1e-9; t += 0.05) { fahrSchritt(f, { st: 7, la: 0, b: 0, g: 0, l: 0, ...e, d: 0.05 }, kol, WERTE, gel); anstoss = Math.max(anstoss, f.anstoss); } return anstoss; };

test('Fahrschritt: Gas, Tempostufen, Rückwärts, Bremse', () => {
  const kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }]), f = neu('leopard');
  fahre(f, kol, { g: 1 }, 6);
  assert.ok(Math.abs(f.v - V60) < 0.01, 'Höchsttempo 60 km/h: ' + f.v * 3.6); assert.ok(f.z > 60 && Math.abs(f.x) < 0.01, 'geradeaus nach +z');
  fahre(f, kol, { g: 1, st: 0 }, 3); assert.ok(Math.abs(f.v - 30 / 3.6) < 0.01, 'Stufe 0 = 30 km/h');
  fahre(f, kol, { g: 1, st: 1 }, 3); assert.ok(Math.abs(f.v - 50 / 3.6) < 0.01, 'Stufe 1 = 50 km/h');
  fahre(f, kol, { g: 1, st: 2, la: 1 }, 3); assert.ok(Math.abs(f.v - 30 / 3.6) < 0.01, 'Umschalt = langsam');
  assert.deepEqual([tempoNaechste(0, V60), tempoNaechste(1, V60), tempoNaechste(2, V60)], [1, 2, 0]); assert.equal(tempoDeckel(2, 0, V60), Infinity);
  fahre(f, kol, { g: 1 }, 3); const z0 = f.z; fahre(f, kol, { b: 1 }, 1.5); assert.equal(f.v, 0, 'Bremse hält an'); assert.ok(f.z - z0 < 12, 'Bremsweg ' + (f.z - z0));
  const z1 = f.z; fahre(f, kol, { g: -1 }, 3); assert.ok(Math.abs(f.v + V60 / 3) < 0.01 && f.z < z1, 'rückwärts ein Drittel');
  fahre(f, kol, {}, 2); assert.equal(f.v, 0, 'ohne Gas rollt es aus');
});

test('Tempostufen je Fahrzeug (0.40.0): 30/50/70/100 unter dem Höchsttempo, zuletzt das Höchsttempo, dann wieder die erste', () => {
  const kmh = kl => tempoStufenKmh(VMAX_VORGABE[kl]);
  assert.deepEqual(kmh('pkw'), [30, 50, 70, 90]); assert.deepEqual(kmh('panzer'), [30, 50, 60]);
  assert.deepEqual(kmh('rtw'), [30, 50, 70, 100, 110]); assert.deepEqual(kmh('polizei'), [30, 50, 70, 100]);
  const v = VMAX_VORGABE.rtw; let st = 0; const folge = [];
  for (let i = 0; i < 6; i++) { folge.push(tempoText(st, v)); st = tempoNaechste(st, v); }
  assert.deepEqual(folge, ['30', '50', '70', '100', 'max', '30'], 'Umlauf RTW');
  assert.equal(tempoNaechste(7, VMAX_VORGABE.panzer), 0, 'Vorgabewert „max“ (7) → nächste ist die erste Stufe');
  assert.ok(Math.abs(tempoDeckel(2, 0, VMAX_VORGABE.pkw) * 3.6 - 70) < 1e-9); assert.equal(tempoDeckel(3, 0, VMAX_VORGABE.pkw), Infinity); assert.ok(Math.abs(tempoDeckel(7, 1, VMAX_VORGABE.pkw) * 3.6 - 30) < 1e-9);
  // Fahrt: Pkw Stufe 70 fährt 70 km/h
  const kol = flach([{ x: 0, z: 0, w: 0, art: 'opel' }]), p = neu('opel'); fahre(p, kol, { g: 1, st: 2 }, 8); assert.ok(Math.abs(p.v * 3.6 - 70) < 0.1, 'Pkw Stufe 2: ' + p.v * 3.6);
});

test('Tempowunsch (0.47.1): Vorgabe 50, gemerkt, passt sich dem Fahrzeug an', () => {
  const k = (w, art) => tempoStufenKmh(VMAX_VORGABE[art])[tempoStufeFuer(w, VMAX_VORGABE[art])];
  assert.equal(tempoWunschLesen(null), 50); assert.equal(tempoWunschLesen('70'), 70); assert.equal(tempoWunschLesen('max'), 'max'); assert.equal(tempoWunschLesen('999'), 50);
  assert.equal(k(50, 'pkw'), 50); assert.equal(k('max', 'rtw'), 110); assert.equal(k(100, 'panzer'), 60);
});

test('Lenkung weicher (0.47.0): Aufbau ≈ 1 s, Rücklauf ≈ 0,25 s, kurzes Tippen lenkt nur leicht, deterministisch', () => {
  const a = { art: 'opel', k: 0, x: 0, z: 0, w: 0, v: 10, lenk: 0 }, kol = flach([{ x: 0, z: 0, w: 0, art: 'opel' }]);
  for (let i = 0; i < 4; i++) fahrSchritt(a, { g: 0, l: 1, d: 0.05, st: 7 }, kol, WERTE);   // 0,2 s Tippen
  assert.ok(a.lenk > 0.12 && a.lenk < 0.22, '0,2 s Tippen: ' + a.lenk);
  const spitze = a.lenk; for (let i = 0; i < 5; i++) fahrSchritt(a, { g: 0, l: 0, d: 0.05, st: 7 }, kol, WERTE);   // 0,25 s zurück
  assert.ok(a.lenk < spitze * 0.45, 'Rücklauf: ' + a.lenk);
  const b = { art: 'opel', k: 0, x: 0, z: 0, w: 0, v: 10, lenk: 0 }, c = { ...b };
  for (let i = 0; i < 20; i++) { fahrSchritt(b, { g: 1, l: Math.sin(i), d: 0.05, st: 7 }, kol, WERTE); fahrSchritt(c, { g: 1, l: Math.sin(i), d: 0.05, st: 7 }, kol, WERTE); }
  assert.deepEqual(b, c, 'gleiche Eingabe = gleicher Zustand (Server = Client-Vorhersage)');
});

test('Lenkung: Kette dreht auf der Stelle, Räder nur in Fahrt mit Kurvenradius', () => {
  const kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 60, z: 0, w: 0, art: 'opel' }]);
  const p = neu('leopard'); fahre(p, kol, { l: 1 }, 1);
  assert.ok(Math.hypot(p.x, p.z) < 1e-9 && Math.abs(winkelDiff(0, p.w) + FAHRWERK.panzer.drehStand * (1 - 0.2 * (1 - Math.exp(-5)))) < 0.08, 'Panzer dreht im Stand nach rechts: ' + winkelDiff(0, p.w));
  const a = neu('opel', 1, 60, 0); fahre(a, kol, { l: 1 }, 1); assert.equal(a.w, 0, 'Auto im Stand dreht nicht');
  // langsame Kurve: Radius = Radstand / tan(Einschlag)
  const w3 = { ...WERTE, vmax: { ...WERTE.vmax, pkw: 3 } }; let w0, t = 0;
  for (; t < 3.5; t += 0.05) fahrSchritt(a, { g: 1, l: 1, d: 0.05, st: 2 }, kol, w3);
  w0 = a.w; for (t = 0; t < 1; t += 0.05) fahrSchritt(a, { g: 1, l: 1, d: 0.05, st: 2 }, kol, w3);
  const radius = a.v / Math.abs(winkelDiff(w0, a.w)), soll = FAHRWERK.pkw.radstand / Math.tan(FAHRWERK.pkw.einschlag);
  assert.ok(Math.abs(radius - soll) < 0.15, `Kurvenradius ${radius} statt ${soll}`);
  assert.ok(winkelDiff(w0, a.w) < 0, 'rechts lenken = Richtung nimmt ab (vorwärts (sin w, cos w))');
  // schnell: weiter Bogen (Querbeschleunigung begrenzt)
  const b = neu('opel', 1, 60, 0); fahre(b, kol, { g: 1 }, 6); const wb = b.w; fahre(b, kol, { g: 1, l: -1 }, 1);
  assert.ok(b.v / Math.abs(winkelDiff(wb, b.w)) > 25, 'bei 90 km/h großer Radius');
});

test('Kollision: Haus, Baum und Fahrzeug halten auf, schräg gleitet es, Panzer fährt über weiche Autos (langsamer)', () => {
  const haus = [[-10, 20], [10, 20], [10, 30], [-10, 30]];
  let kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }], [haus]), f = neu('leopard');
  let stoss = fahre(f, kol, { g: 1 }, 5);
  assert.equal(f.v, 0); assert.ok(stoss > 5, 'Aufprall gemeldet'); assert.ok(f.z - 1 + 3.85 <= 20.01 && f.z > 16, 'Wanne steht vor der Hauswand: ' + f.z);
  assert.ok(fahrzeugFrei(kol, 'leopard', 0, f.x, f.z, f.w));
  // schräg auf die Wand: gleitet entlang und kommt seitlich weiter
  kol = flach([{ x: -6, z: 0, w: 0.5, art: 'opel' }], [haus]); f = neu('opel', 0, -6, 0, 0.5); fahre(f, kol, { g: 1 }, 5);
  assert.ok(f.x > 10 && fahrzeugFrei(kol, 'opel', 0, f.x, f.z, f.w), 'an der Wand entlang bis über die Hausecke geglitten: ' + [f.x, f.z]);
  // Baum mittig: stehen
  kol = flach([{ x: 0, z: 0, w: 0, art: 'opel' }], [], [[0, 20, 8]]); f = neu('opel'); fahre(f, kol, { g: 1 }, 4);
  assert.equal(f.v, 0); assert.ok(f.z + 2.2 <= 20 - 0.3 && f.z > 15, 'Auto steht vor dem Baum (Stamm 0,35 m; Prüfkreise lassen höchstens 5 cm Spiel): ' + f.z);
  // Baum am Rand: vorbeigleiten
  kol = flach([{ x: 0.85, z: 0, w: 0, art: 'opel' }], [], [[0, 20, 8]]); f = neu('opel', 0, 0.85, 0); fahre(f, kol, { g: 1 }, 5); assert.ok(f.z > 30, 'am Stamm vorbei: ' + f.z);
  // Bus hält den Panzer auf, ein Opel nicht (wird gewalzt): darüber nur 40 % Tempo
  kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 0, z: 20, w: Math.PI / 2, art: 'bus' }]); f = neu('leopard'); fahre(f, kol, { g: 1 }, 5);
  assert.ok(f.v === 0 && f.z - 1 + 3.85 <= 20 - 2.55 / 2 + 0.01, 'Panzer steht vor dem Bus: ' + f.z);
  kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 0, z: 20, w: Math.PI / 2, art: 'opel' }]); f = neu('leopard'); let ueber = 0;
  for (let t = 0; t < 6; t += 0.05) { fahrSchritt(f, { g: 1, d: 0.05, st: 2 }, kol, WERTE); if (f.ueber) { ueber++; assert.ok(f.v <= V60 * UEBER_AUTO + 1e-6, 'über dem Auto langsam'); } }
  assert.ok(ueber > 5 && f.z > 30, 'Panzer ist über den Opel gefahren');
  kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 0, z: 20, w: Math.PI / 2, art: 'opel' }]);   // ein Auto dagegen prallt am Panzer ab
  const q = neu('opel', 1, 0, 20, Math.PI); fahre(q, kol, { g: 1 }, 4); assert.ok(q.v === 0 && q.z - 2.2 >= 2.85 - 0.01, 'Opel steht vor der Panzerwanne: ' + q.z);
});

test('Gelände: Höhe, Neigung und Schräglage; bergauf langsamer', () => {
  const hang = { terrainAn: (x, z) => 0.1 * z };
  const a = lageAufGelaende(hang, 'leopard', 0, 10, 0);
  assert.ok(Math.abs(a.neigung - Math.atan(0.1)) < 1e-6 && Math.abs(a.schraeg) < 1e-9 && Math.abs(a.y - 0.9) < 1e-6, 'bergauf (Wannenmitte 1 m hinter der Modellmitte): ' + JSON.stringify(a));
  const b = lageAufGelaende(hang, 'opel', 0, 10, Math.PI / 2);
  assert.ok(Math.abs(b.neigung) < 1e-9 && Math.abs(b.schraeg + Math.atan(0.1)) < 1e-6, 'quer zum Hang: rechts (−z) tiefer');
  const kol = flach([{ x: 0, z: 0, w: 0, art: 'opel' }]), f = neu('opel'), g = neu('opel');
  fahre(f, kol, { g: 1 }, 8, hang); fahre(g, kol, { g: 1 }, 8, { terrainAn: () => 0 });
  assert.ok(f.v < g.v * 0.9 && f.v > g.v * 0.5, `bergauf ${f.v} statt ${g.v}`);
});

test('Geparkt am Hang: gleiche Höhe, Neigung und Schräglage wie das fahrende Fahrzeug (kein Sprung beim Losfahren)', async () => {
  // 'three' ist im Browser per importmap gelöst; hier per Loader auf die mitgelieferte Datei abbilden
  const three = new URL('../client/lib/three.module.js', import.meta.url).href;
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
  const THREE = await import(three), { parkLage } = await import('../client/weltobjekte.mjs'), { FahrzeugDarstellung } = await import('../client/fahrzeugdarstellung.mjs');
  // die Trümmer malen beim Anlegen eine Textur: Zeichenfläche ohne Wirkung
  const stumm = new Proxy(function () {}, { get: () => stumm, apply: () => stumm });
  globalThis.document ??= { createElement: () => ({ getContext: () => stumm }), createElementNS: () => stumm };   // three lädt inzwischen auch Bilder (document.createElementNS)
  const hang = { terrainAn: (x, z) => 0.1 * z + 0.05 * x }, a = { art: 'opel', x: 12, z: -7, w: 0.7 };
  const modell = new THREE.Group(); modell.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4.2), new THREE.MeshBasicMaterial()));
  const d = new FahrzeugDarstellung(new THREE.Scene(), { modelle: new Map([['opel', modell]]), instanz: new Map(), wracks: [] }, hang);
  d.aktualisieren(0.016, [{ ...a, k: 0, v: 0, flags: 0, turm: a.w, rohr: 0 }], 0);
  const fahrend = d.objekt(0).g; fahrend.updateMatrix(); const geparkt = parkLage(hang, a);
  geparkt.elements.forEach((v, i) => assert.ok(Math.abs(v - fahrend.matrix.elements[i]) < 1e-9, `Matrix[${i}]: ${v} / ${fahrend.matrix.elements[i]}`));
  assert.ok(Math.abs(new THREE.Vector3(0, 1, 0).transformDirection(geparkt).y - 1) > 0.002, 'steht nicht waagrecht');
});

test('Kanone: Mündung, Zielwinkel, Bahn bis Gelände/Haus/Zombie, Flächenschaden', () => {
  const eben = { terrainAn: () => 0 }, kol = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }], [[[-10, 80], [10, 80], [10, 90], [-10, 90]]]);
  const f = { art: 'leopard', k: 0, x: 0, z: 0, w: 0, turm: 0, rohr: 0 }, mu = muendung(f, 0);
  assert.ok(Math.abs(mu.m[0]) < 1e-9 && Math.abs(mu.m[2] - (TURM.leopard.vor + TURM.leopard.zapfenVor + TURM.leopard.muendung)) < 1e-9 && Math.abs(mu.m[1] - TURM.leopard.zapfenHoch) < 1e-9);
  let b = schussBahn({ m: mu.m, d: mu.d, reichweite: 400, kollision: kol, gelaende: eben, k: 0 });
  assert.equal(b.art, 'haus'); assert.ok(Math.abs(b.punkt[2] - 80) < 0.01, 'waagerecht: trifft das Haus');
  const z = zielWinkel(f, 0, [20, 0, 40]); Object.assign(f, z);
  const m2 = muendung(f, 0); b = schussBahn({ m: m2.m, d: m2.d, reichweite: 400, kollision: kol, gelaende: eben, k: 0 });
  assert.equal(b.art, 'boden'); assert.ok(Math.hypot(b.punkt[0] - 20, b.punkt[2] - 40) < 1.5, 'trifft den Zielpunkt am Boden: ' + b.punkt);
  b = schussBahn({ m: m2.m, d: m2.d, reichweite: 400, kollision: kol, gelaende: eben, k: 0, zombies: [{ id: '7', x: 10, z: 20 + TURM.leopard.vor / 2 }] });
  assert.ok(b.art === 'zombie' && b.id === '7', 'Zombie in der Bahn: ' + b.art);
  assert.equal(flaechenSchaden(400, 5, 0), 400); assert.equal(flaechenSchaden(400, 5, 5), 200); assert.equal(flaechenSchaden(400, 5, 5.1), 0);
  // eigenes Fahrzeug und zu hoch fliegende Granate: Auto in der Bahn zählt nur unter seiner Höhe
  const kol2 = flach([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 0, z: 30, w: Math.PI / 2, art: 'opel' }]); f.turm = 0; f.rohr = 0; const m3 = muendung(f, 0);
  assert.equal(schussBahn({ m: m3.m, d: m3.d, reichweite: 100, kollision: kol2, gelaende: eben, k: 0 }).art, 'luft', 'Rohr 2 m hoch: über den Opel (1,45 m) hinweg');
});

test('Einstellungen und Funde: Fahrzeug-Felder, Autoschlüssel als Zusatzfund', () => {
  const w = grundwerte(), l = laufzeit(w);
  assert.ok(GRUPPEN.some(g => g.id === 'fahrzeuge') && LEVEL_FELDER.some(f => f.k === 'fzPanzer'));
  assert.deepEqual(l.fahr.an, { panzer: true, lkw: true, pkw: true, polizei: true, laster: true, bus: true, feuerwehr: true, rtw: true }); assert.ok(Math.abs(l.fahr.vmax.panzer - V60) < 1e-9 && l.fahr.schluessel === true && l.fahr.kanone.schaden === 500 && l.fahr.kanone.radius === 10);
  assert.equal(ausOptionen({ fahr_panzer: false, fahr_schluessel: false }).fahr.an.panzer, false);
  const r = mulberry32(5); let n = 0; for (let i = 0; i < 4000; i++) if (fuellen('haus', r).some(e => e.id === 'autoschluessel')) n++;
  assert.ok(n > 350 && n < 800, 'Schlüssel in etwa jedem siebten Haus: ' + n);
  const r2 = mulberry32(5); for (let i = 0; i < 500; i++) assert.ok(!fuellen('haus', r2, 1, 0).some(e => e.id === 'autoschluessel'), 'Schlüssel-Funde 0 %: nie');
  assert.ok(FAHRZEUGE.leopard.kl < FAHRZEUGE.leopard.l);
});

// ---------- gegen den echten Server ----------
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 1 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const NACHR = ['meldung', 'kn', 'fzc', 'fzEinst', 'zt', 'marker'];
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.nachr = Object.fromEntries(NACHR.map(k => [k, []]));
  for (const k of NACHR) raum.onMessage(k, m => raum.nachr[k].push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
// Fahrzeug an eine freie Stelle setzen (Server), Spieler daneben
function setze(sr, f, x, z, w = 0) { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; sr.welt.kollision.hind.versetze(f.k, x, z, w); sr.fahr.aktivieren(f); }
function neben(sr, l, f) { const p = sr.fahr.platzNeben(f); l.x = p.x; l.z = p.z; l.schutzT = 99; }
const art = (sr, a, n = 0) => { const alle = sr.fahr.liste.filter(f => f.art === a), innen = alle.filter(f => sr.welt.grenze?.innen(f.x, f.z) ?? true); return (innen.length > n ? innen : alle)[n]; };   // 0.39.0: bevorzugt Fahrzeuge innerhalb der Ränder
async function einsteigen(c, sr, f) { const l = sr.lauf.get(c.sessionId); neben(sr, l, f); c.send('einsteigen', f.k); assert.ok(await bis(() => l.fz === f.k), 'eingestiegen in ' + f.art); return l; }
// n Stücke Fahreingabe in Echtzeit senden
async function fahren(c, n, e, start = 1) { for (let i = 0; i < n; i++) { c.send('f', [start + i, e.g ?? 0, e.l ?? 0, e.b ?? 0, 0.05, e.st ?? 2, 0, ...(e.ziel ?? [])]); await warte(50); } return start + n; }

test('Ein- und Aussteigen: Panzer sofort, Auto nur mit Schlüssel, Level-Schalter, Insassen sind vor Zombies sicher', async () => {
  const a = await eintreten('Fahrer'), sr = serverRaum(a), l = sr.lauf.get(a.sessionId), leo = art(sr, 'leopard'), opel = art(sr, 'opel');
  sr.zombies.nachschubAn = false;
  assert.ok(await bis(() => a.nachr.fzEinst.length), 'Werte beim Beitritt'); assert.equal(a.nachr.fzEinst[0].an.panzer, true); assert.equal(a.state.fahrzeuge.size, 0, 'unbenutzte Fahrzeuge stehen nicht im Zustand');
  l.x = leo.x + 30; l.z = leo.z; a.send('einsteigen', leo.k); await warte(200); assert.equal(l.fz, null, 'zu weit weg');
  await einsteigen(a, sr, leo);
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(leo.k))?.insassen === a.sessionId && a.state.spieler.get(a.sessionId).fz === leo.k + 1), 'Zustand: Insasse und Fahrzeugnummer');
  assert.ok(Math.hypot(l.x - leo.x, l.z - leo.z) < 0.01, 'Spieler sitzt im Fahrzeug');
  const z = sr.zombies.spawn(leo.x + 6, leo.z + 6); z.blick = Math.atan2(-6, -6); await warte(1500);
  assert.equal(z.ziel, null, 'Zombie jagt den Insassen nicht'); assert.equal(l.lp, 100);
  a.send('schuss', [l.x, 1.6, l.z, 0, 0, 1, 0]); a.send('schlag', 0); await warte(150); assert.ok(!(l.schlagT > 0), 'im Fahrzeug kein Schlag');
  sr.zombies.liste.clear();
  a.send('aussteigen'); assert.ok(await bis(() => l.fz === null));
  assert.ok(sr.fahr.abstand(leo, l.x, l.z) > 0.3 && sr.fahr.abstand(leo, l.x, l.z) < 2 && !sr.welt.kollision.blockiert(l.x, l.z), 'steht frei neben der Wanne');
  assert.ok(await bis(() => a.state.spieler.get(a.sessionId).fz === 0 && a.state.fahrzeuge.get(String(leo.k)).insassen === ''));
  // Auto: ohne Schlüssel nicht
  neben(sr, l, opel); a.nachr.meldung.length = 0; a.send('einsteigen', opel.k); assert.ok(await bis(() => a.nachr.meldung.some(m => /Autoschlüssel/.test(m)))); assert.equal(l.fz, null);
  l.inv.hinzu('autoschluessel', 1); a.send('einsteigen', opel.k); assert.ok(await bis(() => l.fz === opel.k), 'mit Schlüssel');
  assert.equal(l.inv.zaehle('autoschluessel'), 1, 'der Schlüssel bleibt im Inventar'); a.send('aussteigen'); await bis(() => l.fz === null);
  // in diesem Level nicht fahrbar
  server.einstellungenAnwenden({ zombies: { level: { [sr.einst.level]: { fzPanzer: false } } } });
  assert.ok(await bis(() => a.nachr.fzEinst.at(-1).an.panzer === false), 'Clients erfahren die Änderung');
  neben(sr, l, leo); a.send('einsteigen', leo.k); await warte(200); assert.equal(l.fz, null, 'Panzer abgeschaltet');
  server.einstellungenAnwenden({ zombies: { level: { [sr.einst.level]: { fzPanzer: true } } } });
  // Verbindung weg: der Platz wird frei
  await einsteigen(a, sr, leo); await a.leave(); assert.ok(await bis(() => leo.insassen.length === 0), 'nach dem Verlassen ist der Sitz frei');
});

test('Fahren über das Netz, Walzen (Zombie, Auto), Mitspieler wird beiseitegeschoben, Fahrlärm lockt', async () => {
  const a = await eintreten('Walze'), b = await eintreten('Fussgaenger', a), sr = serverRaum(a), leo = art(sr, 'leopard'), opel = art(sr, 'opel', 1), o = offenerPlatz(15);
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  setze(sr, leo, o.x, o.z - 10, 0); setze(sr, opel, o.x, o.z + 6, Math.PI / 2);
  await einsteigen(a, sr, leo);
  const lb = sr.lauf.get(b.sessionId); lb.x = o.x + 0.4; lb.z = o.z - 3; lb.schutzT = 99;
  const z1 = sr.zombies.spawn(o.x - 0.8, o.z - 1), hoerer = sr.zombies.spawn(o.x + 25, o.z - 10); z1.reakT = 99; hoerer.blick = Math.PI / 2; hoerer.reakT = 0;
  const z0 = leo.z; await fahren(a, 50, { g: 1 });
  assert.ok(leo.z - z0 > 8, 'Panzer ist gefahren: ' + (leo.z - z0)); assert.ok(leo.seq >= 45, 'Eingaben verarbeitet');
  assert.ok(z1.tot, 'Zombie gewalzt'); assert.ok(a.nachr.zt.some(m => m[5] === Number(z1.id) && m[2] === 1), 'Blut-Ereignis');
  assert.ok(sr.fahr.abstand(leo, lb.x, lb.z) > 0.25 && lb.lp === 100, 'Mitspieler steht neben der Wanne, unverletzt: ' + sr.fahr.abstand(leo, lb.x, lb.z));
  assert.ok(opel.platt && (opel.flags & 1), 'Opel plattgewalzt'); assert.ok(await bis(() => a.nachr.fzc.some(m => m[0] === opel.k && m[1] === 0)));
  assert.ok(await bis(() => (a.state.fahrzeuge.get(String(opel.k))?.flags & 1) === 1), 'Wrack im Zustand'); assert.ok(sr.welt.kollision.hind.liste[opel.k].h < 1, 'Wrack gibt kaum Deckung');
  assert.ok(hoerer.punkt || hoerer.ziel, 'Fahrlärm hat den Zombie in 25 m angelockt');
  const lw = sr.lauf.get(b.sessionId); lw.x = opel.x + 4; lw.z = opel.z; b.nachr.meldung.length = 0; lw.inv.hinzu('autoschluessel', 1); b.send('einsteigen', opel.k); await warte(250); assert.equal(lw.fz, null, 'ins Wrack steigt niemand');
  const hl = sr.welt.kollision.hind.liste[leo.k]; assert.ok(Math.abs(hl.x - leo.x) < 0.01 && Math.abs(hl.z - (leo.z - 1)) < 0.01, 'Hindernis fährt mit (Wannenmitte)');
  await a.leave(); await b.leave();
});

test('Auto überfährt Zombies (Schaden nach Tempo) und prallt gegen einen Bus (Unfall: Insassen verletzt)', async () => {
  const a = await eintreten('Raser'), sr = serverRaum(a), opel = art(sr, 'opel', 2), bus = art(sr, 'bus'), o = offenerPlatz(15);
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear(); server.einstellungenAnwenden({ fahrzeuge: { schluessel: false } });
  setze(sr, opel, o.x, o.z - 13, 0); setze(sr, bus, o.x, o.z + 10, Math.PI / 2); const l = await einsteigen(a, sr, opel);
  const z = sr.zombies.spawn(o.x, o.z - 3); z.reakT = 99; l.lp = 100; l.schutzT = 0;
  await fahren(a, 60, { g: 1 });
  assert.ok(z.tot || z.lp < 100, 'Zombie überfahren: ' + z.lp); assert.ok(a.nachr.zt.some(m => m[5] === Number(z.id)));
  assert.ok(opel.v === 0 && opel.z + 2.2 <= o.z + 10 - 2.55 / 2 + 0.01 && opel.z > o.z, 'steht vor dem Bus: ' + (opel.z - o.z));
  assert.ok(a.nachr.fzc.some(m => m[0] === opel.k && m[1] === 1), 'Unfall gemeldet'); assert.ok(l.lp < 100, 'Insasse verletzt: ' + l.lp);
  a.send('einsteigen', bus.k); await warte(200); assert.equal(l.fz, opel.k, 'der Bus ist nicht fahrbar, man bleibt sitzen');
  server.einstellungenAnwenden({ fahrzeuge: { schluessel: true } }); await a.leave();
});

test('26.12. verlassener Panzer: Turm und Rohr bleiben, wie sie standen (Gregor), erst der nächste Fahrer dreht weiter', async () => {
  const a = await eintreten('Turmtest'), sr = serverRaum(a), leo = art(sr, 'leopard'), o = offenerPlatz(15); sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  setze(sr, leo, o.x, o.z - 11, 0); leo.platt = false; await einsteigen(a, sr, leo); await fahren(a, 40, { ziel: [1.2, 0.1] });
  assert.ok(Math.abs(leo.turm - 1.2) < 0.05 && Math.abs(leo.rohr - 0.1) < 0.02, 'Turm gedreht: ' + [leo.turm, leo.rohr]);
  a.send('aussteigen'); assert.ok(await bis(() => leo.insassen.length === 0)); const t0 = leo.turm, r0 = leo.rohr; await warte(1500);
  assert.ok(Math.abs(winkelDiff(leo.turm, t0)) < 1e-6 && leo.rohr === r0, 'Turm bleibt stehen: ' + [t0, leo.turm]);
  await einsteigen(a, sr, leo); await fahren(a, 40, { ziel: [0, 0] }); assert.ok(Math.abs(leo.turm) < 0.05, 'wieder besetzt: folgt dem Ziel: ' + leo.turm);
  await a.leave();
});

test('Zwei Spieler im Leopard: Fahrer und Schütze; Kanone trifft, macht Lärm, lädt nach; Fahrerwechsel', async () => {
  const a = await eintreten('Fahrer2'), b = await eintreten('Schuetze', a), sr = serverRaum(a), leo = art(sr, 'leopard'), o = offenerPlatz(15);
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  setze(sr, leo, o.x, o.z - 11, 0); leo.platt = false;
  const la = await einsteigen(a, sr, leo);
  // allein: der Fahrer richtet den Turm
  await fahren(a, 12, { ziel: [0.5, 0.1] }); assert.ok(Math.abs(leo.turm - 0.5) < 0.12 && leo.rohr > 0.05, 'Fahrer dreht den Turm: ' + leo.turm);
  const lb = await einsteigen(b, sr, leo);
  assert.deepEqual(leo.insassen, [a.sessionId, b.sessionId]); assert.ok(b.nachr.meldung.some(m => /Turm/.test(m)) && a.nachr.meldung.some(m => /Schütze/.test(m)));
  // jetzt zählt nur noch das Ziel des Schützen
  const haufen = [[0, 0], [0.8, 0.5], [-0.7, 0.4], [0.3, -0.9], [-0.4, -0.6]].map(([dx, dz]) => { const z = sr.zombies.spawn(o.x + dx, o.z + 10 + dz); z.reakT = 99; return z; });
  const fern = sr.zombies.spawn(o.x - 60, o.z + 60), abseits = sr.zombies.spawn(o.x + 9, o.z - 2); fern.reakT = 99; abseits.reakT = 99;
  const ziel = zielWinkel(leo, sr.welt.gelaende.terrainAn(leo.x, leo.z), [o.x, sr.welt.gelaende.terrainAn(o.x, o.z + 10), o.z + 10]);
  for (let i = 0; i < 20; i++) { b.send('ft', [ziel.turm, ziel.rohr]); a.send('f', [100 + i, 0, 0, 0, 0.05, 2, 0, 2.5, 0.3]); await warte(50); }
  assert.ok(Math.abs(winkelDiff(leo.turm, ziel.turm)) < 0.02 && Math.abs(leo.rohr - ziel.rohr) < 0.02, 'Turm folgt dem Schützen, nicht dem Fahrer: ' + [leo.turm, ziel.turm]);
  a.send('kanone'); await warte(200); assert.equal(b.nachr.kn.length, 0, 'der Fahrer feuert nicht, wenn ein Schütze da ist');
  b.send('kanone'); assert.ok(await bis(() => b.nachr.kn.length === 1), 'Schuss gemeldet');
  const kn = b.nachr.kn[0]; assert.equal(kn[0], leo.k); assert.ok(Math.hypot(kn[5] / 100 - o.x, kn[7] / 100 - (o.z + 10)) < 2.5, 'Einschlag im Haufen: ' + kn);
  assert.ok(haufen.every(z => z.tot), 'alle fünf im Radius tot (400 Schaden, 5 m)'); assert.ok(!abseits.tot && abseits.lp === 100, '11 m daneben: unverletzt');
  assert.ok(fern.punkt, 'Kanonendonner lockt den Zombie in 85 m'); assert.ok(b.nachr.marker.length === 1 && b.nachr.marker[0][1] === 1, 'Treffermarker für den Schützen');
  assert.ok(la.lp === 100 && lb.lp === 100);
  b.send('kanone'); await warte(300); assert.equal(b.nachr.kn.length, 1, 'lädt nach (1 s)'); await warte(800); b.send('kanone'); assert.ok(await bis(() => b.nachr.kn.length === 2), 'nach dem Nachladen wieder');
  // Fahrer steigt aus: der Schütze fährt
  a.send('aussteigen'); assert.ok(await bis(() => leo.insassen.length === 1 && leo.insassen[0] === b.sessionId)); assert.ok(b.nachr.meldung.some(m => /Du fährst jetzt/.test(m)));
  const z0 = leo.z; await fahren(b, 20, { g: 1 }, 1); assert.ok(leo.z > z0 + 1, 'der frühere Schütze fährt');
  // Marder: Bordkanone mit kurzer Pause
  const marder = art(sr, 'marder'); setze(sr, marder, o.x + 8, o.z - 11, 0); b.send('aussteigen'); await bis(() => lb.fz === null); await einsteigen(a, sr, marder);
  a.nachr.kn.length = 0; for (let i = 0; i < 12; i++) { a.send('kanone'); await warte(100); }
  assert.ok(a.nachr.kn.length >= 3 && a.nachr.kn.length <= 5 && a.nachr.kn[0][1] === 1, 'Bordkanone: Dauerfeuer mit 0,3 s Pause: ' + a.nachr.kn.length);
  await a.leave(); await b.leave();
});

test('E11: Kanonentreffer sprengt ein Auto – Explosion, ausgebranntes Wrack (Bit 4), später Beigetretene sehen es, niemand steigt ein, Panzer walzt es platt', async () => {
  const a = await eintreten('Sprenger'), sr = serverRaum(a), leo = art(sr, 'leopard'), opel = art(sr, 'opel', 3), o = offenerPlatz(15);
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear(); sr.fahr.aufraeumen();
  setze(sr, leo, o.x, o.z - 11, 0); leo.platt = false; leo.flags = 0; setze(sr, opel, o.x, o.z + 10, Math.PI / 2);
  await einsteigen(a, sr, leo);
  const y = sr.welt.gelaende.terrainAn(opel.x, opel.z), ziel = zielWinkel(leo, sr.welt.gelaende.terrainAn(leo.x, leo.z), [opel.x, y + 0.7, opel.z]);
  for (let i = 0; i < 25; i++) { a.send('f', [i + 1, 0, 0, 0, 0.05, 2, 0, ziel.turm, ziel.rohr]); await warte(50); }
  a.send('kanone'); assert.ok(await bis(() => a.nachr.fzc.some(m => m[0] === opel.k && m[1] === 2)), 'Explosion gemeldet');
  assert.ok(!a.nachr.fzc.some(m => m[0] === opel.k && m[1] === 0), 'nicht mehr plattgedrückt');
  assert.ok(opel.platt && opel.flags & FZ_BRAND && opel.flags & FZ_PLATT); assert.ok(!leo.platt, 'der Panzer wird nicht zum Wrack');
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(opel.k))?.flags === (FZ_PLATT | FZ_BRAND)), 'Zustand');
  const h = sr.welt.kollision.hind.liste[opel.k]; assert.equal(h.h, wrackHoehe(opel.art, opel.k, true)); assert.ok(h.h > 1 && h.h < 1.6, 'Deckung so hoch wie das Wrack: ' + h.h);
  await warte(300); const b = await eintreten('Spaeter', a);
  assert.ok(await bis(() => b.nachr.fzc.some(m => m[0] === opel.k && m[1] === 2 && m[4] >= 1 && m[4] < BRAND_RAUCH * 10)), 'später Beigetretene erfahren vom Brand mit Alter');
  const lb = sr.lauf.get(b.sessionId); lb.x = opel.x + 3; lb.z = opel.z; lb.inv.hinzu('autoschluessel', 1); b.send('einsteigen', opel.k); await warte(250); assert.equal(lb.fz, null, 'niemand steigt ein');
  assert.equal(sr.fahr.plattmachen(opel, 2), false, 'zweiter Treffer ändert nichts');
  opel.brandAb -= BRAND_RAUCH * 1000; const c = await eintreten('Ganzspaet', a); await warte(250); assert.equal(c.nachr.fzc.length, 0, 'ausgeraucht: keine Meldung mehr');
  assert.equal(sr.fahr.plattmachen(opel, 0), true, 'Panzer walzt das Wrack platt'); assert.equal(opel.flags, FZ_PLATT | FZ_RUSS, 'flach und weiter verkohlt'); assert.equal(h.h, WRACK_HOEHE);
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(opel.k))?.flags === (FZ_PLATT | FZ_RUSS)), 'der Client erfährt es');
  assert.equal(sr.fahr.plattmachen(opel, 0), false);
  // 26.12. (Gregor): der Transporter bleibt nach dem Treffer ein Transporter; ein heiles Auto wird ohne Ruß platt; ein geschobenes Wrack bleibt verkohlt
  const sprinter = art(sr, 'sprinter'), heil = art(sr, 'opel', 4), hs = sr.welt.kollision.hind.liste; assert.ok(sr.fahr.plattmachen(sprinter, 2)); assert.ok(hs[sprinter.k].h > 2, 'Transporter-Wrack so hoch wie ein Transporter: ' + hs[sprinter.k].h);
  assert.ok(sr.fahr.plattmachen(sprinter, 0)); assert.equal(sprinter.flags, FZ_PLATT | FZ_RUSS); sr.fahr.wrackStellen(sprinter, sprinter.x + 1, sprinter.z, sprinter.w, sprinter.flags); assert.equal(sprinter.flags, FZ_PLATT | FZ_RUSS);
  assert.ok(sr.fahr.plattmachen(heil, 0)); assert.equal(heil.flags, FZ_PLATT, 'nicht ausgebrannt: kein Ruß');
  await a.leave(); await b.leave(); await c.leave();
});

test('Abgleich Server ↔ Vorhersage: client/fahrnetz.mjs fährt gegen den echten Server ohne Sprünge', async () => {
  const c = await eintreten('Vorhersage'), sr = serverRaum(c), leo = art(sr, 'leopard'), o = offenerPlatz(15);
  sr.zombies.nachschubAn = false; sr.zombies.liste.clear();
  setze(sr, leo, o.x, o.z - 8, 0); leo.platt = false;
  const cw = ladeWelt(WELT_ORDNER);   // eigene Welt des „Clients“ (eigene Kollision, eigene Hindernisse)
  const netz = { raum: c, id: c.sessionId, versatz: 0, ereignis: {}, getrennt: false }, fn = new FahrNetz(netz, cw.kollision, cw.gelaende, cw.autos);
  fn.werte = { ...fn.werte, ...c.nachr.fzEinst.at(-1) };
  c.onStateChange(st => { if (Number.isFinite(st.takt)) fn.zustand(st, st.takt); });
  await einsteigen(c, sr, leo);
  assert.ok(await bis(() => fn.eigen?.fahrer && fn.vor), 'Client weiß: ich fahre'); assert.ok(Math.hypot(fn.vor.x - leo.x, fn.vor.z - leo.z) < 0.02, 'Start am Serverstand');
  assert.ok(Math.abs(cw.kollision.hind.liste[leo.k].z - (leo.z - 1)) < 0.05, 'Hindernis des Clients steht am versetzten Fahrzeug');
  let fehlerMax = 0, letzte = performance.now();
  const phase = async (sek, e) => { const ende = performance.now() + sek * 1000; while (performance.now() < ende) { await warte(16); const j = performance.now(); fn.schritt((j - letzte) / 1000, { st: 2, la: 0, b: 0, g: 0, l: 0, ...e }, { turm: 1, rohr: 0 }); letzte = j; fehlerMax = Math.max(fehlerMax, fn.fehler); } };
  await phase(1.2, { g: 1 }); await phase(1.0, { g: 1, l: 1 }); await phase(0.8, { g: 0.5, l: -1 }); await phase(0.6, { g: -1 });
  assert.ok(Math.hypot(leo.x - o.x, leo.z - (o.z - 8)) > 6, 'Server ist mitgefahren'); assert.ok(fehlerMax < 0.6, 'nie mehr als 0,6 m Abweichung beim Abgleich: ' + fehlerMax);
  await phase(1.2, { b: 1 }); await warte(300); fn.abgleichen(fn.fz.get(leo.k));
  assert.ok(Math.hypot(fn.vor.x - leo.x, fn.vor.z - leo.z) < 0.1 && Math.abs(winkelDiff(fn.vor.w, leo.w)) < 0.02 && leo.v === 0, `Stillstand: Vorhersage = Server (${Math.hypot(fn.vor.x - leo.x, fn.vor.z - leo.z)} m)`);
  assert.ok(Math.abs(winkelDiff(leo.turm, 1)) < 0.05, 'Turmziel kam mit den Fahreingaben an'); assert.ok(fn.alle().find(f => f.eigen), 'Darstellung kennt das eigene Fahrzeug');
  await c.leave();
});
