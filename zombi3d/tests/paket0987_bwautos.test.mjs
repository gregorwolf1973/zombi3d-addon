// 0.99.1 Bundeswehr-Geländewagen `bwpkw` (getarnter Passat): registriert, ohne Schlüssel fahrbar, nicht im Zivilverkehr, drei bis vier Stück und zwei Unimog hinter der Linie, Modell lädt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { FAHRZEUGE, FAHRKLASSE, FAHRNAME, PLAETZE, SCHLUESSEL_KLASSE, WEICH, ZIELARTEN, zielSeite, fahrzeugArt, mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { LAMPEN_LAGE } from '../gemeinsam/fahrlicht.mjs';
import { SCHEIBEN } from '../gemeinsam/scheiben.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { frontKurve, wegeNetz } from '../server/frontlinie.mjs';
import { MISCHUNG } from '../server/verkehr.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { WACHART } from '../server/fahrzeugwache.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';

const MODELLE = new URL('../client/modelle/fahrzeuge/', import.meta.url);
const bh = JSON.parse(readFileSync(new URL('../client/welt/behaelter.json', import.meta.url), 'utf8'));
const FRONT_SAAT = 1973, start = welt.start[0], netz = wegeNetz(welt.strassen ?? []);
const front = d => { const f = { x: start.x, z: start.z, d, saat: FRONT_SAAT }; f.k = frontKurve(netz, f, d, FRONT_SAAT); return f; };
const autos = art => welt.autos.map((a, i) => ({ a, i })).filter(({ a }) => a.art === art);

test('Registrierung: Maße, Klasse (lkw: ohne Schlüssel), Name, Sitzplätze, Fahrlicht, Scheiben, Seite Bundeswehr', () => {
  const f = FAHRZEUGE.bwpkw; assert.ok(f && f.l > 4 && f.b > 1.7 && f.h > 1.3, 'Maße');
  assert.equal(FAHRKLASSE.bwpkw, 'lkw'); assert.ok(!SCHLUESSEL_KLASSE[FAHRKLASSE.bwpkw], 'Klasse ohne Schlüsselpflicht'); assert.ok(PLAETZE[FAHRKLASSE.bwpkw] >= 2);
  assert.match(FAHRNAME.bwpkw, /Bundeswehr/); assert.ok(WEICH.bwpkw, 'ein Panzer walzt ihn platt');
  assert.ok(LAMPEN_LAGE.bwpkw, 'Lampenlage'); assert.ok(SCHEIBEN.bwpkw, 'Scheiben (Zombies trommeln)');
  assert.equal(zielSeite('bwpkw'), 'bw'); assert.ok(!FAHRZEUGE.bwpkw.ziel && !ZIELARTEN.includes('bwpkw'), 'kein Ziel, nicht im Militärpool');
  assert.ok(WACHART.has('bwpkw'), 'verlassen (nach dem Fahren) wird er bewacht – abgestellt nie von selbst: server/fahrzeugwache.mjs setzt `war` erst nach der Besatzung');
});

test('Zivilverkehr: kein Zivilauto, nicht in der Mischung, nie als Zufallsart', () => {
  assert.ok(!FAHRZEUGE.bwpkw.zivil, 'FAHRZEUGE.zivil fehlt: server/verkehr.mjs nimmt nur zivile Arten');
  assert.ok(!MISCHUNG.includes('bwpkw'));
  for (let i = 0; i < 3000; i++) assert.notEqual(fahrzeugArt({ typ: i % 4 }, i), 'bwpkw');
  assert.ok(mitMassen([{ x: 0, z: 0, w: 0, art: 'bwpkw' }])[0].l === FAHRZEUGE.bwpkw.l, 'eigene Maße über die Autoliste');
});

