// Messung Bodenkontakt der Helden: je Held und Zustand (wie im Spiel: client/figur.mjs mit Waffe und Haltung, über den ganzen Clip abgetastet) die sichtbare Unterkante der Figur über dem Boden (cm,
// Mittel[tiefste…höchste]; + = schwebt, − = steckt im Boden; gerendert, Waffe ausgeblendet), dazu je Fuß Spitze und Ferse (tiefster Punkt vorn bzw. hinten, Mittel beider Füße) – „Spitze − Ferse“ im Vergleich zur Bindepose zeigt angehobene Schuhspitzen.
// Aufruf: node tools/pruefen_boden.mjs <held,held,…|alle> <name=figurenordner[,animordner]> [name=… …]   (Port per PORT, Vorgabe 2990; Chrome-Debug-Port = PORT + 10)
// ZUSTAENDE (JSON, [Überschrift, Anim, Waffe, weitere Angaben für setzeAnim]) ersetzt die Zustände; JSON=<datei> schreibt die Messwerte dorthin.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..', 'zombi3d');
const [wer, ...paare] = process.argv.slice(2);
if (!paare.length) { console.error('Aufruf: node tools/pruefen_boden.mjs <held,…|alle> <name=figurenordner[,animordner]> …'); process.exit(1); }
const ORDNER = {}, ANIM = {};
for (const p of paare) { const i = p.indexOf('='), n = p.slice(0, i), [f, a] = p.slice(i + 1).split(','); ORDNER[n] = path.resolve(f); if (a) ANIM[n] = path.resolve(a); }
const ALLE = ['soldat', 'alan', 'einsatz', 'polizist', 'lena', 'mara', 'susi', 'ronny', 'mia', 'kai', 'finn', 'nora', 'lea', 'jana', 'kim', 'vera', 'romy', 'greta', 'jonas', 'rick', 'bruno'];
const HELDEN = wer === 'alle' ? ALLE : wer.split(','), PORT = +(process.env.PORT || 2990);
const ZUSTAENDE = process.env.ZUSTAENDE ? JSON.parse(process.env.ZUSTAENDE) : [['Wahl', null], ['Stand', 'stehen', 'faust'], ['Messer', 'stehen', 'messer'], ['Pistole', 'stehen', 'pistole'], ['Gewehr', 'stehen', 'gewehr'],
  ['Gehen', 'gehen', 'faust'], ['Rennen', 'rennen', 'faust'], ['P-Gehen', 'gehen', 'pistole'], ['P-Rennen', 'rennen', 'pistole'], ['G-Gehen', 'gehen', 'gewehr'], ['G-Rennen', 'rennen', 'gewehr']];
