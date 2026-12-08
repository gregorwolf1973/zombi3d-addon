// Lage der Ego-Kamera in einem Waffenpaket ausrechnen (für client/egopaket.mjs): Pose = erster Schlüssel des Ziel-Clips (sonst Idle),
// dann im Rahmen des Kopfknochens: Richtung Kopf → Waffenknochen und Richtung entlang der Waffe (Waffenknochen → Kind). Aufruf:
//   node tools/egopaket_lage.mjs <datei.glb> <kopf> <waffenknochen> [clipende]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [datei, kopfName, waffeName, clipEnde] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(datei), root = doc.getRoot();
const knoten = root.listNodes(), finde = n => knoten.find(k => k.getName() === n || k.getName().startsWith(n + '_'));
// Pose aus dem Clip setzen (erster Schlüssel je Kanal)
const clips = root.listAnimations(), clip = clips.find(c => clipEnde && c.getName().endsWith('_' + clipEnde)) ?? clips.find(c => /Aim_Idle|Idle_Aim/.test(c.getName())) ?? clips.find(c => /Idle$/.test(c.getName()));
for (const ch of clip.listChannels()) {
  const s = ch.getSampler(), aus = s.getOutput().getElement(0, []), k = ch.getTargetNode(), p = ch.getTargetPath();
  if (p === 'translation') k.setTranslation(aus); else if (p === 'rotation') k.setRotation(aus); else if (p === 'scale') k.setScale(aus);
}
// Weltmatrizen (Spalten-Hauptordnung wie glTF)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const eltern = new Map(); for (const k of knoten) for (const c of k.listChildren()) eltern.set(c, k);
const welt = k => { let m = k.getMatrix(); for (let e = eltern.get(k); e; e = eltern.get(e)) m = mul(e.getMatrix(), m); return m; };
const pos = m => [m[12], m[13], m[14]], achse = (m, i) => { const v = [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]], l = Math.hypot(...v); return v.map(x => x / l); };
const kopf = finde(kopfName), waffe = finde(waffeName);
const K = welt(kopf), W = welt(waffe), ax = [0, 1, 2].map(i => achse(K, i));
const imKopf = v => ax.map(a => +(a[0] * v[0] + a[1] * v[1] + a[2] * v[2]).toFixed(2));
const d = pos(W).map((x, i) => x - pos(K)[i]), l = Math.hypot(...d);
console.log(datei.split('/').pop(), 'Clip', clip.getName(), '| Kopf', kopf.getName(), '| Waffe', waffe.getName());
console.log('  Kopf → Waffe im Kopfrahmen (x, y, z):', imKopf(d.map(x => x / l)), 'Abstand', +l.toFixed(2));
for (let i = 0; i < 3; i++) console.log(`  Waffenachse ${'xyz'[i]} im Kopfrahmen:`, imKopf(achse(W, i)));
