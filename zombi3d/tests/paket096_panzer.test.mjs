// 0.96.0 Paket Panzer: feste Trefferzahl, Turmwurf (flach, Hindernis), Lenkung, Zielerfassung, Skyranger, Airburst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KriegsWaffen } from '../server/kriegswaffen.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { RPG_TREFFER, rpgAnzahl } from '../gemeinsam/panzertreffer.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { FAHRKLASSE, KETTE, TURM, TURMWURF, turmFliegt } from '../gemeinsam/fahrzeuge.mjs';
import { landung, turmKreis, FLUG, flugDauer } from '../gemeinsam/turmlage.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt } from '../gemeinsam/fahren.mjs';
import { LUFTZ, munitionWahl, zuendpunkt, imKegel } from '../gemeinsam/luftzuendung.mjs';
import { muendung } from '../gemeinsam/kanone.mjs';

// ---- 1. feste Trefferzahl ----
const stubRaum = () => ({ einst: {}, fahr: { plattmachen: () => true }, broadcast() {}, clientSenden() {}, spielerGetroffen() {}, welt: {} });
const ziel = art => { const g = { art, w: 0, platt: false, insassen: new Set() }; return { g, f: g }; };
const treffer = (art, waffe, rnd) => { const kw = new KriegsWaffen(stubRaum(), rnd), t = ziel(art), W = WAFFEN[waffe].rakete; let n = 0; for (; n < 10; n++) { const r = kw.panzerTreffer(t, W.panzer, [0, 0, 1], null, false, W.sorte); if (r.zerstoert) return n + 1; } return n; };
const ERWARTET = {   // Art: [PzF, RPG min, RPG max]
  leopard: [1, 2, 3], t80: [1, 1, 2], marder: [1, 2, 2], puma: [1, 2, 2], btr82: [1, 1, 2], haubitze: [1, 1, 2], boxer: [1, 2, 2], skyranger: [1, 2, 2], lynx: [1, 2, 2], pzh: [1, 2, 3],
};
test('Trefferzahl je Typ: 1 Panzerfaust 3 oder Zufall aus RPG-7-Treffern (Spieler- und KI-Raketen gleich)', () => {
  for (const [art, [pzf, rmin, rmax]] of Object.entries(ERWARTET)) {
    for (const rnd of [() => 0, () => 0.5, () => 0.999]) assert.equal(treffer(art, 'panzerfaust', rnd), pzf, `${art} PzF`);
    assert.equal(treffer(art, 'rpg7', () => 0), rmin, `${art} RPG min`);
    assert.equal(treffer(art, 'rpg7', () => 0.999), rmax, `${art} RPG max`);
    assert.deepEqual(RPG_TREFFER[art], [rmin, rmax]);
  }
  assert.equal(rpgAnzahl('leopard', () => 0.5), 3);
});
test('Zufall je Fahrzeug fest: gleiche Zahl bei jedem Treffer, andere Fahrzeuge dürfen abweichen', () => {
  const zahlen = new Set(); let i = 0; const rnd = () => [0, 0.99][i++ % 2];
  const kw = new KriegsWaffen(stubRaum(), rnd), a = ziel('leopard'), b = ziel('leopard');
  const W = WAFFEN.rpg7.rakete; kw.panzerTreffer(a, W.panzer, [0, 0, 1], null, false, W.sorte); kw.panzerTreffer(b, W.panzer, [0, 0, 1], null, false, W.sorte);
  zahlen.add(kw.rpgN(a.g, 'leopard')); zahlen.add(kw.rpgN(b.g, 'leopard')); assert.equal(kw.rpgN(a.g, 'leopard'), kw.rpgN(a.g, 'leopard')); assert.equal(zahlen.size, 2);
});
test('Kanone/Artillerie rechnen weiter mit Wucht und Panzerung (unverändert)', () => {
  const kw = new KriegsWaffen(stubRaum()), t = ziel('t80');
  const r = kw.panzerTreffer(t, 45, [0, 0, -1], null); assert.ok(!r.zerstoert && r.anteil > 0.7 && r.seite === 'vorn');
});

