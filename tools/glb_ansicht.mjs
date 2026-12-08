// Kontrollbilder eines Fahrzeugmodells: Seitenansicht, Schrägansicht, Draufsicht, Front als PNG (Headless Chrome, three.js wie im Spiel).
// Aufruf: node tools/glb_ansicht.mjs <datei.glb> <ausgabe-präfix> [rohrWinkelGrad]   → <präfix>_seite.png, _schraeg.png, _oben.png, _vorn.png
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), client = path.join(hier, '..', 'zombi3d', 'client');
const [glb, praefix, winkel = '0'] = process.argv.slice(2);
const PORT = +(process.env.PORT || 2650);
const SEITE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#9db0bd"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
const W = 1400, H = 700, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setSize(W, H); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const szene = new THREE.Scene(); szene.background = new THREE.Color(0x9db0bd);
szene.add(new THREE.HemisphereLight(0xdfe8ff, 0x6a6048, 1.6)); const sonne = new THREE.DirectionalLight(0xfff2dd, 2.6); sonne.position.set(-6, 10, 7); szene.add(sonne);
const boden = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x6f7a5c, roughness: 1 })); boden.rotation.x = -Math.PI / 2; szene.add(boden);
const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./modell.glb');
szene.add(g.scene); if (${process.env.WAFFE ? 1 : 0}) g.scene.position.y = 0.6;
if (${process.env.ICON ? 1 : 0}) { szene.background = null; boden.visible = false; g.scene.rotation.z = 0.6; g.scene.updateMatrixWorld(true); }   // ICON=1: freigestellt, schräg (Inventarbild)   // WAFFE=1: Waffen (Ursprung = Griff) über den Boden heben, Seitenansicht von +z
const rohr = g.scene.getObjectByName('rohr'); if (rohr) rohr.rotation.x = -${+winkel} * Math.PI / 180;
const bb = new THREE.Box3().setFromObject(g.scene), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
const ansichten = { seite: ${process.env.WAFFE ? '[0, 0, 1, \'o\']' : '[1, 0, 0, \'o\']'}, schraeg: [1, 0.55, 1.15, 'p'], oben: [0, 1, 0.001, 'o'], vorn: [0.0001, 0.2, 1, 'p'] };
const aus = {};
for (const [name, [x, y, z, art]] of Object.entries(ansichten)) {
  const d = new THREE.Vector3(x, y, z).normalize(); let kam;
  if (art === 'o') { const hw = Math.max(s.z, ${process.env.WAFFE ? 's.x, s.y * W / H' : '0'}) * 0.58, hh = hw * H / W; kam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 100); }
  else kam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
  kam.position.copy(c).addScaledVector(d, art === 'o' ? 30 : name === 'vorn' ? 16 : Math.max(s.x, s.z) * 1.25); kam.up.set(0, 1, 0);
  if (name === 'oben') kam.up.set(1, 0, 0);
  kam.lookAt(c);
  r.render(szene, kam); aus[name] = r.domElement.toDataURL('image/png');
}
window.__bilder = aus; window.__fertig = true;
</script>`;
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  if (u === '/modell.glb') { res.writeHead(200, { 'content-type': 'model/gltf-binary' }); return res.end(fs.readFileSync(glb)); }
  const f = path.normalize(path.join(client, u));
  if (!f.startsWith(client + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': path.extname(f) === '.js' || path.extname(f) === '.mjs' ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 1400, hoehe: 700 });
  await tab.warteBis('window.__fertig === true', 120000);
  const bilder = JSON.parse(await tab.ev('JSON.stringify(window.__bilder ?? {})'));
  fs.mkdirSync(path.dirname(praefix), { recursive: true });
  for (const [n, url] of Object.entries(bilder)) fs.writeFileSync(`${praefix}_${n}.png`, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('Bilder:', Object.keys(bilder).map(n => `${praefix}_${n}.png`).join(' '));
  if (tab.fehler.length) console.log(tab.fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
