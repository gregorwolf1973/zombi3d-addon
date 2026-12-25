// P4 Licht bei Nacht: Auswahl der Fenster (fest je Haus/Wohnung, Hauszustände).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fensterHaeuser, fensterPlan, fensterQuellen, hausMaske, lichtKarte, lichtCfg, nachtFaktor, flackern, gleicherTakt, FENSTER_FALL, LATERNE_RADIUS, LICHT_VORGABE } from '../gemeinsam/nachtlicht.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { laternenOrte, laternenZustand, laternenQuellen, mastPruefen, ABSTAND_MIN } from '../gemeinsam/laternen.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { egoLicht } from '../gemeinsam/egolicht.mjs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { bereinige, grundwerte, laufzeit, GRUPPEN } from '../server/einstellungen.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const lies = n => fs.readFileSync(new URL('../client/welt/' + n, import.meta.url));
const grund = JSON.parse(lies('haeuser_grund.json')), innen = ladeInnenDaten(new URL('../client/welt', import.meta.url).pathname);
const fenster = (() => {
  const b = lies('haeuser_inst.bin'), f = instanzenVon(binLesen(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), 'fenster'), aus = [];
  for (let o = 0; o < f.a.length; o += f.st) aus.push({ x: f.a[o], y: f.a[o + 1], z: f.a[o + 2], yaw: f.a[o + 3], sx: f.a[o + 4], sy: f.a[o + 5], klein: !!f.a[o + 9] });
  return aus;
})();
const haus = fensterHaeuser(fenster, grund);
const zustand = new Map(innen.haeuser.map(h => [h.nr, h.halle ? 'lager' : h.zustand]));
const plan = (cfg, z = k => zustand.get(k) ?? null) => fensterPlan({ fenster, haus, zustand: z, cfg });
const helleHaeuser = p => new Set(p.filter(Boolean).map(f => f.haus));

test('Fenster gehören zu Häusern', () => {
  assert.ok(fenster.length > 3000);
  assert.ok(haus.filter(k => k >= 0).length > 0.97 * fenster.length);
});

test('Fensterlicht: fest, viele Häuser dunkel, Anteil einstellbar', () => {
  const p = plan(), alle = new Set(haus.filter(k => k >= 0)).size, hell = helleHaeuser(p).size;
  assert.deepEqual(p, plan(), 'gleiche Daten → gleiches Bild (alle Spieler gleich)');
  assert.ok(hell > alle * 0.2 && hell < alle * 0.5, `beleuchtete Häuser ${hell} von ${alle}`);
  assert.ok(p.filter(Boolean).length < fenster.length * 0.3);
  const arten = new Set(p.filter(Boolean).map(f => f.art)); assert.ok(arten.has('warm') && arten.has('kuehl'), 'warme und kühle Töne');
  const fl = p.filter(f => f?.phase).length; assert.ok(fl > 0 && fl < p.filter(Boolean).length * 0.25, 'vereinzelt flackernd');
  assert.equal(helleHaeuser(plan({ haeuser: 0 })).size, [...zustand].filter(([, z]) => z === 'lager').length, '0 %: nur das Safehouse');
  const voll = helleHaeuser(plan({ haeuser: 100 })).size; assert.ok(voll > alle * 0.85, `100 %: ${voll}`);
  for (const k of helleHaeuser(p)) assert.ok(helleHaeuser(plan({ haeuser: 60 })).has(k), 'mehr Anteil nimmt kein Haus weg');
});

test('Hauszustände: ausgebrannt dunkel, verbarrikadiert nur Ritzen', () => {
  const p = plan({ haeuser: 100 });
  let ritzen = 0;
  p.forEach((f, i) => {
    const z = zustand.get(haus[i]);
    if (z === 'ausgebrannt') assert.equal(f, null);
    if (f) { assert.equal(f.ritzen, z === 'verbarrikadiert'); if (f.ritzen) ritzen++; }
  });
  assert.ok(ritzen > 0);
});

test('Einstellungen und Verlauf', () => {
  assert.deepEqual(lichtCfg(), LICHT_VORGABE);
  assert.equal(lichtCfg({ haeuser: 500 }).haeuser, 100); assert.equal(lichtCfg({ kaputt: 'x' }).kaputt, LICHT_VORGABE.kaputt); assert.equal(lichtCfg({ laternen: false }).laternen, false);
  assert.equal(nachtFaktor(0), 0); assert.equal(nachtFaktor(1), 1); assert.ok(nachtFaktor(0.5) > 0.2 && nachtFaktor(0.5) < 0.9);
  assert.equal(flackern(3, 0), 1);
  const werte = new Set(Array.from({ length: 400 }, (_, i) => flackern(i * 0.05, 0.4))); assert.deepEqual([...werte].sort(), [0.12, 1]);
});

