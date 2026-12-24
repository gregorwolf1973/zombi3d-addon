// P5 Teil 1: Waffenwiedergabe wie im 2D-Spiel (reine Logik), erzeugte Ersatztöne und Wählbarkeit in der Verwaltung
// Browser-Tests warten auf steuerung.aktiv: seit 0.99.372 lädt das Spiel nach dem Verbinden noch vor, bis dahin steht das Mikrofon im Nullpunkt der Karte und Schläge zählen nicht
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Boden, untergrund, BODEN_ARTEN } from '../gemeinsam/boden.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { stimmeZuweisen, schussKuerzung, fernDaempfung, tonhoeheZufall, WAFFEN_TOENE, HOERWEITE, SCHRITT_ID } from '../client/tonlogik.mjs';
import { ERSATZ, wav } from '../client/ersatztoene.mjs';
import { TON_KATALOG, TON_VORGABE, toeneZuordnen, istMitgeliefert, dateiPfad } from '../gemeinsam/toene.mjs';
import { SCHUSS_TON_IDS } from '../gemeinsam/waffenwerte.mjs';
import { grundwerte, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { tonEinstellung } from '../server/radio.mjs';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { freierPort } from './hilfe.mjs';
import { fileURLToPath } from 'node:url';
import { ladeInnenDaten } from '../server/innendateien.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Waffentöne: jedes Ereignis im Katalog, mit Ersatzton; Nahkampf nicht als Schussgeräusch', () => {
  for (const id of WAFFEN_TOENE) {
    const basis = id.replace(/(Ego|Hall)$/, '');   // eigener Schuss und Nachhall gehören zur Fassung ihrer Waffe
    assert.ok(TON_KATALOG.some(t => t.id === basis && t.art === 'einmal'), basis + ' in der Verwaltung wählbar');
    assert.ok(TON_VORGABE[basis], basis + ' hat eine Vorgabe');
    const d = ERSATZ[id](16000);
    assert.ok(d.length > 800 && d.some(v => Math.abs(v) > 0.05) && d.every(v => Number.isFinite(v) && Math.abs(v) < 2), id + ' erzeugt hörbaren Ton');
  }
  assert.ok(!SCHUSS_TON_IDS.some(i => i.startsWith('hieb') || i === 'trefferMesser'));
  const w = wav(ERSATZ.leer(8000), 8000);
  assert.equal(Buffer.from(w.slice(0, 4)).toString(), 'RIFF'); assert.equal(w.length, 44 + ERSATZ.leer(8000).length * 2);
});

test('Wiedergabe wie 2D: Tonhöhe, Abstand, Nachhall kürzen, Vorrang', () => {
  assert.equal(tonhoeheZufall(0), 0.94); assert.ok(Math.abs(tonhoeheZufall(1) - 1.06) < 1e-9);
  assert.equal(fernDaempfung(0), 1); assert.equal(fernDaempfung(HOERWEITE + 1), 0); assert.ok(fernDaempfung(20) > fernDaempfung(60));
  assert.equal(schussKuerzung(0.3), null); assert.deepEqual(schussKuerzung(2).ende, 0.45); assert.ok(schussKuerzung(2).ab < 0.45);
  const st = [];
  const neu = (o, g) => { const r = stimmeZuweisen(st, { jetzt: 0, v: 1, ...o }, g); if (r.ok) st.push({ ende: 1, zombie: false, ...o }); return r; };
  for (let i = 0; i < 3; i++) neu({ quelle: 'g:ich', prio: true, eigen: true, nr: i });
  assert.equal(neu({ quelle: 'g:ich', prio: true, eigen: true }).verdraengt[0].nr, 0, 'ältester Schuss derselben Quelle wird abgelöst');
  st.length = 0; neu({ v: 0.9 }, { max: 2 }); neu({ v: 0.05, eigen: true, prio: true }, { max: 2 });
  assert.equal(neu({ v: 0.5, prio: true }, { max: 2 }).verdraengt[0].v, 0.9, 'die leisere eigene Rückmeldung bleibt');
  assert.equal(neu({ v: 0.01 }, { max: 2 }).ok, false);
});

test('Lautstärke von Tönen ohne Datei kommt beim Client an', () => {
  assert.equal(toeneZuordnen({}, []).hiebMesser, undefined);
  const m = tonEinstellung(laufzeit(bereinige({ toene: { hiebMesser: { dateien: [], laut: 20 } } }, grundwerte())), []);
  assert.equal(m.ersatz.hiebMesser, 20);
});

