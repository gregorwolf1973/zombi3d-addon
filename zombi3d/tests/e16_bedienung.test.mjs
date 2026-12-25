// E16: Hörprobe in der Verwaltung, Ton aus bei verdeckter Seite, Menüs und Fenster im Querformat (Handy 844 × 390 und 740 × 360, Touch).
// Browser-Teile ohne google-chrome übersprungen; Bilder mit BILDER=<Ordner>.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { chromeStarten, tabOeffnen, FAKE_MIKRO } from '../../tools/cdp.mjs';
import { tonRuhe } from '../client/tonruhe.mjs';
import { tonProbe, probeLaut, dateiAdresse } from '../client/verwaltung_tonprobe.mjs';
import { freierPort } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-e16-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) fs.mkdirSync(BILDER, { recursive: true });
const bild = async (tab, name) => { if (BILDER) await tab.shot(path.join(BILDER, name + '.png')); };

// 20 s leiser Sinuston als WAV
function assets() {
  const ordner = path.join(tmp, 'assets'), rate = 8000, n = rate * 20, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * 0.3) * 3000), 44 + i * 2);
  fs.mkdirSync(path.join(ordner, 'toene'), { recursive: true });
  for (const d of ['probe eins.wav', 'probe-zwei.wav']) fs.writeFileSync(path.join(ordner, 'toene', d), b);
  return ordner;
}

test('Ton aus bei verdeckter Seite: visibilitychange/pagehide, nicht bei blur; iOS: Wecken bei der nächsten Geste', () => {
  const dok = Object.assign(new EventTarget(), { visibilityState: 'visible' }), fenster = new EventTarget(), stand = []; let geweckt = 0, geholt = 0;
  const ac = { state: 'running', resume() { geweckt++; return Promise.reject(new Error('ohne Geste')); } };
  const r = tonRuhe({ ac, dok, fenster, beiRuhe: an => stand.push(an), nachholen: () => geholt++ });
  const sicht = s => { dok.visibilityState = s; dok.dispatchEvent(new Event('visibilitychange')); };
  fenster.dispatchEvent(new Event('blur')); assert.deepEqual(stand, [], 'Fokusverlust allein schaltet nicht stumm');
  sicht('hidden'); assert.deepEqual(stand, [true]); assert.equal(r.ruht, true);
  const vor = geholt; dok.dispatchEvent(new Event('click')); assert.equal(geholt, vor, 'verdeckt: nichts wecken');
  ac.state = 'interrupted'; sicht('visible'); assert.deepEqual(stand, [true, false]); assert.equal(geweckt, 1);
  dok.dispatchEvent(new Event('touchend')); assert.equal(geweckt, 2, 'nächste Berührung weckt erneut');
  fenster.dispatchEvent(new Event('pagehide')); fenster.dispatchEvent(new Event('pageshow')); assert.deepEqual(stand, [true, false, true, false]);
});

test('Hörprobe: nur ein Ton gleichzeitig, eingestellte Lautstärke, relative Adresse, iOS-Regler', () => {
  const alle = [], gains = [];
  const neuesAudio = () => { const a = { volume: 1, an: false, play() { this.an = true; return Promise.resolve(); }, pause() { this.an = false; }, load() {}, removeAttribute() {} }; alle.push(a); return a; };
  const p = tonProbe({ neuesAudio });
  assert.equal(dateiAdresse('a b.mp3'), 'assets/toene/a%20b.mp3');
  assert.equal(probeLaut('stoehnen', 50, { zombies: 50 }), 0.25); assert.equal(probeLaut('durchsage', 80, { waffen: 0 }), 0.8); assert.equal(probeLaut('startmusik', undefined, { musik: 25 }), 0.25);
  let v = 0.4;
  p.umschalten('a', 'x', () => v); assert.equal(alle[0].volume, 0.4); assert.ok(alle[0].an);
  p.umschalten('b', 'y', () => v); assert.ok(!alle[0].an && alle[1].an, 'der erste hört auf'); assert.equal(p.aktiv, 'b');
  v = 0.9; p.nachstellen(); assert.equal(alle[1].volume, 0.9);
  p.umschalten('b', 'y', () => v); assert.equal(p.aktiv, null); assert.ok(!alle[1].an, 'zweiter Druck = Stopp');
  class Kontext { createGain() { const g = { gain: { value: 1 }, connect() {} }; gains.push(g); return g; } createMediaElementSource() { return { connect() {} }; } resume() { return Promise.resolve(); } }
  const ios = tonProbe({ Kontext, neuesAudio: () => Object.defineProperty(neuesAudio(), 'volume', { get: () => 1, set() {} }) });
  ios.umschalten('c', 'z', () => 0.3); assert.equal(gains[0].gain.value, 0.3);
});

