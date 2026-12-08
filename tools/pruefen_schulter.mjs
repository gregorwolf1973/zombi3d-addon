// Sichtprüfung Körperhaltung der Helden (Licht und Aufbau wie die Bühne der Heldenwahl): je Held ein Blatt blatt_<held>.png, Zeilen = Figurenordner, Spalten = Bindepose, Heldenwahl
// (Idle) von vorn, von links und schräg, dazu Gehen von links. So lässt sich der neue Figurenbau neben den alten stellen.
// Mit Animationsordnern stattdessen die Mixamo-Haltungen mit Pistole und Gewehr (ohne Griff-IK des Spiels; die zeigt tools/pruefen_e5.mjs).
// Aufruf: node tools/pruefen_schulter.mjs <ausgabeordner> <held,held,…> <name=figurenordner[,animordner]> [name=… …]   (Port per PORT, Vorgabe 2790; Chrome-Debug-Port = PORT + 10)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d');
const [ziel, wer, ...paare] = process.argv.slice(2);
if (!paare.length) { console.error('Aufruf: node tools/pruefen_schulter.mjs <ausgabe> <held,…> <name=figurenordner> …'); process.exit(1); }
// name=figurenordner[,animordner]: mit Animationsordner (Mixamo, assets/anim) kommen die Spalten mit Pistole und Gewehr dazu
const ORDNER = {}, ANIM = {};
for (const p of paare) { const i = p.indexOf('='), n = p.slice(0, i), [f, a] = p.slice(i + 1).split(','); ORDNER[n] = path.resolve(f); if (a) ANIM[n] = path.resolve(a); }
const HELDEN = wer.split(','), PORT = +(process.env.PORT || 2790), B = 300, H = 520;
// [Überschrift, Clip (null = Bindepose), Zeit in s (negativ = vom Ende), Drehung der Figur in rad, Bildweite (1 = Mensch bildfüllend)]; eigene Spalten per Umgebungsvariable SPALTEN (JSON)
const SPALTEN = process.env.SPALTEN ? JSON.parse(process.env.SPALTEN) : Object.keys(ANIM).length
  ? [['Pistole links', 'P_Idle', 0.2, -Math.PI / 2], ['Pistole vorn', 'P_Idle', 0.2, 0], ['Gewehr links', 'G_Idle', 0.2, -Math.PI / 2], ['Zielen links', 'G_Aim', 0.2, -Math.PI / 2], ['Zielen schräg', 'G_Aim', 0.2, -0.75], ['Laufen links', 'G_Run_F', 0.2, -Math.PI / 2]]
  : [['Bindepose links', null, 0, -Math.PI / 2], ['Wahl vorn', 'Idle', 0.2, 0], ['Wahl links', 'Idle', 0.2, -Math.PI / 2], ['Wahl schräg', 'Idle', 0.2, -0.75], ['Gehen links', 'Walk', 0.3, -Math.PI / 2]];
const SEITE = `<!doctype html><meta charset="utf-8"><body style="background:#24323f;margin:0;font:15px sans-serif;color:#fff"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { figurLaden } from './figur.mjs';
import { buehnenLicht } from './heldenbuehne.mjs';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
const B = ${B}, H = ${H}, SPALTEN = ${JSON.stringify(SPALTEN)}, VAR = ${JSON.stringify(Object.keys(ORDNER))};
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(B, H); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0x34495c);
window.__blatt = async held => {
  const c = document.createElement('canvas'); c.width = B * SPALTEN.length; c.height = H * VAR.length; const g = c.getContext('2d'); g.font = 'bold 16px sans-serif';
  for (let z = 0; z < VAR.length; z++) {
    const d = await figurLaden(VAR[z] + '__' + held); if (!d) continue;
    if (${JSON.stringify(Object.keys(ANIM))}.includes(VAR[z])) { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); for (const a of (await l.loadAsync('anim/' + VAR[z] + '__' + held + '.glb')).animations) d.clips[a.name] = a; }
    for (let s = 0; s < SPALTEN.length; s++) {
      const [titel, clip, zeit, dreh, weite = 1] = SPALTEN[s], szene = new THREE.Scene(); buehnenLicht(szene);
      const k = SkeletonUtils.clone(d.szene); k.scale.multiplyScalar(d.skala); const gr = new THREE.Group(); gr.add(k); gr.rotation.y = dreh; szene.add(gr);
      if (clip && d.clips[clip]) { const m = new THREE.AnimationMixer(k); m.clipAction(d.clips[clip]).play(); m.update(zeit < 0 ? d.clips[clip].duration + zeit : zeit); }
      // Lot durch die Mitte (Hüfte): daran sieht man, wie weit Brust, Schulter und Kopf vor oder hinter der Hüfte stehen
      const lot = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2, 0)]), new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false })); lot.renderOrder = 9; szene.add(lot);
      const w = 1.04 * weite, mitte = weite > 1 ? 0.6 : 0.98, kam = new THREE.OrthographicCamera(-w * B / H, w * B / H, w, -w, 0.1, 20); kam.position.set(0, mitte, 6); kam.lookAt(0, mitte, 0);
      r.render(szene, kam); g.drawImage(r.domElement, s * B, z * H); g.fillStyle = '#fff'; g.fillText(VAR[z] + ' · ' + titel, s * B + 8, z * H + 20);
    }
  }
  return c.toDataURL('image/png');
};
window.__bereit = true;
</script>`;
const TYP = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  if (u === '/info') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{}'); }
  const m = /^\/(modelle\/figuren|anim)\/(.+?)__(.+)$/.exec(u), dir = m && (m[1] === 'anim' ? ANIM : ORDNER)[m[2]];
  const f = dir ? path.join(dir, path.basename(m[3])) : path.normalize(u.startsWith('/gemeinsam/') ? path.join(wurzel, u) : path.join(wurzel, 'client', u));
  if ((!dir && !f.startsWith(wurzel + path.sep)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYP[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 10 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 1280, hoehe: 720 });
  if (!await tab.warteBis('window.__bereit === true', 60000)) throw new Error('Seite startet nicht: ' + tab.fehler.join(' | '));
  fs.mkdirSync(ziel, { recursive: true });
  for (const h of HELDEN) {
    const url = await tab.ev(`window.__blatt(${JSON.stringify(h)})`);
    fs.writeFileSync(path.join(ziel, `blatt_${h}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); console.log(h);
  }
  if (tab.fehler.length) console.log(tab.fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
