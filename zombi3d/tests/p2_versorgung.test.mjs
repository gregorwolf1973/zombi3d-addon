// P2.3 Durst und Hunger: Verbrauch 60/90 min (Ausdauer langsamer), Folgen wie im 2D-Spiel, Trinken/Essen, Einstellungen, Bots, Warnton; im Browser die Anzeige zum Antippen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { Lauf } from '../server/spieler.mjs';
import { staerkenSetzen } from '../server/staerken.mjs';
import { verbrauchen, versorgen, besterPlatz, versorgungSchritt, SU_MINDEST } from '../server/versorgung.mjs';
import { neustartSpieler } from '../server/leben.mjs';
import { spielstandSichern, spielstandLaden, spielstandLoeschen } from '../server/spielstand.mjs';
import { willNehmen, versorgen as botVersorgen } from '../server/botkampf.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';
import { warnTakt, WARN_AB } from '../client/versorgungui.mjs';
import { TON_VORGABE, TON_IDS } from '../gemeinsam/toene.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const lauf = held => { const l = new Lauf({ x: 0, z: 0, blick: 0 }, 0); if (held) staerkenSetzen(l, held, true); return l; };
const EINST = { an: true, durstMin: 60, hungerMin: 90 };
const raumMit = (...laeufe) => { const meld = []; return { meld, raum: { einst: { versorgung: EINST }, lauf: new Map(laeufe.map((l, i) => ['s' + i, l])), state: { spieler: new Map() }, broadcast: (a, t) => meld.push(t), clientSenden() {} } }; };

test('Verbrauch: Durst in 60, Hunger in 90 Minuten leer; Ausdauer 4 = 40 % langsamer; Vorgaben und Verwaltung', () => {
  const a = lauf(); for (let i = 0; i < 3600; i++) verbrauchen(a, 1, EINST); assert.ok(a.durst < 1e-6); assert.ok(Math.abs(a.hunger - 100 / 3) < 1e-6);
  const j = lauf('rb_sanitaeter'); verbrauchen(j, 3600, EINST); assert.ok(Math.abs(j.durst - 40) < 1e-6);
  assert.deepEqual(laufzeit(grundwerte()).versorgung, { an: true, durstMin: 60, hungerMin: 90 });
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).versorgung.an, false);
  assert.deepEqual(laufzeit(vonOptionen({ versorgung: true, durst_minuten: 30, hunger_minuten: 45 })).versorgung, { an: true, durstMin: 30, hungerMin: 45 });
});

test('Leer: 0,25 Leben je Sekunde bis zum Boden; Bots, Vertretungen und abgemeldete Figuren nicht; Unverwundbare nie unter 30 %; Neustart füllt auf', () => {
  const m = lauf(), bot = lauf(), weg = lauf(), su = lauf(); m.durst = 0; bot.durst = 0; bot.bot = {}; weg.durst = 50; weg.verwaist = 1; su.durst = 0; su.suUnsterblich = true;
  const { raum, meld } = raumMit(m, bot, weg, su);
  for (let i = 0; i < 100; i++) versorgungSchritt(raum, 1);
  assert.ok(Math.abs(m.lp - 75) < 1e-6, 'lp ' + m.lp); assert.equal(bot.lp, 100); assert.equal(weg.durst, 50); assert.equal(su.durst, SU_MINDEST); assert.equal(su.lp, 100);
  for (let i = 0; i < 301; i++) versorgungSchritt(raum, 1);
  assert.equal(m.unten, true); assert.ok(meld.some(t => /Durst/.test(t)));
  neustartSpieler(m, { x: 0, z: 0, blick: 0 }); assert.equal(m.durst, 100); assert.equal(m.hunger, 100);
  const aus = lauf(); aus.durst = 5; versorgungSchritt({ ...raum, einst: { versorgung: { ...EINST, an: false } }, lauf: new Map([['a', aus]]) }, 100); assert.equal(aus.durst, 5);
});

