// Sichtprüfung Hände: je Held ein Blatt haende_<held>.png – Zeilen = Zustände (Heldenwahl, stehen ohne Waffe, Pistole, Gewehr, Messer), je Figurenordner die ganze Figur von vorn
// und von der Seite und beide Hände groß. Die Figuren laufen wie im Spiel (client/figur.mjs mit Waffe, Griffhaltung und Fingern); mit Animationsordner kommen die Mixamo-Clips dazu.
// Aufruf: node tools/pruefen_haende.mjs <ausgabeordner> <held,held,…> <name=figurenordner[,animordner]> [name=… …]   (Port per PORT, Vorgabe 2872; Chrome-Debug-Port = PORT + 10)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d');
const [ziel, wer, ...paare] = process.argv.slice(2);
if (!paare.length) { console.error('Aufruf: node tools/pruefen_haende.mjs <ausgabe> <held,…> <name=figurenordner[,animordner]> …'); process.exit(1); }
const ORDNER = {}, ANIM = {};
for (const p of paare) { const i = p.indexOf('='), n = p.slice(0, i), [f, a] = p.slice(i + 1).split(','); ORDNER[n] = path.resolve(f); if (a) ANIM[n] = path.resolve(a); }
const HELDEN = wer.split(','), PORT = +(process.env.PORT || 2872), B = 210, H = 300;
const ZUSTAENDE = process.env.ZUSTAENDE ? JSON.parse(process.env.ZUSTAENDE) : [['Heldenwahl', null], ['stehen', 'faust'], ['Pistole', 'pistole'], ['Gewehr', 'gewehr'], ['Messer', 'messer']];
// [Überschrift, Art ('ganz' | 'R' | 'L'), Blickrichtung der Kamera: Drehung der Figur in rad]
const SPALTEN = process.env.SPALTEN ? JSON.parse(process.env.SPALTEN) : [['vorn', 'ganz', 0], ['Seite', 'ganz', -Math.PI / 2], ['rechte Hand außen', 'R', Math.PI / 2], ['rechte Hand vorn', 'R', 0], ['linke Hand außen', 'L', -Math.PI / 2], ['linke Hand vorn', 'L', 0]];
const SEITE = `<!doctype html><meta charset="utf-8"><body style="background:#24323f;margin:0"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { figurLaden, Figur } from './figur.mjs';
import { waffenmodelleLaden } from './waffenmodelle.mjs';
import { buehnenLicht, buehnenFigur } from './heldenbuehne.mjs';
import { knochenStd } from './sockets.mjs';
const B = ${B}, H = ${H}, Z = ${JSON.stringify(ZUSTAENDE)}, S = ${JSON.stringify(SPALTEN)}, VAR = ${JSON.stringify(Object.keys(ORDNER))};
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(B, H); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0x6d8296);
const waffen = await waffenmodelleLaden();
window.__blatt = async held => {
  const c = document.createElement('canvas'); c.width = B * S.length * VAR.length; c.height = H * Z.length; const g = c.getContext('2d'); g.font = 'bold 12px sans-serif';
  for (let v = 0; v < VAR.length; v++) {
    const d0 = await figurLaden(VAR[v] + '__' + held); if (!d0) continue; const d = { ...d0, name: held };
    for (let z = 0; z < Z.length; z++) {
      const [titel, waffe, anim = 'stehen', zielt = false] = Z[z], szene = new THREE.Scene(); buehnenLicht(szene);
      let gr;
      if (!waffe) { const b = buehnenFigur(d); b.mixer.update(0.2); gr = b.gruppe; szene.add(gr); }
      else { const f = new Figur(d, '', waffen); gr = f.gruppe; szene.add(gr); f.setzeAnim(anim, { waffe, zielt });
        for (let i = 0; i < 40; i++) { f.aktualisieren(0.05); f.haltungAnwenden(0.05, new THREE.Vector3(0, 1.45, 30), zielt); } }
      for (let s = 0; s < S.length; s++) {
        const [ueber, art, dreh] = S[s]; gr.rotation.y = 0; gr.updateMatrixWorld(true);
        // Handmitte (Welt, Figur ungedreht), dann Figur drehen und die Kamera von +z darauf richten
        let m = new THREE.Vector3(0, 0.95, 0), w = 1.45, h = 2.05;
        if (art !== 'ganz') { const hand = knochenStd(gr, 'Hand_' + art), mi = knochenStd(gr, 'Middle_' + art + '_1') ?? knochenStd(gr, 'Index_' + art + '_1');
          m = hand.getWorldPosition(new THREE.Vector3()); if (mi) m.lerp(mi.getWorldPosition(new THREE.Vector3()), 0.6); w = 0.28; h = w * H / B; }
        gr.rotation.y = dreh; m.applyAxisAngle(new THREE.Vector3(0, 1, 0), dreh); gr.updateMatrixWorld(true);
        if (art === 'ganz') w = h * B / H;
        const kam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.05, 20); kam.position.set(m.x, m.y, 6); kam.lookAt(m.x, m.y, m.z);
        // Nahaufnahmen: nur die Hand-Umgebung (Körper davor/dahinter bleibt sichtbar, wenn er die Hand verdeckt)
        r.render(szene, kam); const x = (v * S.length + s) * B; g.drawImage(r.domElement, x, z * H);
        g.fillStyle = '#fff'; g.fillText(VAR[v] + ' · ' + titel, x + 5, z * H + 14); g.fillText(ueber, x + 5, z * H + 28);
        g.fillStyle = s ? '#24323f' : '#ffd24a'; g.fillRect(x, z * H, s ? 1 : 4, H); g.fillStyle = '#24323f'; g.fillRect(x, z * H, B, 2);
      }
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
    fs.writeFileSync(path.join(ziel, `haende_${h}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); console.log(h);
  }
  const fehler = tab.fehler.filter(f => !/404/.test(f)); if (fehler.length) console.log(fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
