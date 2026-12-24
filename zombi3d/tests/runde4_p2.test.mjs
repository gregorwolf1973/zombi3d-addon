// 0.30.1: Bestenlisten-Fenster, Sonne und Wolken, Schläger-Schwung, Fahrzeuglicht
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lichtAn, lichtSchalten, FZ_LICHT_AUS, LICHT_AB, LAMPEN_LAGE, LAMPEN_FEST } from '../gemeinsam/fahrlicht.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { licht, zeitCfg } from '../gemeinsam/tageszeit.mjs';
import { NAHKAMPF } from '../gemeinsam/gegenstaende.mjs';
import { FZ_PLATT, FZ_LICHT, FZ_BRAND } from '../server/fahrschema.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { himmelBild, wolkenDichte } from '../gemeinsam/himmel.mjs';
import { schwungLage, schwungGewicht, SCHWUNG_AUSSEN, SCHWUNG_EGO, SCHWUNG_DAUER, SCHWUNG_TREFFER } from '../client/schwung.mjs';
import { clipWahl } from '../client/animwahl.mjs';
import { AUTO_STUFEN, festStufe } from '../client/qualitaetsregler.mjs';
import { QUALITAET } from '../client/einstellungen.mjs';

test('Fahrzeuglicht: nachts besetzt oder rollend von selbst, Wracks nie, Taste L übergeht die Automatik', () => {
  assert.equal(lichtAn(0, 1, 0, 1), true, 'besetzt'); assert.equal(lichtAn(0, 0, 4, 1), true, 'rollt'); assert.equal(lichtAn(0, 0, -4, 1), true, 'rückwärts');
  assert.equal(lichtAn(0, 0, 0, 1), false, 'leer und steht'); assert.equal(lichtAn(0, 1, 5, LICHT_AB - 0.01), false, 'am Tag');
  assert.equal(lichtAn(FZ_LICHT, 0, 0, 0), true, 'von Hand an'); assert.equal(lichtAn(FZ_PLATT | FZ_LICHT, 1, 0, 1), false); assert.equal(lichtAn(FZ_BRAND, 1, 3, 1), false);
  assert.equal(lichtAn(0, 1, 5, 1, true), false, '13.12. Gefecht: keine Automatik (Panzer blinkten beim Anfahren)'); assert.equal(lichtAn(FZ_LICHT, 1, 5, 1, true), true, 'Gefecht: Taste L');
  assert.equal(lichtAn(lichtSchalten(0, lichtAn(0, 1, 0, 1, true)), 1, 0, 1, true), true, 'Gefecht: L schaltet ein');
  assert.equal(lichtAn(64, 0, 8, 1, true), true, '16.12. Zivilisten fahren auch im Gefecht mit Licht'); assert.equal(lichtAn(64, 0, 8, 0, true), false, 'am Tag nicht'); assert.equal(lichtAn(64 | FZ_PLATT, 0, 0, 1, true), false, 'Wrack');
  for (const [flags, dunkel] of [[0, 0], [0, 1], [FZ_LICHT, 1], [FZ_LICHT_AUS, 1], [FZ_LICHT_AUS, 0]]) {
    const vorher = lichtAn(flags, 1, 0, dunkel), neu = lichtSchalten(flags, vorher);
    assert.equal(lichtAn(neu, 1, 0, dunkel), !vorher, `L schaltet um (flags ${flags}, dunkel ${dunkel})`);
  }
  // Anhänger und die abgestellte Rostlaube haben kein eigenes Licht; 0.98.3: Militärfahrzeuge dürfen feste Maße haben (LAMPEN_FEST)
  for (const art of Object.keys(FAHRZEUGE).filter(a => !FAHRZEUGE[a].ziel && !FAHRZEUGE[a].anhaenger && a !== 'rostlaube')) assert.equal((LAMPEN_FEST[art] ?? LAMPEN_LAGE[art])?.length, 4, 'Lampenlage ' + art);
});

test('Server: L nachts schaltet aus; „von Hand aus“ gilt nur, bis alle ausgestiegen sind', () => {
  let dunkel = 1;
  const f = { k: 0, art: 'opel', flags: 0, v: 0, insassen: ['a'], queue: [] };
  const sys = Object.assign(Object.create(FahrSystem.prototype), { raum: { zeit: { dunkel: () => dunkel }, lauf: new Map() }, liste: [f], von: () => f, melde() {} });
  sys.schalten('a', 'licht'); assert.equal(lichtAn(f.flags, 1, 0, 1), false); assert.ok(f.flags & FZ_LICHT_AUS);
  sys.aussteigen('a'); assert.equal(f.flags & FZ_LICHT_AUS, 0);
  f.insassen = ['a']; dunkel = 0; sys.schalten('a', 'licht'); assert.ok(f.flags & FZ_LICHT, 'am Tag: an');
  sys.schalten('a', 'licht'); assert.equal(f.flags & FZ_LICHT, 0);
});

