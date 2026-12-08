// Kopf-Nahaufnahmen einer Heldin (Gesichtsprüfung, 0.35.1): node greta_ansicht.mjs <aus-ordner> <vorsatz> <glb> [licht=tag|nacht] [ansichten=vorn,45,profil] [kopfhoehe=1.62] [abstand=0.62]
// Eigener kleiner Server (Port GRETA_PORT, Vorgabe 2671; Chrome 3671), Figur in Bindepose, kein Spielcode. Je Ansicht ein PNG <vorsatz>_<ansicht>_<licht>.png (800 × 800).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from '../cdp.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), [ordner, vor, glb, licht = 'tag', ansichten = 'vorn,45,profil', hy = '1.62', ab = '0.62'] = process.argv.slice(2);
const PORT = +(process.env.GRETA_PORT || 2671), CDP = PORT + 1000, lib = path.join(hier, '../../zombi3d/client/lib');
const SEITE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><script type="importmap">{"imports":{"three":"/lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from '/lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/lib/jsm/libs/meshopt_decoder.module.js';
const q = new URLSearchParams(location.search), nacht = q.get('licht') === 'nacht', hy = +q.get('hy'), ab = +q.get('ab');
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(800, 800); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; document.body.append(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(nacht ? 0x05070b : 0x7d8b9b);
if (nacht) { s.add(new THREE.HemisphereLight(0x4a5a80, 0x10141c, 0.35)); const t = new THREE.SpotLight(0xfff1d0, 3.2, 6, 0.5, 0.5); t.target.position.set(0, hy, 0); s.add(t, t.target); window.__t = t; }
else { s.add(new THREE.HemisphereLight(0xdfe8ff, 0x6b6a60, 1.6)); const l = new THREE.DirectionalLight(0xfff2dd, 2.2); l.position.set(1.5, 3, 2.5); s.add(l); }
const gl = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(q.get('g')); const k = gl.scene; s.add(k); k.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
const c = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
window.__ansicht = a => { const w = a * Math.PI / 180; c.position.set(ab * Math.sin(w), hy + 0.02, ab * Math.cos(w)); c.lookAt(0, hy, 0); if (window.__t) window.__t.position.set(ab * Math.sin(w + 0.35), hy + 0.1, ab * Math.cos(w + 0.35)); r.render(s, c); return true; };
window.__fertig = true;
</script>`;
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); let f = null;
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(SEITE); } if (u.startsWith('/lib/')) f = path.join(lib, u.slice(5)); else if (u === '/m.glb') f = path.resolve(glb);
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': f.endsWith('.glb') ? 'model/gltf-binary' : 'text/javascript' }); fs.createReadStream(f).pipe(res); }).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: CDP }); fs.mkdirSync(ordner, { recursive: true });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/?g=/m.glb&licht=${licht}&hy=${hy}&ab=${ab}`, { breite: 800, hoehe: 800 });
  if (!await A.warteBis('window.__fertig === true', 60000)) throw new Error('Laden: ' + A.fehler.slice(0, 3));
  for (const an of ansichten.split(',')) { await A.ev(`__ansicht(${an === 'vorn' ? 0 : an === 'profil' ? 90 : +an})`); await new Promise(r => setTimeout(r, 200)); await A.shot(path.join(ordner, `${vor}_${an}_${licht}.png`)); }
  console.log('ok', A.fehler.slice(0, 3)); await A.schliessen();
} finally { chrome.beenden(); srv.close(); }
