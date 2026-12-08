// Bildschirmfoto großer Büsche und Bäume am Hang (client/pflanzen.mjs, Fußhöhe): sucht die Büsche mit der größten Hangneigung unter dem Fuß, stellt die Figur davor und
// fotografiert aus niedriger Kamera. Aufruf: node tools/pruefen_busch.mjs [vorher|nachher]   Umgebung: WURZEL (Paket, Vorgabe ../zombi3d), SICHT_DIR, PORT (Vorgabe 2661)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const hier = import.meta.dirname, WURZEL = path.resolve(process.env.WURZEL || path.join(hier, '..', 'zombi3d')), ZUSATZ = process.argv[2] || 'nachher';
const DIR = process.env.SICHT_DIR || path.join(hier, '../../zombi3d-quellen/pruefbilder-busch'), PORT = +(process.env.PORT || 2661), sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(DIR, { recursive: true });
const { starte } = await import(pathToFileURL(path.join(WURZEL, 'server/index.mjs')).href), { SpielRaum } = await import(pathToFileURL(path.join(WURZEL, 'server/raum.mjs')).href);
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20 });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus`);
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000)) throw new Error('Spiel startet nicht ' + JSON.stringify(A.fehler.slice(0, 4)));
  const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), welt = raum.welt, kol = welt.kollision, g = welt.gelaende;
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const d = JSON.parse(fs.readFileSync(path.join(WURZEL, 'client/welt/pflanzen.json')));
  // Hangneigung unter dem Fuß: Höhe in der Mitte minus tiefster Punkt im Umkreis 0,45 m · Skala
  const kand = d.p.filter(e => /^Bush_Common/.test(d.arten[e[2]]) && e[3] > 1.0).map(([x, z, a, s]) => { let m = g.hoeheAn(x, z), o = m; for (let k = 0; k < 8; k++) { const h = g.hoeheAn(x + Math.cos(k * Math.PI / 4) * 0.45 * s, z + Math.sin(k * Math.PI / 4) * 0.45 * s); m = Math.min(m, h); o = Math.max(o, h); } return { x, z, s, hang: o - m, schweb: g.hoeheAn(x, z) - m }; })
    .filter(b => !kol.blockiert(b.x + 2.2, b.z, 0.5) && !kol.blockiert(b.x + 4, b.z, 0.5) && (process.env.FLACH ? b.s > 1.2 : true)).sort((a, b) => process.env.FLACH ? a.hang - b.hang : b.hang - a.hang);
  console.log('Büsche über 1,0 Skala:', kand.length, 'steilste Hänge (m):', kand.slice(0, 5).map(b => b.hang.toFixed(2)).join(' '));
  const NEIGUNG = +(process.env.NEIGUNG ?? 0.02), frames = (n = 4) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  for (const [n, b] of kand.slice(0, +(process.env.ANZAHL || 3)).entries()) {
    l.x = b.x + 2.6; l.z = b.z; l.ebene = 0; l.queue.length = 0;
    await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${b.x + 2.6}, __z3d.netz.vor.z - ${b.z}) < 1.5`, 15000);
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.PI / 2 + 0.25; s.pitch = ${NEIGUNG}; s.abstand = 2.4; })()`); await sleep(2500); await frames(6);
    const aus = path.join(DIR, `busch${n + 1}_${ZUSATZ}.png`); await A.shot(aus); console.log(aus, `Hang ${b.hang.toFixed(2)} m, Skala ${b.s}, Schweben (alt) ${b.schweb.toFixed(2)} m`);
  }
  await A.schliessen();
} catch (e) { console.error(e); } finally { chrome.beenden(); await server?.schliessen?.(); process.exit(0); }
