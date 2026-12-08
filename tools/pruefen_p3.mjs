// Sichtprüfung P3 (Barrikade, Evakuierung, Punkte, Aufleveln): Prüfbilder am Handy quer (844×390, 740×360) und am Rechner, dazu Überschneidungen der neuen
// Anzeigen mit Knöpfen, Karte und Feuerknopf. Aufruf:  node tools/pruefen_p3.mjs   Umgebung: P3_DIR (Bildordner), PORT (Vorgabe 2641, Chrome PORT+1000).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.P3_DIR || path.join(hier, '..', 'bilder_p3'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2641), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 2, afk_sekunden: 0, versorgung: true, zeit_start: 15, zeit_anhalten: true, aufgaben: 2, faehigkeiten: true, vorraete: true,
  geheimnisse: { an: true }, barrikaden: { bots: false, dauer: 30 }, evakuierung: { aufgaben: 1, wartezeit: 16, einsteigezeit: 600, welle: 0, neuNach: 600 } } });
const chrome = await chromeStarten({ port: PORT + 1000 });
const NEU = ['evak', 'evak-knopf', 'punktestand', 't-klettern', 'kistenhinweis'];
const LAGE = `(() => { const aus = {}; for (const q of ['#hilfe', '#evak', '#evak-knopf', '#punktestand', '#geheimstand', '#kistenhinweis', '#uhr', '#hud', '#minikarte', '#aufgaben', '#t-stick', '#lp', '#v-durst', '#v-hunger', '#waffenhud', '#quelle', '#leiste button', '#touch button'])
  for (const e of document.querySelectorAll(q)) { const b = e.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]')) aus[e.id] = [b.left, b.top, b.right, b.bottom].map(Math.round); }
  return aus; })()`;