// 24.12. Gregor: „Puma-Schüsse auf BTR oder T-80 sollen den zerstören, aber erst nach vielen Treffern: BTR 25, T-80 40“
test('Bordwaffe eines Spielers (Puma): BTR nach 30 (Gregor 25.12.: mindestens 30), T-90 nach 40 Treffern, gleich von welcher Seite; eigene Fahrzeuge bleiben heil; Meldung nur alle 20 %', () => {
  const bis = (art, d) => { const raum = { ...stubRaum(), lauf: new Map() }, kw = new KriegsWaffen(raum), t = ziel(art); let n = 0, e = null; while (n < 200 && !e?.zerstoert) { e = kw.panzerTreffer(t, 0, d, 'sp', false, 'mk', false); n++; } return n; };
  assert.equal(bis('btr82', [0, 0, -1]), 30); assert.equal(bis('btr82', [0, 0, 1]), 30); assert.equal(bis('t80', [0, 0, -1]), 40); assert.equal(bis('t80', [1, 0, 0]), 40);
  const kw = new KriegsWaffen({ ...stubRaum(), lauf: new Map() }), feind = ziel('btr82'), eigen = ziel('leopard'); Object.assign(feind.f, { x: 0, z: 0, l: 7.9, b: 3.1 }); Object.assign(eigen.f, { x: 50, z: 0, l: 7.7, b: 3.7 }); kw.fahrzeuge = () => [feind, eigen];
  assert.ok(kw.mkTreffer(0, 0, [0, 0, 1], 'sp')); assert.equal(kw.mkTreffer(50, 0, [0, 0, 1], 'sp'), null, 'Leopard'); assert.equal(kw.mkTreffer(200, 0, [0, 0, 1], 'sp'), null, 'daneben');
  const post = []; const r2 = { ...stubRaum(), lauf: new Map() }; r2.clientSenden = (id, art) => post.push(art); const k2 = new KriegsWaffen(r2), t2 = ziel('t80'); for (let i = 0; i < 39; i++) k2.panzerTreffer(t2, 0, [0, 0, 1], 'sp', false, 'mk', false);
  assert.equal(post.filter(a => a === 'marker').length, 39); assert.equal(post.filter(a => a === 'meldung').length, 4);
});

// ---- 2. Turmwurf ----
test('Turm landet nie hochkant: aufrecht oder kopfüber, Landestelle fest und gleich auf Server und Client', () => {
  for (let k = 0; k < 400; k++) { const L = landung(k); assert.ok(L.lage === 0 || L.lage === 2, 'Lage ' + L.lage); assert.ok(Math.abs(L.kipp) <= 0.1 + 1e-9); }
  const a = turmKreis('t80', 7, 100, 200), b = turmKreis('t80', 7, 100, 200); assert.deepEqual(a, b);
  assert.ok(a.h <= 1.4 && a.r >= 1.3 && Math.hypot(a.x - 100, a.z - 200) >= FLUG.weit[0] - 1e-9 && Math.hypot(a.x - 100, a.z - 200) <= FLUG.weit[1] + 1e-9);
  for (const art of Object.keys(TURMWURF)) assert.ok(turmKreis(art, 1, 0, 0).r > 0, art);
});
test('gelandeter Turm: Spieler (nied) steigt drüber, Fahrzeuge fahren drüber, sonst Hindernis; setzeAutos räumt ihn weg', () => {
  const kol = new Kollision([], 500), k = turmKreis('btr82', 3, 0, 0);
  kol.setzeTurm(3, k);
  assert.ok(kol.blockiert(k.x, k.z, 0.3), 'Zombies/Bots blockiert');
  assert.ok(!kol.blockiert(k.x, k.z, 0.3, 0, { nied: true }), 'Spieler steigt drüber');
  assert.ok(!kol.blockiert(k.x, k.z, 0.3, 0, { panzer: true }), 'Panzer fährt drüber');
  assert.ok(kol.niedrigKlettern(k.x, k.z) && kol.niedrigHub(k.x + k.r * 0.3, k.z) > 0.1, 'Klettern mit Hub');
  assert.ok(!kol.blockiert(k.x + k.r + 3, k.z, 0.3));
  kol.setzeAutos([]); assert.ok(!kol.blockiert(k.x, k.z, 0.3), 'neues Spiel: weg');
});
test('Turmwurf-Client: Unterkante aus den Netzpunkten, Töne, Landung flach (Quelltext)', () => {
  const q = readFileSync(new URL('../client/turmwurf.mjs', import.meta.url), 'utf8');
  assert.ok(q.includes('untersteKante') && q.includes("'turmAufschlag'") && !q.includes('Math.PI / 2 + L.kipp'), 'echte Kante, Töne, keine Seitenlage');
  assert.ok(turmFliegt('t80') && turmFliegt('btr82'));
  const scheitel = art => FLUG.schwere * flugDauer(art) ** 2 / 8;   // 25.12. Gregor: „der Turm soll 40 m hoch fliegen“ (T-80), die anderen wie bisher
  assert.ok(Math.abs(scheitel('t80') - 40) < 0.01, 'T-80: ' + scheitel('t80')); assert.equal(flugDauer('btr82'), FLUG.dauer);
  assert.ok(readFileSync(new URL('../server/fahren.mjs', import.meta.url), 'utf8').includes('flugDauer(g.art) * 1000'), 'Server: getroffen wird man, wenn der Turm wirklich unten ist');
});