test('Lichtfall: vor beleuchteten Fenstern hell, in Häusern und weit weg dunkel', () => {
  const p = plan(), q = fensterQuellen(fenster, p), N = 1024, halb = 250, px = 2 * halb / N;
  assert.ok(q.length > 40 && q.length < p.filter(Boolean).length, `${q.length} Fenster werfen Licht`);
  const maske = hausMaske(grund, N, halb), k = lichtKarte({ quellen: q, maske, N, halb });
  const bei = (x, z) => { const o = (Math.floor((z + halb) / px) * N + Math.floor((x + halb) / px)) * 4; return k.karte[o] + k.karte[o + 1] + k.karte[o + 2]; };
  const unten = q.filter(f => f.hoehe < 2.2 && Math.abs(f.x) < halb - 3 && Math.abs(f.z) < halb - 3), hell =   // (die Karte ist 1,5 km groß, das Lichtbild hier der 500-m-Ausschnitt um den Ursprung)
     unten.filter(f => bei(f.x + f.nx * 1.2, f.z + f.nz * 1.2) > 25).length;
  assert.ok(hell > unten.length * 0.8, `${hell} von ${unten.length}`);
  for (let i = 0; i < 3000; i++) { const ring = grund[i % grund.length], x = ring.reduce((a, c) => a + c[0], 0) / ring.length, z = ring.reduce((a, c) => a + c[1], 0) / ring.length; if (Math.abs(x) < halb - 1 && Math.abs(z) < halb - 1 && imPolygon(ring, x, z)) assert.equal(bei(x, z), 0, 'im Haus kein Außenlicht'); }
  let an = 0; for (let o = 0; o < k.karte.length; o += 4) if (k.karte[o] > 2) an++; assert.ok(an < N * N * 0.1, 'nur Flecken');
});

test('Straßenlaternen: aus der Karte und ergänzt, nie in Häusern, Fahrbahnen, Autos; Zustände fest und einstellbar', () => {
  const strassen = JSON.parse(lies('strassen.json')), autos = JSON.parse(lies('behaelter.json')).autos, baeume = JSON.parse(lies('baeume.json'));
  const R = rahmen(JSON.parse(lies('meta.json'))), o = laternenOrte({ strassen, ringe: grund, autos, baeume, halb: R }), welt = { ringe: grund, strassen: strassen.strassen, autos: mitMassen(autos), baeume, halb: R };
  assert.ok(o.filter(l => !l.neu).length > strassen.laternen.length * 0.7, 'Karten-Laternen bleiben'); assert.ok(o.filter(l => l.neu).length >= 1, 'Lücken ergänzt');
  for (const s of strassen.strassen.filter(s => s.t === 'tertiary' || s.t === 'residential')) for (let i = 0; i < s.p.length; i += 2) if (Math.abs(s.p[i]) < 244 && Math.abs(s.p[i + 1]) < 244) assert.ok(o.some(l => Math.hypot(l.x - s.p[i], l.z - s.p[i + 1]) < 30), 'keine große Lücke bei ' + s.p.slice(i, i + 2));
  assert.ok(o.length < 220 * 9.5, `${o.length}`);   // (1,5-km-Karte: neun Mal so viel Fläche)
  for (const l of o) { assert.equal(mastPruefen(welt, l.x, l.z), null); assert.ok(Math.abs(Math.hypot(l.nx, l.nz) - 1) < 0.01); }
  for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) assert.ok(Math.hypot(o[i].x - o[j].x, o[i].z - o[j].z) >= ABSTAND_MIN - 0.02);
  { const p = strassen.strassen[0].p; assert.equal(mastPruefen(welt, (p[2] + p[4]) / 2, (p[3] + p[5]) / 2), 'fahrbahn'); }
  const z = laternenZustand(o), art = a => z.filter(l => l.art === a).length;
  assert.deepEqual(z, laternenZustand(o)); assert.ok(art('kaputt') > 0 && art('flackert') > 0 && art('an') > o.length * 0.6);
  assert.equal(laternenZustand(o, { laternen: false }).filter(l => l.art !== 'aus').length, 0); assert.equal(laternenQuellen(laternenZustand(o, { laternen: false })).length, 0);
  assert.equal(laternenZustand(o, { kaputt: 100 }).filter(l => l.art !== 'kaputt').length, 0);
  assert.equal(laternenZustand(o, { kaputt: 0, flackern: 0 }).filter(l => l.art !== 'an').length, 0);
  assert.equal(laternenQuellen(z).length, art('an') + art('flackert'));
});

test('Ego-Arme: Außenlicht am Standort macht heller und färbt', () => {
  const basis = { hemi: 0.55, sonne: 0.7, dunkel: 1 }, ohne = egoLicht(basis), mit = egoLicht({ ...basis, schein: [0.4, 0.25, 0.1] });
  assert.equal(egoLicht({ ...basis, schein: [0, 0, 0] }).hemi, ohne.hemi); assert.equal(ohne.scheinAnteil, 0);
  assert.ok(mit.hemi > ohne.hemi + 0.8 && mit.scheinAnteil > 0.4); assert.equal(mit.scheinFarbe[0], 1); assert.ok(mit.scheinFarbe[2] < 0.5);
  assert.ok(egoLicht({ ...basis, schein: [9, 9, 9] }).hemi <= ohne.hemi + 1.41, 'gedeckelt');
});

