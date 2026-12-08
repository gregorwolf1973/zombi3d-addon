// Verwaltung im echten Chrome hinter einem nachgestellten HA-Ingress: die Seite liegt unter einem Unterpfad, alles außerhalb gibt 404.
// Fehler in 0.25.0: ein Import „../gemeinsam/…“ führte aus dem Pfad heraus, das Skript startete nicht und nichts ließ sich anklicken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const PFAD = '/api/hassio_ingress/probe';

test('Verwaltung unter dem Ingress-Pfad: Skript startet, Reiter lassen sich anklicken, nichts fehlt', { skip: !chromeDa, timeout: 120000 }, async () => {
  const port = await freierPort(), vorne = await freierPort(), cdp = await freierPort();
  const server = await starte({ port, leise: true, verwaltungLokal: true });
  const daneben = [];
  const ingress = http.createServer((req, res) => {
    if (!req.url.startsWith(PFAD + '/')) { daneben.push(req.url); res.writeHead(404); return res.end(); }
    const weiter = http.request({ host: '127.0.0.1', port, method: req.method, path: req.url.slice(PFAD.length), headers: req.headers }, a => { res.writeHead(a.statusCode, a.headers); a.pipe(res); });
    req.pipe(weiter);
  });
  await new Promise(r => ingress.listen(vorne, '127.0.0.1', r));
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${vorne}${PFAD}/verwaltung.html`);
    assert.ok(await A.warteBis('!!document.querySelector("nav button")?.onclick', 30000), 'Skript läuft: ' + A.fehler.join(' | '));
    const wechsel = await A.ev(`(() => { const k = [...document.querySelectorAll('nav button')].find(b => b.getAttribute('aria-selected') !== 'true'), vor = document.querySelector('section:not([hidden])'); k.click(); return k.getAttribute('aria-selected') === 'true' && document.querySelector('section:not([hidden])') !== vor; })()`);
    assert.ok(wechsel, 'Reiter wechselt');
    assert.deepEqual(daneben.filter(u => !/favicon/.test(u)), [], 'keine Abrufe außerhalb des Ingress-Pfads');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)), [], 'keine Fehler im Browser');
  } finally { chrome.beenden(); ingress.closeAllConnections(); ingress.close(); await server.gracefullyShutdown(false).catch(() => {}); }
});
