// Bodenwahl Luftbild/gezeichnet (gemeinsam/bodenkarte.mjs) und „Wo bin ich?“ (gemeinsam/orte.mjs): Daten, Namensregeln, glatte Ränder, Schilder ohne
// Hindernisse, Beschriftung der Karte; im echten Chrome der Wechsel im laufenden Spiel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { wegeKarte, flaechenKarte, abstandBei, aufWeg, markierungen, rauschKarte, kodieren, dekodieren, istFahrbahn, WEGE_N, REICHWEITE, K_ASPHALT, K_PFLASTER, K_SCHOTTER } from '../gemeinsam/bodenkarte.mjs';
import { ORT_ARTEN, strasseBei, kreuzungen, schildPlaetze, markanteOrte, namensPunkte, naechsterAufLinie, imRing } from '../gemeinsam/orte.mjs';
import { namenSetzen, kartenPunkt } from '../client/minikarte.mjs';
import { VORGABE, laden, speichern } from '../client/einstellungen.mjs';
import { kurzName } from '../client/ortanzeige.mjs';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { welt, WELT_ORDNER, freierPort } from './hilfe.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

const lies = n => JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, n), 'utf8'));
const daten = lies('strassen.json'), grund = lies('haeuser_grund.json'), halb = 250;   // 1,5-km-Karte: diese Prüfungen laufen auf dem 500-m-Ausschnitt um den Ursprung (wie die frühere Karte)
const boden = (() => { const alle = new Uint8Array(fs.readFileSync(path.join(WELT_ORDNER, 'boden.bin'))), n = Math.sqrt(alle.length), r = rahmen(welt.meta), aus = new Uint8Array(500 * 500), i0 = Math.round(-250 + r.ox), j0 = Math.round(-250 + r.oz); for (let j = 0; j < 500; j++) aus.set(alle.subarray((j0 + j) * n + i0, (j0 + j) * n + i0 + 500), j * 500); return aus; })();
const wege = wegeKarte(daten, halb);
const ERLAUBT = ['Böhmerwaldstraße', 'Dompfaffenweg', 'Elbestraße', 'Geltinger Weg', 'Johannisplatz', 'Meisenweg', 'Rabenweg', 'Rotkehlchenweg', 'Schlesische Straße', 'Siebenbürger Straße', 'Sperlingstraße', 'Starleiten', 'Egerlandstraße', 'Blumenstraße'];

test('Namensregeln: nur freigegebene Straßennamen, keine Hausnummern, Orte ohne Namen, Betriebe nur erfunden', () => {
  const namen = [...new Set(daten.strassen.map(s => s.n).filter(Boolean))].sort();
  assert.ok(namen.length >= 10, 'Straßennamen da');
  assert.deepEqual(namen.filter(n => !ERLAUBT.includes(n)), []);
  for (const s of daten.strassen) assert.deepEqual(Object.keys(s).filter(k => !['t', 'b', 'gl', 'gr', 'n', 'p'].includes(k)), []);
  assert.ok(daten.orte.length >= 6);
  for (const o of daten.orte) { assert.deepEqual(Object.keys(o).sort(), ['art', 'x', 'z']); assert.ok(ORT_ARTEN[o.art], o.art); }
  assert.doesNotMatch(JSON.stringify(daten), /addr:|housenumber|"name"/);
  for (const a of Object.values(ORT_ARTEN)) assert.doesNotMatch(a.schild + a.karte, /\d/, 'keine Nummern auf Schildern');
});

test('Wegekarte: Abstände stimmen, Gehweg nur auf seiner Seite, schräge Ränder glatt (keine Treppen)', () => {
  for (const d of [-3.9, -1, 0, 0.1, 2.5]) assert.ok(Math.abs(dekodieren(kodieren(d)) - d) < 0.04);
  assert.equal(dekodieren(kodieren(99)), REICHWEITE);
  // schräge Straße (5 m breit), Gehweg 2 m nur rechts (in Linienrichtung), Schotterweg und Parkplatz daneben
  const probe = { strassen: [{ t: 'residential', b: 5, gl: 0, gr: 2, p: [-40, -25, 40, 25] }, { t: 'path', b: 1.4, p: [-40, 20, -10, 45] }], parken: [[20, -40, 45, -40, 45, -20, 20, -20]] };
  const k = wegeKarte(probe, 50, 256), l = Math.hypot(80, 50), u = [80 / l, 50 / l], rechts = [-u[1], u[0]];
  let groesst = 0;
  for (let t = -20; t <= 20; t += 0.13) for (const q of [-3.4, -2.5, -1.2, 1.2, 2.5, 3.4]) {   // quer zur Straße, auf beiden Seiten
    const x = u[0] * t + rechts[0] * q, z = u[1] * t + rechts[1] * q, soll = Math.abs(q) - 2.5;
    groesst = Math.max(groesst, Math.abs(abstandBei(k, 50, x, z, K_ASPHALT, 256) - soll));
  }
  assert.ok(groesst < 0.08, 'Rand höchstens 8 cm daneben (Bildpunkte 39 cm): ' + groesst.toFixed(3));
  assert.ok(abstandBei(k, 50, rechts[0] * 3.5, rechts[1] * 3.5, K_PFLASTER, 256) < -0.5, 'Gehweg rechts');
  assert.ok(abstandBei(k, 50, -rechts[0] * 3.5, -rechts[1] * 3.5, K_PFLASTER, 256) > 0.5, 'kein Gehweg links');
  assert.ok(abstandBei(k, 50, -25, 32.5, K_SCHOTTER, 256) < -0.4, 'Schotterweg');
  assert.ok(abstandBei(k, 50, 32, -30, K_ASPHALT, 256) < -2, 'Parkplatz innen'); assert.ok(abstandBei(k, 50, 32, -17, K_ASPHALT, 256) > 2.5, 'neben dem Parkplatz');
});

