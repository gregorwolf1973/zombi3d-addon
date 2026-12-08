// Prüfwerkzeug Welt: Boden Luftbild/gezeichnet an mehreren Orten (Draufsicht und Spielsicht, Tag, Nacht, Taschenlampe), Straßenschilder und
// markante Gebäude, Karte; misst Zeichenaufrufe und Bildzeit. Headless-Chrome mit eigenem Profil.
// Aufruf:  node tools/pruefen_welt.mjs [boden|messen|schilder|karte]
// Umgebung: BILD_DIR (Bildordner), NUR (Orte mit Komma), PORT (Vorgabe 3150, Chrome PORT+20), GROESSE (BxH)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const MODUS = process.argv[2] || 'boden', DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'pruefbilder-welt'), NUR = process.env.NUR?.split(',') ?? null;
const PORT = +(process.env.PORT || 3150), [B, H] = (process.env.GROESSE || '1280x720').split('x').map(Number);
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Orte (x Ost, z Süd) und Blickrichtung der Spielsicht (yaw wie die Kamera: vorwärts = (−sin, −cos))
export const ORTE = {
  zebra: { x: -17, z: 28, yaw: 0.1, hoch: 42, text: 'Böhmerwaldstraße mit Zebrastreifen' },
  parkplatz: { x: -45, z: -108, yaw: 0.6, hoch: 60, text: 'Parkplatz und Märkte' },
  wohnen: { x: -130, z: 128, yaw: -1.5, hoch: 40, text: 'Wohnstraße mit Gehwegen' },
  park: { x: 118, z: 55, yaw: -0.8, hoch: 55, text: 'Johannisplatz: Wiese, Fußwege, Bäume' },
  kirche: { x: 160, z: 20, yaw: -1.2, hoch: 50, text: 'Kirche (Safehouse)' },
  wald: { x: 105, z: -62, yaw: 0.9, hoch: 40, text: 'Gehölz' },
};

const optionen = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true };
const server = await starte({ port: PORT, leise: true, optionen });
const chrome = await chromeStarten({ port: PORT + 20, groesse: `${B},${H}`, flags: MODUS === 'messen' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus`, { breite: B, hoehe: H });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = n => A.shot(path.join(DIR, n + '.png'));
  const orte = Object.entries(ORTE).filter(([n]) => !NUR || NUR.includes(n));
  const stellen = async (o, { pitch = 0.3, abstand = 7 } = {}) => {
    let { x, z } = o; const kol = r.welt.kollision;
    suche: for (let d = 0; d < 12; d += 0.5) for (let w = 0; w < 6.28; w += 0.5) if (!kol.blockiert(o.x + Math.sin(w) * d, o.z + Math.cos(w) * d, 0.5)) { x = o.x + Math.sin(w) * d; z = o.z + Math.cos(w) * d; break suche; }
    la.x = x; la.z = z; la.ebene = 0; la.queue.length = 0;
    await A.ev(`(() => { __z3d.kameraFrei = false; const s = __z3d.steuerung; s.egoModus = false; s.abstand = ${abstand}; s.yaw = ${o.yaw}; s.pitch = ${pitch}; })()`);
    await sleep(1600); await frames(3);
  };
  const oben = async o => {
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, y = T.gelaende.terrainAn(${o.x}, ${o.z}); T.kameraFrei = true; c.position.set(${o.x}, y + ${o.hoch}, ${o.z} + ${o.hoch} * 0.28); c.lookAt(${o.x}, y, ${o.z}); T.szene.scene.fog.near = 400; T.szene.scene.fog.far = 700; })()`);
    await sleep(500); await frames(4);
  };
  const boden = async art => { await A.ev(`__z3d.bodenWahl.setzen('${art}')`); await frames(3); };
  const zeit = async h => { await A.ev(`__z3d.tagNacht.festsetzen(${h})`); await sleep(1200); await frames(3); };
  const teile = await import('./pruefen_welt_teile.mjs');
  await teile[MODUS]({ A, r, la, orte, stellen, oben, boden, zeit, shot, frames, sleep, DIR, B, H, PORT, chrome });
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
