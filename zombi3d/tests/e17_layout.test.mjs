// E17: Handy quer (Touch) – Karte, Aufgabenliste, Infokasten und Fahr-Anzeige verdecken weder Knöpfe noch Stick; rechts unten bleibt zum Zielen frei. Bilder mit E17_BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.E17_BILDER; if (BILDER) fs.mkdirSync(BILDER, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AUFGABEN = `__z3d.netz.ereignis.aufgaben([['📦', 'Durchsucht 3 Koffer und Taschen an den Bushaltestellen'], ['🔧', 'Repariert den Generator am Feuerwehrhaus'], ['🚑', 'Bringt den Rettungswagen zum Safehouse']].map(([sym, text], i) => ({ id: 'a' + i, sym, text, f: i, z: 12, ort: [__z3d.netz.vor.x + [18, -30, 400][i], __z3d.netz.vor.z + [-22, 14, 90][i]] })))`;
// sichtbare Rechtecke (auch #sprecher usw. leer = 0 breit) als { name: [l, t, r, b] }
const LAGE = `(() => { const aus = {}; for (const q of ['#hud', '#uhr', '#minikarte', '#aufgaben', '#t-stick', '#lp', '#v-durst', '#v-hunger', '#fahrhud', '#waffenhud', '#quelle', '#leiste button', '#touch button'])
  for (const e of document.querySelectorAll(q)) { const b = e.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') aus[e.id] = [b.left, b.top, b.right, b.bottom].map(Math.round); }
  return aus; })()`;
const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function frei(l, namen, B, H, wann) {
  for (const n of namen) {
    const r = l[n]; assert.ok(r, `${wann}: ${n} sichtbar`); assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= B && r[3] <= H, `${wann}: ${n} im Bild ${r}`);
    for (const [m, s] of Object.entries(l)) if (m !== n) assert.ok(!schneidet(r, s), `${wann}: ${n} ${r} verdeckt ${m} ${s}`);
  }
}

for (const [B, H] of [[844, 390], [740, 360]]) test(`E17 Handy quer ${B} × ${H}`, { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, versorgung: true, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: `${B},${H}` });
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H });
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?auto&name=Handy&sprache=aus&touch=1&info=1` });   // 0.64.0: die FPS-Zeile (#hud) ist sonst ausgeblendet (F3); &info=1 prüft ihren Platz weiter mit
    assert.ok(await A.warteBis('window.__z3d?.minikarte?.gezeichnet > 0 && !!__z3d.netz.id', 90000), 'Spiel läuft ' + JSON.stringify(A.fehler));
    await A.ev(AUFGABEN); await sleep(2500);
    const bild = async name => { if (BILDER) await A.shot(`${BILDER}/${name}_${B}x${H}.png`); };
    const mitte = r => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
    const tippen = async ([x, y]) => { await A.touch('touchStart', [{ x, y, id: 3 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(500); };

    await bild('1_zu_fuss');
    let l = await A.ev(LAGE); assert.ok(l['t-feuer2'], 'zweiter Feuerknopf an');
    assert.ok(l.waffenhud, 'Munition sichtbar'); frei(l, ['minikarte', 'aufgaben', 'hud', 'uhr', 'lp'], B, H, 'zu Fuß');
    for (const n of ['minikarte', 'aufgaben', 'hud']) assert.ok(l[n][2] < B / 2 && l[n][3] < H * 0.6, `${n} oben links: ${l[n]}`);

    await tippen(mitte(l.aufgaben)); assert.equal(await A.ev(`document.getElementById('aufgaben').classList.contains('offen')`), true, 'Liste ausgeklappt');
    await bild('2_liste_offen');
    const o = (await A.ev(LAGE)); assert.ok(o.aufgaben[2] < B / 2 && o.aufgaben[3] <= H, 'ausgeklappt links vom Fadenkreuz: ' + o.aufgaben);
    await tippen(mitte((await A.ev(LAGE)).aufgaben)); assert.equal(await A.ev(`document.getElementById('aufgaben').classList.contains('offen')`), false, 'Liste eingeklappt');

    // große Karte: Zielknöpfe rechts und Feuerknöpfe bleiben frei; ein Tipp schließt, auch mit dem zweiten Finger (Daumen hält den Stick)
    await tippen(mitte(l.minikarte)); assert.equal(await A.ev('__z3d.minikarte.gross'), true);
    await bild('3_karte_gross');
    const g = await A.ev(LAGE), rechts = Object.keys(g).filter(n => /^t-(feuer|e$|zielen|nachladen|waffe|verband)|sprachknopf/.test(n));
    assert.ok(rechts.length >= 6); for (const n of rechts) assert.ok(!schneidet(g.minikarte, g[n]), `große Karte frei von ${n}: ${g.minikarte} / ${g[n]}`);
    const [x, y] = mitte(g.minikarte), stick = { x: 100, y: H - 80, id: 1 };
    await A.touch('touchStart', [stick]); await A.touch('touchStart', [stick, { x, y, id: 2 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(300);
    assert.equal(await A.ev('__z3d.minikarte.gross'), false, 'zweiter Finger schließt');   // der zweite Zeiger löst kein click aus, die Karte hört auf pointerup

    // vom Spieler verschobener Knopf in die Kartenecke: er liegt oben und bleibt bedienbar
    const obenauf = await A.ev(`(() => { const k = document.getElementById('t-feuer'), m = document.getElementById('minikarte').getBoundingClientRect(), r = k.getBoundingClientRect(); __z3d.touch.versatzSetzen(k, { x: m.left - r.left, y: m.top - r.top });
      const n = k.getBoundingClientRect(), aus = document.elementFromPoint(n.left + n.width / 2, n.top + n.height / 2)?.id; __z3d.touch.lageAnwenden(); return aus; })()`);
    assert.equal(obenauf, 't-feuer');

    // Fahrt: Fahr-Anzeige zweizeilig, nichts verdeckt (Spielschleife blendet sie sonst aus: Bild für Bild festhalten)
    await A.ev(`(() => { const h = document.getElementById('fahrhud'), text = { 'fahr-name': 'Rettungswagen', 'fahr-tempo': 'R 128 km/h', 'fahr-stufe': 'Stufe max', 'fahr-waffe': 'Blaulicht an · Radio aus', 'fahr-platz': 'Beifahrer · 4 an Bord' };
      window.__pruefFahrt = () => { document.body.classList.add('faehrt'); h.hidden = false; for (const [id, t] of Object.entries(text)) document.getElementById(id).textContent = t; };
      const takt = () => { __pruefFahrt(); requestAnimationFrame(takt); }; takt(); })()`); await sleep(600);
    const f = await A.ev(`(() => { __pruefFahrt(); return ${LAGE}; })()`);
    await bild('4_fahrt');
    frei(f, ['fahrhud', 'minikarte', 'aufgaben', 'hud', 'lp'], B, H, 'Fahrt');
    assert.ok(f.fahrhud[3] - f.fahrhud[1] <= 50, 'höchstens zwei Zeilen: ' + f.fahrhud);
    assert.deepEqual(A.fehler.filter(x => !/favicon/.test(x)), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
