// Inventarbilder zombi3d/client/grafik/dinge/<id>.webp (128 × 128, durchsichtig). Quelle sind die Gegenstands-Icons des 2D-Spiels desselben Autors (zombies-addon,
// client/grafik/dinge.webp + dinge.json: mit Google Gemini für das Spiel erzeugt, siehe CREDITS.md); dazu Kennzeichen (Munitionsart, rotes Kreuz) und ein selbst
// gezeichneter Schalldämpfer. Aufruf: node tools/dinge_bilder.mjs [Pfad zum grafik-Ordner des 2D-Spiels] [Kontrollbild.png]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), ziel = path.join(hier, '..', 'zombi3d', 'client', 'grafik', 'dinge');
const quelle = process.argv[2] || path.join(hier, '..', '..', 'zombies-addon', 'zombies', 'client', 'grafik');
const PORT = +(process.env.PORT || 2645);
// Gegenstand hier → [Name im 2D-Bogen, Zusatz]
const BILDER = {
  pistole: ['pistole'], gewehr: ['gewehr'], schrot: ['schrotflinte'], messer: ['messer'], schlaeger: ['schlaeger'], faust: ['faust'],
  mun_pistole: ['munition', { text: '9 mm', farbe: '#c9902f' }], mun_gewehr: ['munition', { text: 'GEWEHR', farbe: '#4f7d3a' }], mun_schrot: ['munition', { text: 'SCHROT', farbe: '#b3342b' }],
  verband: ['verband'], medikit: ['spritze', { kreuz: true }], wasser: ['wasser'], konserve: ['essen'], riegel: ['schokoriegel'], bretter: ['bretter'],
  rucksack: ['trekking'], taschenlampe: ['taschenlampe'], funkgeraet: ['funkgeraet'], autoschluessel: ['autoschluessel'], benzin: ['m_diesel'],
  schalldaempfer: [null],
};
const SEITE = `<!doctype html><meta charset="utf-8"><body style="margin:0;padding:10px;background:#1b2733;font:12px sans-serif;color:#fff;display:flex;flex-wrap:wrap;gap:8px"><script type="module">
const liste = await (await fetch('/dinge.json')).json(), bogen = new Image(); bogen.src = '/dinge.webp'; await bogen.decode();
const aus = {};
for (const [id, [name, z]] of Object.entries(${JSON.stringify(BILDER)})) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.lineJoin = 'round';
  if (name) { const p = liste.dinge[name]; if (!p) { console.error('fehlt im Bogen: ' + name); continue; } g.drawImage(bogen, p[0], p[1], liste.feld, liste.feld, 0, 0, 128, 128); }
  else {   // Schalldämpfer: schräges Rohr mit Rillen und dunkler Kontur, im Stil der übrigen Bilder
    g.translate(64, 64); g.rotate(-Math.PI / 5);
    const v = g.createLinearGradient(0, -17, 0, 17); v.addColorStop(0, '#8a9096'); v.addColorStop(0.35, '#565c63'); v.addColorStop(1, '#23272b');
    g.fillStyle = v; g.strokeStyle = '#15181b'; g.lineWidth = 4; g.beginPath(); g.roundRect(-48, -17, 96, 34, 8); g.fill(); g.stroke();
    for (const x of [-30, -20, -10, 30]) { g.beginPath(); g.moveTo(x, -16); g.lineTo(x, 16); g.lineWidth = 3; g.stroke(); }
    g.fillStyle = '#3a3f45'; g.beginPath(); g.roundRect(-58, -9, 11, 18, 2); g.fill(); g.lineWidth = 3; g.stroke();
    g.fillStyle = '#0b0c0e'; g.beginPath(); g.ellipse(43, 0, 4, 9, 0, 0, 7); g.fill();
    g.fillStyle = '#ffffff33'; g.fillRect(-6, -12, 30, 3);
  }
  if (z?.text) { g.font = '900 21px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const b = Math.min(124, g.measureText(z.text).width + 16);
    g.fillStyle = z.farbe; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.roundRect(64 - b / 2, 3, b, 28, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(z.text, 64, 18, 112); }
  if (z?.kreuz) { g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(98, 98, 24, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#d32f2f'; g.fillRect(92, 83, 12, 30); g.fillRect(83, 92, 30, 12); }
  aus[id] = c.toDataURL('image/webp', 0.88);
  const f = document.createElement('figure'); f.style.cssText = 'margin:0;text-align:center'; f.innerHTML = '<img src="' + aus[id] + '" width="96" height="96" style="background:radial-gradient(#4a6073,#1d2a36);border-radius:8px"><br>' + id; document.body.append(f);
}
window.__bilder = aus; window.__fertig = true;
</script>`;
const srv = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  if (u === '/dinge.json' || u === '/dinge.webp') { res.writeHead(200, { 'content-type': u.endsWith('json') ? 'application/json' : 'image/webp' }); return fs.createReadStream(path.join(quelle, u.slice(1))).pipe(res); }
  res.writeHead(404); res.end();
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 760, hoehe: 380 });
  await tab.warteBis('window.__fertig === true', 60000);
  const bilder = JSON.parse(await tab.ev('JSON.stringify(window.__bilder ?? {})'));
  fs.mkdirSync(ziel, { recursive: true });
  for (const [id, url] of Object.entries(bilder)) fs.writeFileSync(path.join(ziel, id + '.webp'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log(Object.keys(bilder).length + ' Bilder in ' + ziel);
  if (process.argv[3]) await tab.shot(process.argv[3]);
} finally { chrome.beenden(); srv.close(); }