test('Schritte je Untergrund: Raster passt zur Welt, drinnen Holz/Fliesen, wählbar mit mitgelieferten Aufnahmen und Ersatzton', () => {
  const welt = new URL('../client/welt/', import.meta.url), lese = n => fs.readFileSync(new URL(n, welt));
  const meta = JSON.parse(lese('meta.json')), boden = new Boden(new Uint8Array(lese('boden.bin')), meta), str = JSON.parse(lese('strassen.json')), innen = new Innen(ladeInnenDaten(fileURLToPath(welt)));
  assert.equal(boden.n, meta.groesse);
  // Mitten auf den Fahrbahnen liegt (fast überall) Asphalt
  let n = 0, asphalt = 0;
  for (const s of str.strassen) if (['primary', 'secondary', 'tertiary', 'residential'].includes(s.t)) for (let i = 0; i + 3 < s.p.length; i += 2) {
    const x = (s.p[i] + s.p[i + 2]) / 2, z = (s.p[i + 1] + s.p[i + 3]) / 2; if (Math.abs(x) < 249 && Math.abs(z) < 249) { n++; if (boden.bei(x, z) === 'asphalt') asphalt++; } }
  assert.ok(n > 50 && asphalt / n > 0.95, `${asphalt}/${n}`);
  for (const art of ['gras', 'asphalt', 'schotter', 'wald', 'beton']) assert.ok(boden.daten.includes(BODEN_ARTEN.indexOf(art)), art);
  assert.ok(str.laternen.length > 20 && str.laternen.every(l => l.length === 4));
  // Straßennamen (seit 0.29.0, freigegebene Liste in tools/boden_vorbereiten.py) ja – Hausnummern und Adressfelder nie
  assert.ok(!/"name":|housenumber|addr:/.test(lese('strassen.json').toString()) && str.strassen.every(s => !s.n || !/\d/.test(s.n)), 'keine Adressen oder Hausnummern');
  // drinnen: Raumart und Geschoss
  const arten = new Set();
  for (let k = 0; k < innen.haeuser.length; k++) { const pl = innen.haeuser[k].plan; for (const r of pl.raeume) if (innen.hausAn(r.x, r.z) === k) arten.add(r.typ + ':' + untergrund(boden, innen, r.x, r.z, 0)); }
  assert.ok(arten.has('flur:beton') && arten.has('wohnzimmer:holz'), [...arten].join(' '));
  for (const id of Object.values(SCHRITT_ID)) {
    assert.ok(TON_KATALOG.some(t => t.id === id && t.gruppe === 'Schritte'), id);
    assert.equal(toeneZuordnen({}, [])[id].dateien.length, TON_VORGABE[id].dateien.length); assert.ok(TON_VORGABE[id].dateien.length >= 1, id);   // 0.99.73: Asphalt/Kies 10, Gras/Laub 1, Holz 5
    for (const d of TON_VORGABE[id].dateien) assert.ok(istMitgeliefert(d) && fs.existsSync(new URL('../client/toene/' + d, import.meta.url)), d);
    assert.ok(ERSATZ[id](16000).some(v => Math.abs(v) > 0.05), id);
  }
  assert.equal(dateiPfad('footstep_grass_000.ogg'), 'toene/footstep_grass_000.ogg'); assert.equal(dateiPfad('a b.mp3'), 'assets/toene/a%20b.mp3');
});

test('Browser: Nahkampf, Hülse, Schritte je Untergrund und Ersatzton-Hörprobe ohne Konsolenfehler', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=P5&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    assert.ok(await A.warteBis('window.__z3d?.steuerung?.aktiv && !!__z3d.ton.hoerer && __z3d.geraeusche?.letzte && __z3d.ton.geladen >= 10', 90000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    await A.ev('__z3d.schlagen()');
    assert.ok(await A.warteBis(`__z3d.geraeusche.zaehler.hieb === 1`, 3000), 'eigener Hieb');
    const r = await A.ev(`(() => { const g = __z3d.geraeusche, t = __z3d.ton, aus = {};
      g.nahTreffer(1, 1, 1, 'messer'); aus.treffer = t.letzterTon;
      g.fremdHiebe([{ id: 'x', anim: 'schlagen', waffe: 5, x: g.hoerer[0] + 2, z: g.hoerer[2], ebene: 0 }]); aus.fremd = t.letzterTon;
      for (let i = 0; i < 8; i++) t.spiele('schussPistole', [g.hoerer[0] + 3, 1, g.hoerer[2]], 1, 1, { schuss: true, quelle: 'q' });
      aus.stimmen = t.stimmen.filter(q => q.quelle === 'schussPistole:q').length;
      __z3d.wk.leerKlick(); aus.leer = t.letzterTon;
      aus.schritte = ['asphalt', 'schotter', 'gras', 'wald', 'holz', 'beton'].map(b => t.spiele('schritt', g.hoerer, 0.3, 1, { boden: b }) && t.letzterTon);
      g.boeden = {}; const v = __z3d.netz.vor; for (let i = 0; i < 12; i++) g.aktualisieren(0.05, { x: v.x + 0.5 * i, z: v.z, ebene: 0, anim: 'gehen' }, [], []);
      aus.boeden = Object.keys(g.boeden); return aus; })()`);
    assert.equal(r.treffer, 'trefferMesser'); assert.equal(r.fremd, 'hiebSchlaeger'); assert.equal(r.stimmen, 3, 'höchstens 3 Schusstöne je Schütze'); assert.equal(r.leer, 'leer');
    assert.deepEqual(r.schritte, ['schrittAsphalt', 'schrittSchotter', 'schrittGras', 'schrittWald', 'schrittHolz', 'schrittBeton']);
    assert.ok(r.boeden.length >= 1, 'Untergrund beim Gehen bestimmt');
    assert.ok(await A.ev(`(async () => { const { ersatzAdresse } = await import('./verwaltung_tonprobe.mjs'); const a = new Audio(ersatzAdresse('hiebFaust')); await a.play(); return true; })()`), 'Ersatzton als Hörprobe abspielbar');
    assert.deepEqual(A.fehler, [], 'keine Konsolenfehler: ' + JSON.stringify(A.fehler));
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});