// ---- 3. Lenkung ----
test('Lenkung Panzer: reagiert schnell, dreht schneller, wenig Nachlauf', () => {
  const kol = new Kollision([], 500), f = { art: 'leopard', k: 0, x: 0, z: 0, w: 0, v: 0, lenk: 0 };
  for (let i = 0; i < 2; i++) fahrSchritt(f, { g: 0, l: 1, d: 0.05, st: 7 }, kol, { vmax: { panzer: 15 } });   // 0,1 s Einschlag
  assert.ok(f.lenk > 0.35, 'Einschlag nach 0,1 s: ' + f.lenk);
  const spitze = f.lenk; for (let i = 0; i < 3; i++) fahrSchritt(f, { g: 0, l: 0, d: 0.05, st: 7 }, kol, { vmax: { panzer: 15 } });
  assert.ok(f.lenk < spitze * 0.5, 'Nachlauf nach 0,15 s: ' + f.lenk);
});

// ---- 4. Zielerfassung ----
test('Zielerfassung im Panzer: keine einzelnen Soldaten mehr, nur Fahrzeuge', () => {
  const q = readFileSync(new URL('../client/fahrklient.mjs', import.meta.url), 'utf8'), a = q.indexOf('  kandidaten(f) {'), b = q.indexOf('  // Zielpunkt der Erfassung');
  const kand = q.slice(a, b); assert.ok(!kand.includes('feinde') && !kand.includes('fz: false'), 'keine Soldaten'); assert.ok(kand.includes('fz: true'));
});

// ---- 5. Skyranger ----
test('Skyranger: Rohr bis ca. 85°, Räder statt Ketten (Klasse lkw)', () => {
  assert.ok(TURM.skyranger.rohrMax >= 1.45 && TURM.skyranger.rohrMax <= 1.5, 'rohrMax ' + TURM.skyranger.rohrMax);
  assert.equal(FAHRKLASSE.skyranger, 'lkw'); assert.notEqual(FAHRKLASSE.puma, 'lkw'); assert.equal(FAHRKLASSE.puma, 'panzer');
  const kam = readFileSync(new URL('../client/kamera.mjs', import.meta.url), 'utf8'); assert.ok(kam.includes('f.steil ? -1.48'));
  const k = readFileSync(new URL('../client/fahrklang.mjs', import.meta.url), 'utf8'); assert.ok(k.includes('if (KETTE[f.art]) { const lk'), 'Kettenrasseln nur für Kettenfahrzeuge'); assert.ok(!KETTE.skyranger);
});