test('Flächenkarte: weiche Anteile ohne harte Stufen, unter Straßen mit der Umgebung gefüllt; Pflanzen auf Wegen werden erkannt', () => {
  const f = flaechenKarte(boden, wege, halb), n = Math.sqrt(boden.length);
  assert.equal(f.length, n * n * 4);
  let sprung = 0, zuviel = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const k = (j * n + i) * 4; if (f[k] + f[k + 1] + f[k + 2] > 258) zuviel++;
    for (let c = 0; c < 3; c++) sprung = Math.max(sprung, Math.abs(f[k + c] - f[k + 4 + c]), Math.abs(f[k + c] - f[k + n * 4 + c]));
  }
  assert.equal(zuviel, 0, 'Anteile zusammen höchstens 1'); assert.ok(sprung < 100, 'weicher Übergang je Meter: ' + sprung);
  const r = rauschKarte(64); assert.equal(r.length, 64 * 64 * 4); assert.deepEqual(r, rauschKarte(64), 'fester Zufall');
  const imFenster = (x, z) => Math.abs(x) < halb - 4 && Math.abs(z) < halb - 4, haupt = daten.strassen.find(s => s.n === 'Böhmerwaldstraße' && s.t === 'tertiary' && imFenster(s.p[0], s.p[1]) && imFenster(s.p[2], s.p[3]));   // (500-m-Ausschnitt um den Ursprung)
  assert.ok(aufWeg(wege, halb, (haupt.p[0] + haupt.p[2]) / 2, (haupt.p[1] + haupt.p[3]) / 2), 'Fahrbahnmitte');
  const pflanzen = lies('pflanzen.json').p.filter(([x, z]) => imFenster(x, z)), weg = pflanzen.filter(([x, z]) => aufWeg(wege, halb, x, z)).length;
  assert.ok(weg / pflanzen.length < 0.12, `nur wenige Pflanzen entfallen: ${weg} von ${pflanzen.length}`);
});

test('Markierungen: auf der Fahrbahn, nicht quer durch Einmündungen, Zebrastreifen vorhanden', () => {
  const m = markierungen(daten, halb).filter(q => Math.abs(q[0][0]) < halb - 2 && Math.abs(q[0][1]) < halb - 2); assert.ok(m.length > 100 && m.length < 4000, 'Anzahl ' + m.length);   // (Zebrastreifen der ganzen Karte liegen auch außerhalb des Fensters)
  for (const q of m) { const x = (q[0][0] + q[2][0]) / 2, z = (q[0][1] + q[2][1]) / 2; assert.ok(abstandBei(wege, halb, x, z, K_ASPHALT) < 0.15, `neben der Fahrbahn bei ${x.toFixed(1)},${z.toFixed(1)}`); }
  assert.equal(markierungen({ strassen: [], zebra: [[0, 0, 1, 0, 5]] }).length, 10, 'fünf Balken, je zwei Stücke');
  const kreuz = markierungen({ strassen: [{ t: 'tertiary', b: 6, p: [-30, 0, 30, 0] }, { t: 'residential', b: 5, p: [0, 0, 0, 30] }] });
  assert.ok(kreuz.length > 5 && kreuz.every(q => Math.abs((q[0][0] + q[2][0]) / 2) >= 3.4), 'Lücke an der Einmündung');
});

