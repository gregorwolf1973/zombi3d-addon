// Touch: Zielhilfe, automatisches Schießen und Knopf-Speicher (reine Logik, ohne Browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zielAnalyse, HILFE_STUFEN, autoFeuerSoll, koerpermitte } from '../client/zielhilfe.mjs';
import { ausrichtung, lageLaden, lageSpeichern, lageLoeschen, zuAnteil, zuPixel, begrenzen, LAGE_SCHLUESSEL } from '../client/knopflage.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';

const gelaende = { hoeheAn: () => 0 };
const frei = { strahl: () => 1, baeume: [] };                // keine Wand
const wand = { strahl: () => 0.3, baeume: [] };              // Wand bei 30 % der Strecke
const richtung = (yaw, pitch = 0) => [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const augen = [0, 1.7, 0];
const basis = (extra = {}) => ({ o: augen, d: richtung(0), auge: augen, reichweite: 40, ziele: [{ id: 1, x: 0, z: -10, typ: 0 }], spieler: [], kollision: frei, gelaende, stufe: 'schwach', ...extra });

test('Zielhilfe: Fadenkreuz auf Zombie → „über“; daneben nicht; Reichweite zählt', () => {
  assert.equal(zielAnalyse(basis({ d: richtung(0, 0.12) })).ueber, 1, 'Strahl leicht nach unten trifft den Rumpf (Brusthöhe)');
  assert.equal(zielAnalyse(basis({ d: richtung(0.5) })).ueber, null, 'weit daneben');
  assert.equal(zielAnalyse(basis({ d: richtung(0, 0.12), reichweite: 6 })).ueber, null, 'außerhalb der Waffenreichweite');
});

test('Zielhilfe: Wand oder Mitspieler davor → weder „über“ noch Zug', () => {
  const a = zielAnalyse(basis({ d: richtung(0.04, 0.1), kollision: wand }));
  assert.equal(a.ueber, null); assert.equal(a.zug, null); assert.equal(a.bremse, 1, 'keine Bremse hinter der Wand');
  const m = zielAnalyse(basis({ d: richtung(0.03, 0.12), spieler: [{ id: 'p1', x: 0, z: -5, typ: 0 }] }));
  assert.equal(m.ueber, null, 'Mitspieler vor dem Zombie: Strahl trifft den Mitspieler'); assert.equal(m.zug, null, 'nie auf Mitspieler/durch Mitspieler ziehen'); assert.equal(m.bremse, 1);
});

test('Zielhilfe: Zug zur Körpermitte (Richtung stimmt), Bremse, Stufen', () => {
  const links = zielAnalyse(basis({ d: richtung(0.04, 0.05) }));   // yaw > 0 = Blick nach links; Zombie liegt rechts davon → yaw muss sinken
  assert.ok(links.zug && links.zug.yaw < 0 && Math.abs(links.zug.yaw + 0.04) < 0.01, `Zug nach rechts um ≈ 0,04 rad: ${links.zug?.yaw}`);
  assert.equal(links.bremse, HILFE_STUFEN.schwach.bremse);
  const hoch = zielAnalyse(basis({ d: richtung(0, -0.05), stufe: 'stark' }));       // Blick zu hoch → nach unten ziehen (pitch positiv = nach unten)
  assert.ok(hoch.zug && hoch.zug.pitch > 0, 'Blick über dem Kopf: Zug nach unten');
  assert.equal(zielAnalyse(basis({ stufe: 'aus', d: richtung(0.04, 0.05) })).zug, null, 'aus: kein Zug'); assert.equal(zielAnalyse(basis({ stufe: 'aus', d: richtung(0.04, 0.05) })).bremse, 1);
  const am = d => zielAnalyse(basis({ d: richtung(0.08, 0.05), stufe: d })).zug;
  assert.equal(am('schwach'), null, 'schwach: Kegel 0,06 rad – 0,08 rad daneben wird nicht gezogen'); assert.ok(am('stark'), 'stark: Kegel 0,12 rad zieht');
  assert.ok(HILFE_STUFEN.stark.bremse < HILFE_STUFEN.schwach.bremse && HILFE_STUFEN.stark.zug > HILFE_STUFEN.schwach.zug);
});

test('Zielhilfe: Kriecher – Körpermitte liegt tiefer', () => {
  const kr = ZOMBIE_TYPEN.indexOf('zc_kriecher'); assert.ok(kr >= 0);
  assert.ok(koerpermitte({ typ: kr }, 0) < koerpermitte({ typ: 0 }, 0) - 0.2, 'Kriecher niedriger');
  const a = zielAnalyse(basis({ ziele: [{ id: 2, x: 0, z: -10, typ: kr }], d: richtung(0, 0.03), stufe: 'stark' }));
  assert.ok(a.zug && a.zug.pitch > 0, 'zum Kriecher nach unten ziehen');
});

test('Auto-Feuer: nur Schalter an + Touch + Waffe mit Munition + Zombie unter dem Fadenkreuz', () => {
  const ok = { schalter: true, touch: true, art: 'pistole', munition: 5, menueOffen: false, unten: false, ueber: 3 };
  assert.equal(autoFeuerSoll(ok), true);
  for (const k of [{ schalter: false }, { touch: false }, { art: null }, { munition: 0 }, { menueOffen: true }, { unten: true }, { ueber: null }]) assert.equal(autoFeuerSoll({ ...ok, ...k }), false, JSON.stringify(k));
  assert.equal(autoFeuerSoll({ ...ok, ueber: 0 }), true, 'Zombie-ID 0 zählt');
  // Tote zählen nicht: sie werden gar nicht erst als Ziele übergeben – leere Liste → kein „über“
  assert.equal(zielAnalyse(basis({ ziele: [], d: richtung(0, 0.12) })).ueber, null);
});

test('Knopf-Lage: Speichern, Laden, Ausrichtung, Begrenzen, Zurücksetzen', () => {
  const m = new Map(), sp = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  assert.equal(ausrichtung(390, 844), 'hoch'); assert.equal(ausrichtung(844, 390), 'quer'); assert.equal(ausrichtung(1180, 820), 'quer');
  assert.deepEqual(lageLaden(sp), { hoch: {}, quer: {} });
  const l = lageLaden(sp); l.hoch['t-lampe'] = zuAnteil({ x: -39, y: 84.4 }, 390, 844); l.quer['t-feuer'] = [-0.1, 0.05];
  assert.ok(lageSpeichern(sp, l)); assert.deepEqual(lageLaden(sp), l, 'Rundlauf');
  const p = zuPixel(lageLaden(sp).hoch['t-lampe'], 390, 844); assert.ok(Math.abs(p.x + 39) < 1e-9 && Math.abs(p.y - 84.4) < 1e-9);
  assert.deepEqual(lageLaden(sp).quer, { 't-feuer': [-0.1, 0.05] }, 'hoch und quer getrennt');
  m.set(LAGE_SCHLUESSEL, '{kaputt'); assert.deepEqual(lageLaden(sp), { hoch: {}, quer: {} }, 'kaputter Speicher → leer');
  m.set(LAGE_SCHLUESSEL, JSON.stringify({ hoch: { a: [0.1, 'x'], b: [9, 0], c: [0.1, 0.2] } })); assert.deepEqual(lageLaden(sp).hoch, { c: [0.1, 0.2] }, 'ungültige Einträge fliegen raus');
  assert.deepEqual(lageLaden(null), { hoch: {}, quer: {} }); assert.equal(lageSpeichern(null, l), true, 'ohne Speicher kein Absturz');
  lageSpeichern(sp, l); assert.deepEqual(lageLoeschen(sp), { hoch: {}, quer: {} }); assert.equal(m.has(LAGE_SCHLUESSEL), false, 'zurückgesetzt');
  const basis0 = { left: 100, top: 100, right: 160, bottom: 160 };
  assert.deepEqual(begrenzen(basis0, { x: -500, y: -500 }, 400, 800), { x: -96, y: -96 }, 'links oben am Rand');
  assert.deepEqual(begrenzen(basis0, { x: 500, y: 900 }, 400, 800), { x: 236, y: 636 }, 'rechts unten am Rand');
  assert.deepEqual(begrenzen(basis0, { x: 20, y: -30 }, 400, 800), { x: 20, y: -30 }, 'innen unverändert');
});