// ---- 6. Airburst ----
test('Munitionswahl: Skyranger immer Airburst, Puma Airburst außer gegen Fahrzeuge, Marder/Leopard unverändert', () => {
  for (const b of ['luft', 'zombie', 'boden', 'haus', 'auto']) assert.equal(munitionWahl('skyranger', b), 'luft');
  for (const b of ['luft', 'zombie', 'boden']) assert.equal(munitionWahl('puma', b), 'luft');
  assert.equal(munitionWahl('puma', 'haus'), 'wucht', '24.12. Löcher in Hauswände wie der Marder');
  assert.equal(munitionWahl('puma', 'auto'), 'wucht'); assert.equal(munitionWahl('puma', 'baum'), 'wucht');   // 0.99.22 Bäume umschießen wie der Marder
  for (const a of ['marder', 'leopard']) assert.equal(munitionWahl(a, 'zombie'), 'wucht');
});
test('Zünder: Drohne nahe am Strahl zündet dort, sonst kurz vor dem Ziel; Kegel nach vorn', () => {
  const m = [0, 2, 0], d = [0, 0, 1];
  const z = zuendpunkt(m, d, 100, [{ x: 3, y: 2, z: 40 }, { x: 40, y: 2, z: 60 }]); assert.ok(z.drohne && Math.abs(z.p[2] - 40) < 1e-9, 'Drohne bei 40 m');
  const z2 = zuendpunkt(m, d, 50, []); assert.ok(!z2.drohne && Math.abs(z2.p[2] - (50 - LUFTZ.vorlauf)) < 1e-9);
  const z3 = zuendpunkt(m, d, 2, []); assert.equal(z3.t, LUFTZ.minWeit);
  const p = [0, 2, 40];
  assert.ok(imKegel(p, d, [0, 1, 46]) !== null, 'davor im Kegel'); assert.equal(imKegel(p, d, [0, 1, 30]), null, 'dahinter nicht');
  assert.equal(imKegel(p, d, [9, 1, 44]), null, 'seitlich nicht'); assert.equal(imKegel(p, d, [0, 1, 60]), null, 'zu weit');
});
test('Airburst-Schuss (Server): Splitter gegen feindlichen Soldaten im Kegel, eigener und Soldat dahinter heil, Drohne am Zünder fällt, Meldungen', () => {
  const sky = { art: 'skyranger', k: 5, x: 0, z: 0, w: 0, turm: 0, rohr: 0, platt: false, insassen: ['s1'] };
  const mu = muendung(sky, 0), geschaedigt = [], msgs = []; let drohneAus = 0;
  const raum = {
    einst: { laerm: 1, friendlyFire: false }, lauf: new Map([['s1', { seite: 'bw' }]]), welt: { gelaende: { terrainAn: () => 0 } },
    zombies: { treffer: (z, s) => { geschaedigt.push([z.id, s]); return false; }, liste: new Map() }, menschen: { schuss() {} },
    flak: { drohnen: () => [{ art: 'fpv', sid: 'n1', x: 1, y: 3, z: 25, v: 0 }] }, drohnen: { ende: () => { drohneAus++; } }, einschlaege: { ausloesen() {} },
    aufklaerung: { beschuss: () => 0 }, clientSenden: (...a) => msgs.push(['c', ...a]), broadcast: (...a) => msgs.push(a),
  };
  const fs = Object.create(FahrSystem.prototype); fs.raum = raum; Object.defineProperty(fs, 'einst', { value: raum.einst }); fs.laerm = () => {};
  const p0 = zuendpunkt(mu.m, mu.d, 60, []).p, ahead = Math.hypot(p0[0] - mu.m[0], p0[2] - mu.m[2]);
  const feind = { id: 1, x: p0[0], z: p0[2] + 5, soldat: 'x', seite: 'n' }, eigener = { id: 2, x: p0[0], z: p0[2] + 5, soldat: 'x', seite: 'bw' }, hinten = { id: 3, x: p0[0], z: p0[2] - 8, soldat: 'x', seite: 'n' };
  const bahn = { punkt: [mu.m[0] + mu.d[0] * 60, mu.m[1] + mu.d[1] * 60, mu.m[2] + mu.d[2] * 60], art: 'zombie' };
  // erst ohne Drohne in der Bahn (Drohne bei z = 25 liegt aber nah am Strahl → zündet dort); Soldat bei p0 + 5 liegt dann nicht im Kegel
  const r1 = fs.luftzuenden('s1', sky, mu, bahn, [feind, eigener, hinten]);
  assert.ok(r1.luftz && drohneAus === 1, 'Annäherungszünder holt die FPV-Drohne herunter'); assert.ok(msgs.some(m => m[0] === 'luftz') && msgs.some(m => m[0] === 'kn' && m[1][1] === 1 && m[1][8] === 0), 'Meldungen luftz + kn (Luft)');
  raum.flak.drohnen = () => []; geschaedigt.length = 0; msgs.length = 0;
  const r2 = fs.luftzuenden('s1', sky, mu, bahn, [feind, eigener, hinten]);
  assert.equal(r2.drohnen, 0); assert.ok(ahead > 40);
  assert.deepEqual(geschaedigt.map(g => g[0]), [1], 'nur der feindliche Soldat im Kegel'); assert.ok(geschaedigt[0][1] >= LUFTZ.schaden * 0.5 && geschaedigt[0][1] <= LUFTZ.schaden);
});
test('Client: Airburst-Effekt (Blitz, Splitterwolke, Funken) und Meldung luftz eingetragen', () => {
  const n = readFileSync(new URL('../client/netz.mjs', import.meta.url), 'utf8'), f = readFileSync(new URL('../client/fahrklient.mjs', import.meta.url), 'utf8');
  assert.ok(/'kn', 'luftz'/.test(n)); assert.ok(f.includes('luftzEreignis') && f.includes('muendungsblitz(p, 2.2') && f.includes('ART.RUSS') && f.includes('funken'));
});