test('Verwaltung: Gruppe „Licht bei Nacht“, Grenzen, alte Datei, Laufzeitform; Server meldet Änderungen', async () => {
  const g = GRUPPEN.find(g => g.id === 'nachtlicht'); assert.deepEqual(g.felder.map(f => f.k), Object.keys(LICHT_VORGABE));
  assert.deepEqual({ ...grundwerte().nachtlicht }, LICHT_VORGABE);
  const alt = grundwerte(); delete alt.nachtlicht; assert.deepEqual({ ...bereinige(alt).nachtlicht }, LICHT_VORGABE);
  const b = bereinige({ nachtlicht: { haeuser: 300, kaputt: -1, laternen: false } }).nachtlicht; assert.equal(b.haeuser, 100); assert.equal(b.kaputt, 0); assert.equal(b.laternen, false);
  assert.equal(laufzeit(bereinige({ nachtlicht: { haeuser: 60 } })).nachtlicht.haeuser, 60);
});

// 25.12. Gregor (Kertsch, Kreisverkehr 0804): „flackert ein Zick-zack-Licht“ – zwei Laternen 8 m auseinander flackerten in verschiedenem Takt
test('Flackernde Lichter mit überlappendem Schein laufen im selben Takt, in allen drei Gebieten', () => {
  for (const w of ['welt', 'welt_koenigsdorf', 'welt_kertsch']) {
    const J = n => JSON.parse(fs.readFileSync(new URL(`../client/${w}/${n}`, import.meta.url))), ringe = J('haeuser_grund.json'), b = fs.readFileSync(new URL(`../client/${w}/haeuser_inst.bin`, import.meta.url));
    const f = instanzenVon(binLesen(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), 'fenster'), fe = [];
    for (let o = 0; o < f.a.length; o += f.st) fe.push({ x: f.a[o], y: f.a[o + 1], z: f.a[o + 2], yaw: f.a[o + 3], sx: f.a[o + 4], sy: f.a[o + 5], klein: !!f.a[o + 9] });
    const zust = laternenZustand(laternenOrte({ strassen: J('strassen.json'), ringe, halb: rahmen(J('meta.json')) }));
    const roh = [...fensterQuellen(fe, fensterPlan({ fenster: fe, haus: fensterHaeuser(fe, ringe) })), ...laternenQuellen(zust)], t0 = performance.now(), q = gleicherTakt(roh), ms = performance.now() - t0;
    assert.equal(q.length, roh.length); q.forEach((a, i) => assert.equal(!!a.phase, !!roh[i].phase, 'niemand fängt an oder hört auf zu flackern'));
    const weit = a => (a.art === 'fenster' ? FENSTER_FALL.oben.weit + a.b : LATERNE_RADIUS), fl = q.filter(a => a.phase); let nah = 0;
    for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) if (Math.hypot(fl[i].x - fl[j].x, fl[i].z - fl[j].z) < weit(fl[i]) + weit(fl[j])) { nah++; assert.equal(fl[i].phase, fl[j].phase, w); }
    const lam = q.filter(a => a.art === 'laterne'), lz = zust.filter(l => l.art === 'an' || l.art === 'flackert'); lam.forEach((a, i) => assert.equal(a.phase, lz[i].phase, 'Lampe und Boden gleich'));
    console.log(`   ${w}: ${fl.length} flackern, ${nah} Paare nah beieinander, ${new Set(fl.map(a => a.phase)).size} Takte, ${ms.toFixed(1)} ms`); assert.ok(new Set(fl.map(a => a.phase)).size > fl.length * 0.3, 'nicht alles im Gleichschritt');
  }
});
test('Lichtkarte zweier flackernder Nachbarn: kein Sprung zwischen den Feldern', () => {
  const N = 128, halb = 32, M = 64, la = (x, phase) => ({ art: 'laterne', x, z: 0, rgb: [1, 0.8, 0.5], stark: 1, phase }), t = 3.3;
  const sprung = quellen => { const k = lichtKarte({ quellen, maske: new Uint8Array(N * N), N, halb, M }); let s = 0;
    const hell = (i, j) => { const o = (j * N + i) * 4, a = k.karte[o + 3] / 255; return k.karte[o] * (1 - a * (1 - flackern(t, k.phasen[(j >> 1) * M + (i >> 1)] / 255))); };
    for (let j = 0; j < N; j++) for (let i = 1; i < N; i++) s = Math.max(s, Math.abs(hell(i, j) - hell(i - 1, j))); return s; };
  const p2 = Array.from({ length: 90 }, (_, i) => 0.05 + i * 0.01).find(p => flackern(t, p) !== flackern(t, 0.4)); assert.ok(p2);
  assert.ok(sprung([la(-4, 0.4), la(4, p2)]) > 30, 'ohne Abgleich: harte Kante'); assert.ok(sprung(gleicherTakt([la(-4, 0.4), la(4, p2)])) < 14, 'mit Abgleich weich');
});