test('Aktuelle Straße: richtiger Name, kein Flackern, abseits nichts', () => {
  for (const n of ERLAUBT) {
    const s = daten.strassen.filter(s => s.n === n).sort((a, b) => b.p.length - a.p.length)[0], i = Math.floor((s.p.length / 2 - 1) / 2) * 2;
    const da = strasseBei(daten.strassen, (s.p[i] + s.p[i + 2]) / 2, (s.p[i + 1] + s.p[i + 3]) / 2);
    assert.ok(ERLAUBT.includes(da), n + ' → ' + da);
  }
  const zwei = [{ n: 'A', t: 'residential', b: 5, p: [-50, 0, 50, 0] }, { n: 'B', t: 'residential', b: 5, p: [0, 0, 0, 50] }];
  assert.equal(strasseBei(zwei, -20, 1), 'A'); assert.equal(strasseBei(zwei, 1, 20), 'B');
  assert.equal(strasseBei(zwei, 3.5, 4, 'A'), 'A', 'an der Ecke bleibt die bisherige'); assert.equal(strasseBei(zwei, 3.5, 4, 'B'), 'B');
  assert.equal(strasseBei(zwei, 40, 40), null);
  assert.deepEqual(['Böhmerwaldstraße', 'Siebenbürger Straße', 'Rabenweg'].map(kurzName), ['Böhmerwaldstr.', 'Siebenbürger Str.', 'Rabenweg'], 'kurz auf der kleinen Handy-Karte');
});

test('Straßenschilder: an Kreuzungen, neben der Fahrbahn, nicht in Häusern, ohne Kollision', () => {
  const frei = (x, z) => !welt.kollision.blockiert(x, z, 0.5) && welt.innen.hausAn(x, z) < 0 && !grund.some(r => imRing(r, x, z));
  const k = kreuzungen(daten.strassen), p = schildPlaetze(daten.strassen, (x, z) => Math.max(Math.abs(x), Math.abs(z)) < halb - 3 && frei(x, z));
  const innerhalb = k.filter(q => Math.max(Math.abs(q.x), Math.abs(q.z)) < halb - 8);
  assert.ok(innerhalb.length >= 8, 'Kreuzungen ' + innerhalb.length);
  for (const q of innerhalb) assert.ok(p.some(s => Math.hypot(s.x - q.x, s.z - q.z) < 17), `Schild an der Kreuzung ${q.strassen.map(a => a.n).join('/')}`);
  for (const s of p) {
    assert.ok(s.strassen.length >= 2 && new Set(s.strassen.map(a => a.n)).size === s.strassen.length);
    for (const w of daten.strassen.filter(istFahrbahn)) assert.ok(naechsterAufLinie(w.p, s.x, s.z).d > w.b / 2 + 0.2, `Pfosten auf der Fahrbahn bei ${s.x.toFixed(1)},${s.z.toFixed(1)}`);
  }
  assert.doesNotMatch(fs.readFileSync(new URL('../gemeinsam/kollision.mjs', import.meta.url), 'utf8'), /schild/i, 'Schilder sind nur sichtbar');
});

test('Markante Gebäude: Kirche = Safehouse einmal, jedes mit Gebäude; Kartenbeschriftung aufrecht und im Bild', () => {
  const orte = markanteOrte({ strassen: daten, grund, innen: welt.innen });
  assert.equal(orte.filter(o => o.art === 'kirche').length, 1);
  const lager = welt.innen.haeuser.find(h => h.plan.lager), k = orte.find(o => o.art === 'kirche');
  assert.ok(imRing(lager.ring, k.x, k.z), 'Kirche am Safehouse');
  for (const o of orte) assert.ok(o.ring?.length >= 3, o.art);
  assert.ok(orte.some(o => o.art === 'markt') && orte.some(o => o.art === 'halle'));
  const namen = namensPunkte(daten.strassen);
  for (const yaw of [0, 1.3, 2.9, -2]) {
    const l = namenSetzen(namen, { x: -20, z: 40 }, yaw, 1.5, 220, t => t.length * 7);
    assert.ok(l.length >= 3, 'mehrere Namen');
    for (const n of l) { assert.ok(Math.abs(n.w) <= Math.PI / 2 + 1e-9, 'nicht auf dem Kopf'); assert.ok(Math.abs(n.x) < 220 && Math.abs(n.y) < 220); }
    for (const n of l) assert.ok(namen.get(n.n).some(p => { const [x, y] = kartenPunkt(p.x, p.z, { x: -20, z: 40 }, yaw, 1.5); return Math.hypot(x - n.x, y - n.y) < 1e-6; }), 'liegt auf seiner Straße');
  }
});

