// Sichtprüfung Paket P2: Heldenwahl in mehreren Größen, HUD mit Durst/Hunger, Inventar und Fundfenster. Bilder nach ZIEL (Vorgabe ../zombi3d-quellen/pruefbilder-p2).
// Aufruf: ASSET_DIR=… node tools/pruefen_p2.mjs [start] [spiel]
import fs from 'node:fs'; import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const ZIEL = process.env.ZIEL || (process.env.HOME + '/code/zombi3d-quellen/pruefbilder-p2'), teile = process.argv.slice(2), will = t => !teile.length || teile.includes(t);
const PORT = +(process.env.PORT || 2651), sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(ZIEL, { recursive: true });
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, versorgung: true, faehigkeiten: true, vorraete: true } });
const chrome = await chromeStarten({ port: PORT + 1000 });
const url = q => `http://127.0.0.1:${PORT}/index.html${q}`;
try {
  if (will('start')) for (const [name, b, h, touch, q] of [['pc', 1280, 720, false, ''], ['handy_844', 844, 390, true, '?figur=greta'], ['handy_740', 740, 360, true, '?figur=jonas'], ['hochkant', 390, 844, true, '']]) {
    const t = await tabOeffnen(chrome.port, 'about:blank', { breite: b, hoehe: h }); if (touch) await t.touchAn();
    await t.rufe('Page.navigate', { url: url(q) });
    await t.warteBis('window.__bereit === true && !!window.__z3d.heldenWahl', 90000); await t.ev(`__z3d.heldenWahl.gruppe('frauen')`); await t.warteBis('window.__z3d.heldenWahl.buehne.name !== null', 90000); await sleep(1200);
    const m = await t.ev(`(() => { const r = id => { const q = document.querySelector(id).getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)]; }; return { knopf: r('#start-knopf'), name: r('#start-name'), canvas: r('#held-3d'), liste: r('#start-helden'), geladen: Object.keys(__z3d.heldenDaten) }; })()`);
    console.log(name, JSON.stringify(m), t.fehler.filter(f => !/favicon/.test(f)).slice(0, 2).join(' | '));
    await t.shot(path.join(ZIEL, `start_${name}.png`)); await t.schliessen();
  }
  if (will('spiel')) await (await import('./pruefen_p2_spiel.mjs').catch(() => ({ default: async () => {} }))).default({ chrome, url, tabOeffnen, SpielRaum, ZIEL, sleep });
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }
