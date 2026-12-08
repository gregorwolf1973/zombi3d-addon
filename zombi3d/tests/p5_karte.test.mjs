// P5 Teil 3: Eckkarte – Drehung mit dem Blick, Rand und Nordzeiger; im echten Chrome: Desktop (M, Einstellungen) und Handy quer ohne Überschneidungen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { kartenPunkt, amRand, nordRichtung, sichtweite, zoomStufe, ZOOM, ZOOM_VORGABE, SICHT_KLEIN, SICHT_FAHRT, SICHT_GROSS, SICHT_MAX } from '../client/minikarte.mjs';
import { kartenZoomTaste } from '../client/steuerung.mjs';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.P5_BILDER;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nahe = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

test('Eckkarte rechnen: Blickrichtung zeigt nach oben, Rand, Nordzeiger', () => {
  const ich = { x: 10, z: 20 };
  for (const yaw of [0, Math.PI / 2, 2.3, -1.1]) {
    const vor = [-Math.sin(yaw), -Math.cos(yaw)], rechts = [Math.cos(yaw), -Math.sin(yaw)];
    assert.ok(nahe(kartenPunkt(10 + vor[0] * 5, 20 + vor[1] * 5, ich, yaw, 2), [0, -10]), 'vorne = oben ' + yaw);
    assert.ok(nahe(kartenPunkt(10 + rechts[0] * 5, 20 + rechts[1] * 5, ich, yaw, 2), [10, 0]), 'rechts = rechts ' + yaw);
    assert.ok(nahe(nordRichtung(yaw), kartenPunkt(10, 19, ich, yaw, 1)), 'Norden ' + yaw);
  }
  assert.deepEqual(amRand(3, -4, 10), { x: 3, y: -4, rand: false });
  assert.deepEqual(amRand(40, -20, 10), { x: 10, y: -5, rand: true });
});

test('Karten-Zoom rechnen: fünf Stufen, Vorgabe wie bisher, Tasten + und −', () => {
  assert.equal(ZOOM.length, 5); assert.equal(ZOOM[ZOOM_VORGABE], 1);
  for (const w of [undefined, null, 'x', NaN]) assert.equal(zoomStufe(w), ZOOM_VORGABE, String(w));
  assert.deepEqual([zoomStufe(-3), zoomStufe(0), zoomStufe('3'), zoomStufe(99)], [0, 0, 3, 4]);
  assert.deepEqual([sichtweite(false, false, 2), sichtweite(false, true, 2), sichtweite(true, false, 2)], [SICHT_KLEIN, SICHT_FAHRT, SICHT_GROSS]);
  for (const [gross, fahrt] of [[false, false], [false, true], [true, false]]) { const l = ZOOM.map((_, i) => sichtweite(gross, fahrt, i)); assert.deepEqual(l, [...new Set(l)].sort((a, b) => a - b), 'jede Stufe zeigt mehr'); assert.ok(l.at(-1) <= SICHT_MAX); }
  const t = (key, code, extra = {}) => kartenZoomTaste({ key, code, ...extra });
  assert.deepEqual([t('+', 'BracketRight'), t('+', 'NumpadAdd'), t('-', 'Slash'), t('-', 'NumpadSubtract'), t('m', 'KeyM'), t('+', 'Equal', { ctrlKey: true })], [-1, -1, 1, 1, 0, 0]);
});

const ueberlappt = `(() => { const k = document.getElementById('minikarte').getBoundingClientRect(), aus = [];
  for (const q of ['#hud', '#uhr', '#leiste button', '#aufgaben', '#t-rechts button', '#t-feuer', '#t-feuer2', '#t-stick', '#waffenhud', '#lp', '#fahrhud', '#quelle'])
    for (const e of document.querySelectorAll(q)) { const b = e.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && b.left < k.right && b.right > k.left && b.top < k.bottom && b.bottom > k.top) aus.push((e.id || q) + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round)); }
  return { aus, k: [k.left, k.top, k.right, k.bottom].map(Math.round), drin: k.left >= 0 && k.top >= 0 && k.right <= innerWidth && k.bottom <= innerHeight, b: k.width }; })()`;
