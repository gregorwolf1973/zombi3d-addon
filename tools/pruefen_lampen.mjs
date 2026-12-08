// Prüfwerkzeug Fahrzeuglampen: jedes Fahrzeugmodell von vorn und hinten (ohne Perspektive), darauf die Lampenpunkte aus gemeinsam/fahrlicht.mjs
// (grün = vorn, cyan = hinten), dazu ein 10-%-Raster zum Ablesen der Anteile (x ab Mitte nach Fahrzeugbreite, y ab Boden nach Höhe).
// Aufruf: node tools/pruefen_lampen.mjs [art,art…]   Umgebung: BILD_DIR, PORT (Vorgabe 2671)
import fs from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { LAMPEN_LAGE } from '../zombi3d/gemeinsam/fahrlicht.mjs';

const arten = process.argv[2]?.split(',') ?? Object.keys(LAMPEN_LAGE), DIR = process.env.BILD_DIR || path.join(import.meta.dirname, '../../zombi3d-quellen/pruefbilder-lampen'), PORT = +(process.env.PORT || 2671);
fs.mkdirSync(DIR, { recursive: true });
const server = await starte({ port: PORT, leise: true }), chrome = await chromeStarten({ port: PORT + 20 });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html`);
  await A.warteBis('document.readyState === "complete"', 30000);
  for (const art of arten) {
    const url = await A.ev(`(async () => {
      const THREE = await import('three'), { GLTFLoader } = await import('./lib/jsm/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('./lib/jsm/libs/meshopt_decoder.module.js');
      const { FahrLicht } = await import('./fahrlicht.mjs'), { modellLage } = await import('./weltobjekte.mjs'), { FAHRZEUGE } = await import('../gemeinsam/fahrzeuge.mjs');
      const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
      const art = '${art}', t = FAHRZEUGE[art], mod = (await lader.loadAsync('./modelle/fahrzeuge/' + art + '.glb')).scene;
      const l = FahrLicht.prototype.lage.call({ lagen: new Map(), modelle: new Map([[art, mod]]) }, art);
      const m = modellLage(mod, t.l), halter = new THREE.Group(); halter.add(mod.clone(true)); halter.scale.setScalar(m.f); halter.position.set(m.x, m.y, m.z);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8899aa); scene.add(halter, new THREE.HemisphereLight(0xffffff, 0x888888, 3)); halter.updateMatrixWorld(true);
      const mass = new THREE.Box3().setFromObject(halter).getSize(new THREE.Vector3()), H = 600, W = Math.round(H * mass.x * 1.1 / (mass.y * 1.1));
      const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true }); r.setSize(W, H);
      const bild = document.createElement('canvas'); bild.width = W * 2 + 10; bild.height = H; const g = bild.getContext('2d');
      for (const [i, s] of [[0, 1], [1, -1]]) {
        const k = new THREE.OrthographicCamera(-mass.x * 0.55, mass.x * 0.55, mass.y * 1.05, -mass.y * 0.05, 0.1, 100); k.position.set(0, 0, s * 40); k.lookAt(0, 0, 0); r.render(scene, k);
        const x0 = i * (W + 10); g.drawImage(r.domElement, x0, 0);
        const px = x => x0 + W / 2 + s * x / (mass.x * 1.1) * W, py = y => H - (y + mass.y * 0.05) / (mass.y * 1.1) * H;
        g.font = '12px sans-serif'; g.lineWidth = 1;
        for (let a = 0; a <= 5; a++) { g.strokeStyle = 'rgba(255,255,255,.35)'; for (const v of a ? [a / 10, -a / 10] : [0]) { g.beginPath(); g.moveTo(px(v * mass.x), 0); g.lineTo(px(v * mass.x), H); g.stroke(); } g.fillStyle = '#fff'; g.fillText('.' + a, px(a / 10 * mass.x * s) + 2, 12); }
        for (let a = 1; a <= 9; a++) { g.beginPath(); g.moveTo(x0, py(a / 10 * mass.y)); g.lineTo(x0 + W, py(a / 10 * mass.y)); g.stroke(); g.fillText('.' + a, x0 + 2, py(a / 10 * mass.y) - 2); }
        const [lx, ly] = i ? [l.hx, l.hy] : [l.vx, l.vy];
        g.strokeStyle = i ? '#0ff' : '#0f0'; g.lineWidth = 3; for (const x of [lx, -lx]) { g.beginPath(); g.arc(px(x), py(ly), 11, 0, 7); g.stroke(); }
        g.fillStyle = '#ff0'; g.font = '16px sans-serif'; g.fillText(art + (i ? ' hinten' : ' vorn'), x0 + 30, 30);
      }
      r.dispose(); return bild.toDataURL('image/jpeg', 0.9);
    })()`);
    fs.writeFileSync(path.join(DIR, art + '.jpg'), Buffer.from(url.split(',')[1], 'base64')); console.log(art);
  }
} finally { await chrome.ende?.(); await server.ende?.(); process.exit(0); }