test('Himmel: Sonne nur am Tag in der Richtung des Sonnenlichts, Wolken nachts sichtbar (0.99.261), schwächste Stufe ohne Wolken', () => {
  const c = zeitCfg(), mittag = licht(13.75, c), nacht = licht(1, c), morgen = licht(7, c), abend = licht(20, c);
  assert.equal(himmelBild(mittag).sonne, 1); assert.equal(himmelBild(nacht).sonne, 0); assert.ok(himmelBild(morgen).sonne > 0.5);
  assert.ok(morgen.richtung[0] > 0.5 && abend.richtung[0] < -0.5, 'wandert von Ost nach West');
  assert.ok(himmelBild(nacht).wolken > 0.45 && himmelBild(mittag).wolken > 0.8); assert.ok(himmelBild(licht(1, c, undefined, 49)).farbe.every(v => v < 0.2), 'finstere Nacht dunkel (0.99.261 vom Mond beschienen)');
  assert.ok(himmelBild(nacht).farbe.every(v => v < 0.25), 'auch die hellere Nacht (18.12.: Nächte mit Verlauf) bleibt dunkel');
  const d = wolkenDichte(64), anteil = d.filter(v => v > 0.2).length / d.length; assert.ok(anteil > 0.08 && anteil < 0.6, 'einzelne Wolken: ' + anteil);
  assert.equal(AUTO_STUFEN.at(-1).wolken, false); assert.ok(AUTO_STUFEN.slice(0, -1).every(s => s.wolken !== false));
  assert.equal(festStufe(QUALITAET.niedrig).wolken, false); assert.notEqual(festStufe(QUALITAET.mittel).wolken, false);
});

test('Schläger: eigener Schwung statt Slash, Treffer früh, von rechts über vorn nach links', () => {
  const da = () => true;
  assert.equal(clipWahl('schlagen', { waffe: 'schlaeger', schwung: true }, da).clip, 'Idle'); assert.equal(clipWahl('schlagen', { waffe: 'schlaeger', schwung: true }, da).einmal, null);
  assert.equal(clipWahl('schlagen', { waffe: 'schlaeger' }, da).clip, 'Slash', 'Comic-Helden'); assert.equal(clipWahl('schlagen', { waffe: 'messer', schwung: true }, da).clip, 'Stab');
  assert.ok(SCHWUNG_TREFFER * SCHWUNG_DAUER < 0.25, 'vorn kurz nach dem Schlagbefehl'); assert.ok(SCHWUNG_DAUER <= NAHKAMPF.schlaeger.abkling, 'vor dem nächsten Schlag fertig');
  assert.equal(schwungGewicht(0), 0); assert.equal(schwungGewicht(1), 0); assert.equal(schwungGewicht(SCHWUNG_TREFFER), 1);
  for (const [punkte, vorn] of [[SCHWUNG_AUSSEN, 1], [SCHWUNG_EGO, -1]]) {   // vorn: außen +z der Figur, in der Kamera −z
    const aus = schwungLage(punkte, 0.19), treffer = schwungLage(punkte, SCHWUNG_TREFFER), nach = schwungLage(punkte, 0.62);
    assert.ok(aus.richtung[0] > 0.3 && aus.richtung[1] > 0.4, 'ausgeholt: rechts oben'); assert.ok(treffer.richtung[2] * vorn > 0.9, 'Treffer: nach vorn'); assert.ok(nach.richtung[0] < -0.6, 'durch nach links');
    let alt = schwungLage(punkte, 0).richtung;
    for (let p = 0.01; p <= 1; p += 0.01) { const l = schwungLage(punkte, p); assert.ok(Math.hypot(...l.richtung.map((v, i) => v - alt[i])) < 0.4 && l.ort.every(Number.isFinite), 'ohne Sprung bei ' + p.toFixed(2)); alt = l.richtung; }
  }
});

test('Bestenliste: eigenes Fenster mit Knöpfen auf Startseite und im Menü, kein neuer Tab', () => {
  const html = readFileSync(new URL('../client/index.html', import.meta.url), 'utf8');
  for (const id of ['start-besten', 'menu-besten', 'besten-zu']) assert.match(html, new RegExp(`<button[^>]*type="button"[^>]*id="${id}"|<button[^>]*id="${id}"[^>]*type="button"`), id);
  assert.match(html, /id="bestenfenster" class="vollbild" hidden role="dialog"/);
});