const SEITE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { figurLaden, Figur } from './figur.mjs';
import { waffenmodelleLaden } from './waffenmodelle.mjs';
import { buehnenFigur } from './heldenbuehne.mjs';
const Z = ${JSON.stringify(ZUSTAENDE)}, VAR = ${JSON.stringify(Object.keys(ORDNER))};
const waffen = await waffenmodelleLaden(), v = new THREE.Vector3();
// Sichtbare Unterkante: Seitenansicht ohne Waffe rendern, unterste gedeckte Bildzeile (1 Zeile = 1 mm). Unsichtbare Geometrie (Alpha-Maske) zählt so nicht mit.
const PB = 1200, PH = 300, unten = -0.15, r = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true }); r.setSize(PB, PH); r.setPixelRatio(1); r.setClearColor(0, 0);
const kam = new THREE.OrthographicCamera(-0.6, 0.6, unten + PH / 1000, unten, 0.1, 20); kam.position.set(6, 0, 0); kam.rotation.y = Math.PI / 2;
const buf = new Uint8Array(PB * PH * 4);
function sicht(gr) {
  const szene = new THREE.Scene(), eltern = gr.parent; szene.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 1)); szene.add(gr); r.render(szene, kam); szene.remove(gr); eltern?.add(gr);
  const gl = r.getContext(); gl.readPixels(0, 0, PB, PH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  for (let y = 0; y < PH; y++) for (let x = 0; x < PB; x++) if (buf[(y * PB + x) * 4 + 3] > 127) return unten + y / 1000;
  return unten + PH / 1000;
}
// Fußpunkte: Ecken, deren stärkster Knochen Fuß oder Zeh ist (je Seite), vorab einmal je Figur bestimmt
function fussEcken(gr) {
  const aus = [];
  gr.traverse(o => { if (!o.isSkinnedMesh) return; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) { let b = 0, g = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > g) { g = sw.getComponent(i, k); b = si.getComponent(i, k); }
      let kn = o.skeleton.bones[b], seite = null; for (let t = 0; kn && t < 4 && !seite; t++, kn = kn.parent) { const m = /^(Left|Right)(Foot|Toe)/.exec(kn.name); if (m) seite = m[1]; }
      if (seite) aus.push([o, i, seite]); } });
  return aus;
}
function punkte(ecken) { return ecken.map(([o, i, s]) => { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); return [v.x, v.y, v.z, s]; }); }
// Spitze/Ferse je Fuß: Längsachse = Richtung Ferse → Spitze am Boden (aus der Bindepose: +z); vorderes bzw. hinteres Viertel der Fußlänge
function messen(P) {
  const r = { sohle: Math.min(...P.map(p => p[1])), spitze: 0, ferse: 0 };
  for (const s of ['Left', 'Right']) {
    const F = P.filter(p => p[3] === s); if (!F.length) return r;
    // Hauptachse in der x-z-Ebene
    const mx = F.reduce((a, p) => a + p[0], 0) / F.length, mz = F.reduce((a, p) => a + p[2], 0) / F.length;
    let xx = 0, zz = 0, xz = 0; for (const p of F) { const x = p[0] - mx, z = p[2] - mz; xx += x * x; zz += z * z; xz += x * z; }
    const w = 0.5 * Math.atan2(2 * xz, zz - xx); let ax = Math.sin(w), az = Math.cos(w); if (az < 0) { ax = -ax; az = -az; }
    const l = F.map(p => (p[0] - mx) * ax + (p[2] - mz) * az), a = Math.min(...l), b = Math.max(...l);
    r.spitze += Math.min(...F.filter((p, i) => l[i] > b - (b - a) * 0.2).map(p => p[1])) / 2;
    r.ferse += Math.min(...F.filter((p, i) => l[i] < a + (b - a) * 0.25).map(p => p[1])) / 2;
  }
  return r;
}
window.__messen = async held => {
  const aus = {};
  for (const va of VAR) {
    const d0 = await figurLaden(va + '__' + held); if (!d0) continue; const d = { ...d0, name: held }; aus[va] = {};
    { const b = buehnenFigur({ ...d, clips: {} }); b.gruppe.updateMatrixWorld(true); const e = fussEcken(b.gruppe); aus[va].Bindepose = { ...messen(punkte(e)), sicht: sicht(b.gruppe) }; }
    for (const [titel, anim, waffe, opt = {}] of Z) {
      let gr, mixer, f = null, dauer;
      if (!anim) { const b = buehnenFigur(d); gr = b.gruppe; mixer = b.mixer; dauer = d.clips.Idle?.duration ?? 1; }
      else { f = new Figur(d, '', waffen); gr = f.gruppe; f.setzeAnim(anim, { waffe, ...opt }); for (let i = 0; i < 20; i++) { f.aktualisieren(0.05); f.haltungAnwenden(0.05, new THREE.Vector3(0, 1.45, 30), false); } dauer = f.aktiv.getClip().duration / Math.abs(f.aktiv.timeScale || 1); }
      const ecken = fussEcken(gr), N = 24, w = [], s = [];
      for (let i = 0; i < N; i++) { if (f) { f.aktualisieren(dauer / N); f.haltungAnwenden(dauer / N, new THREE.Vector3(0, 1.45, 30), false); } else mixer.update(dauer / N); gr.updateMatrixWorld(true); w.push(messen(punkte(ecken)));
        if (i % 3 === 0) { if (f?.waffenObjekt) f.waffenObjekt.visible = false; s.push(sicht(gr)); if (f?.waffenObjekt) f.waffenObjekt.visible = true; } }
      const mittel = k => w.reduce((a, x) => a + x[k], 0) / N;
      // sohle = tiefster Punkt im Mittel; hoch = höchste Lage des tiefsten Punkts (Schweben in der Bewegung), tief = niedrigste
      aus[va][titel] = { sicht: s.reduce((a, x) => a + x, 0) / s.length, sichtTief: Math.min(...s), sichtHoch: Math.max(...s), sohle: mittel('sohle'), tief: Math.min(...w.map(x => x.sohle)), hoch: Math.max(...w.map(x => x.sohle)), spitze: mittel('spitze'), ferse: mittel('ferse'), clip: f ? f.aktiv.getClip().name : 'Idle' };
    }
  }
  return aus;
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
const cm = x => (x * 100 >= 0 ? ' ' : '') + (x * 100).toFixed(1);
try {
  const tab = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/`, { breite: 800, hoehe: 600 });
  if (!await tab.warteBis('window.__bereit === true', 60000)) throw new Error('Seite startet nicht: ' + tab.fehler.join(' | '));
  const alle = {};
  for (const h of HELDEN) {
    const r = alle[h] = await tab.ev(`window.__messen(${JSON.stringify(h)})`);
    for (const [va, z] of Object.entries(r)) console.log(`${h} ${va}: ` + Object.entries(z).map(([t, m]) => t === 'Bindepose' ? `Bind ${cm(m.sicht)} S−F ${cm(m.spitze - m.ferse)}`
      : `${t} ${cm(m.sicht)}[${cm(m.sichtTief)}…${cm(m.sichtHoch)}] S−F ${cm(m.spitze - m.ferse)}`).join(' | '));
  }
  if (process.env.JSON) fs.writeFileSync(process.env.JSON, JSON.stringify(alle));
  const fehler = tab.fehler.filter(f => !/404/.test(f)); if (fehler.length) console.log(fehler.slice(0, 5).join('\n'));
} finally { chrome.beenden(); srv.close(); }
