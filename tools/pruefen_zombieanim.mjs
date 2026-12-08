// Sichtprüfung der Zombie-Bewegungen: dieselbe Darstellung wie im Spiel (client/zombiefiguren.mjs), ohne Spielserver. Je Bild eine Bewegung,
// Zeilen = Zombiearten, Spalten = Zeitpunkte; Blick von der Seite (und bei toten Kriechern zusätzlich von schräg oben). Einmal mit den eigenen
// Bewegungen aus ASSET_DIR/zombieanim, einmal ohne (öffentlicher Nachbau). Aufruf: node tools/pruefen_zombieanim.mjs [ausgabeordner] [bewegung,…]
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { ZA, ROLLE, MERKMAL_KRIECHT as K, MERKMAL_GEDUCKT as G } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), SPIEL = path.join(hier, '..', 'zombi3d');
const ASSETS = process.env.ASSET_DIR || path.join(os.homedir(), 'code/zombi3d-addon/assets');
const DIR = path.resolve(process.argv[2] || path.join(os.homedir(), 'code/zombi3d-quellen/pruefbilder-anim'));
const NUR = process.argv[3]?.split(',');
const PORT = +(process.env.PORT || 2682);
fs.mkdirSync(DIR, { recursive: true });

const GEMISCHT = ['zc_mann1', 'zc_dicker', 'zc_mixamo', 'zc_quat', 'z_farmer', 'z_walker'];
const LAEUFER = ['zc_mann1', 'zc_anzug', 'zc_dicker', 'zc_mixamo', 'zc_quat', 'z_cop', 'z_walking', 'z_scream'];
const KRIECHARTEN = ['zc_kriecher', 'z_crawler'];
// seg = [[Animation, Merkmal, Dauer s], …]; t = Zeitpunkte (s ab Beginn); spaet = Zombie wird erst am Ende gesehen
export const BEWEGUNGEN = [
  { id: '01_tot_kriecher', titel: 'Kriecher nach Beinschüssen stirbt (letzte Spalte: später beigetreten)', arten: LAEUFER, seg: [[ZA.rennen, K, 1.2], [ZA.sterben, K, 3]], t: [1.19, 1.45, 1.75, 2.2, 3.9], spaet: true, oben: true },
  { id: '02_tot_kriecherarten', titel: 'Kriecher-Arten sterben', arten: KRIECHARTEN, seg: [[ZA.rennen, 0, 1.2], [ZA.sterben, 0, 3]], t: [1.19, 1.45, 1.75, 2.2, 3.9], spaet: true, oben: true },
  { id: '03_tot_im_sturz', titel: 'Stirbt, während die Beine nachgeben', arten: GEMISCHT, seg: [[ZA.rennen, 0, 0.5], [ZA.liegen, K, 0.3], [ZA.sterben, K, 2.5]], t: [0.49, 0.79, 1.0, 1.5, 3.2], oben: true },
  { id: '04_kriechen', titel: 'Kriecher laufen (nach Beinschüssen)', arten: LAEUFER, seg: [[ZA.rennen, K, 6]], t: [1, 1.5, 2, 2.5, 3] },
  { id: '05_beine_weg', titel: 'Beine geben nach, dann kriechen', arten: GEMISCHT, seg: [[ZA.rennen, 0, 0.6], [ZA.liegen, K, 0.7], [ZA.rennen, K, 2]], t: [0.59, 0.8, 1.0, 1.29, 2.2] },
  { id: '06_schrei', titel: 'Kreischer schreit (1,3 s)', arten: GEMISCHT, seg: [[ZA.stehen, ROLLE.kreischer, 0.5], [ZA.schrei, ROLLE.kreischer, 1.3], [ZA.stehen, ROLLE.kreischer, 0.5]], t: [0.49, 0.75, 1.1, 1.4, 1.78] },
  { id: '07_sprung', titel: 'Sprungangriff (Ansatz 0,75 s, Flug 0,45 s)', arten: GEMISCHT, seg: [[ZA.rennen, 0, 0.5], [ZA.ansatz, 0, 0.75], [ZA.sprung, 0, 0.45], [ZA.angreifen, 0, 0.7]], t: [0.75, 1.24, 1.37, 1.48, 1.6, 1.69, 1.95], luft: true },
  { id: '08_umgeworfen', titel: 'Umgeworfen (1,7 s) und aufstehen (1,2 s)', arten: LAEUFER, seg: [[ZA.rennen, 0, 0.4], [ZA.liegen, 0, 1.7], [ZA.aufstehen, 0, 1.2], [ZA.stehen, 0, 0.5]], t: [0.7, 1.0, 2.09, 2.35, 2.7, 3.0, 3.29, 3.6] },
  { id: '09_lauerer', titel: 'Lauerer liegt und steht auf', arten: GEMISCHT, seg: [[ZA.liegen, ROLLE.lauerer, 1.5], [ZA.aufstehen, ROLLE.lauerer, 1.2], [ZA.stehen, ROLLE.lauerer, 0.5]], t: [1.4, 1.7, 2.0, 2.4, 2.69, 3.1] },
  { id: '10_geduckt', titel: 'Schleicher geduckt', arten: GEMISCHT, seg: [[ZA.gehen, ROLLE.schleicher | G, 4]], t: [1, 1.25, 1.5, 1.75, 2] },
  { id: '11_umgeworfen_tot', titel: 'Stirbt am Boden liegend (kein Kriecher)', arten: GEMISCHT, seg: [[ZA.rennen, 0, 0.4], [ZA.liegen, 0, 1.2], [ZA.sterben, 0, 2]], t: [1.5, 1.8, 3.3] },
];

