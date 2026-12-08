// Sichtprüfung Füße (Absatzschuhe): je Held ein Blatt fuss_<held>.png – Zeilen = Figurenordner, Spalten = Posen und Clips, Füße groß von der Seite mit Bodenlinie.
// Die Figuren laden wie im Spiel (client/figur.mjs); mit Animationsordner kommen die Mixamo-Clips P_*/G_* dazu.
// Aufruf: node tools/pruefen_absatz.mjs <ausgabeordner> <held,held,…> <name=figurenordner[,animordner]> [name=… …]   (Port per PORT, Vorgabe 2870; Chrome-Debug-Port = PORT + 10)
// SPALTEN (JSON, [Überschrift, Clip|null, Anteil 0–1 am Clip, Drehung]) und ANSICHT (JSON { breite, hoehe, mitte } in m, px = Bildbreite je Spalte) lassen sich per Umgebungsvariable ersetzen.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d');
const [ziel, wer, ...paare] = process.argv.slice(2);
if (!paare.length) { console.error('Aufruf: node tools/pruefen_absatz.mjs <ausgabe> <held,…> <name=figurenordner[,animordner]> …'); process.exit(1); }
const ORDNER = {}, ANIM = {};
for (const p of paare) { const i = p.indexOf('='), n = p.slice(0, i), [f, a] = p.slice(i + 1).split(','); ORDNER[n] = path.resolve(f); if (a) ANIM[n] = path.resolve(a); }
const HELDEN = wer.split(','), PORT = +(process.env.PORT || 2870), L = -Math.PI / 2;
const SPALTEN = process.env.SPALTEN ? JSON.parse(process.env.SPALTEN)
  : [['Bindepose', null, 0, L], ['Wahl (Idle)', 'Idle', 0.1, L], ['Gehen', 'Walk', 0.05, L], ['Gehen', 'Walk', 0.3, L], ['Rennen', 'Run', 0.2, L], ['Knien/Suchen', 'Duck', 0.3, L]];
const ANSICHT = { breite: 0.9, hoehe: 0.6, mitte: 0.22, px: 330, ...JSON.parse(process.env.ANSICHT || '{}') }, B = ANSICHT.px, H = Math.round(B * ANSICHT.hoehe / ANSICHT.breite);
const SEITE = `<!doctype html><meta charset="utf-8"><body style="background:#24323f;margin:0"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { figurLaden } from './figur.mjs';
import { buehnenLicht } from './heldenbuehne.mjs';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
const B = ${B}, H = ${H}, SPALTEN = ${JSON.stringify(SPALTEN)}, VAR = ${JSON.stringify(Object.keys(ORDNER))}, A = ${JSON.stringify(ANSICHT)};
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(B, H); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0x6d8296);
window.__blatt = async held => {
  const c = document.createElement('canvas'); c.width = B * SPALTEN.length; c.height = H * VAR.length; const g = c.getContext('2d'); g.font = 'bold 15px sans-serif';
  for (let z = 0; z < VAR.length; z++) {
    const d = await figurLaden(VAR[z] + '__' + held); if (!d) continue;
    for (let s = 0; s < SPALTEN.length; s++) {
      const [titel, clip, anteil, dreh] = SPALTEN[s], szene = new THREE.Scene(); buehnenLicht(szene);
      const k = SkeletonUtils.clone(d.szene); k.scale.multiplyScalar(d.skala); const gr = new THREE.Group(); gr.add(k); gr.rotation.y = dreh; szene.add(gr);
      const fehlt = clip && !d.clips[clip];
      if (clip && !fehlt) { const m = new THREE.AnimationMixer(k); m.clipAction(d.clips[clip]).play(); m.update(anteil * d.clips[clip].duration); }
      const boden = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false })); boden.renderOrder = 9; szene.add(boden);
      const kam = new THREE.OrthographicCamera(-A.breite / 2, A.breite / 2, A.hoehe / 2, -A.hoehe / 2, 0.1, 20); kam.position.set(0, A.mitte, 6); kam.lookAt(0, A.mitte, 0);
      r.render(szene, kam); g.drawImage(r.domElement, s * B, z * H); g.fillStyle = '#fff'; g.fillText(VAR[z] + ' · ' + titel + (fehlt ? ' (fehlt)' : ''), s * B + 8, z * H + 18);
      g.fillStyle = '#24323f'; g.fillRect(s * B, z * H, 2, H); g.fillRect(s * B, z * H, B, 2);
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
  if (u === '/info') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ anim: HELDEN.flatMap(h => Object.keys(ANIM).map(n => n + '__' + h)) })); }
  const m = /^\/(modelle\/figuren|assets\/anim)\/(.+?)__(.+)$/.exec(u), dir = m && (m[1] === 'assets/anim' ? ANIM : ORDNER)[m[2]];
  const f = m ? (dir ? path.join(dir, path.basename(m[3])) : '') : path.normalize(u.startsWith('/gemeinsam/') ? path.join(wurzel, u) : path.join(wurzel, 'client', u));
  if ((!m && !f.startsWith(wurzel + path.sep)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYP[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 10 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 1280, hoehe: 720 });
  if (!await tab.warteBis('window.__bereit === true', 60000)) throw new Error('Seite startet nicht: ' + tab.fehler.join(' | '));
  fs.mkdirSync(ziel, { recursive: true });
  for (const h of HELDEN) {
    const url = await tab.ev(`window.__blatt(${JSON.stringify(h)})`);
    fs.writeFileSync(path.join(ziel, `fuss_${h}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); console.log(h);
  }
  const fehler = tab.fehler.filter(f => !/404/.test(f)); if (fehler.length) console.log(fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
