// Prüfbilder Reihenhäuser (Wand-Shader, Dachdinge, Hauseingang): ein Lauf, alle Ansichten. Aufruf: node tools/reihen_bilder.mjs [Name…]
// Umgebung: BILD_DIR, PORT, PREFIX.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'reihen'), PORT = +(process.env.PORT || 3250);
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Ansichten: [Name, Kamera [x, z, Höhe über Boden], Ziel [x, z, Höhe über Boden]]
const ANSICHTEN = [
  ['fussweg_1', [401.5, 583.3, 1.7], [401.5 + 0.26 * 20, 583.3 + 0.96 * 20, 3]], ['fussweg_9', [401.5, 583.3, 9], [401.5 + 0.26 * 20, 583.3 + 0.96 * 20, 3]],
  ['wohnstr_1', [-434.6, 345.5, 1.7], [-434.6 + 0.53 * 20, 345.5 + 0.85 * 20, 3]], ['wohnstr_9', [-434.6, 345.5, 9], [-434.6 + 0.53 * 20, 345.5 + 0.85 * 20, 3]],
];
// Reihen aus gemeinsam/reihenhaus.mjs: Mitte m, Blick entlang -vorn aus d Metern Abstand
for (const [n, mx, mz, vx, vz] of [['rC', -634.1, 144.7, 0.97, -0.23], ['rE', -583.2, 225.4, 0.29, 0.96], ['rF', -338.3, 561.2, -0.52, 0.86], ['rG', 17.7, 622.3, 0.99, -0.12]]) {
  ANSICHTEN.push([n + '_1', [mx + vx * 15, mz + vz * 15, 1.7], [mx, mz, 3.5]], [n + '_9', [mx + vx * 26, mz + vz * 26, 12], [mx, mz, 3]]);
}
ANSICHTEN.push(['dach_rC', [-634.1 + 0.97 * 22, 144.7 - 0.23 * 22, 17], [-634.1, 144.7, 7]], ['dach_rF', [-338.3 - 0.52 * 22, 561.2 + 0.86 * 22, 17], [-338.3, 561.2, 7]], ['dach_fussweg', [401.5, 583.3, 16], [401.5 + 0.26 * 14, 583.3 + 0.96 * 14, 6]]);
const PREFIX = process.env.PREFIX || 'a_';
const nur = process.argv.slice(2);
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9; if (r.gegner) r.gegner.t = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  let letzte = null;
  for (const [name, k, z] of ANSICHTEN) {
    if (nur.length && !nur.includes(name)) continue;
    const g = (x, zz, h) => A.ev(`__z3d.gelaende.terrainAn(${x}, ${zz}) + ${h}`);
    const K = [k[0], await g(k[0], k[1], k[2]), k[1]], Z = [z[0], await g(z[0], z[1], z[2]), z[1]];
    if (!letzte || Math.hypot(letzte[0] - k[0], letzte[1] - k[1]) > 30) { la.x = Z[0]; la.z = Z[2]; la.ebene = 0; la.queue.length = 0; letzte = k; await sleep(7000); }
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${K[0]}, ${K[1]}, ${K[2]}); c.lookAt(${Z[0]}, ${Z[1]}, ${Z[2]}); })()`);
    await sleep(2500); await A.shot(path.join(DIR, `${PREFIX}${name}.png`)); console.log('Bild', name);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