test('Verwaltung: Töne anhören (Zuordnung, Musik), Stopp beim Reiterwechsel', { skip: !chromeDa, timeout: 120000 }, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, verwaltungLokal: true, optionen: {}, assetDir: assets() });
  s.einstellungenAnwenden({ toene: { entdeckt: { dateien: ['probe eins.wav'], laut: 40 } } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1100, hoehe: 800 });
    assert.ok(await V.warteBis(`!!document.querySelector('#ton-liste .ton')`, 30000), 'Zuordnung gebaut ' + JSON.stringify(V.fehler));
    await V.ev(`(() => { document.querySelector('nav button[data-seite=ton]').click(); })()`);
    const wahl = t => V.ev(`(() => { const w = document.querySelector('button.hoer[data-key=${t}]').closest('.ton').querySelector('select'); return { wert: w.value, namen: [...w.options].map(o => o.textContent) }; })()`);
    const w0 = await wahl('entdeckt'); assert.equal(w0.wert, 'eigen:probe eins.wav', 'alte Auswahl einer eigenen Datei bleibt gewählt'); assert.deepEqual(w0.namen.slice(-2), ['Probe eins', 'Probe zwei'], JSON.stringify(w0));
    // Audio-Elemente mitschreiben
    await V.ev(`(() => { window.__ton = []; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { __ton.push(this); return p.call(this); }; })()`);
    const druck = key => V.ev(`document.querySelector('button.hoer[data-key=${JSON.stringify(key)}]').click()`);
    await druck('entdeckt');
    assert.ok(await V.warteBis(`__ton[0] && !__ton[0].paused && __ton[0].currentTime > 0`, 15000), 'spielt ' + JSON.stringify(V.fehler));
    assert.ok(Math.abs(await V.ev('__ton[0].volume') - 0.4) < 0.01, 'Lautstärke der Zuordnung');
    assert.equal(await V.ev(`document.querySelector('button.hoer[aria-pressed=true]').textContent`), '■');
    assert.ok(w0.namen.some(n => /Aufnahme fehlt/.test(n)) && !w0.namen.includes('Monster-Schrei'), 'fehlende Aufnahmen: Vorgabe gekennzeichnet, Alternativen weg');
    await bild(V, 'verwaltung_ton');
    await druck('musik|probe-zwei.wav');
    assert.ok(await V.warteBis(`__ton.length === 2 && __ton[0].paused && !__ton[1].paused`, 10000), 'immer nur einer');
    assert.equal(await V.ev(`document.querySelectorAll('button.hoer[aria-pressed=true]').length`), 1);
    await V.ev(`document.querySelector('nav button[data-seite=level]').click()`);
    assert.equal(await V.ev('__ton[1].paused'), true, 'Reiterwechsel stoppt');
    assert.deepEqual(V.fehler, [], JSON.stringify(V.fehler));
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

