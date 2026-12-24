// Kleine Chrome-DevTools-Hilfe (Headless-Chrome starten, Seite steuern, Screenshots). Genutzt von figuren_konvertieren.mjs und pruefen_browser.mjs.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));
export const FAKE_MIKRO = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];   // Mikrofon ohne Nachfrage, Piepton als Signal

// Startet Chrome headless auf eigenem Debug-Port; gibt { prozess, port, gpu, beenden } zurück. Nur den eigenen Prozess beenden!
// Mit GPU (Vorgabe, wenn /dev/dri/renderD128 existiert: AMD-iGPU über ANGLE/Vulkan, ein Vielfaches schneller als Software); ZOMBI3D_SOFTWARE=1 oder gpu: false erzwingt den Software-Renderer (SwiftShader).
export async function chromeStarten({ port = 9555, profil = mkdtempSync(path.join(process.env.TMPDIR || tmpdir(), 'zombi3d-chrome-')), groesse = '1280,720', gpu = process.env.ZOMBI3D_SOFTWARE !== '1' && existsSync('/dev/dri/renderD128'), flags = [] } = {}) {   // flags: zusätzliche Chrome-Schalter (z. B. künstliches Mikrofon: FAKE_MIKRO)
  const grafik = gpu ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  const prozess = spawn('google-chrome', ['--headless=new', ...grafik, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, `--window-size=${groesse}`, ...flags, 'about:blank'], { stdio: 'ignore' });
  // Wächter: endet das Prüfskript (auch per kill -9, Zeitlimit oder Absturz), beendet er Chrome und löscht das Wegwerf-Profil.
  // Ohne ihn blieben verwaiste Headless-Chromes mit je 1–2 GB RAM liegen (5.12.2026: neun Stück, 18 GB samt Swap).
  spawn('sh', ['-c', 'while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 3; done; kill "$2" 2>/dev/null; sleep 2; kill -9 "$2" 2>/dev/null; case "$3" in */zombi3d-chrome-*) rm -rf "$3";; esac',
    'chrome-waechter', String(process.pid), String(prozess.pid), profil], { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await sleep(250); } }
  return { prozess, port, gpu, beenden: () => { try { prozess.kill(); } catch { /* schon beendet */ } } };
}

// Neuen Tab öffnen und verbinden: { rufe, ev, shot, warteBis, fehler, logs, schliessen }
export async function tabOeffnen(port, url, { breite = 1280, hoehe = 720, dpr = 1 } = {}) {
  const ziel = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(ziel.webSocketDebuggerUrl);
  let id = 0; const offen = new Map(), fehler = [], logs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && offen.has(m.id)) { offen.get(m.id)(m); offen.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') fehler.push('Ausnahme: ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 400));
    else if (m.method === 'Runtime.consoleAPICalled') { const t = m.params.args.map(a => a.value ?? a.description).join(' '); (m.params.type === 'error' ? fehler : logs).push(m.params.type + ': ' + t.slice(0, 300)); }
    else if (m.method === 'Page.javascriptDialogOpening') ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));   // „Seite verlassen?“ (beforeunload, 0.23.1) und alert/confirm nie hängen lassen
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') fehler.push('Log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  await new Promise(r => { ws.onopen = r; });
  const rufe = (method, params = {}) => new Promise(r => { const i = ++id; offen.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async ausdruck => { const r = (await rufe('Runtime.evaluate', { expression: ausdruck, returnByValue: true, awaitPromise: true })).result; if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'Fehler'); return r?.result?.value; };
  await rufe('Runtime.enable'); await rufe('Log.enable'); await rufe('Page.enable');
  await rufe('Emulation.setDeviceMetricsOverride', { width: breite, height: hoehe, deviceScaleFactor: dpr, mobile: false });
  await rufe('Page.navigate', { url });
  // Berührungen (Input.dispatchTouchEvent): punkte = [{ x, y, id }] – alle Finger, die gerade aufliegen; art touchStart | touchMove | touchEnd
  const touch = (art, punkte = []) => rufe('Input.dispatchTouchEvent', { type: art, touchPoints: punkte.map(p => ({ x: p.x, y: p.y, id: p.id ?? 0, radiusX: 8, radiusY: 8, force: 1 })) });
  return {
    rufe, ev, fehler, logs, touch,
    touchAn: () => rufe('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }),
    shot: async datei => { const r = await rufe('Page.captureScreenshot', { format: 'png' }); writeFileSync(datei, Buffer.from(r.result.data, 'base64')); },
    // 23.12. Mit ?auto ist die Netz-Id schon da, während der Startbildschirm noch offen ist (0.99.372: Welt schwingt dahinter ein) – Tasten gingen dann ins Leere. Wer auf die Id wartet, meint „im Spiel“.
    warteBis: async (ausdruck, ms = 120000) => { if (/[?&]auto\b/.test(url) && /netz\??\.id/.test(ausdruck)) ausdruck = `(${ausdruck}) && document.getElementById('start')?.hidden !== false`; const ende = Date.now() + ms; while (Date.now() < ende) { try { if (await ev(ausdruck)) return true; } catch { /* Seite lädt noch */ } await sleep(300); } return false; },
    schliessen: async () => { try { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${ziel.id}`); } catch { /* egal */ } },
  };
}
