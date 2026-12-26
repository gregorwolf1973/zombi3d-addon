// LVL2 Stufe 3: das zweite Level „Königsdorf-Wiesen“ ist wählbar, Level 1 bleibt unverändert: Katalog, Schutz der Geretsried-Sonderobjekte, Dateiname der dauerhaften Schäden,
// Richtung zum Feind je Level, Safehouse im Hangar, Server mit level=koenigsdorf ohne Fehler im Log.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { LEVEL_KATALOG, katalogEintrag, weltstandDatei, aktiveFolge } from '../gemeinsam/levelkatalog.mjs';
import { NORDOST, ENTLANG, FRONT_RICHTUNGEN, frontRichtungSetzen, himmelsName, SEITE } from '../gemeinsam/front.mjs';
import { istGeretsried } from '../gemeinsam/ortswelt.mjs';
import { tgFuer } from '../gemeinsam/tiefgarage.mjs';
import { bsFuer } from '../gemeinsam/baustelle.mjs';
import { ANHAENGER } from '../gemeinsam/anhaenger.mjs';
import { ZUSATZAUTOS } from '../gemeinsam/zusatzautos.mjs';
import { VERLASSENE_BUSSE } from '../gemeinsam/verlassenebusse.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, WELT_ORDNER } from './hilfe.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const lies = (ordner, n) => JSON.parse(fs.readFileSync(path.join(CLIENT, ordner, n), 'utf8'));

test('Katalog: vier Level, Weltordner da, Richtung gültig, Dateiname der Schäden je Level (Geretsried behält welt.json)', () => {
  assert.deepEqual(LEVEL_KATALOG.map(k => k.id), ['geretsried', 'koenigsdorf', 'kertsch', 'wetrowsk']);
  assert.equal(new Set(LEVEL_KATALOG.map(k => k.nr)).size, LEVEL_KATALOG.length);
  for (const k of LEVEL_KATALOG) {
    assert.ok(fs.existsSync(path.join(CLIENT, k.welt, 'meta.json')), k.id + ': Weltordner');
    assert.ok(FRONT_RICHTUNGEN[k.front], k.id + ': front');
    assert.match(k.weltstand, /^[\w.-]+\.json$/);
  }
  assert.equal(weltstandDatei('geretsried'), 'welt.json');
  assert.equal(weltstandDatei('koenigsdorf'), 'welt_koenigsdorf.json');
  assert.notEqual(weltstandDatei('geretsried'), weltstandDatei('koenigsdorf'));
  assert.equal(katalogEintrag('koenigsdorf').name, 'Königsdorf-Wiesen');
  assert.deepEqual(aktiveFolge(undefined), ['geretsried', 'koenigsdorf', 'kertsch', 'wetrowsk'], 'alle wählbar');
});

test('Erkennung: nur Geretsried gilt als Geretsried (Tiefgarage, Baustelle, Sonderobjekte)', () => {
  const g = lies('welt', 'meta.json'), k = lies('welt_koenigsdorf', 'meta.json');
  assert.ok(istGeretsried(g) && tgFuer(g) && bsFuer(g));
  assert.ok(!istGeretsried(k) && !tgFuer(k) && !bsFuer(k));
  assert.ok(!istGeretsried(null) && !istGeretsried({}));
});

test('Richtung zum Feind: Vorgabe Nordost (wie bisher), je Level umstellbar, Funktexte folgen', () => {
  try {
    assert.ok(Math.abs(NORDOST.x - Math.SQRT1_2) < 1e-12 && Math.abs(NORDOST.z + Math.SQRT1_2) < 1e-12, 'Nordost wie vorher');
    assert.ok(Math.abs(ENTLANG.x - Math.SQRT1_2) < 1e-12 && Math.abs(ENTLANG.z - Math.SQRT1_2) < 1e-12);
    assert.equal(himmelsName(SEITE.N), 'Nordost'); assert.equal(himmelsName(SEITE.BW), 'Südwest');
    for (const [name, [x, z]] of Object.entries(FRONT_RICHTUNGEN)) {
      frontRichtungSetzen(name);
      assert.ok(Math.abs(NORDOST.x - x) < 1e-12 && Math.abs(NORDOST.z - z) < 1e-12, name);
      assert.ok(Math.abs(NORDOST.x * ENTLANG.x + NORDOST.z * ENTLANG.z) < 1e-12 && Math.abs(Math.hypot(ENTLANG.x, ENTLANG.z) - 1) < 1e-12, name + ': ENTLANG senkrecht');
    }
    frontRichtungSetzen('SUED'); assert.equal(himmelsName(SEITE.N), 'Süd'); assert.equal(himmelsName(SEITE.BW), 'Nord');
    frontRichtungSetzen('SUEDWEST'); assert.equal(himmelsName(SEITE.N), 'Südwest'); assert.equal(himmelsName(SEITE.BW), 'Nordost');
    frontRichtungSetzen('gibt-es-nicht'); assert.equal(himmelsName(SEITE.N), 'Nordost', 'unbekannt → Nordost');
  } finally { frontRichtungSetzen('NORDOST'); }
});