const SEITE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script>
<style>body{margin:0;background:#9fb0bf;font:14px system-ui}canvas{display:block}.s{position:absolute;color:#111;white-space:nowrap;text-shadow:0 0 3px #fff}</style><body><script type="module">
import * as THREE from 'three';
import { ZombieDarstellung, zombieFigurenLaden } from './zombiefiguren.mjs';
import { ZOMBIE_TYPEN } from './gemeinsam/regeln.mjs';
const daten = await zombieFigurenLaden('');
const renderer = new THREE.WebGLRenderer({ antialias: true }); document.body.appendChild(renderer.domElement);
window.aufnahme = async (b, oben) => {
  document.querySelectorAll('.s').forEach(e => e.remove());
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb0bf);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556044, 2.2)); const sonne = new THREE.DirectionalLight(0xffffff, 1.6); sonne.position.set(5, 8, 3); scene.add(sonne);
  const zd = new ZombieDarstellung(scene, daten, 500); zd.detail = { faktor: 1, vollN: 999, schattenN: 0 };
  const spalten = b.t.length + (b.spaet ? 1 : 0), DX = oben ? 2.6 : 2.7, DY = oben ? 2.6 : b.luft ? 2.5 : 2.15, breite = spalten * DX, hoehe = b.arten.length * DY;
  const kam = new THREE.OrthographicCamera(-breite / 2, breite / 2, hoehe / 2, -hoehe / 2, 0.1, 60);
  const mitteY = -(b.arten.length - 1) * DY / 2 + (oben ? 0 : DY / 2 - 0.25);
  // oben: Draufsicht (Zeilen entlang x); sonst Blick von der Seite (Zeilen untereinander)
  if (oben) { kam.position.set(0, 20, 0); kam.up.set(1, 0, 0); kam.lookAt(0, 0, 0); } else { kam.position.set(16, mitteY, 0); kam.lookAt(0, mitteY, 0); }
  const px = Math.min(1500 / breite, 1500 / hoehe, 120); renderer.setSize(Math.round(breite * px), Math.round(hoehe * px));
  const liste = [], T = b.seg.reduce((a, s) => a + s[2], 0);
  b.arten.forEach((art, zeile) => { for (let s = 0; s < spalten; s++) {
    const spaet = b.spaet && s === spalten - 1, t = spaet ? T : b.t[s], col = (s - (spalten - 1) / 2) * DX, zr = (zeile - (b.arten.length - 1) / 2) * DY;
    liste.push({ id: String(zeile * 100 + s), typ: ZOMBIE_TYPEN.indexOf(art), x: oben ? -zr : 0, z: oben ? col : -col, blick: Math.PI, ebene: oben ? 0 : zeile, t, spaet, ab: T - t });
  } });
  const zustand = t => { let a = 0; for (const s of b.seg) { if (t < a + s[2]) return s; a += s[2]; } return b.seg[b.seg.length - 1]; };
  const dt = 1 / 60;
  for (let uhr = 0; uhr <= T + 1e-6; uhr += dt) {
    const da = [];
    for (const z of liste) {
      const eigen = uhr - z.ab; if (eigen < -1e-6) { if (z.spaet) continue; }
      if (z.spaet && uhr < T - 0.7) continue;
      const s = zustand(z.spaet ? T - 0.01 : Math.max(0, eigen)); da.push({ ...z, anim: s[0], merkmal: s[1] });
    }
    // Zombies, deren Uhr noch nicht läuft, warten in der ersten Haltung ohne Fortschritt
    zd.aktualisieren(dt, da.filter(z => z.spaet || uhr >= z.ab - 1e-6), kam, (x, z, eb) => -eb * DY);
  }
  if (!oben) for (let i = 0; i < b.arten.length; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, breite), new THREE.MeshBasicMaterial({ color: 0x333333 })); l.position.set(0, -i * DY - 0.006, 0); scene.add(l); }
  else { const g = new THREE.GridHelper(40, 40, 0x667766, 0x8899aa); scene.add(g); }
  renderer.render(scene, kam);
  b.arten.forEach((art, i) => { const e = document.createElement('div'); e.className = 's'; e.textContent = art; e.style.left = '4px'; e.style.top = (i * DY * px + 4) + 'px'; document.body.appendChild(e); });
  for (let s = 0; s < spalten; s++) { const e = document.createElement('div'); e.className = 's'; e.textContent = b.spaet && s === spalten - 1 ? 'später gesehen' : b.t[s].toFixed(2) + ' s'; e.style.left = (s * DX * px + DX * px * 0.4) + 'px'; e.style.top = '18px'; document.body.appendChild(e); }
  const info = liste.map(z => { const f = zd.aktiv.get(z.id); return f ? { art: ZOMBIE_TYPEN[z.typ], t: z.t, clip: f.aktiv?.getClip().name } : null; });
  return { w: Math.round(breite * px), h: Math.round(hoehe * px), clips: [...new Set(info.filter(Boolean).map(i => i.clip))], mit: Object.keys(daten[ZOMBIE_TYPEN.indexOf(b.arten[0])].clips).filter(n => n.startsWith('Z_')).length };
};
window.__bereit = true;
</script>`;

const TYP = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.glb': 'model/gltf-binary' };
let ohne = false;
const server = http.createServer((q, a) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const senden = (typ, d) => { a.writeHead(200, { 'content-type': typ, 'cache-control': 'no-store' }); a.end(d); };
  if (p === '/') return senden('text/html; charset=utf-8', SEITE);
  if (p === '/info') { let l = []; try { l = fs.readdirSync(path.join(ASSETS, 'zombieanim')).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)); } catch { /* keine */ } return senden('application/json', JSON.stringify({ zombieanim: ohne ? [] : l })); }
  const [wurzel, rest] = p.startsWith('/assets/') ? [ASSETS, p.slice(8)] : p.startsWith('/gemeinsam/') ? [path.join(SPIEL, 'gemeinsam'), p.slice(11)] : [path.join(SPIEL, 'client'), p.slice(1)];
  const datei = path.join(wurzel, rest);
  if (!datei.startsWith(wurzel) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) { a.writeHead(404); return a.end(); }
  senden(TYP[path.extname(datei)] ?? 'application/octet-stream', fs.readFileSync(datei));
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1600,1600' });
let A;
const bilder = [];
try {
  for (const mit of [true, false]) {
    ohne = !mit;
    A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 1600, hoehe: 1600 });
    if (!await A.warteBis('window.__bereit === true', 180000)) throw new Error('Seite lädt nicht: ' + A.fehler.join('\n'));
    for (const b of BEWEGUNGEN.filter(b => !NUR || NUR.some(n => b.id.includes(n)))) {
      if (!mit && !/^0[1-5]/.test(b.id)) continue;   // ohne die Dateien zählen vor allem die Kriecher
      for (const oben of b.oben ? [false, true] : [false]) {
        const r = await A.ev(`aufnahme(${JSON.stringify(b)}, ${oben})`);
        const name = `${b.id}${oben ? '_oben' : ''}${mit ? '' : '_ohne'}.png`;
        const s = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: r.w, height: r.h, scale: 1 } });
        fs.writeFileSync(path.join(DIR, name), Buffer.from(s.result.data, 'base64'));
        bilder.push({ name, titel: b.titel + (oben ? ' – von oben' : ' – von der Seite') + (mit ? '' : ' – ohne eigene Bewegungen') });
        console.log(name, r.w, r.h, r.clips.join(','), 'Z-Clips', r.mit);
      }
    }
    if (A.fehler.length) console.log('Fehler:', A.fehler.slice(0, 6));
    await A.schliessen();
  }
  if (!NUR) fs.writeFileSync(path.join(DIR, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Zombie-Bewegungen</title><style>body{font:15px system-ui;margin:16px;background:#222;color:#eee}img{max-width:100%;height:auto;border:1px solid #555}</style><h1>Zombie-Bewegungen – Prüfbilder</h1>${bilder.map(b => `<h2>${b.titel}</h2><img loading="lazy" src="${b.name}" alt="${b.titel}">`).join('\n')}`);
} catch (e) { console.log('Fehler im Ablauf:', e.stack); console.log(A?.fehler.slice(0, 8)); process.exitCode = 1; } finally { chrome.beenden(); server.close(); setTimeout(() => process.exit(), 300); }
