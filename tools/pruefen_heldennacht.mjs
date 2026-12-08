// Sichtprüfung Helden bei Tag und Nacht (E15, VRoid-Material): alle Helden in einer Reihe vor der Kamera, dazu die Heldenvorschau der Startseite. Eigener Server (Port 2615), Chrome (9615).
// Bilder nach HELD_DIR (Standard bilder_helden/) mit Vorsatz HELD_VOR; gibt die mittlere Helligkeit je Held aus. Aufruf: node tools/pruefen_heldennacht.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.HELD_DIR || path.join(hier, '..', 'bilder_helden'), VOR = process.env.HELD_VOR || ''; fs.mkdirSync(DIR, { recursive: true });
const HELDEN = ['susi', 'ronny', 'mia', 'kai', 'finn', 'nora', 'lea', 'romy', 'jana', 'jonas'];
const PORT = 2615, CDP = 9615, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
const bild = async (A, name) => { const s = await A.rufe('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(path.join(DIR, `${VOR}${name}.jpg`), Buffer.from(s.result.data, 'base64')); };
try {
  const S = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?sprache=aus`, { breite: 1500, hoehe: 640 });
  await S.warteBis('window.__bereit === true', 180000); await sleep(8000); await bild(S, 'vorschau'); await S.schliessen();
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Anna&figur=jana&sprache=aus`, { breite: 1280, hoehe: 480 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000); await sleep(1500);
  await A.ev(`(async () => { const T = __z3d, { Figur, figurLaden } = await import('./figur.mjs'), f = T.eigene.gruppe.position, c = T.szene.kamera;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; document.head.append(st);
    T.kameraFrei = true; T.eigene.sichtbar(false); const reihe = window.__reihe = [];
    for (const [i, n] of ${JSON.stringify(HELDEN)}.entries()) { const g = new Figur(await figurLaden(n), '', T.waffenModelle), x = f.x + (i - 4.5) * 0.85, z = f.z - 5;
      g.setzePose(x, f.y, z, 0); g.mixer?.update(0.4); T.szene.scene.add(g.gruppe); reihe.push(g); g.sichtbar(true); }
    c.position.set(f.x, f.y + 1.25, f.z - 1.0); c.fov = 42; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 0.95, f.z - 5);
    const L = T.lampen.slots[0].licht, Spot = L.constructor, lampe = window.__lampe = new Spot(L.color, 0, L.distance, 0.75, L.penumbra, L.decay); lampe.position.set(f.x, f.y + 1.4, f.z - 0.8); lampe.target.position.set(f.x, f.y + 1, f.z - 5); T.szene.scene.add(lampe, lampe.target); lampe.target.updateMatrixWorld();
    const blitz = window.__blitz = new (T.sfx.licht.constructor)(0xffc57a, 0, 16, 1.6); blitz.position.set(f.x - 1.5, f.y + 1.4, f.z - 3.8); T.szene.scene.add(blitz); })()`);
  for (const [name, stunde, lampe, blitz] of [['tag', 13, 0, 0], ['abend', 19.6, 0, 0], ['nacht', 23.5, 0, 0], ['nacht_lampe', 23.5, 6, 0], ['nacht_feuer', 23.5, 0, 12]]) {
    await A.ev(`(() => { __z3d.tagNacht.festsetzen(${stunde}); __lampe.intensity = ${lampe}; __blitz.intensity = ${blitz}; })()`); await sleep(2000); await bild(A, name);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }
