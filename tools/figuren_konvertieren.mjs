// Quaternius Zombie Apocalypse Kit (CC0) -> kompakte GLB fuer das Spiel (kein Browser noetig, nur Node + gltf-transform in tools/node_modules).
// Aufruf:  node tools/figuren_konvertieren.mjs
// Ergebnis (ausgabe aus figuren.json, im Repo):
//   figuren/<name>.glb       Helden (matt, lis, sam, shaun) und Zombies (z_basic, z_chubby, z_ribcage, z_arm): Mesh, Skelett, Animationen, Atlas-Textur, Meshopt
//   figuren/<zombie>_lod.glb vereinfachte Geometrie (nur Skelett + Mesh) fuer Entfernungs-LOD
//   <waffe>.glb              Waffen (pistole, gewehr, schrot, messer, schlaeger) in Eigenform des Kits (Lauf +z, oben +y)
//   (Möbel, auch die Lager-Möbel der Kirche: tools/innen_modelle.mjs)
//   figuren/waffenhand.json  Lage jeder Waffe im Knochen Middle1.L (so haengt sie im Kit an der Hand): t, q (Knoten) und R (Eigenform -> Knotenform)
// Die Clips werden NICHT umbenannt; clipTempo (m/s, Eigengeschwindigkeit der Lauf-Clips) steht in den Extras der Szene (userData.zombi3d.clipTempo).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, resample, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const hier = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(hier, 'figuren.json'), 'utf8'));
for (const k of ['kit', 'quellen']) if (cfg[k]) cfg[k] = cfg[k].replace(/^~/, process.env.HOME);   // Pfade in figuren.json dürfen mit ~ beginnen
const aus = path.resolve(hier, cfg.ausgabe), figDir = path.join(aus, 'figuren'); fs.mkdirSync(figDir, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';

// Eigengeschwindigkeit der Lauf-Clips: Fussziel (Foot.L) wandert in der Standphase um die z-Spanne zurueck
function clipTempo(doc, behalten) {
  const t = {};
  for (const a of doc.getRoot().listAnimations()) {
    const n = a.getName(), anteil = /^Walk/.test(n) ? cfg.schrittAnteil.Walk : /^Run/.test(n) ? cfg.schrittAnteil.Run : 0; if (!anteil) continue;
    const c = a.listChannels().find(k => k.getTargetNode()?.getName() === 'Foot.L' && k.getTargetPath() === 'translation'); if (!c) continue;
    const zeit = c.getSampler().getInput().getArray(), v = c.getSampler().getOutput().getArray(); let mn = 1e9, mx = -1e9;
    for (let i = 2; i < v.length; i += 3) { mn = Math.min(mn, v[i]); mx = Math.max(mx, v[i]); }
    t[n] = +((mx - mn) / (anteil * zeit[zeit.length - 1])).toFixed(3);
  }
  return t;
}

async function figur(name, datei, clips) {
  const doc = await io.read(path.join(cfg.kit, 'Characters/glTF', datei + '.gltf')), root = doc.getRoot();
  for (const n of root.listNodes()) if (cfg.waffenKnoten.includes(n.getName()) && n.getMesh()) n.dispose();
  for (const a of root.listAnimations()) if (!clips.includes(a.getName())) a.dispose();
  const tempo = clipTempo(doc);
  root.listScenes()[0].setExtras({ zombi3d: { clipTempo: tempo } });
  await doc.transform(prune(), dedup(), weld(), resample());
  // LOD: aus demselben Dokument vereinfachen (nur Zombies), ohne Animationen/Texturen
  const ziel = path.join(figDir, name + '.glb');
  if (name.startsWith('z_')) {
    const ld = await io.readBinary(await io.writeBinary(doc));
    for (const a of ld.getRoot().listAnimations()) a.dispose();
    await ld.transform(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.lod, error: 0.05 }), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    for (const t of ld.getRoot().listTextures()) t.dispose();
    await io.write(path.join(figDir, name + '_lod.glb'), ld);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(ziel, doc);
  console.log(name, kb(ziel), 'Tempo', JSON.stringify(tempo));
}

// Waffe: Eigenform aus Weapons/glTF; Lage in Middle1.L aus dem Kit-Character (Knoten-Transform + Abbildung Eigenform -> Kit-Netz per kleinste Quadrate)
function loese3(M, b) { const a = M.map((r, i) => [...r, b[i]]); for (let i = 0; i < 3; i++) { let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; for (let r = 0; r < 3; r++) { if (r === i) continue; const f = a[r][i] / a[i][i]; for (let c = i; c <= 3; c++) a[r][c] -= f * a[i][c]; } } return a.map((r, i) => r[3] / r[i]); }
const nv = u => { const l = Math.hypot(...u); return u.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function positionen(node) { const a = node.getMesh().listPrimitives()[0].getAttribute('POSITION'), arr = a.getArray(), p = []; for (let i = 0; i < arr.length; i += 3) p.push([arr[i], arr[i + 1], arr[i + 2]]); return p; }
async function waffe(name, w, kitChar) {
  const doc = await io.read(path.join(cfg.kit, 'Weapons/glTF', w.datei + '.gltf'));
  const A = positionen(doc.getRoot().listNodes().find(n => n.getMesh())), kn = kitChar.getRoot().listNodes().find(n => n.getName() === w.knoten && n.getMesh()), B = positionen(kn);
  const mA = [0, 1, 2].map(k => A.reduce((s, p) => s + p[k], 0) / A.length), mB = [0, 1, 2].map(k => B.reduce((s, p) => s + p[k], 0) / B.length);
  const AtA = [0, 1, 2].map(i => [0, 1, 2].map(j => A.reduce((s, p) => s + (p[i] - mA[i]) * (p[j] - mA[j]), 0)));
  const M = [0, 1, 2].map(r => loese3(AtA, [0, 1, 2].map(j => A.reduce((s, p, i) => s + (p[j] - mA[j]) * (B[i][r] - mB[r]), 0))));   // Zeilen: B = M * A
  const res = A.reduce((s, p, i) => s + Math.hypot(...M.map((m, r) => m[0] * (p[0] - mA[0]) + m[1] * (p[1] - mA[1]) + m[2] * (p[2] - mA[2]) + mB[r] - B[i][r])), 0) / A.length;
  if (res > 1e-3 || Math.hypot(...mA) > 1e3) throw new Error('Waffe ' + name + ': Abbildung nicht exakt (' + res + ')');
  // orthonormalisieren (Spalten), Rechtssystem
  const c0 = nv([M[0][0], M[1][0], M[2][0]]), c1raw = [M[0][1], M[1][1], M[2][1]], c2 = nv(kreuz(c0, c1raw)), c1 = kreuz(c2, c0);
  const R = [c0[0], c1[0], c2[0], c0[1], c1[1], c2[1], c0[2], c1[2], c2[2]];
  await doc.transform(prune(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const ziel = path.join(aus, name + '.glb'); await io.write(ziel, doc);
  console.log('Waffe', name, kb(ziel), 'Abbildungsfehler', res.toExponential(1));
  return { t: kn.getTranslation().map(v => +v.toFixed(5)), q: kn.getRotation().map(v => +v.toFixed(6)), R: R.map(v => +v.toFixed(6)) };
}

for (const [n, d] of Object.entries(cfg.helden)) await figur(n, d, cfg.heldenClips);
for (const [n, d] of Object.entries(cfg.zombies)) await figur(n, d, cfg.zombieClips);
const kitChar = await io.read(path.join(cfg.kit, 'Characters/glTF/Characters_Matt.gltf')), hand = {};
for (const [n, w] of Object.entries(cfg.waffen)) hand[n] = await waffe(n, w, kitChar);
// Lager-Möbel (cfg.lager) und alle übrigen Möbel baut tools/innen_modelle.mjs
fs.writeFileSync(path.join(figDir, 'waffenhand.json'), JSON.stringify({ knochen: 'Middle1.L', waffen: hand }));
fs.copyFileSync(path.join(cfg.kit, 'License.txt'), path.join(figDir, 'LICENSE-Quaternius.txt'));
