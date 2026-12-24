// Hörbarkeit der Schüsse (Stille am Anfang, Vorrang fremder Schüsse), Richtung hören und getrennte Schalter für Autoradio und Ansagen.
// Browser-Teile ohne google-chrome übersprungen.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { einsatzVersatz, hintenFrequenz, schwerpunktRichtung, VORN_HZ, HINTEN_HZ, stimmeZuweisen, schussDaempfung, fernDaempfung, RANG, EINSATZ_KNALL, FREMD_SCHUSS_MAX, SCHUSS_WEITE, KANONE_WEITE, abstandPegel, ZOMBIE_KLANG, hordenPegel, HORDE_MAX, HORDE_REST } from '../client/tonlogik.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { bereinigeRadio } from '../gemeinsam/toene.mjs';
import { grundwerte, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { tonEinstellung, Durchsagen } from '../server/radio.mjs';
import * as Einst from '../client/einstellungen.mjs';
import { freierPort, bis } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-richtung-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

// WAV: `stille` Sekunden nichts (mit leisem Rauschen wie bei echten Aufnahmen), dann `ton` Sekunden lauter Sinus
function wavMitVorlauf(stille, ton, rate = 22050) {
  const n = Math.round((stille + ton) * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(i < stille * rate ? (i % 7) - 3 : Math.round(Math.sin(i * 0.2) * 16000), 44 + i * 2);
  return b;
}

test('Stille am Anfang: Versatz bis kurz vor den Einsatz, leises Anschwellen bleibt, stumme Aufnahme unverändert', () => {
  const rate = 1000, d = new Float32Array(2000);
  for (let i = 0; i < 600; i++) d[i] = (i % 2 ? 0.001 : -0.001);   // Rauschen
  for (let i = 600; i < 2000; i++) d[i] = Math.sin(i) * 0.8;
  assert.ok(Math.abs(einsatzVersatz([d], rate, EINSATZ_KNALL) - 0.595) < 0.006);
  // zweiter Kanal setzt früher ein: er zählt
  const d2 = new Float32Array(2000); d2[300] = 0.8;
  assert.ok(Math.abs(einsatzVersatz([d, d2], rate) - 0.295) < 0.006);
  // leises Anschwellen (3 % der Spitze): nur bei Knallen abgeschnitten
  const leise = Float32Array.from(d); for (let i = 200; i < 600; i++) leise[i] = 0.025;
  assert.ok(Math.abs(einsatzVersatz([leise], rate) - 0.195) < 0.006); assert.ok(einsatzVersatz([leise], rate, EINSATZ_KNALL) > 0.55);
  assert.equal(einsatzVersatz([new Float32Array(100)], rate), 0);
  const sofort = new Float32Array(10).fill(0.5); assert.equal(einsatzVersatz([sofort], rate), 0);
});

test('Vorrang: fremde Schüsse tragen weiter, verdrängen Leises und lassen den Zombies Platz', () => {
  assert.ok(schussDaempfung(110) > fernDaempfung(110) + 0.04); assert.ok(schussDaempfung(120) > 0.1); assert.equal(schussDaempfung(SCHUSS_WEITE + 1), 0); assert.ok(schussDaempfung(200, KANONE_WEITE) > 0.05);   // 0.95.0 steilere Kurve
  const st = [];
  const neu = o => { const r = stimmeZuweisen(st, { jetzt: 0, ...o }); if (r.ok) st.push({ ende: 1, ...o }); return r; };
  // volles Haus aus lauten gewöhnlichen Tönen: der ferne (leise) Schuss kommt durch und bleibt
  for (let i = 0; i < 16; i++) neu({ v: 0.8, nr: i });
  assert.equal(neu({ v: 0.05, rang: RANG.schuss, prio: true, schuss: 1 }).ok, true);
  assert.ok(neu({ v: 0.9, prio: true }).verdraengt.every(q => q.rang !== RANG.schuss), 'der leise Schuss wird nicht zuerst verworfen');
  assert.equal(neu({ v: 0.99 }).verdraengt.every(q => !q.rang), true);
  // höchstens FREMD_SCHUSS_MAX fremde Schüsse
  st.length = 0; for (let i = 0; i < FREMD_SCHUSS_MAX; i++) neu({ v: 0.2 + i / 100, rang: RANG.schuss, prio: true, nr: i });
  assert.equal(neu({ v: 0.5, rang: RANG.schuss, prio: true }).verdraengt[0].nr, 0, 'der leiseste fremde Schuss weicht');
  assert.equal(neu({ v: 0.01, rang: RANG.schuss, prio: true }).ok, false);
  assert.equal(st.filter(q => q.rang === RANG.schuss).length, FREMD_SCHUSS_MAX);
});

test('Richtung: von hinten dumpfer, Horde aus ihrer Mitte, Warnlaut bleibt', () => {
  assert.equal(hintenFrequenz(0, -1, 0, -10), VORN_HZ); assert.equal(hintenFrequenz(0, -1, 10, 0), VORN_HZ); assert.equal(Math.round(hintenFrequenz(0, -1, 0, 10)), HINTEN_HZ);
  const schraeg = hintenFrequenz(0, -3, 5, 5); assert.ok(schraeg < VORN_HZ && schraeg > HINTEN_HZ, String(schraeg));
  assert.equal(hintenFrequenz(0, 0, 0, 10), VORN_HZ); assert.equal(hintenFrequenz(0, -1, 0, 0.1), VORN_HZ);
  assert.equal(schwerpunktRichtung(0, 0, []), null);
  const rechts = schwerpunktRichtung(0, 0, [{ x: 10, z: 1 }, { x: 10, z: -1 }]); assert.ok(rechts.x > 9 && Math.abs(rechts.z) < 0.1 && rechts.anteil > 0.98, JSON.stringify(rechts));
  assert.ok(schwerpunktRichtung(0, 0, [{ x: 10, z: 0 }, { x: -10, z: 0 }, { x: 0, z: 10 }, { x: 0, z: -10 }]).anteil < 0.01, 'rundum: ohne Ort');
  // volles Haus aus eigenen Tönen und fremden Schüssen: der Warnlaut kommt durch und wird danach nicht von Schüssen verdrängt
  const st = [];
  const neu = o => { const r = stimmeZuweisen(st, { jetzt: 0, ...o }); if (r.ok) st.push({ ende: 1, ...o }); return r; };
  for (let i = 0; i < 16; i++) neu({ v: 0.8, eigen: i < 8, rang: i < 8 ? 0 : RANG.schuss, prio: true });
  assert.equal(neu({ v: 0.01, rang: RANG.warnung, prio: true, zombie: true }).ok, true);
  for (let i = 0; i < 12; i++) neu({ v: 0.9, rang: RANG.schuss, prio: true });
  assert.equal(st.filter(q => q.rang === RANG.warnung).length, 1, 'Warnlaut läuft noch');
});

test('Abstand: Zombierufe fallen steil ab, die Horde richtet sich nach den nächsten und bleibt leiser', () => {
  const p = [1.5, 5, 10, 20, 35].map(d => abstandPegel(d, ZOMBIE_KLANG));
  assert.equal(p[0], 1); assert.ok(p[1] < 0.4 && p[2] < 0.17 && p[3] < 0.08 && p[4] < 0.045 && p[4] > 0.02, JSON.stringify(p));
  assert.ok(abstandPegel(10) > 2 * p[2], 'andere Töne tragen weiter');
  const menge = (n, d) => Array.from({ length: n }, () => d);
  assert.equal(hordenPegel(menge(5, 3)), 0, 'bis 5 keine Horde');
  assert.equal(hordenPegel(menge(20, 4)), HORDE_MAX); assert.ok(hordenPegel(menge(20, 18)) < HORDE_MAX * 0.65);
  assert.ok(Math.abs(hordenPegel(menge(20, 34)) - HORDE_MAX * HORDE_REST) < 1e-9);
  assert.ok(hordenPegel([...menge(5, 4), ...menge(15, 34)]) === HORDE_MAX, 'es zählen die nächsten');
});

test('Browser: Gewehr mit Vorlauf ist sofort hörbar, Turmschuss mit Vorrang, Schuss ohne geladene Figur', { skip: !chromeDa, timeout: 180000 }, async () => {
  const dir = path.join(tmp, 'assets'); fs.mkdirSync(path.join(dir, 'toene'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'toene', 'gewehr-schuss.mp3'), wavMitVorlauf(0.62, 1));   // Inhalt WAV: der Browser erkennt das am Kopf
  fs.writeFileSync(path.join(dir, 'toene', 'schuss_pistole.mp3'), wavMitVorlauf(0.62, 1));   // 0.99.136 alte Ersatzdatei: wird nicht mehr vorab geladen
  const port = await freierPort(), s = await starte({ port, leise: true, assetDir: dir, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Ohr&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    assert.ok(await A.warteBis('window.__z3d?.steuerung?.aktiv && !!__z3d.ton.hoerer && __z3d.geraeusche?.letzte && !!__z3d.netz.id && __z3d.ton.bereit && !!__z3d.ton.waehle("schussGewehr")', 90000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    // Pegel am Ausgang mitschneiden: Anteil der ersten 0,45 s nach dem Abspielen mit hörbarem Signal
    await A.ev(`window.__messen = async (los) => { const t = __z3d.ton, c = t.listener.context, sp = c.createScriptProcessor(512, 2, 2), stumm = c.createGain(), werte = []; stumm.gain.value = 0;
      sp.onaudioprocess = e => { werte.push(...e.inputBuffer.getChannelData(0)); }; t.listener.getInput().connect(sp); sp.connect(stumm); stumm.connect(c.destination);
      await new Promise(r => setTimeout(r, 150)); const ab = werte.length; los(); await new Promise(r => setTimeout(r, 900)); t.listener.getInput().disconnect(sp); sp.disconnect(); stumm.disconnect();
      const w = werte.slice(ab), laut = w.filter(v => Math.abs(v) > 0.03).length / c.sampleRate, erst = w.findIndex(v => Math.abs(v) > 0.03); return { laut, erst: erst < 0 ? -1 : erst / c.sampleRate }; }`);
    const eigen = `() => __z3d.ton.spiele('schuss_gewehr', [0, 0, 0], 1, 1, { schuss: true, eigen: true })`;
    await A.ev(`__z3d.einst.lautMusik = 0`);   // 0.99.140: am Startplatz (Kirche) läuft sonst Musik in die Pegelmessung
    await new Promise(r => setTimeout(r, 1500));
    const neu = await A.ev(`__messen(${eigen})`);
    assert.ok(neu.laut > 0.25 && neu.erst >= 0 && neu.erst < 0.15, 'eigener Gewehrschuss hörbar: ' + JSON.stringify(neu));
    const vorn = await A.ev(`__messen(() => { const c = __z3d.szene.kamera, p = c.position.clone().add(c.getWorldDirection(c.position.clone()).multiplyScalar(6)); __z3d.ton.spiele('schuss_gewehr', p, 1, 1, { schuss: true, quelle: 'b1' }); })`);
    assert.ok(vorn.laut > 0.15, 'fremder Gewehrschuss hörbar: ' + JSON.stringify(vorn));
    // Gegenprobe: ohne Versatz schneidet die Kürzung auf 0,45 s den Schuss vollständig weg
    const alt = await A.ev(`(async () => { const t = __z3d.ton, f = t.versatz; t.versatz = () => 0; try { return await __messen(${eigen}); } finally { t.versatz = f; } })()`);
    assert.ok(alt.laut < 0.02, 'ohne Versatz stumm: ' + JSON.stringify(alt));
    assert.ok(await A.ev(`__z3d.ton.puffer.schussPistole.duration < 1.5`), 'alte Ersatzdatei nicht vorab geladen (der erzeugte Ton bleibt der Rückfall)');
    assert.equal(await A.ev(`performance.getEntriesByType('resource').some(e => e.name.includes('schuss_pistole'))`), false, 'schuss_pistole.mp3 nicht geholt');
    const pistole = await A.ev(`__messen(() => __z3d.ton.spiele('schuss_pistole', [0, 0, 0], 1, 1, { schuss: true, eigen: true }))`);
    assert.ok(pistole.laut > 0.02, 'erzeugter Pistolenton hörbar: ' + JSON.stringify(pistole));
    // Schleifen laufen unverändert von vorn (kein Versatz)
    assert.equal(await A.ev(`(() => { const s = __z3d.ton.schleife.toString(); return s.includes('versatz'); })()`), false);
    // Turmwaffe eines anderen Fahrzeugs in 60 m: hörbar, Rang eines Schusses, ungekürzt
    const kn = await A.ev(`(() => { const t = __z3d.ton, v = __z3d.netz.vor, x = Math.round((v.x + 60) * 100), z = Math.round(v.z * 100); t.stimmen.length = 0;
      __z3d.fahrK.schussEreignis([999, 1, x, 200, z, x, 200, z + 500, 0]); return t.stimmen.map(q => ({ id: q.id, rang: q.rang, v: q.v, quelle: q.quelle, eigen: q.eigen })); })()`);
    assert.equal(kn.length, 1, JSON.stringify(kn)); assert.equal(kn[0].rang, 1); assert.ok(kn[0].v > 0.25, 'in 60 m deutlich: ' + kn[0].v); assert.equal(kn[0].quelle, 'bordkanone:999'); assert.equal(kn[0].eigen, false);
    // Schuss eines Mitspielers, dessen Figur noch lädt: Ton an seiner Lage aus dem Netz
    const sp = await A.ev(`(() => { const t = __z3d.ton, n = __z3d.netz, v = n.vor, alt = n.fremde; t.stimmen.length = 0;
      n.fremde = () => [{ id: 'laedt', x: v.x + 10, z: v.z, ebene: 0, figur: 'gibtsnicht' }];
      try { __z3d.wk.fremderSchuss(['laedt', 2, [Math.round((v.x + 30) * 100), 100, Math.round(v.z * 100), 4], 0]); } finally { n.fremde = alt; }
      return t.stimmen.map(q => ({ id: q.id, rang: q.rang, quelle: q.quelle })); })()`);
    assert.deepEqual(sp.map(q => q.rang), [1], 'Schuss ohne Figur hörbar: ' + JSON.stringify(sp)); assert.match(sp[0].quelle, /:laedt$/);
    assert.deepEqual(A.fehler, [], JSON.stringify(A.fehler));
    await A.schliessen();
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Browser: Richtung – Filter hinten, Motor, Martinshorn und Horde räumlich, eigenes Fahrzeug ohne Ort, Warnlaut als Vorrang', { skip: !chromeDa, timeout: 180000 }, async () => {
  const dir = path.join(tmp, 'assets2'); fs.mkdirSync(path.join(dir, 'toene'), { recursive: true });
  for (const f of ['dragon-studio-zombie-scream-324752.mp3', 'freesound_community-zombie-horde-87204.mp3']) fs.writeFileSync(path.join(dir, 'toene', f), wavMitVorlauf(0, 3));
  const port = await freierPort(), s = await starte({ port, leise: true, assetDir: dir, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Ohr&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    assert.ok(await A.warteBis('window.__z3d?.steuerung?.aktiv && !!__z3d.ton.hoerer && __z3d.geraeusche?.letzte && !!__z3d.netz.id && __z3d.ton.bereit && !!__z3d.ton.waehle("entdeckt") && !!__z3d.ton.waehle("horde")', 90000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    await A.ev('__z3d.steuerung.egoModus = false');   // Vorgabe ist die Ego-Ansicht; geprüft wird die Außenansicht (Kamera Meter hinter dem Kopf)
    await new Promise(r => setTimeout(r, 1500));
    // Hörer am Kopf der Figur, gedreht wie die Kamera (die in der Außenansicht Meter dahinter sitzt; gestartet wird im Haus, dort steiler, waagerecht gut 2,5 m)
    const ohr = await A.ev(`(() => { const z = __z3d, l = z.ton.listener, c = z.szene.kamera, v = z.netz.vor, p = c.position.clone(), q = c.quaternion.clone(); c.getWorldPosition(p); c.getWorldQuaternion(q); const m = l.matrixWorld.elements;
      return { kopf: Math.hypot(m[12] - v.x, m[14] - v.z), hoch: m[13] - z.gelaende.hoeheAn(v.x, v.z, v.ebene), kamera: Math.hypot(p.x - v.x, p.z - v.z), dreh: Math.abs(q.dot(l.quaternion)), api: Math.hypot((l.context.listener.positionX?.value ?? m[12]) - v.x, (l.context.listener.positionZ?.value ?? m[14]) - v.z) }; })()`);
    assert.ok(ohr.kopf < 0.1 && Math.abs(ohr.hoch - 1.6) < 0.1 && ohr.kamera > 2 && ohr.dreh > 0.999 && ohr.api < 0.2, JSON.stringify(ohr));
    // Orte um die Figur: vorn, rechts, hinten
    await A.ev(`window.__ort = (vor, rechts) => { const t = __z3d.ton; t.richtungAktualisieren(); const [bx, bz] = t.blick, l = Math.hypot(bx, bz), x = bx / l, z = bz / l, h = t.hoerer; return [h[0] + x * vor - z * rechts, h[1], h[2] + z * vor + x * rechts]; }`);
    const filter = await A.ev(`(() => { const t = __z3d.ton, aus = []; for (const [vor, rechts] of [[10, 0], [0, 10], [-10, 0]]) { t.stimmen.length = 0; const p = __ort(vor, rechts); t.spiele('entdeckt', p, 1);
      const s = t.stimmen[0].slot; aus.push({ f: s.a.filters[0] === s.filter, hz: t.hintenHz(p[0], p[2]), x: s.a.panner.positionX.value - p[0] }); } return aus; })()`);
    assert.ok(filter.every(q => q.f), 'Filter in der Kette'); assert.ok(filter[0].hz > 19000 && filter[1].hz > 15000 && filter[2].hz < 4500, JSON.stringify(filter));
    assert.ok(await A.warteBis(`__z3d.ton.slots.some(s => s.a.isPlaying && s.filter.frequency.value < 5000)`, 3000), 'Filter hinten wirkt');
    // Fahrzeug rechts vom Hörer: Motor und Martinshorn kommen von rechts; das eigene Fahrzeug bleibt ohne Ort.
    // Gemessen wird nur hinter den Richtungsknoten des Fahrzeugs und so lange, bis genug Signal da ist (unter Last lädt die HRTF-Datenbank spät, Blöcke fallen aus).
    const klang = await A.ev(`(async () => { const z = __z3d, t = z.ton, { FahrKlang } = await import(new URL('fahrklang.mjs', location.href)), k = new FahrKlang(t, () => t.hoerer[1] - 1.2), c = t.listener.context;
      const kam = z.szene.kamera, r = kam.position.clone().set(1, 0, 0).applyQuaternion(kam.quaternion), l = Math.hypot(r.x, r.z), h = t.hoerer, f = { k: 1, art: 'opel', x: h[0] + r.x / l * 8, z: h[2] + r.z / l * 8, v: 8, flags: 2 ** 0, insassen: ['a'], eigen: false }, ort = { x: h[0], z: h[2] };
      const { FZ_BLAULICHT } = await import(new URL('fahrnetz.mjs', location.href)); f.flags = FZ_BLAULICHT;
      t.stimmen.forEach(q => q.stopp()); t.stimmen.length = 0; const alt = z.geraeusche.aktualisieren; z.geraeusche.aktualisieren = () => {}; z.geraeusche.musik.el?.pause(); z.geraeusche.stadt?.stopp(); z.geraeusche.radio.trennen();
      const warte = ms => new Promise(r => setTimeout(r, ms)), bis = async (b, ms = 15000) => { const ende = performance.now() + ms; while (!b() && performance.now() < ende) { k.aktualisieren([f], ort); await warte(100); } return b(); };
      k.aktualisieren([f], ort);
      await bis(() => k.motor.k.raum.gain.value > 0.97 && k.motor.g.gain.value > 0.03);
      const sp = c.createScriptProcessor(2048, 2, 2), stumm = c.createGain(), e = [0, 0]; let n = 0; stumm.gain.value = 0;
      sp.onaudioprocess = ev => { const li = ev.inputBuffer.getChannelData(0), re = ev.inputBuffer.getChannelData(1); let a = 0, b = 0; for (let i = 0; i < li.length; i++) { a += li[i] * li[i]; b += re[i] * re[i]; } if (a + b > 1e-4) { e[0] += a; e[1] += b; n += li.length; } };   // stumme Blöcke zählen nicht
      const quellen = [k.motor.k.raum, k.horn.knoten.raum]; for (const q of quellen) q.connect(sp); sp.connect(stumm); stumm.connect(c.destination);
      const genug = await bis(() => n >= c.sampleRate / 2, 20000); for (const q of quellen) q.disconnect(sp); sp.disconnect(); stumm.disconnect();
      const fremd = { genug, motor: k.motor.k.anteil, raum: k.motor.k.raum.gain.value, horn: k.horn.knoten.anteil, x: k.motor.k.panner.positionX.value - f.x, links: e[0], rechts: e[1] };
      f.eigen = true; k.aktualisieren([f], ort); await bis(() => { k.aktualisieren([f], ort); return k.motor.k.direkt.gain.value > 0.97 && k.motor.k.raum.gain.value < 0.03; });
      const eigen = { motor: k.motor.k.anteil, direkt: k.motor.k.direkt.gain.value, raum: k.motor.k.raum.gain.value, horn: k.horn.knoten.anteil };
      k.aktualisieren([], ort); k.horn.stopp(); z.geraeusche.aktualisieren = alt; return { fremd, eigen }; })()`);
    assert.equal(klang.fremd.motor, 1); assert.equal(klang.fremd.horn, 1); assert.ok(klang.fremd.raum > 0.95 && Math.abs(klang.fremd.x) < 0.5, JSON.stringify(klang.fremd));
    assert.ok(klang.fremd.genug && klang.fremd.rechts > klang.fremd.links * 1.5, 'von rechts: ' + JSON.stringify(klang.fremd));
    assert.equal(klang.eigen.motor, 0); assert.equal(klang.eigen.horn, 0); assert.ok(klang.eigen.direkt > 0.95 && klang.eigen.raum < 0.05, 'eigenes Fahrzeug direkt: ' + JSON.stringify(klang.eigen));
    // Horde: Schleife aus der Richtung der Menge
    assert.ok(await A.warteBis(`(() => { const g = __z3d.geraeusche, v = __z3d.netz.vor; g.aktualisieren(0.05, { x: v.x, z: v.z, ebene: 0, anim: 'stehen' }, Array.from({ length: 20 }, (_, i) => ({ id: 'h' + i, typ: 0, x: v.x + 15 + i % 3, z: v.z + i % 4, anim: 1, ebene: 0 })), []); return !!g.horde?.knoten?.ort; })()`, 10000), 'Horde läuft');
    const horde = await A.ev(`(() => { const k = __z3d.geraeusche.horde.knoten; return { anteil: k.anteil, dx: k.ort[0] - __z3d.netz.vor.x }; })()`);
    assert.ok(horde.anteil > 0.9 && horde.dx > 10, JSON.stringify(horde));
    // Kreischer-Warnung trotz vollem Stimmenlimit
    const warn = await A.ev(`(() => { const g = __z3d.geraeusche, t = __z3d.ton, c = t.listener.context; t.stimmen.forEach(q => q.stopp()); t.stimmen.length = 0;
      for (let i = 0; i < 16; i++) t.stimmen.push({ ende: c.currentTime + 9, v: 2, eigen: true, stopp: () => {} });
      const ok = g.stimmeSpielen('entdeckt', __ort(30, 0), 0.1, 1, 3, performance.now()); const r = { ok, rang: t.stimmen.at(-1).rang, n: t.stimmen.length }; t.stimmen.length = 0; return r; })()`);
    assert.deepEqual(warn, { ok: true, rang: 2, n: 16 });
    // Volles Stimmenlimit: eine nähere Zombie-Stimme löst die fernste ab, eine fernere bleibt still
    const nah = await A.ev(`(() => { const g = __z3d.geraeusche, t = __z3d.ton, alt = g.laut.stimmenMax; g.laut.stimmenMax = 2; g.stimmen = []; t.stimmen.length = 0; const jetzt = performance.now(), ruf = d => g.stimmeSpielen('entdeckt', __ort(d, 0), 1, 1, 2, jetzt), orte = () => g.stimmen.map(s => Math.round(g.abstand(s.x, s.z)));
      const a = [ruf(20), ruf(8)], fern = g.stimmen[0].ton; const weit = ruf(30), naeher = ruf(3), r = { a, weit, naeher, orte: orte(), abgeloest: !t.stimmen.includes(fern), n: t.stimmen.length }; g.laut.stimmenMax = alt; g.stimmen = []; t.stimmen.forEach(q => q.stopp()); t.stimmen.length = 0; return r; })()`);
    assert.deepEqual(nah, { a: [true, true], weit: false, naeher: true, orte: [8, 3], abgeloest: true, n: 2 });
    assert.deepEqual(A.fehler, [], JSON.stringify(A.fehler));
    await A.schliessen();
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Schalter: alte Spieler-Einstellung wird übernommen, Verwaltungswerte bleiben, aus heißt keine Durchsage', () => {
  const laden = alt => { const vorher = globalThis.localStorage; globalThis.localStorage = { getItem: () => (alt === null ? null : JSON.stringify(alt)), setItem() {} }; try { return Einst.laden(); } finally { globalThis.localStorage = vorher; } };
  const wahl = e => [e.radioAn, e.lautRadio, e.ansagenAn, e.lautAnsagen];
  assert.deepEqual(wahl(laden(null)), [false, 1, false, 1], 'neue Spieler: aus');
  assert.deepEqual(wahl(laden({ lautRadio: 0.4 })), [true, 0.4, true, 0.4], 'ein Regler gilt für beide');
  assert.deepEqual(wahl(laden({ lautRadio: 0 })), [false, 1, false, 1], 'auf 0 gestellt = beide aus');
  assert.deepEqual(wahl(laden({ radioAn: true, lautRadio: 0, ansagenAn: true, lautAnsagen: 0.7 })), [true, 0, true, 0.7], 'neue Einstellung bleibt wie gespeichert');
  // Verwaltung: gespeicherte Werte ohne die neuen Schalter bleiben erhalten (an = Live-Sender statt Datei, Abstand der Meldungen)
  const alt = { an: true, url: 'https://s.example/l', name: 'Alt', laut: 33, vorlauf: 5, durchsage: 9 };
  assert.deepEqual(bereinigeRadio({}, alt), { ...alt, autoradioAn: true, ansagenAn: true });
  const aus = bereinigeRadio({ autoradioAn: false }, alt); assert.equal(aus.an, true); assert.equal(aus.ansagenAn, true); assert.equal(aus.autoradioAn, false);
  assert.equal(bereinigeRadio({ ansagenAn: false }, aus).autoradioAn, false);
  assert.equal(grundwerte().radio.autoradioAn, true);
  // Server: Schalter kommen in tonEinst an; Ansagen aus → weder von selbst noch auf Anforderung
  let w = bereinige({ radio: { ansagenAn: false, durchsage: 1 } }); const gesendet = [];
  const raum = { constructor: { toeneDateien: () => ['eilmeldung_allgemein.mp3'] }, einst: laufzeit(w), lauf: new Map([['a', {}]]), broadcast: (n, m) => gesendet.push([n, m]) };
  const d = new Durchsagen(raum);
  assert.equal(tonEinstellung(raum.einst, []).radio.ansagenAn, false);
  assert.equal(d.eilmeldungSenden(), false); d.schritt(10000); assert.equal(gesendet.length, 0);
  raum.einst = laufzeit(bereinige({ radio: { ansagenAn: true, autoradioAn: false } }, w)); d.schritt(10000);
  assert.deepEqual(gesendet.map(g => g[0]), ['eilmeldung'], 'Autoradio aus lässt die Ansagen an');
});

test('Browser: Spielmenü und Verwaltung schalten Autoradio und Ansagen getrennt, sofort und live', { skip: !chromeDa, timeout: 180000 }, async () => {
  const dir = path.join(tmp, 'assets3'); fs.mkdirSync(path.join(dir, 'toene'), { recursive: true });
  for (const f of ['alex-morgan-car-car-music-545487.mp3', 'eilmeldung_allgemein.mp3']) fs.writeFileSync(path.join(dir, 'toene', f), wavMitVorlauf(0, 8));
  const port = await freierPort(), s = await starte({ port, leise: true, verwaltungLokal: true, assetDir: dir, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Radio&touch=0&sprache=aus`, { breite: 844, hoehe: 390 });
    assert.ok(await A.warteBis('window.__z3d?.steuerung?.aktiv && !!__z3d.ton.hoerer && __z3d.geraeusche?.letzte && !!__z3d.netz.id && __z3d.ton.bereit && !!__z3d.ton.waehle("autoradio")', 90000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    // an ein Radio-Auto stellen: die Geräuschwelt bekommt dessen Ort als Spielerort
    await A.ev(`(() => { const g = __z3d.geraeusche, a = g.radio.autos[0], echt = g.radio.aktualisieren.bind(g.radio); g.radio.aktualisieren = () => echt(a.x + 2, a.z); })()`);
    await A.ev(`(() => { for (const id of ['menu-radioan', 'menu-ansagenan']) { const e = document.getElementById(id); if (!e.checked) e.click(); } return true; })()`);   // Vorgabe im Spielmenü: beides aus
    const spielt = await A.warteBis('!!__z3d.geraeusche.radio.datei?.isPlaying', 20000);
    assert.ok(spielt, 'Autoradio spielt ' + await A.ev(`(() => { const r = __z3d.geraeusche.radio; return JSON.stringify({ erlaubt: r.erlaubt, stand: r.stand, radioAn: r.einst.radioAn, laut: r.einst.lautRadio, nahe: r.nahe && r.nahe.d, datei: !!r.datei, bereit: r.ton.bereit, ctx: r.ton.listener.context.state }); })()`));
    const haken = (id, an) => A.ev(`(() => { const e = document.getElementById('${id}'); if (e.checked !== ${an}) e.click(); return e.checked; })()`);
    const regler = (id, v) => A.ev(`(() => { const e = document.getElementById('${id}'); e.value = ${v}; e.dispatchEvent(new Event('input')); return true; })()`);
    const melden = () => A.ev(`__z3d.geraeusche.eilmeldung({ datei: 'eilmeldung_allgemein.mp3', laut: 1 }).then(() => ({ laeuft: !!__z3d.geraeusche.ansage, duck: __z3d.geraeusche.duckBis > performance.now() }))`);
    // Autoradio aus: sofort still; Ansagen laufen weiter
    assert.equal(await haken('menu-radioan', false), false); assert.equal(await A.ev('__z3d.einst.radioAn'), false);
    assert.ok(await A.warteBis('__z3d.geraeusche.radio.datei === null', 5000), 'Autoradio still');
    assert.deepEqual(await melden(), { laeuft: true, duck: true });
    // Ansagen aus: die laufende hört sofort auf, nichts wird mehr leiser gestellt, neue kommen nicht
    await haken('menu-ansagenan', false);
    assert.ok(await A.warteBis('!__z3d.geraeusche.ansage && __z3d.geraeusche.duckBis === 0 && __z3d.geraeusche.radio.duck === 1', 5000), 'Ansage still ' + await A.ev('JSON.stringify({ ansage: !!__z3d.geraeusche.ansage, duckBis: __z3d.geraeusche.duckBis, musikDuck: __z3d.geraeusche.musik.duck, einst: __z3d.einst.ansagenAn, erlaubt: __z3d.geraeusche.ansagenErlaubt })'));
    assert.deepEqual(await melden(), { laeuft: false, duck: false });
    await haken('menu-ansagenan', true); await regler('menu-laut-ansagen', 0); assert.deepEqual(await melden(), { laeuft: false, duck: false }, 'Regler 0: kein Ducken');
    await regler('menu-laut-ansagen', 0.5); assert.deepEqual(await melden(), { laeuft: true, duck: true });
    await haken('menu-radioan', true); assert.ok(await A.warteBis('!!__z3d.geraeusche.radio.datei?.isPlaying', 10000), 'Autoradio wieder an');
    // Live-Sender: Regler 0 trennt den Stream, Regler hoch verbindet neu
    s.einstellungenAnwenden({ radio: { an: true, url: 'https://radio.invalid/live', vorlauf: 0 } });
    assert.ok(await A.warteBis('!!__z3d.geraeusche.radio.el', 10000), 'Sender verbunden');
    await A.ev('window.__el = __z3d.geraeusche.radio.el');
    await regler('menu-laut-radio', 0); assert.ok(await A.warteBis('!__z3d.geraeusche.radio.el && !__z3d.geraeusche.radio.pa && !__el.getAttribute("src") && __el.paused', 5000), 'Stream getrennt');
    await regler('menu-laut-radio', 1); assert.ok(await A.warteBis('!!__z3d.geraeusche.radio.el', 5000), 'wieder verbunden');
    // Verwaltung wirkt live
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1100, hoehe: 800 });
    assert.ok(await V.warteBis(`!!document.getElementById('rd-autoradioAn') && document.getElementById('rd-autoradioAn').checked && document.getElementById('rd-ansagenAn').checked`, 30000), 'Schalter da ' + JSON.stringify(V.fehler));
    await A.rufe('Page.bringToFront'); assert.deepEqual(await melden(), { laeuft: true, duck: true });
    await V.ev(`document.getElementById('rd-autoradioAn').click()`); await V.ev(`document.getElementById('rd-ansagenAn').click()`);
    assert.ok(await bis(() => s.einstellungen.werte.radio.autoradioAn === false && s.einstellungen.werte.radio.ansagenAn === false), 'gespeichert');
    assert.equal(s.einstellungen.werte.radio.an, true, 'Wahl Sender/Datei bleibt'); assert.equal(s.einstellungen.werte.radio.url, 'https://radio.invalid/live');
    assert.ok(await A.warteBis('__z3d.geraeusche.letzte.radio.ansagenAn === false && !__z3d.geraeusche.radio.el && !__z3d.geraeusche.radio.datei && !__z3d.geraeusche.ansage', 10000), 'beim Spieler sofort aus');
    assert.deepEqual(await melden(), { laeuft: false, duck: false });
    // Spielmenü quer auf dem Handy: beide Häkchen erreichbar, Liste rollt
    await A.ev('__z3d.menue(true)');
    const menue = await A.ev(`(() => { const r = document.querySelector('#menu .rollen'); document.getElementById('menu-ansagenan').scrollIntoView({ block: 'nearest' }); const b = document.getElementById('menu-ansagenan').getBoundingClientRect(), s = r.getBoundingClientRect(), z = document.getElementById('menu-laut-ansagen').getBoundingClientRect(), w = document.getElementById('menu-weiter').getBoundingClientRect();
      return { rollt: r.scrollHeight > r.clientHeight, drin: b.top >= s.top - 1 && b.bottom <= s.bottom + 1 && z.right <= s.right + 1, weiter: w.bottom <= innerHeight }; })()`);
    assert.deepEqual(menue, { rollt: true, drin: true, weiter: true });
    if (process.env.BILDER) { fs.mkdirSync(process.env.BILDER, { recursive: true }); await A.shot(path.join(process.env.BILDER, 'menue_ton.png')); }
    const stoerung = f => !/radio\.invalid|ERR_NAME_NOT_RESOLVED/.test(f);   // der erfundene Sender ist nicht erreichbar
    assert.deepEqual([...A.fehler, ...V.fehler].filter(stoerung), []);
    await V.schliessen(); await A.schliessen();
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});
