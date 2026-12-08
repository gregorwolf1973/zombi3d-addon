// Bildschirmfotos der zerbrochenen Fahrzeugscheiben (client/scheibenrisse.mjs) mit headless Chrome. Aufruf: node tools/scheiben_ansicht.mjs <Ordner> [art] [stufen] [kameras,...] [zoom]
// Beispiel: node tools/scheiben_ansicht.mjs /tmp/scheiben opel 0,1,2,3 seite,front,heck,schraeg 2.2   (je Stufe und Kamera ein Bild <art>_<kamera>_s<stufe>.png)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.resolve(process.env.WURZEL || path.join(hier, '..', 'zombi3d')), [ordner = '.', art = 'opel', stufen = '0,1,2,3', kameras = 'seite,front,heck,schraeg', zoom = '1', seiten = '15'] = process.argv.slice(2);
const PORT = +(process.env.ANSICHT_PORT || 2698), CDP = PORT + 1000, TYPEN = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript' };
fs.mkdirSync(ordner, { recursive: true });
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]), f = u === '/scheiben_ansicht.html' ? path.join(hier, 'scheiben_ansicht.html') : path.join(wurzel, u);
  if (!f.startsWith(wurzel) && !f.startsWith(hier) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPEN[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: CDP });
try {
  for (const cam of kameras.split(',')) for (const st of stufen.split(',')) {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/scheiben_ansicht.html?art=${art}&stufen=${st}&cam=${cam}&zoom=${zoom}&seiten=${seiten}${process.env.DEBUG ? '&debug=1' : ''}`, { breite: 1600, hoehe: 700 });
    const ok = await A.warteBis('window.__fertig === true', 60000); await new Promise(r => setTimeout(r, 300));
    const aus = path.join(ordner, `${art}_${cam}_s${st}.png`); await A.shot(aus); console.log(ok ? 'ok' : 'Zeitüberschreitung', aus, A.fehler.slice(0, 3));
    await A.schliessen();
  }
} finally { chrome.beenden(); srv.close(); }
