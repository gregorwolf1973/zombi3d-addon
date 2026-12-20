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

// 19.12. Windows: Chrome/Edge übersetzen die Shader standardmäßig über Direct3D11 – auf Gregors Radeon 780M 2 Minuten (2 Shader je ~2 min), mit Vulkan 3–8 s.
// Darum startet der Starter Edge (oder Chrome) mit --use-angle=vulkan in einem eigenen Spielfenster und eigenem Profil (sonst übernähme ein schon offener
// Browser den Aufruf und der Schalter wirkte nicht). Ohne Vulkan-Treiber (vulkan-1.dll fehlt), ohne Edge/Chrome oder mit GEFECHT3D_VULKAN=0: normaler Browser.
function vulkanBrowser() {
  if (process.platform !== 'win32' || process.env.GEFECHT3D_VULKAN === '0' || fs.existsSync(path.join(daten, 'ohne-vulkan.txt'))) return null;
  const sys = process.env.SystemRoot || 'C:\\Windows';
  if (!fs.existsSync(path.join(sys, 'System32', 'vulkan-1.dll'))) return null;
  const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const kandidaten = [...pf.map(p => path.join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe')), ...pf.map(p => path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe'))];
  return kandidaten.find(k => fs.existsSync(k)) ?? null;
}
function oeffnen(url) {
  const exe = vulkanBrowser();
  if (exe) try {
    const p = spawn(exe, ['--use-angle=vulkan', `--user-data-dir=${path.join(daten, 'browser')}`, `--app=${url}`, '--start-maximized', '--no-first-run', '--no-default-browser-check'],
      { detached: true, stdio: 'ignore' });
    p.on('error', () => oeffnenNormal(url)); p.unref();
    console.log(`Spielfenster: ${path.basename(exe)} mit Vulkan-Grafik (abschalten: Datei ${path.join(daten, 'ohne-vulkan.txt')} anlegen)`);
    return;
  } catch { /* weiter mit dem normalen Browser */ }
  oeffnenNormal(url);
}
function oeffnenNormal(url) {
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