test('Einstellung: Vorgabe Gezeichnet, Bestandsspieler einmalig umgestellt, Auswahl im Spielmenü', () => {
  assert.equal(VORGABE.boden, 'gezeichnet');
  const speicher = new Map(), davor = globalThis.localStorage;
  globalThis.localStorage = { getItem: k => speicher.get(k) ?? null, setItem: (k, v) => speicher.set(k, v) };
  try {
    assert.equal(laden().boden, 'gezeichnet', 'neu');
    speicher.set('zombi3d.einstellungen', JSON.stringify({ boden: 'luft', name: 'Alt' }));
    const e = laden(); assert.deepEqual([e.boden, e.name], ['gezeichnet', 'Alt'], 'Bestand: einmalig umgestellt');
    e.boden = 'luft'; speichern(e); assert.equal(laden().boden, 'luft', 'danach gilt die eigene Wahl');
  } finally { globalThis.localStorage = davor; }
  const html = fs.readFileSync(new URL('../client/index.html', import.meta.url), 'utf8');
  assert.match(html, /<select id="menu-boden"><option value="luft">Luftbild<\/option><option value="gezeichnet">Gezeichnet<\/option>/);
  assert.ok(fs.statSync(path.join(WELT_ORDNER, 'texturen/boden_c.jpg')).size < 600 * 1024, 'Bodentexturen klein');
});

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
test('Im Spiel: Boden live umschalten, gemerkt, Schilder je Kachel in einem Netz, Straßenname sichtbar', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Boden&sprache=aus`, A = await tabOeffnen(chrome.port, url);
    assert.ok(await A.warteBis('window.__bereit === true && !!__z3d.netz.id', 180000), 'Spiel läuft ' + JSON.stringify(A.fehler));
    const stand = () => A.ev(`(() => { const T = __z3d, w = T.bodenWahl; return { art: w.art, mat: w.kacheln.map(m => m.material.map ? 'luft' : 'gezeichnet'), striche: !!T.szene.scene.getObjectByName('fahrbahnmarkierung')?.visible, einst: JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}').boden ?? null }; })()`);
    let s = await stand();
    assert.deepEqual([s.art, [...new Set(s.mat)], s.striche], ['gezeichnet', ['gezeichnet'], true], 'Vorgabe Gezeichnet');
    const waehle = async art => { await A.ev(`(() => { const e = document.getElementById('menu-boden'); e.value = '${art}'; e.dispatchEvent(new Event('change')); })()`); assert.ok(await A.warteBis(`__z3d.bodenWahl.art === '${art}'`, 60000), art); await sleep(1500); };
    await waehle('luft'); s = await stand();
    assert.deepEqual([[...new Set(s.mat)], s.striche, s.einst], [['luft'], false, 'luft']);
    await waehle('gezeichnet'); s = await stand();
    assert.deepEqual([[...new Set(s.mat)], s.striche, s.einst], [['gezeichnet'], true, 'gezeichnet']);
    // Luftbilder werden nur geladen, solange sie gezeigt werden
    const luft = () => A.ev('[...__z3d.bodenWahl.boden.eintraege.values()].map(e => [!!e.klein, !!e.scharf, e.nah])');
    assert.ok((await luft()).every(([k, f]) => !k && !f), 'gezeichnet: keine Luftbilder im Speicher');
    await waehle('luft'); assert.ok((await luft()).every(([k, f, nah]) => k && f === nah), 'Luftbild: klein überall, scharf in der Nähe');
    await waehle('gezeichnet');
    await waehle('luft');
    await waehle('gezeichnet');
    const z = await A.ev(`(() => { const T = __z3d; let netze = 0; T.szene.scene.traverse(o => { if (o.name === 'schilder') netze++; }); return { netze, pfosten: T.schilder.pfosten.length, arten: [...new Set(T.schilder.fassaden.map(f => f.art))], dreiecke: T.schilder.dreiecke }; })()`);
    assert.ok(z.netze >= 1 && z.netze <= 36, 'höchstens ein Netz je Kachel: ' + z.netze); assert.ok(z.pfosten >= 8); assert.ok(z.arten.includes('kirche') && z.arten.length >= 8, JSON.stringify(z.arten)); assert.ok(z.dreiecke < 1500);
    // an der Böhmerwaldstraße steht ihr Name in der Uhr
    const r = [...(await import('../server/raum.mjs')).SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
    la.schutzT = 1e9; la.x = -181; la.z = -190; la.queue.length = 0;
    assert.ok(await A.warteBis(`document.querySelector('#uhr #ort:not([hidden])')?.textContent === 'Böhmerwaldstraße'`, 30000), 'Straßenname');
    // neu laden: die Wahl bleibt
    await A.rufe('Page.navigate', { url });
    await sleep(1500); assert.ok(await A.warteBis('window.__bereit === true && __z3d.bodenWahl.art === "gezeichnet"', 180000), 'gemerkt');
    assert.deepEqual(A.fehler.filter(f => /shader|WebGL|Ausnahme/i.test(f)), [], 'keine Shader-Fehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
