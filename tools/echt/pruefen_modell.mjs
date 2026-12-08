// Prüft Sketchfab-GLB: Skelett (Gelenke, Namen), Dreiecke, Texturen, Höhe, Animationen. Aufruf: node pruefen_modell.mjs datei.glb [namen]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]), r = doc.getRoot();
let tris = 0, ymin = 1e9, ymax = -1e9;
for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; const mm = p.getAttribute('POSITION'); ymin = Math.min(ymin, mm.getMin([])[1]); ymax = Math.max(ymax, mm.getMax([])[1]); }
console.log('Meshes', r.listMeshes().length, 'Prims', r.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0), 'Tris', tris, 'Skins', r.listSkins().length, 'Y', ymin.toFixed(2), ymax.toFixed(2));
console.log('Texturen', r.listTextures().map(t => (t.getSize() ?? []).join('x') + ' ' + t.getMimeType()).join(', '));
console.log('Materialien', r.listMaterials().map(m => m.getName()).join(', '));
console.log('Anim', r.listAnimations().map(a => a.getName() + '(' + a.listChannels().length + ')').join(', '));
for (const s of r.listSkins()) { const j = s.listJoints(); console.log('Skin', s.getName(), j.length, 'Gelenke'); if (process.argv[3]) console.log(j.map(x => x.getName()).join(' ')); }
// Knotenbaum oben
const zeig = (n, d) => { if (d > 3) return; console.log(' '.repeat(d * 2) + n.getName(), n.getMesh() ? '[mesh]' : '', n.getScale().map(v => +v.toFixed(3)).join(','), n.getRotation().map(v => +v.toFixed(2)).join(',')); n.listChildren().forEach(c => zeig(c, d + 1)); };
if (process.argv[3] === 'baum') r.listScenes()[0].listChildren().forEach(c => zeig(c, 0));
