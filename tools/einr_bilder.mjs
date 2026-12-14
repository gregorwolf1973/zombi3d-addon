// Prüfbilder Einrichtungen (client/einrichtungen.mjs, Feuerwehr, Rathaus, Kaufhaus, Klinkerhaus): ein Lauf, alle Ansichten. Aufruf: node tools/einr_bilder.mjs [Name…]
// Umgebung: BILD_DIR, PORT. Ansichten: Kamera = Punkt in der Fassadenebene (art, s nach rechts, ab von der Wand, y über Boden) oder Weltpunkt (x, z).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'abwechslung'), PORT = +(process.env.PORT || 3250);
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// [Name, Art, [s, ab, höhe über Boden] Kamera, [s, ab, höhe] Ziel]
const ANSICHTEN = [
  ['fw_front', 'fw', [14, 26, 1.7], [14, 0, 4]], ['fw_eingang', 'fw', [3, 12, 1.7], [0, 0, 3.2]], ['fw_turm', 'fw', [24, 30, 1.7], [30, 0, 13]], ['fw_tore', 'fw', [22, 14, 1.7], [18, 0, 4]],
  ['rh_front', 'rh', [10, 20, 1.7], [10, 0, 7]], ['rh_nah', 'rh', [12, 8, 1.7], [14, 0, 5]], ['rh_ecke', 'rh', [-14, 14, 1.7], [-4, 0, 7]],
  ['platz_a', 'xy', [-325, 508, 1.7], [-345, 488, 2]], ['platz_b', 'xy', [-345, 505, 1.7], [-325, 480, 2]], ['platz_c', 'xy', [-340, 466, 1.7], [-345, 500, 2]],
  ['platz_luft', 'xy', [-352, 540, 70], [-352, 480, 0]],
  ['kh_front', 'kh', [20, 22, 1.7], [20, 0, 5]], ['kh_nah', 'kh', [14, 7, 1.7], [18, 0, 2.5]],
  ['bk_front', 'bk', [0, 14, 1.7], [0, 0, 4]], ['bk_fern', 'bk', [0, 48, 4], [0, 0, 6]], ['bk_nah', 'bk', [-1, 6, 1.7], [0, 0, 2.5]],
];
const nur = process.argv.slice(2);
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9; if (r.gegner) r.gegner.t = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  console.log('Orte', await A.ev('__z3d.einrichtungen.orte.map(o => o.art).join()'));
  let letzte = '';
  for (const [name, art, k, z] of ANSICHTEN) {
    if (nur.length && !nur.includes(name)) continue;
    const pt = async ([a, b, c], k0) => art === 'xy' ? [a, c, b] : JSON.parse(await A.ev(`JSON.stringify((() => { const o = __z3d.einrichtungen.orte.find(o => o.art === '${art}'); const [x, , z] = o.F.P(${a}, ${b}, 0); return [x, __z3d.gelaende.terrainAn(x, z) + ${c}, z]; })())`));
    const K = await pt(k), Z = await pt(z);
    if (letzte !== art) { la.x = Z[0]; la.z = Z[2]; la.ebene = 0; la.queue.length = 0; letzte = art; await sleep(6000); }
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${K[0]}, ${K[1]}, ${K[2]}); c.lookAt(${Z[0]}, ${Z[1]}, ${Z[2]}); })()`);
    await sleep(2200); await A.shot(path.join(DIR, `einr_${name}.png`)); console.log('Bild', name);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