test('Lage: vier Geländewagen und zwei zusätzliche Unimog stehen hinter der Linie (150–600 m bei der Vorgabe 150 m), frei, weit auseinander', () => {
  const bw = autos('bwpkw'), um = autos('unimog');
  assert.ok(bw.length >= 3 && bw.length <= 4, 'Geländewagen: ' + bw.length); assert.ok(um.length >= 3, 'Unimog: vorhandener plus zwei: ' + um.length);
  const F = front(150);
  for (const { a, i } of [...bw, ...um]) {
    if (a.art === 'unimog' && Math.hypot(a.x - start.x, a.z - start.z) < 60) continue;   // der bisherige Unimog am Safehouse
    const j = jenseits(F, a); assert.ok(j < -150 && j > -600, `${a.art} ${i}: ${j.toFixed(0)} m jenseits`);
    for (const d of [30, 600]) assert.ok(jenseits(front(d), a) < -100, `${a.art} ${i} bei Linie ${d} m noch diesseits`);
    assert.ok(fahrzeugFrei(welt.kollision, a.art, i, a.x, a.z, a.w), `${a.art} ${i} steht frei (nicht in Haus oder Baum)`);
  }
  for (const [p, q] of bw.flatMap((p, k) => bw.slice(k + 1).map(q => [p, q]))) assert.ok(Math.hypot(p.a.x - q.a.x, p.a.z - q.a.z) > 60, 'nicht gebündelt');
});

test('Einsteigen ohne Schlüssel (auch bei eingeschalteter Schlüsselpflicht); ein ziviler Opel dagegen braucht ihn', () => {
  const meldungen = [], einst = laufzeit(grundwerte());
  const raum = { welt, einst, lauf: new Map(), clients: [], onMessage() {}, state: { fahrzeuge: new Map() }, broadcast() {}, send() {} };
  assert.equal(einst.fahr.schluessel, true, 'Vorgabe: Schlüsselpflicht an');
  const fahr = raum.fahr = new FahrSystem(raum); fahr.melde = (s, t) => meldungen.push(t);
  const bw = fahr.liste.find(f => f.art === 'bwpkw'), opel = fahr.liste.find(f => f.art === 'opel');
  assert.ok(bw && bw.klasse === 'lkw', 'fahrbar (Klasse)'); assert.ok(opel.klasse === 'pkw');
  const spieler = (f, id) => { const l = { x: f.x, z: f.z + f.l / 2 + 1, unten: false, aufT: 0, fz: null, ebene: 0, queue: [], inv: { zaehle: () => 0, hinzu() {} }, seite: 'bw' }; raum.lauf.set(id, l); return l; };
  const a = spieler(bw, 'a'), b = spieler(opel, 'b');
  assert.equal(fahr.einsteigen('a', bw.k), true, 'BW-Geländewagen ohne Schlüssel: ' + meldungen.join('|')); assert.equal(a.fz, bw.k); assert.deepEqual(bw.insassen, ['a']);
  assert.equal(fahr.einsteigen('b', opel.k), false, 'Opel ohne Schlüssel nicht'); assert.ok(meldungen.some(m => /Autoschlüssel/.test(m)));
  assert.ok(b.fz === null);
});

test('Modell: bwpkw.glb und bwpkw_lod.glb sind gültige GLB mit Flecktarn, Rädern, Kreuz und Kennzeichen; Fernstufe kleiner; Lizenzvermerk', () => {
  const lies = n => { const b = readFileSync(new URL(n, MODELLE)), jl = b.readUInt32LE(12); assert.equal(b.toString('latin1', 0, 4), 'glTF'); assert.equal(b.readUInt32LE(8), b.length, 'Länge im Kopf'); return JSON.parse(b.subarray(20, 20 + jl).toString()); };
  const j = lies('bwpkw.glb'), l = lies('bwpkw_lod.glb');
  const mats = j.materials.map(m => m.name); assert.ok(mats.includes('tarn') && mats.includes('karosserie') && mats.includes('kreuz') && mats.some(m => /^schild/.test(m)), mats.join(','));
  const namen = j.nodes.map(n => n.name); for (const r of ['rad_vr', 'rad_hr', 'rad_vl']) assert.ok(namen.includes(r), r);
  assert.ok(j.images?.length >= 3 && j.textures.length >= 3, 'Tarntextur, Kreuz, Schilder');
  assert.ok(l.nodes.some(n => n.name === 'rad_vr') && l.materials.some(m => m.name === 'tarn'), 'Fernstufe behält Räder und Tarnung');
  assert.ok(statSync(new URL('bwpkw_lod.glb', MODELLE)).size < statSync(new URL('bwpkw.glb', MODELLE)).size);
  assert.match(readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8'), /Fahrzeug `bwpkw`[^\n]*passat[^\n]*CC BY 4\.0/);
});
