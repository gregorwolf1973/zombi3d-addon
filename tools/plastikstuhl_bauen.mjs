// Poly Haven „plastic_monobloc_chair_01“ (CC0, https://polyhaven.com/a/plastic_monobloc_chair_01) stark vereinfachen und als kleines Netz einbacken:
// client/modelle/gartenstuhl.mjs (Eckpunkte als Int16 in Millimetern, Ursprung Mitte unten, Index Uint16; nur Form, die Farbe setzt das Spiel).
// Aufruf: node tools/plastikstuhl_bauen.mjs [Dreiecke=380] [Quelle=~/code/zombi3d-quellen/strassendinge/plastikstuhl/plastic_monobloc_chair_01_1k.gltf]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
const hier = path.dirname(fileURLToPath(import.meta.url));
const ziel = +process.argv[2] || 380, quelle = process.argv[3] || path.join(os.homedir(), 'code/zombi3d-quellen/strassendinge/plastikstuhl/plastic_monobloc_chair_01_1k.gltf');
await MeshoptSimplifier.ready;
const doc = await new NodeIO().read(quelle);
const pos = [], idx = [];
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const P = p.getAttribute('POSITION').getArray(), I = p.getIndices()?.getArray(), k = pos.length / 3;
  for (const v of P) pos.push(v); for (const i of I) idx.push(i + k);
}
// Eckpunkte nach Lage verschweißen (UV-Nähte trennen sonst die Fläche)
const karte = new Map(), neu = [], q = v => Math.round(v * 20000), map = new Uint32Array(pos.length / 3);
for (let i = 0; i < pos.length / 3; i++) { const k = q(pos[i * 3]) + ',' + q(pos[i * 3 + 1]) + ',' + q(pos[i * 3 + 2]); let j = karte.get(k); if (j === undefined) { j = neu.length / 3; karte.set(k, j); neu.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } map[i] = j; }
const ind = Uint32Array.from(idx, i => map[i]), P = new Float32Array(neu);
const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
console.log('vorher', ind.length / 3, 'Dreiecke, Maße m', mx.map((v, k) => (v - mn[k]).toFixed(3)).join(' × '));
for (let i = 0; i < P.length; i += 3) { P[i] -= (mn[0] + mx[0]) / 2; P[i + 1] -= mn[1]; P[i + 2] -= (mn[2] + mx[2]) / 2; }
const [s, fehler] = MeshoptSimplifier.simplify(ind, P, 3, ziel * 3, 0.05, []);
console.log('nachher', s.length / 3, 'Dreiecke, Fehler', fehler);
const benutzt = [...new Set(s)].sort((a, b) => a - b), nr = new Map(benutzt.map((v, i) => [v, i]));
const vp = new Int16Array(benutzt.length * 3); benutzt.forEach((v, i) => { for (let k = 0; k < 3; k++) vp[i * 3 + k] = Math.round(P[v * 3 + k] * 1000); });
const ix = new Uint16Array(s.length); s.forEach((v, i) => { ix[i] = nr.get(v); });
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const mn2 = [1e9, 1e9, 1e9], mx2 = [-1e9, -1e9, -1e9];
for (let i = 0; i < vp.length; i += 3) for (let k = 0; k < 3; k++) { mn2[k] = Math.min(mn2[k], vp[i + k]); mx2[k] = Math.max(mx2[k], vp[i + k]); }
const text = `// Gartenstuhl aus Poly Haven „plastic_monobloc_chair_01“ (CC0), erzeugt von tools/plastikstuhl_bauen.mjs – NICHT von Hand ändern.
// ${s.length / 3} Dreiecke, ${benutzt.length} Eckpunkte; Maße (mm) ${mx2.map((v, k) => v - mn2[k]).join(' × ')}; Ursprung Mitte unten.
// pos: Int16 (mm) x y z, idx: Uint16 – beide base64 (little endian).
const dek = (b, T) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); };
export const STUHL = { pos: dek('${b64(vp)}', Int16Array), idx: dek('${b64(ix)}', Uint16Array) };
`;
fs.writeFileSync(path.join(hier, '../zombi3d/client/modelle/gartenstuhl.mjs'), text); console.log('geschrieben', text.length, 'Byte');
