// Gefecht3D – Starter der PC-Fassung (tools/pc_paket.py legt ihn ins Paket). Startet den Spielserver, öffnet den Browser und zeigt die Adressen für Mitspieler.
// Spielstände und Einstellungen liegen im Benutzerordner (Windows: %APPDATA%\Gefecht3D, Linux: ~/.local/share/gefecht3d) und bleiben bei Updates erhalten.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const daten = process.platform === 'win32' ? path.join(process.env.APPDATA || os.homedir(), 'Gefecht3D')
  : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'gefecht3d');
fs.mkdirSync(daten, { recursive: true });
const port = Number(process.env.PORT) || 2567;
Object.assign(process.env, { ZOMBI3D_PC: '1', NODE_ENV: 'production', PORT: String(port), ZOMBI3D_EINSTELLUNGEN: process.env.ZOMBI3D_EINSTELLUNGEN || path.join(daten, 'einstellungen.json') });
{   // erster Start: Vorgabe-Einstellungen des Pakets übernehmen (tools/pc_paket.py --ha-einstellungen); danach gelten die eigenen Änderungen
  const eigen = process.env.ZOMBI3D_EINSTELLUNGEN, vorgabe = path.join(HIER, 'vorgabe-einstellungen.json');
  if (!fs.existsSync(eigen) && fs.existsSync(vorgabe)) fs.copyFileSync(vorgabe, eigen);
}
const adresse = `http://localhost:${port}`;

function oeffnen(url) {
  try {
    const p = process.platform === 'win32' ? spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true })
      : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' });
    p.on('error', () => console.log(`Bitte im Browser öffnen: ${url}`)); p.unref();
  } catch { console.log(`Bitte im Browser öffnen: ${url}`); }
}
const belegt = () => new Promise(r => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); r(true); }); s.once('error', () => r(false)); });

console.log('Gefecht3D startet … (dieses Fenster offen lassen – Schließen beendet das Spiel)\n');
if (await belegt()) {
  console.log(`Port ${port} ist schon belegt – läuft Gefecht3D bereits? Der Browser öffnet ${adresse}.`);
  oeffnen(adresse);
} else {
  process.on('unhandledRejection', e => console.error('Fehler:', e?.message ?? e));
  const { starte } = await import(pathToFileURL(path.join(HIER, 'spiel', 'server', 'index.mjs')).href);
  await starte();
  const lan = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => `http://${a.address}:${port}`);
  console.log(`\nGefecht3D läuft.\n  Spielen:        ${adresse}\n  Verwaltung:     ${adresse}/verwaltung.html  (nur an diesem PC)`);
  if (lan.length) console.log(`  Mitspieler im eigenen Netz öffnen:  ${lan.join('  oder  ')}`);
  console.log(`  Spielstände:    ${daten}\n`);
  oeffnen(adresse);
}
