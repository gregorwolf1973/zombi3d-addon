// Rendert GLB-Dateien per headless Chrome (ansicht.html) zu PNG. Aufruf: node ansicht.mjs <aus.png> <glb[,glb…]> [clip] [t] [cam] [abstand] [zoom] [hy]
// Die GLB werden unter /glb/<Dateiname> über einen kleinen lokalen Server (Port 2599) ausgeliefert; /lib = client/lib.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from '../cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), [aus, glbs, clip = '', t = '0', cam = 'front', abstand = '1.4', zoom = '1', hy = '0.95', rot = '0'] = process.argv.slice(2);
const dateien = glbs.split(',').map(f => path.resolve(f)), PORT = +(process.env.ANSICHT_PORT || 2599), CDP = PORT + 1000;
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); let f;
  if (u === '/ansicht.html') f = path.join(hier, 'ansicht.html'); else if (u.startsWith('/lib/')) f = path.join(hier, '../../zombi3d/client', u); else if (u.startsWith('/glb/')) f = dateien.find(d => path.basename(d) === path.basename(u));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') || f.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/ansicht.html?g=${dateien.map(d => '/glb/' + path.basename(d)).join(',')}&clip=${clip}&t=${t}&cam=${cam}&abstand=${abstand}&zoom=${zoom}&hy=${hy}&rot=${rot}`, { breite: 1600, hoehe: 700 });
  const ok = await A.warteBis('window.__fertig === true', 60000); await new Promise(r => setTimeout(r, 300));
  await A.shot(aus); console.log(ok ? 'ok' : 'Zeitüberschreitung', (await A.ev('window.__fehl')) ?? '', A.fehler.slice(0, 3));
  await A.schliessen();
} finally { chrome.beenden(); srv.close(); }