const maengel = [];
try {
  for (const [B, H, touch] of [[844, 390, true], [740, 360, true], [1280, 720, false]]) {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H }), name = `Pia${B}`;
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: touch }); if (touch) await A.touchAn();
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/?auto=1&name=${name}&sprache=aus&figur=susi${touch ? '&touch=1' : '&touch=0'}` });
    if (!(await A.warteBis('window.__z3d?.minikarte?.gezeichnet > 0 && !!__z3d.netz.id', 120000))) throw new Error('kein Spiel ' + JSON.stringify(A.fehler));
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')");
    const r = [...SpielRaum.alle][0], sid = await A.ev('__z3d.netz.id'), l = r.lauf.get(sid), T = r.barrikaden.tueren[0];
    l.suUnsterblich = false; l.schutzT = 1e9; r.zombies.nachschubAn = false; r.zombies.liste.clear();
    for (const [, b] of r.bots.botListe()) { b.schutzT = 1e9; }
    const setze = async (x, z, yaw, pitch = 0.35, abstand = 3.5) => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; })()`); await sleep(1800); };
    const bild = async (n, pruefen = true) => {
      await A.shot(path.join(DIR, `${n}_${B}x${H}.png`)); if (!pruefen) return;
      const lg = await A.ev(LAGE);
      for (const a of NEU) { const p = lg[a]; if (!p) continue;
        if (p[0] < 0 || p[1] < 0 || p[2] > B || p[3] > H) maengel.push(`${n} ${B}: ${a} ragt hinaus ${p}`);
        for (const [m, q] of Object.entries(lg)) if (m !== a && !(a + m).includes('evak-knopfevak') && !(a === 'evak' && m === 'evak-knopf') && !(a === 'evak-knopf' && m === 'evak') && p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]) maengel.push(`${n} ${B}: ${a} ${p} / ${m} ${q}`);
      }
    };
    const innen = (m, quer = 0) => [T.x - T.nx * m - T.nz * quer, T.z - T.nz * m + T.nx * quer];
    // 1 Barrikade bauen (innen), 2 von außen
    r.barrikaden.setzen(T, 55); r.welt.innen.setzeTuer(T.id, 1); l.inv.hinzu('bretter', 3);
    await setze(...innen(1.4), Math.atan2(-T.nx, -T.nz), 0.28, 3);
    await bild('1_barrikade_innen');
    await A.ev("__z3d.netz.senden2('barrikade')"); await sleep(900); await bild('2_bauen', false);
    l.aktion = null; await A.ev("document.getElementById('aktion').hidden = true; __z3d.ui.aktionT = null");
    r.barrikaden.setzen(T, 100);
    await setze(T.x + T.nx * 1.5, T.z + T.nz * 1.5, Math.atan2(T.nx, T.nz), 0.25, 3.5); await bild('3_barrikade_aussen');
    r.barrikaden.setzen(T, 0);
    // 4 Evakuierung: Funkruf, Warten, Anfahrt, Einsteigen
    r.evak.neuStart(); r.evak.erledigt = 1; await setze(...innen(5), 0.4); await sleep(700); await bild('4_funkruf');
    r.evak.starten(sid); await sleep(1500); await bild('5_warten');
    const o = r.evak.ort, w = o.w, seite = [o.x + Math.cos(w) * 7 - Math.sin(w) * 3, o.z - Math.sin(w) * 7 - Math.cos(w) * 3], yawBus = Math.atan2(seite[0] - o.x, seite[1] - o.z);
    await setze(...seite, yawBus, 0.3, 6);
    for (let i = 0; i < 100 && r.evak.phase !== 'anfahrt'; i++) await sleep(100);
    await sleep(4200); { const f = r.evak.fahrt; await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${Math.atan2(seite[0] - f.x, seite[1] - f.z) + 0.12}; s.pitch = 0.22; })()`); } await sleep(700); await bild('6_anfahrt', false);
    for (let i = 0; i < 200 && r.evak.phase !== 'einsteigen'; i++) await sleep(100);
    await setze(o.x + Math.cos(w) * 3, o.z - Math.sin(w) * 3, Math.atan2(Math.cos(w), -Math.sin(w)) + 0.5, 0.35, 8); await bild('7_einsteigen');
    // 8 Punkte und Fähigkeiten
    r.punkte.gib(sid, 900); r.punkte.gib(sid, 40, 'zombies', 4); await sleep(2500); await bild('8_punktestand');
    await A.ev("__z3d.punkte.umschalten(true)"); await sleep(900); await bild('9_faehigkeiten', false);
    const knopf = await A.ev("(() => { const k = document.querySelector('.ef-plus:not(:disabled)'); if (!k) return null; k.scrollIntoView({ block: 'nearest' }); const b = k.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.height]; })()");
    if (!knopf) maengel.push(`${B}: kein Plus-Knopf`); else {
      if (touch) { await A.touch('touchStart', [{ x: knopf[0], y: knopf[1], id: 4 }]); await sleep(60); await A.touch('touchEnd', []); } else await A.ev("document.querySelector('.ef-plus:not(:disabled)').click()");
      await sleep(900); const frei = r.erfahrung.stand(sid); if (!Object.values(frei.plus).some(Boolean)) maengel.push(`${B}: Plus-Knopf ohne Wirkung`);
    }
    await A.ev("document.querySelector('.reiter [data-seite=spiel]').click()"); await sleep(500); await bild('10_dieses_spiel', false);
    const zu = await A.ev("(() => { const b = document.getElementById('punkte-zu').getBoundingClientRect(); return [b.top, b.bottom]; })()"); if (zu[1] > H) maengel.push(`${B}: Schließen außerhalb ${zu}`);
    await A.ev("__z3d.punkte.umschalten(false)");
    // 11 Sieg
    r.evak.anBord(sid, l); for (let i = 0; i < 200 && r.evak.phase !== 'sieg'; i++) await sleep(200); await sleep(1500); await bild('11_sieg', false);
    if (!touch) {
      await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/?sprache=aus` }); await A.warteBis('window.__bereit === true', 90000); await sleep(1500);
      await A.ev("(() => { const d = document.getElementById('start-besten'); if (d) d.open = true; })()"); await sleep(300); await bild('12_startseite', false);
      await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/verwaltung.html` }); await sleep(2000); await A.ev("document.querySelector('[data-seite=spiel]').click(); window.scrollTo(0, 200)"); await sleep(500); await bild('13_verwaltung', false);
    }
    if (A.fehler.length) maengel.push(`${B}: Fehler ${JSON.stringify(A.fehler.slice(0, 4))}`);
    await A.schliessen();
    for (const [id] of [...r.lauf]) if (!r.lauf.get(id).bot) r.figurEntfernen(id);
    await sleep(1500);
  }
  console.log('MÄNGEL', maengel.length ? '\n' + maengel.join('\n') : 'keine');
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