// ---- Zusatz: Feinde schießen nicht durch Panzer ----
test('Sicht und Schuss der KI enden an stehenden Posten-Panzern, Kisten und Wracks (grenzeZwischen/autoZwischen)', () => {
  const kol = new Kollision([], 500), boden = () => 0, a = { x: 0, y: 1.6, z: 0 }, b = { x: 0, y: 1.2, z: 30 };
  kol.setzeGrenze({ kasten: [{ cx: 0, cz: 15, a: 3.5, b: 1.8, su: 0, cu: 1, hoehe: 2.6, r: 4, art: 'panzer' }] });
  assert.ok(kol.deckungZwischen(a, b, boden), 'Panzer dazwischen: keine Sicht, kein Treffer');
  assert.ok(!kol.deckungZwischen({ ...a, y: 4 }, { ...b, y: 4 }, boden), 'hoch darüber hinweg');
  assert.ok(!kol.deckungZwischen({ x: 20, y: 1.6, z: 0 }, { x: 20, y: 1.2, z: 30 }, boden), 'daneben frei');
  kol.setzeGrenze({ kasten: [{ cx: 0, cz: 15, a: 3.5, b: 1.8, su: 0, cu: 1, hoehe: 2.6, r: 4, art: 'panzer', aus: true }] });
  assert.ok(!kol.deckungZwischen(a, b, boden), 'zerstörter Posten-Kasten zählt nicht mehr');
  kol.setzeGrenze(null); kol.setzeAutos([{ x: 0, z: 15, w: 0, art: 'btr82' }]);
  assert.ok(kol.deckungZwischen(a, b, boden), 'Fahrzeug in der Liste');
  kol.hind.liste[0].platt = true; kol.hind.liste[0].h = 2.0; assert.ok(kol.deckungZwischen(a, b, boden), 'Wrack deckt');
});

// ---- Zusatz: unter Fahrzeugen durchkriechen ----
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { unterFahrzeug } from '../client/kamera.mjs';
test('Liegend unter Radfahrzeugen mit Bodenfreiheit durchkriechen; Ketten-Wannen und Pkw bleiben gesperrt; Kamera unter der Kante', () => {
  const lauf = (art, s) => {
    const kol = new Kollision([], 500); kol.setzeAutos([{ x: 0, z: 0, w: 0, art }]);
    const z = { x: 0, z: -8, blick: 0, ebene: 0, anim: 'stehen' };
    for (let i = 0; i < 800; i++) bewegeSpieler(z, { dx: 0, dz: 1, s, b: 0, d: 0.05 }, kol);   // 40 s nach +z
    return z.z;
  };
  for (const art of ['btr82', 'boxer', 'skyranger', 'kamaz', 'bus']) { assert.ok(lauf(art, 2) > 6, art + ' liegend: durch'); assert.ok(lauf(art, 0) < 0, art + ' stehend: gesperrt'); }
  for (const art of ['leopard', 't80', 'puma', 'opel']) assert.ok(lauf(art, 2) < 0, art + ' liegend: gesperrt');
  const kol = new Kollision([], 500); kol.setzeAutos([{ x: 0, z: 0, w: 0, art: 'btr82' }]);
  const gel = { hoeheAn: () => 0 }, y = unterFahrzeug(kol, gel, 0, 0, 1.4);
  assert.ok(y < 0.5 && y > 0.3, 'Kamera unter der Unterkante: ' + y); assert.equal(unterFahrzeug(kol, gel, 30, 0, 1.4), 1.4);
});
