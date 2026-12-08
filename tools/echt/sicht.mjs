// Rendert Standbilder einer GLB per headless Chrome (sicht.html). Aufruf: node sicht.mjs <glb> <aufnahmen.json> [anim.glb]
// aufnahmen.json: [{ aus: 'bild.png', clip, t, pos: [x,y,z], ziel: [x,y,z], fov, punkte: [[x,y,z,r,farbe]], skelett, dreh: { Knochen: [ax,ay,az,grad] } }, …]; Port per SICHT_PORT (Vorgabe 2741).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from '../cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), [glb, liste, anim] = process.argv.slice(2), PORT = +(process.env.SICHT_PORT || 2741), [B, H] = (process.env.SICHT_GROESSE || '900,900').split(',').map(Number);
const dat = { '/glb': path.resolve(glb), '/anim': anim ? path.resolve(anim) : null };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); let f;
  if (u === '/sicht.html') f = path.join(hier, 'sicht.html'); else if (u.startsWith('/lib/')) f = path.join(hier, '../../zombi3d/client', u); else f = dat[u];
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') || f.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000, groesse: `${B},${H}` });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/sicht.html?g=/glb${anim ? '&a=/anim' : ''}`, { breite: B, hoehe: H });
  if (!await A.warteBis('window.__fertig === true', 90000)) console.log('Zeitüberschreitung', A.fehler.slice(0, 3));
  for (const o of JSON.parse(fs.readFileSync(liste, 'utf8'))) { const r = await A.ev(`window.zeig(${JSON.stringify(o)})`); await new Promise(r => setTimeout(r, 120)); await A.shot(o.aus); if (r !== 'ok') console.log(o.aus, r); }
  const f = A.fehler.filter(x => !/favicon/.test(x)); if (f.length) console.log(f.slice(0, 3));
  await A.schliessen();
} finally { chrome.beenden(); srv.close(); }