test('Trinken und Essen: passende Wahl, nichts verschwenden; Spielstand behält Werte (mindestens 20 %)', () => {
  const l = lauf(); l.inv.hinzu('riegel', 2); l.inv.hinzu('konserve', 1); l.inv.hinzu('wasser', 1);
  assert.equal(versorgen(l, 'durst').text, 'Du bist nicht durstig'); assert.equal(l.inv.zaehle('wasser'), 1);
  l.durst = 30; assert.equal(versorgen(l, 'durst').ok, true); assert.equal(l.durst, 75); assert.equal(l.inv.zaehle('wasser'), 0);
  assert.equal(versorgen(l, 'durst').text, 'Du hast nichts zu trinken');
  l.hunger = 70; assert.equal(l.inv.plaetze[besterPlatz(l, 'hunger')].id, 'riegel', 'wenig Hunger: Riegel');
  l.hunger = 20; versorgen(l, 'hunger'); assert.equal(l.hunger, 65); assert.equal(l.inv.zaehle('konserve'), 0);
  spielstandLoeschen(); l.durst = 3; spielstandSichern('Wer', l); const n = lauf(); spielstandLaden('wer', n); assert.equal(n.durst, 20); assert.equal(n.hunger, 65);
});

test('Bots trinken und essen selbst und nehmen Vorräte mit; Warnton wie im 2D-Spiel (erst nach 6 s, dann alle 22–30 s)', () => {
  const l = lauf(); l.durst = 20; l.hunger = 80; l.inv.hinzu('wasser', 2); l.inv.hinzu('konserve', 1);
  botVersorgen({ bots: { zeit: 5 }, einst: { spielart: 'zombies' } }, 'b', l, {}, 99); assert.equal(l.durst, 65); assert.equal(l.inv.zaehle('konserve'), 1, 'satt genug: Essen bleibt');
  const raum = { lauf: new Map() };   // (botVersorgen oben braucht seit 0.96.0 auch die Spielart)
  assert.equal(willNehmen(raum, lauf(), 'wasser', 'kuehlschrank'), 2); assert.equal(willNehmen(raum, lauf(), 'konserve', 'safekiste'), 0); const h = lauf(); h.hunger = 30; assert.equal(willNehmen(raum, h, 'konserve', 'safekiste'), 1);
  const z = {}, t = []; for (let i = 0; i < 900; i++) if (warnTakt(z, WARN_AB - 1, 0.1, true, () => 0.5)) t.push((i + 1) / 10);
  assert.ok(Math.abs(t[0] - 6) < 0.2 && Math.abs(t[1] - t[0] - 26) < 0.2, String(t)); assert.equal(warnTakt(z, 80, 100, true), false);
  // 18.12.: neue Durst-Rufe, mitgeliefert (durst_frau.ogg / durst_mann.ogg)
  for (const id of ['durstFrau', 'durstMann']) { assert.ok(TON_IDS.includes(id)); assert.match(TON_VORGABE[id].dateien[0], /^durst_(frau|mann)\.ogg$/); }
});

test('Im Spiel: Anzeige am Handy quer antippen trinkt, Taste B isst, abschaltbar', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, versorgung: true } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '740,360' });
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: 740, hoehe: 360 });
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: 740, height: 360, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?auto=1&name=D&figur=kai` });
    assert.ok(await A.warteBis('window.__z3d?.versorgungUi?.an === true', 90000), JSON.stringify(A.fehler));
    const r = [...SpielRaum.alle].at(-1), l = r.lauf.get(await A.ev('__z3d.netz.id'));
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); l.durst = 40; l.hunger = 50; l.inv.hinzu('wasser', 2); l.inv.hinzu('konserve', 1);
    assert.ok(await A.warteBis(`document.querySelector('#v-durst .v-vorrat').textContent === '×2' && document.querySelector('#v-durst .v-zahl').textContent === '40 %'`, 20000), 'Anzeige');
    const lage = await A.ev(`(() => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
      const o = document.querySelector('#v-durst').getBoundingClientRect(), tref = document.elementFromPoint(o.left + o.width / 2, o.top + o.height / 2);
      return { d: r('#v-durst'), h: r('#v-hunger'), lp: r('#lp'), trifft: document.getElementById('v-durst').contains(tref) }; })()`);
    assert.ok(lage.trifft && lage.d.l >= 0 && lage.h.r <= 740 && lage.d.h >= 22 && lage.d.b <= lage.lp.t + 1, JSON.stringify(lage));
    await A.touch('touchStart', [{ x: lage.d.l + lage.d.w / 2, y: lage.d.t + lage.d.h / 2 }]); await warte(60); await A.touch('touchEnd', []);
    assert.ok(await bis(() => l.durst > 80 && l.inv.zaehle('wasser') === 1), 'getrunken: ' + l.durst);
    await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }))`); assert.ok(await bis(() => l.inv.zaehle('konserve') === 0 && l.hunger > 90), 'gegessen');
    server.einstellungenAnwenden({ versorgung: { an: false } });
    assert.ok(await A.warteBis(`document.getElementById('versorgung').hidden`, 10000)); assert.equal(l.durst, 100);
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