const AUFGABEN = `__z3d.netz.ereignis.aufgaben([1, 2, 3].map(i => ({ id: 'a' + i, sym: ['📦', '🔧', '🚑'][i - 1], text: 'Vorräte im Lager am Ortsrand sichern', f: i, z: 5, ort: [__z3d.netz.vor.x + [18, -30, 400][i - 1], __z3d.netz.vor.z + [-22, 14, 90][i - 1]] })))`;
for (const [B, H, touch] of [[1280, 720, false], [844, 390, true], [740, 360, true]]) test(`Eckkarte ${B} × ${H}${touch ? ' Touch' : ''}`, { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: `${B},${H}` });
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H });
    if (touch) { await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn(); }
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?auto&name=Karte&sprache=aus&touch=${touch ? 1 : 0}` });
    assert.ok(await A.warteBis('window.__z3d?.minikarte?.gezeichnet > 0 && !!__z3d.netz.id', 90000), 'Karte gezeichnet ' + JSON.stringify(A.fehler));
    await A.ev(AUFGABEN);
    await A.ev(`(() => { __z3d.steuerung.yaw = 0.9; })()`); await sleep(2500);
    const z = await A.ev('__z3d.minikarte.zuletzt');
    assert.equal(z.safe, true); assert.equal(z.aufgaben, 3); assert.ok(z.fahrzeuge >= 0);
    let l = await A.ev(ueberlappt);
    assert.ok(l.drin, 'im Bild ' + l.k); assert.deepEqual(l.aus.filter(a => touch || !/^quelle/.test(a)), [], 'keine Überschneidung ' + l.k);
    if (BILDER) await A.shot(`${BILDER}/karte_${B}x${H}.png`);
    if (!touch) {
      const taste = () => A.ev(`(() => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'KeyM', bubbles: true })); })()`);
      await taste(); await sleep(600);
      assert.equal(await A.ev('__z3d.minikarte.gross'), true, 'M vergrößert');
      l = await A.ev(ueberlappt); assert.ok(l.drin && l.b > 500, 'groß im Bild ' + l.k);
      if (BILDER) await A.shot(`${BILDER}/karte_${B}x${H}_gross.png`);
      await taste(); assert.equal(await A.ev('__z3d.minikarte.gross'), false, 'M schließt');
      // Zoom: Tasten, Knöpfe, Mausrad über der Karte; Strg + Mausrad und Rad daneben ändern die Karte nicht
      const stand = () => A.ev('[__z3d.minikarte.stufe, __z3d.minikarte.sicht, __z3d.einst.kartenZoom, JSON.parse(localStorage.getItem("zombi3d.einstellungen")).kartenZoom, __z3d.minikarte.gross]');
      const drueck = (key, code) => A.ev(`(() => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { key: '${key}', code: '${code}', bubbles: true })); })()`);
      await drueck('+', 'BracketRight'); await sleep(600); assert.deepEqual(await stand(), [1, SICHT_KLEIN * ZOOM[1], 1, 1, false]);
      await drueck('-', 'NumpadSubtract'); await drueck('-', 'Slash'); await sleep(600); assert.deepEqual((await stand()).slice(0, 2), [3, SICHT_KLEIN * ZOOM[3]]);
      const knopf = a => A.ev(`(() => { const r = document.querySelector('#minikarte .kartenzoom.${a}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; })()`);
      const maus = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(500); };
      const plus = await knopf('plus'); assert.ok(plus[2] >= 24, 'Knopf sichtbar');
      for (let i = 0; i < 6; i++) await maus(plus[0], plus[1]);
      assert.deepEqual(await stand(), [0, SICHT_KLEIN * ZOOM[0], 0, 0, false], 'Knopf zoomt, vergrößert nicht');
      assert.equal(await A.ev(`document.querySelector('#minikarte .kartenzoom.plus').disabled`), true);
      const minus = await knopf('minus'); await maus(minus[0], minus[1]); assert.equal((await stand())[0], 1);
      const rad = (x, y, deltaY, modifiers = 0) => A.rufe('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers });
      l = await A.ev(ueberlappt); assert.ok(l.b < 200, 'wieder klein ' + l.k);
      await rad(l.k[0] + 60, l.k[1] + 60, 100); await sleep(400);
      const nachRad = (await stand())[0]; assert.equal(nachRad, 2, 'Mausrad über der Karte: weiter'); await rad(l.k[0] + 60, l.k[1] + 60, 100, 2); await rad(B / 2, H / 2, 100); await sleep(500);
      assert.equal((await stand())[0], nachRad, 'Strg + Rad und Rad neben der Karte zoomen die Karte nicht');
      assert.equal(await A.ev(`(() => { document.body.classList.add('mausgefangen'); const d = getComputedStyle(document.querySelector('#minikarte .kartenzoom')).display; document.body.classList.remove('mausgefangen'); return d; })()`), 'none', 'bei gefangener Maus ausgeblendet');
      // Einstellungen wie im 2D-Spiel: gezeichnete Karte, deckend
      await A.ev(`(() => { for (const [id, v] of [['menu-kartenbild', 'karte'], ['menu-kartendeck', '1']]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); } })()`); await sleep(900);
      assert.deepEqual(await A.ev(`[__z3d.minikarte.modus, __z3d.einst.kartenDeck, getComputedStyle(document.getElementById('minikarte')).opacity]`), ['karte', 1, '1']);
      if (BILDER) await A.shot(`${BILDER}/karte_${B}x${H}_gezeichnet.png`);
    } else {
      const mitte = [(l.k[0] + l.k[2]) / 2, (l.k[1] + l.k[3]) / 2];
      const tippen = async (x, y) => { await A.touch('touchStart', [{ x, y, id: 3 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(600); };
      await tippen(...mitte); assert.equal(await A.ev('__z3d.minikarte.gross'), true, 'Antippen vergrößert');
      l = await A.ev(ueberlappt); assert.ok(l.drin && l.b > H - 80, 'groß im Bild ' + l.k);   // E17: am schmalen Handy etwas kleiner, damit die Knöpfe rechts frei bleiben
      if (BILDER) await A.shot(`${BILDER}/karte_${B}x${H}_gross.png`);
      await tippen(B / 2, H / 2); assert.equal(await A.ev('__z3d.minikarte.gross'), false, 'Antippen schließt');
      // Zoom: zwei Finger auf der Karte (auseinander = näher) und die Knöpfe; beides vergrößert die Karte nicht
      const stufe = () => A.ev('[__z3d.minikarte.stufe, __z3d.minikarte.gross]');
      const kneifen = async (von, nach) => { const p = d => [{ x: mitte[0] - d / 2, y: mitte[1] - 12, id: 5 }, { x: mitte[0] + d / 2, y: mitte[1] - 12, id: 6 }];
        await A.touch('touchStart', p(von).slice(0, 1)); await A.touch('touchStart', p(von)); for (let i = 1; i <= 8; i++) await A.touch('touchMove', p(von + (nach - von) * i / 8)); await A.touch('touchEnd', []); await sleep(500); };
      await kneifen(30, 70); const nah = await stufe(); assert.ok(nah[0] < 2 && nah[1] === false, 'auseinander = näher ' + nah);
      await kneifen(76, 22); const fern = await stufe(); assert.ok(fern[0] > nah[0] && fern[1] === false, 'zusammen = weiter ' + fern);
      for (const [art, d] of [['plus', -1], ['minus', 1]]) {
        const [x, y, breit] = await A.ev(`(() => { const r = document.querySelector('#minikarte .kartenzoom.${art}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; })()`), vor = (await stufe())[0];
        assert.ok(breit >= 30, 'Daumengröße'); await tippen(x, y); assert.deepEqual(await stufe(), [vor + d, false], art);
      }
      // im Fahrzeug (Fahr-Anzeige und -Knöpfe) ebenfalls frei
      // Spielschleife blendet die Anzeige sonst gleich wieder aus: Lage in derselben Auswertung messen, für das Bild festhalten
      await A.ev(`(() => { const h = document.getElementById('fahrhud'), text = { 'fahr-name': 'Polizeiwagen', 'fahr-tempo': '48 km/h', 'fahr-stufe': 'Tempo 2', 'fahr-waffe': 'Blaulicht an · Radio aus', 'fahr-platz': 'Fahrer' };
        window.__pruefFahrt = () => { document.body.classList.add('faehrt'); h.hidden = false; for (const [id, t] of Object.entries(text)) document.getElementById(id).textContent = t; };
        const takt = () => { __pruefFahrt(); requestAnimationFrame(takt); }; takt(); })()`); await sleep(500);
      const f = await A.ev(`(() => { __pruefFahrt(); return { ...${ueberlappt}, hud: document.getElementById('fahrhud').getBoundingClientRect().width }; })()`);
      assert.ok(f.hud > 100, 'Fahr-Anzeige sichtbar');
      if (BILDER) await A.shot(`${BILDER}/karte_${B}x${H}_fahrt.png`);
      assert.deepEqual(f.aus.filter(a => !/^quelle/.test(a)), [], 'im Fahrzeug frei ' + f.k);
    }
    assert.deepEqual(A.fehler.filter(x => !/favicon/.test(x)), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
