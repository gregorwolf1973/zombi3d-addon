// Standbilder der Menschen mit dem Zeichencode des Spiels (Seite menschen_sicht.html). Aufruf: node tools/menschen_sicht.mjs <aufnahmen.json>   (SICHT_PORT 2871, SICHT_GROESSE 1600,900)
// aufnahmen.json: [{ aus: 'bild.png', figuren: [{ typ, farbe, zombie (0…1), clip, t (Anteil des Clips), x, z, dreh, fern }], pos: [x,y,z], ziel: [x,y,z], fov }, …]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), spiel = path.join(hier, '../zombi3d');
const PORT = +(process.env.SICHT_PORT || 2871), [B, H] = (process.env.SICHT_GROESSE || '1600,900').split(',').map(Number);
const srv = http.createServer((req, res) => {
  const u = path.posix.normalize(decodeURIComponent(req.url.split('?')[0]));
  const f = u === '/menschen_sicht.html' ? path.join(hier, u) : path.join(spiel, u.startsWith('/gemeinsam/') ? '' : 'client', u);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : /\.m?js$/.test(f) ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000, groesse: `${B},${H}` });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/menschen_sicht.html`, { breite: B, hoehe: H });
  if (!await A.warteBis('window.__fertig === true', 60000)) console.log('Zeitüberschreitung', A.fehler.slice(0, 3));
  for (const o of JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))) { const r = await A.ev(`window.zeig(${JSON.stringify(o)})`); await new Promise(r => setTimeout(r, 80)); await A.shot(o.aus); if (r !== 'ok') console.log(o.aus, r); }
  const f = A.fehler.filter(x => !/favicon/.test(x)); if (f.length) console.log(f.slice(0, 5));
  await A.schliessen();
} finally { chrome.beenden(); srv.close(); }