// Fenster vollständig im Bild, Schließen-Knopf sichtbar und antippbar, Inhalt per Wischen bis zum Ende rollbar
async function pruefeFenster(A, B, H, name, karte, knopf, rollen) {
  await sleep(250);
  const lage = () => A.ev(`(() => { const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, k = document.querySelector('${karte}'), z = document.querySelector('${knopf}'), b = z.getBoundingClientRect(), o = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), s = document.querySelector('${rollen}');
    return { karte: r(k), knopf: r(z), trifft: z === o || z.contains(o), rest: s.scrollHeight - s.clientHeight - s.scrollTop, quer: s.scrollWidth - s.clientWidth, s: r(s) }; })()`);
  let l = await lage();
  const drin = q => q[0] >= -0.5 && q[1] >= -0.5 && q[2] <= B + 0.5 && q[3] <= H + 0.5;
  assert.ok(drin(l.karte), `${name}: Fenster im Bild ${l.karte}`); assert.ok(drin(l.knopf) && l.trifft, `${name}: Schließen-Knopf sichtbar ${l.knopf} ${l.trifft}`);
  await bild(A, `${name}_${B}x${H}`);
  const hatte = l.rest;
  for (let i = 0; i < 8 && l.rest > 1; i++) {   // mit dem Finger nach oben wischen (echte Berührung, kein scrollTo)
    const x = l.s[0] + 12, y = l.s[3] - 8, weg = Math.max(40, l.s[3] - l.s[1] - 16);
    await A.touch('touchStart', [{ x, y, id: 9 }]); for (let k = 1; k <= 10; k++) { await A.touch('touchMove', [{ x, y: y - weg * k / 10, id: 9 }]); await sleep(30); } await A.touch('touchEnd', []); await sleep(300); l = await lage();
  }
  assert.ok(l.rest <= 1, `${name}: bis zum Ende wischbar (Rest ${l.rest} von ${hatte})`); assert.ok(l.quer <= 1, `${name}: nichts ragt seitlich hinaus (${l.quer})`);
  assert.ok(l.trifft, `${name}: Knopf auch am Ende sichtbar`);
  if (hatte > 1) await bild(A, `${name}_${B}x${H}_unten`);
  return hatte;
}

