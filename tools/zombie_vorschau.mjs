// Vorschaubilder der Zombie-Arten für die Verwaltung (Level → Zombie-Arten): je Art ein kleines WebP nach zombi3d/client/modelle/vorschau/<art>.webp.
// Headless Chrome lädt die Modelle wie das Spiel (client/figur.mjs) und zeichnet jede Art in Ruhehaltung, eingepasst nach ihrer Größe (Kriecher liegen flach).
// Aufruf: node tools/zombie_vorschau.mjs   (Port per PORT, Vorgabe 2641; Chrome-Debug-Port = PORT + 1000). Nach neuen Zombie-Arten erneut laufen lassen.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { ZOMBIE_TYPEN } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d'), ziel = path.join(wurzel, 'client', 'modelle', 'vorschau');
const PORT = +(process.env.PORT || 2641), B = 192, H = 240, ARTEN = process.env.ARTEN ? process.env.ARTEN.split(',') : ZOMBIE_TYPEN;   // ARTEN=zr_mann_polo,… nur diese Arten
const SEITE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { figurLaden } from './figur.mjs';
import { menschLaden, menschKlon, zombieTextur, zombieAussehen, zombieDaten } from './menschenmodelle.mjs';
import { MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
const namen = ${JSON.stringify(ARTEN)}, aus = {};
// Rocketbox-Zombie (zr_*): Figur mit Zombie-Textur (Gesicht 1, Figur 10: 2, leichte Stufe), aufgerichtete Ruhehaltung, transparenter Hintergrund
async function zivil(n) {
  const typ = MENSCH_ARTEN.findIndex(a => 'zr_' + a.name === n), m = await menschLaden(typ); if (!m) return null;
  const zd = zombieDaten(m), k = menschKlon(m, 0), tex = await zombieTextur(m, typ === 9 ? 2 : 1, false); zombieAussehen(k.material, m, tex, 0, 0);
  return { szene: k.wurzel, skala: 1, clips: zd.clips };
}
const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(${B}, ${H}); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace;
for (const n of namen) {
  try {
    const d = n.startsWith('zr_') ? await zivil(n) : await figurLaden(n, 1.8); if (!d) { aus[n] = null; continue; }
    const szene = new THREE.Scene(), k = SkeletonUtils.clone(d.szene); k.scale.multiplyScalar(d.skala); k.rotation.y = 0.45; szene.add(k);
    szene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 2.4)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(1, 2, 3); szene.add(l);
    const m = new THREE.AnimationMixer(k), clip = d.clips.Idle ?? d.clips.Walk ?? Object.values(d.clips)[0]; if (clip) { m.clipAction(clip).play(); m.setTime(0.4); }
    const messen = () => { k.updateMatrixWorld(true); const b = new THREE.Box3(); k.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); b.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); return b; };
    let kasten = messen();
    if (kasten.getSize(new THREE.Vector3()).y < 0.9) { k.rotation.y = 1.25; kasten = messen(); }   // Kriecher: von der Seite, damit man sie erkennt
    const mitte = kasten.getCenter(new THREE.Vector3()), g = kasten.getSize(new THREE.Vector3()), fov = 26, seite = ${B} / ${H};
    const hoch = Math.max(g.y, g.x / seite) * 1.04, ab = hoch / 2 / Math.tan(fov * Math.PI / 360);
    const kam = new THREE.PerspectiveCamera(fov, seite, 0.1, 50); kam.position.set(mitte.x, mitte.y + hoch * 0.1, mitte.z + ab + g.z / 2); kam.lookAt(mitte);
    r.render(szene, kam); aus[n] = r.domElement.toDataURL('image/webp', 0.86);
  } catch (e) { aus[n] = null; console.error(n, String(e)); }
}
window.__bilder = aus; window.__fertig = true;
</script>`;
const TYP = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SEITE); }
  const f = path.normalize(u.startsWith('/gemeinsam/') ? path.join(wurzel, u) : path.join(wurzel, 'client', u));
  if (!f.startsWith(wurzel + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYP[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1');
const chrome = await chromeStarten({ port: PORT + 1000 });
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 400, hoehe: 300 });
  const ok = await tab.warteBis('window.__fertig === true', 120000);
  const bilder = JSON.parse(await tab.ev('JSON.stringify(window.__bilder ?? {})'));
  fs.mkdirSync(ziel, { recursive: true });
  let n = 0;
  for (const [name, url] of Object.entries(bilder)) {
    if (!url?.startsWith('data:image/webp;base64,')) { console.log('fehlt:', name); continue; }
    fs.writeFileSync(path.join(ziel, name + '.webp'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); n++;
  }
  console.log(ok ? `${n} Vorschaubilder nach ${ziel}` : 'Zeitüberschreitung', tab.fehler.slice(0, 5));
  await tab.schliessen();
} finally { chrome.beenden(); srv.close(); }
