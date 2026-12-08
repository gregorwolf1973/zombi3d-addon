// Auswahlbilder der Helden für die Startseite: je Held ein kleines WebP (Brustbild) nach zombi3d/client/modelle/vorschau/held_<name>.webp. So lädt die Startseite nur das Modell
// des gewählten Helden. Headless Chrome lädt die Modelle wie das Spiel (client/figur.mjs) mit dem Licht der Bühne (client/heldenbuehne.mjs).
// Aufruf: [NUR=name,name] node tools/helden_vorschau.mjs [bogen.png]   (NUR = nur diese Helden neu, sonst alle)   (Port per PORT, Vorgabe 2643; Chrome-Debug-Port = PORT + 1000). Nach neuen Helden erneut laufen lassen.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { HELDEN, HELDEN_COMIC } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d'), ziel = path.join(wurzel, 'client', 'modelle', 'vorschau');
const PORT = +(process.env.PORT || 2643), B = 128, H = 160;
const SEITE = `<!doctype html><meta charset="utf-8"><body style="background:#24323f;margin:0;font:13px sans-serif;color:#fff"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { figurLaden } from './figur.mjs';
import { buehnenLicht, buehnenFigur } from './heldenbuehne.mjs';
const aus = {};
const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(${B * 2}, ${H * 2}); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace;
const klein = document.createElement('canvas'); klein.width = ${B}; klein.height = ${H}; const k2 = klein.getContext('2d'); k2.imageSmoothingQuality = 'high';
for (const n of ${JSON.stringify(process.env.NUR ? process.env.NUR.split(',') : HELDEN)}) {
  try {
    const d = await figurLaden(n); if (!d) { aus[n] = null; continue; }
    const szene = new THREE.Scene(), f = buehnenFigur(d); buehnenLicht(szene); szene.add(f.gruppe); f.gruppe.rotation.y = 0.28; f.mixer.update(0.2); f.gruppe.updateMatrixWorld(true); await f.bereit;
    // Brustbild: Kopfknochen suchen, Ausschnitt rund 0,8 m hoch
    let kopf = null; f.gruppe.traverse(o => { if (!kopf && o.isBone && /^(mixamorig:?)?head$/i.test(o.name)) kopf = o; });
    const p = kopf ? kopf.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.55, 0);
    const comic = ${JSON.stringify(HELDEN_COMIC)}.includes(n), fov = 24, hoch = comic ? 1.45 : Math.max(0.78, (p.y + 0.42) * 0.42), ab = hoch / 2 / Math.tan(fov * Math.PI / 360), kam = new THREE.PerspectiveCamera(fov, ${B} / ${H}, 0.1, 30);
    const mitte = new THREE.Vector3(p.x, p.y - hoch * (comic ? 0.04 : 0.18), p.z); kam.position.set(mitte.x, mitte.y + 0.08, mitte.z + ab); kam.lookAt(mitte);
    r.render(szene, kam); k2.clearRect(0, 0, ${B}, ${H}); k2.drawImage(r.domElement, 0, 0, ${B}, ${H}); aus[n] = klein.toDataURL('image/webp', 0.85);
    const box = document.createElement('figure'); box.style.cssText = 'display:inline-block;margin:4px;text-align:center'; box.innerHTML = '<img src="' + aus[n] + '" width="${B}" height="${H}"><br>' + n; document.body.append(box);
  } catch (e) { aus[n] = null; console.error(n, String(e)); }
}
window.__bilder = aus; window.__fertig = true;
</script>`;
const TYP = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  if (u === '/info') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{}'); }
  const f = path.normalize(u.startsWith('/gemeinsam/') ? path.join(wurzel, u) : path.join(wurzel, 'client', u));
  if (!f.startsWith(wurzel + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYP[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 1250, hoehe: 640 });
  await tab.warteBis('window.__fertig === true', 120000);
  const bilder = JSON.parse(await tab.ev('JSON.stringify(window.__bilder ?? {})'));
  fs.mkdirSync(ziel, { recursive: true });
  let n = 0;
  for (const [name, url] of Object.entries(bilder)) {
    if (!url?.startsWith('data:image/webp;base64,')) { console.log('fehlt:', name); continue; }
    fs.writeFileSync(path.join(ziel, 'held_' + name + '.webp'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); n++;
  }
  console.log(n + ' Heldenbilder in ' + ziel);
  if (process.argv[2]) await tab.shot(process.argv[2]);
  if (tab.fehler.length) console.log(tab.fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