for (const [B, H] of [[844, 390], [740, 360]]) test(`Querformat ${B} × ${H}: Start, Menü, Testmenü, Inventar, Fund, Chat, Quiz; Ton aus bei verdeckter Seite`, { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, assetDir: assets(), optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: `${B},${H}`, flags: FAKE_MIKRO });
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H });
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?name=Quer` });
    assert.ok(await A.warteBis('window.__bereit === true', 90000), 'Startseite ' + JSON.stringify(A.fehler));
    await pruefeFenster(A, B, H, 'start', '#start-form', '#start-knopf', '#start-form .rollen');
    await A.ev(`void __z3d.starten('Quer')`); assert.ok(await A.warteBis(`document.getElementById('start-knopf').classList.contains('loslegen')`, 90000), 'Loslegen'); await A.ev(`document.getElementById('start-knopf').click()`);   // 0.99.372: erst „Loslegen“ beendet starten()
    assert.ok(await A.warteBis('__z3d.wk && !!__z3d.netz.id && !!__z3d.sprache', 90000), 'Spiel läuft ' + JSON.stringify(A.fehler));

    server.einstellungenAnwenden({ musikLevel: { [LEVEL_KATALOG[0].id]: ['probe-zwei.wav'] } });
    assert.ok(await A.warteBis('!!__z3d.geraeusche.musik.el', 20000), 'Musik eingerichtet');

    await A.ev('__z3d.menue(true)');
    assert.ok(await pruefeFenster(A, B, H, 'menue', '#menu .karte', '#menu-weiter', '#menu-einst') > 1, 'Menü ist höher als der Bildschirm und rollt');
    await A.ev(`(() => { const m = document.getElementById('menu-su'); m.hidden = false; document.getElementById('menu').classList.add('su-an'); document.querySelector('.su-reiter [data-reiter="waffen"]').click(); })()`);
    await pruefeFenster(A, B, H, 'testmenue', '#menu .karte', '#menu-weiter', '#su-inhalt');
    assert.ok(await A.ev(`(() => { const e = [...document.querySelectorAll('#su-inhalt button')].filter(b => b.offsetParent).pop(); e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), s = document.querySelector('#su-inhalt').getBoundingClientRect(); return b.bottom <= s.bottom + 1 && b.top >= s.top - 1; })()`), 'letzter Testknopf erreichbar');
    await A.ev(`document.getElementById('menu').classList.remove('su-an')`);
    // Mausrad rollt im Menü (die Spielsteuerung fängt es dort nicht ab)
    assert.equal(await A.ev(`(() => { const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }); document.querySelector('#menu .rollen label').dispatchEvent(e); return e.defaultPrevented; })()`), false);
    await A.ev('__z3d.menue(false, true)');

    await A.ev(`(() => { const u = __z3d.ui; u.inv = { ...u.inv, max: 16, p: [['verband', 3], ['taschenlampe', 1]] }; u.umschalten(); u.auswahl = 0; u.zeichnen(); })()`);
    await pruefeFenster(A, B, H, 'inventar', '#inventar .karte', '#inv-zu', '#inventar .rollen');
    await A.ev('__z3d.ui.schliessen()');
    await A.ev(`__z3d.einst.fundAuto = false; __z3d.ui.aktualisieren = () => {}; __z3d.ui.fundEmpfangen({ id: 'x', art: 'schrank', name: 'Schrank', inhalt: Array.from({ length: 9 }, () => ['verband', 2]) })`);
    await pruefeFenster(A, B, H, 'fund', '#fund .karte', '#fund-zu', '#fund-liste');
    await A.ev('__z3d.ui.fundSchliessen()');
    await A.ev(`(() => { const c = __z3d.chat; c.oeffnen(false); for (let i = 0; i < 20; i++) c.anhaengen({ von: 'x', name: 'Mia', text: 'Nachricht ' + i, zeit: Date.now() }); document.getElementById('chatliste').scrollTop = 0; })()`);
    await pruefeFenster(A, B, H, 'chat', '#chat', '#chatzu', '#chatliste');
    assert.ok(await A.ev(`document.getElementById('chatsenden').getBoundingClientRect().bottom <= innerHeight`), 'Eingabezeile sichtbar');
    await A.ev('__z3d.chat.schliessen()');
    await A.ev(`__z3d.quizUi.zeigen({ id: 'q', thema: 'Krisenvorsorge', zeit: 60, bonus: 1, frage: 'Wie viel Trinkwasser sollte man je Person und Tag mindestens als Vorrat einplanen, wenn die Versorgung ausfällt?', antworten: ['Etwa einen halben Liter, der Rest kommt aus der Nahrung', 'Rund zwei Liter zum Trinken und Kochen', 'Mindestens zehn Liter, auch zum Waschen der Kleidung'] })`);
    await pruefeFenster(A, B, H, 'quiz', '#quiz .karte', '#quiz-zu', '#quiz .karte');
    await A.ev(`__z3d.quizUi.ergebnis({ id: 'q', richtig: false, index: 1, loesung: 'Rund zwei Liter zum Trinken und Kochen', link: 'https://example.org' })`);
    await pruefeFenster(A, B, H, 'quiz_ergebnis', '#quiz .karte', '#quiz-weiter', '#quiz .karte');
    await A.ev(`(() => { __z3d.quizUi.schliessen(); __z3d.netz.ereignis.aufgaben([1, 2, 3].map(i => ({ id: 'a' + i, sym: '📦', text: 'Vorräte im Lager am Ortsrand sichern', f: i, z: 5, ort: [10, 10] }))); })()`); await sleep(1800);
    assert.ok(await A.ev(`(() => { const b = document.getElementById('aufgaben').getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; })()`), 'Aufgabenliste vollständig im Bild');
    await bild(A, `aufgaben_hud_${B}x${H}`);

    // Verdeckt: alles stumm, Spiel läuft weiter; zurück: wieder an
    const sicht = s => A.ev(`(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${s}' }); document.dispatchEvent(new Event('visibilitychange')); })()`);
    const stand = () => A.ev(`(() => { const t = __z3d.ton, g = __z3d.geraeusche; return { bereit: t.bereit, ac: t.listener.context.state, laut: t.listener.gain.gain.value, musik: g.musik.el.muted, spielt: t.spiele('schuss_pistole', [0, 1, 0]), netz: !!__z3d.netz.id }; })()`);
    await sicht('hidden'); await sleep(300); const aus = await stand();
    assert.deepEqual([aus.bereit, aus.musik, aus.spielt, aus.netz, aus.ac], [false, true, false, true, 'suspended'], JSON.stringify(aus));   // seit 0.95.0 wird der Ton verdeckt ganz angehalten
    await A.ev('__z3d.ton.lautstaerke(0.7)'); await sleep(200); assert.equal((await stand()).ac, 'suspended', 'Lautstärkeregler hebt die Ruhe nicht auf');
    await sicht('visible'); await sleep(400); const an = await stand();
    assert.deepEqual([an.bereit, an.musik, an.spielt, an.ac], [true, false, true, 'running'], JSON.stringify(an)); assert.ok(Math.abs(an.laut - 0.7) < 0.05, 'Lautstärke wieder da: ' + an.laut);
    assert.deepEqual(A.fehler.filter(f => !/favicon|404.*hriday-talur-dominion-ccby3\.mp3/.test(f)), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