test('Welt Königsdorf: keine Geretsried-Sonderobjekte, Safehouse im Hangar mit Startplätzen', () => {
  const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision, g = ladeWelt(WELT_ORDNER);
  assert.ok(!k.fest.some(a => a.kulisse), 'keine Litfaßsäulen/Großflächen/Feuerwache');
  assert.ok(g.kollision.fest.some(a => a.kulisse), 'Geretsried behält sie');
  assert.ok(!w.gelaende.tg && !k.tg && !k.bsTeile, 'keine Tiefgarage, keine Baustelle');
  assert.ok(g.gelaende.tg, 'Geretsried behält die Tiefgarage');
  const nah = (liste, f) => w.autos.filter(a => liste.some(q => Math.hypot(a.x - f(q)[0], a.z - f(q)[1]) < 0.3));
  assert.equal(nah(ANHAENGER, q => [q.x, q.z]).length + nah(ZUSATZAUTOS, q => [q[0], q[1]]).length + nah(VERLASSENE_BUSSE, q => [q.x, q.z]).length, 0, 'keine Anhänger, Zusatzautos, Busse');
  const dort = liste => g.autos.filter(a => liste.some(q => Math.hypot(a.x - q[0], a.z - q[1]) < 0.3)).length;
  assert.ok(dort(ZUSATZAUTOS) > 0 && g.autos.some(a => a.art === 'bus'), 'Geretsried behält Zusatzautos und Busse');
  assert.ok(g.behaelter.some(b => b.art === 'plane') && !w.behaelter.some(b => b.art === 'plane'), 'Anhänger-Planen nur in Geretsried');
  // Safehouse
  const hk = w.innen.haeuser.findIndex(h => h.plan.lager); assert.ok(hk >= 0, 'Safehouse da');
  const h = w.innen.haeuser[hk]; assert.ok(h.plan.hangar && h.plan.halle === true, 'Hangar (Halle ohne Kirche)');
  assert.equal(w.start.length, 10); assert.ok(w.kiste, 'Kiste');
  for (const s of w.start) assert.equal(w.innen.hausAn(s.x, s.z), hk, 'Start im Hangar');
  assert.ok(Math.hypot(w.start[0].x + 379, w.start[0].z - 247) < 30, 'am Segelflugplatz (Süden der Karte)');
  assert.ok(!k.fest.some(a => a.kirche), 'keine Kirchenteile');
});

test('Server mit level=koenigsdorf: startet ohne Fehler, /info meldet die Welt, Schäden in eigener Datei, kein Schießstand', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lvl2-')), port = await freierPort(), fehler = [], alt = console.error;
  fs.writeFileSync(path.join(dir, 'einstellungen.json'), JSON.stringify({ level: 'koenigsdorf', spielart: { art: 'gefecht' }, schiessstand: { an: true } }));
  console.error = (...a) => { fehler.push(a.map(String).join(' ')); };
  const server = await starte({ port, leise: true, vorrat: false, einstellungsDatei: path.join(dir, 'einstellungen.json'), optionen: { bots: 0, spielart: 'gefecht' } });
  after(async () => { console.error = alt; await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 200); });
  const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
  assert.deepEqual(info.level, { id: 'koenigsdorf', name: 'Königsdorf-Wiesen', welt: 'welt_koenigsdorf', front: 'NORDOST' });
  assert.equal(info.schiessstand, false, 'Schießstand nur in Geretsried (auch wenn eingeschaltet)');
  assert.ok((await fetch(`http://127.0.0.1:${port}/welt_koenigsdorf/meta.json`)).ok);
  const c = await new Client(`ws://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'A' }); c.onMessage('*', () => {});
  assert.ok(await bis(() => [...SpielRaum.alle].some(r => r.lauf.size), 8000));
  const r = [...SpielRaum.alle][0], l = [...r.lauf.values()][0];
  assert.equal(r.welt.innen.hausAn(l.x, l.z), r.welt.innen.haeuser.findIndex(h => h.plan.lager), 'Spieler beginnt im Hangar');
  for (let i = 0; i < 400; i++) r.takten(0.05);   // 20 s Spielzeit: Gegner, Front, Bots, Funk
  assert.ok(r.gegner.front, 'Frontlinie berechnet');
  r.zerst.baumFaellen(r.welt.kollision.baeumeBei(l.x, l.z, 200)[0], 1, false);
  SpielRaum.weltstand.sichern(r);
  assert.ok(fs.existsSync(path.join(dir, 'welt_koenigsdorf.json')), 'Schäden in welt_koenigsdorf.json');
  assert.ok(!fs.existsSync(path.join(dir, 'welt.json')), 'welt.json (Geretsried) bleibt unberührt');
  await c.leave();
  assert.deepEqual(fehler, [], 'nichts im Fehlerprotokoll');
});
