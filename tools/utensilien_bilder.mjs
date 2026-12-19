// Kontaktbogen der Fundstücke und Wurfkörper (headless Chrome, Spielhöhe + Nahaufnahme).
// Aufruf: node tools/utensilien_bilder.mjs <client-Ordner> <Ausgabeordner> [Name]   (z. B. vorher = ~/code/zombi3d-addon/zombi3d/client)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const root = path.resolve(process.argv[2]), aus = path.resolve(process.argv[3]), name = process.argv[4] || 'bild';
const PORT = +(process.env.PORT || 2655);
const IDS = (process.env.IDS || 'granate,verband,medikit,spritze,mun_gewehr,mun_pistole,mun_schrot,mun_rakete,mun_armbrust,wasser,konserve,riegel,rucksack,helm,splitterweste,schutzweste,taschenlampe,fernglas,funkgeraet,autoschluessel,benzin,bretter,molotow,schalldaempfer,kampfheadset,beutel').split(',');
const SEITE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222"><canvas id="c"></canvas><script type="importmap">{"imports":{"three":"/c/lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import * as BD from '/c/bodendinge.mjs';
const bodenObjekt = BD.bodenObjekt;
let Gr = null; try { Gr = (await import('/c/granatklient.mjs')).GranatKlient; } catch (e) { console.error('granatklient: ' + e.message); }
const cv = document.getElementById('c'); let W = 480, H = 320;
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); const groesse = (w, h) => { W = w; H = h; r.setSize(w, h, false); };
const sz = new THREE.Scene(); sz.background = new THREE.Color(0x9ec4e8);
const boden = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6f6a58 })); sz.add(boden);
sz.add(new THREE.HemisphereLight(0xdfeaff, 0x5a5a48, 1.7)); const sonne = new THREE.DirectionalLight(0xfff1d6, 2.6); sonne.position.set(-4, 7, 5); sz.add(sonne);
const kam = new THREE.PerspectiveCamera(60, W / H, 0.02, 100);
window.__bild = (id, modus) => {
  const o = bodenObjekt(id, null, 3); o.userData.schein.visible = false; sz.add(o); sz.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o.children[0]), mitte = box.getCenter(new THREE.Vector3()), gr = box.getSize(new THREE.Vector3()).length();
  if (modus === 'spiel') { groesse(1280, 720); kam.fov = 60; kam.position.set(0, 1.7, 1.9); kam.lookAt(0, 0, 0); }
  else { groesse(480, 320); kam.fov = 40; const d = Math.max(0.2, gr * 1.15); kam.position.set(mitte.x * 0.3, mitte.y + d * 0.62, mitte.z + d * 0.8); kam.lookAt(mitte); }
  kam.aspect = W / H; kam.updateProjectionMatrix(); r.render(sz, kam); const u = cv.toDataURL('image/png'); sz.remove(o); return u;
};
window.__wurf = art => {
  if (!Gr) return null; const m = Gr.prototype.modell.call({}, art); sz.add(m); m.rotation.set(0.5, 0.6, 0.2); sz.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m), mitte = box.getCenter(new THREE.Vector3()), gr = box.getSize(new THREE.Vector3()).length(); m.position.sub(mitte).add(new THREE.Vector3(0, 1, 0));
  groesse(480, 320); kam.fov = 40; kam.position.set(0, 1.15, Math.max(0.3, gr * 1.5)); kam.lookAt(0, 1, 0); kam.aspect = W / H; kam.updateProjectionMatrix(); r.render(sz, kam); const u = cv.toDataURL('image/png'); sz.remove(m); return u;
};
window.__dreiecke = ids => BD.dingGeometrieEinfach ? Object.fromEntries(ids.map(i => [i, [BD.dingGeometrie(i).attributes.position.count / 3, BD.dingGeometrieEinfach(i).attributes.position.count / 3]])) : null;
window.__fertig = true;
</script>`;
const typen = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  if (u.startsWith('/c/')) { const f = path.join(root, u.slice(3)); if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': typen[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(res); }
  const g = path.join(root, '..', u); if (u.startsWith('/gemeinsam/') && fs.existsSync(g)) { res.writeHead(200, { 'content-type': 'text/javascript' }); return fs.createReadStream(g).pipe(res); }
  res.writeHead(404); res.end();
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 480, hoehe: 320 });
  if (!await tab.warteBis('window.__fertig === true', 60000)) { console.log(tab.fehler.join('\n')); throw new Error('Seite nicht fertig'); }
  fs.mkdirSync(aus, { recursive: true });
  const schreibe = (n, url) => url && fs.writeFileSync(path.join(aus, n + '.png'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  for (const id of IDS) for (const m of ['spiel', 'nah']) schreibe(`${name}_${id}_${m}`, await tab.ev(`window.__bild(${JSON.stringify(id)}, ${JSON.stringify(m)})`));
  for (const [i, n] of ['granate', 'molotow', 'rauch'].entries()) schreibe(`${name}_wurf_${n}`, await tab.ev(`window.__wurf(${i})`));
  const dr = await tab.ev(`JSON.stringify(window.__dreiecke(${JSON.stringify([...IDS, 'rauch', 'granate_wurf'])}))`); if (dr && dr !== 'null') console.log('Dreiecke (nah, einfach): ' + dr);
  console.log('Fehler:', tab.fehler.slice(0, 6).join('\n') || 'keine'); console.log(IDS.length * 2 + ' Bilder in ' + aus);
} finally { chrome.beenden(); srv.close(); }
