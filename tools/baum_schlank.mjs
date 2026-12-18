// 16.12. Gregor: „die Baumwurzeln sind hässlich und 5x zu groß“. Die Quaternius-Bäume haben Comic-Stämme (16 m hoch: Fuß über 1 m dick, mit Wurzelzacken).
// Hier werden die fertigen glb-Dateien einmal umgebaut (keine Laufzeitkosten): Stamm rund um seine Achse auf FUSS verschlankt, Wurzelzacken eingeebnet, Äste entlang
// ihrer eigenen Dicke dünner, lose angesetzte Aststücke rücken an den dünneren Stamm nach. Idempotent (Wurzel-Extras z3dSchlank).
// Aufruf: node tools/baum_schlank.mjs   – danach: node tools/baum_messen.mjs (Profil für Kollision und Schüsse), dann tools/baeume_ultra_bauen.mjs.
// Reihenfolge beim Neubau aus dem Kit: pflanzen_bauen → pflanzen_farben → baum_schlank → baum_messen → baeume_ultra_bauen → hindernisse_pruefen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FUSS = { laub: 0.0225, nadel: 0.0195 };   // Radius des Stammfußes als Anteil der Baumhöhe (im Spiel mal BAUM_QUER: 16 m hoch → 0,50 m / 0,44 m Durchmesser)
// Faktor in der Höhe f: unten am stärksten, zur Spitze hin zurück auf das Modell – so, dass der Stamm nach oben nie dicker wird
export const faktor = (k0, f) => k0 + (1 - k0) * Math.max(0, Math.min(1, f)) ** 1.7;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Eckpunkte am selben Ort zusammenfassen (Nähte der Textur dürfen nicht aufreißen) → { ort[], von[Ecke] }
export function verschweissen(pos, genau = 5e-5) {
  const m = new Map(), ort = [], von = new Int32Array(pos.length / 3);
  for (let i = 0; i < von.length; i++) { const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], k = p.map(v => Math.round(v / genau)).join(','); let n = m.get(k); if (n === undefined) { n = ort.length; ort.push(p); m.set(k, n); } von[i] = n; }
  return { ort, von };
}
// zusammenhängende Stücke → je Stück die Dreiecke (Ecknummern in ort)
export function stuecke(von, index, n) {
  const e = Int32Array.from({ length: n }, (_, i) => i), w = i => { while (e[i] !== i) i = e[i] = e[e[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) { const a = w(von[index[t]]); e[w(von[index[t + 1]])] = a; e[w(von[index[t + 2]])] = a; }
  const s = new Map(); for (let t = 0; t < index.length; t += 3) { const d = [von[index[t]], von[index[t + 1]], von[index[t + 2]]]; if (d[0] === d[1] || d[1] === d[2] || d[0] === d[2]) continue; const k = w(d[0]); (s.get(k) ?? s.set(k, []).get(k)).push(d); }
  return [...s.values()];
}
const normalen = (ort, dreiecke) => { const n = new Map(); for (const d of dreiecke) { const f = kreuz(sub(ort[d[1]], ort[d[0]]), sub(ort[d[2]], ort[d[0]])); for (const i of d) { const a = n.get(i) ?? [0, 0, 0]; a[0] += f[0]; a[1] += f[1]; a[2] += f[2]; n.set(i, a); } } for (const [i, a] of n) { const l = Math.hypot(...a) || 1; n.set(i, a.map(v => v / l)); } return n; };
// Dicke des Holzes unter jedem Eckpunkt: Strahl nach innen bis zur Gegenseite, dann Median mit den Nachbarn
export function dicken(ort, dreiecke, nor) {
  const roh = new Map(), nach = new Map();
  for (const d of dreiecke) for (const i of d) { const s = nach.get(i) ?? nach.set(i, new Set([i])).get(i); for (const j of d) s.add(j); }
  for (const [i, n] of nor) {
    const r = [-n[0], -n[1], -n[2]], o = ort[i]; let best = Infinity;
    for (const d of dreiecke) {
      if (d[0] === i || d[1] === i || d[2] === i) continue;
      const a = ort[d[0]], e1 = sub(ort[d[1]], a), e2 = sub(ort[d[2]], a), p = kreuz(r, e2), det = punkt(e1, p); if (Math.abs(det) < 1e-14) continue;
      const s = sub(o, a), u = punkt(s, p) / det; if (u < -1e-4 || u > 1.0001) continue;
      const q = kreuz(s, e1), v = punkt(r, q) / det; if (v < -1e-4 || u + v > 1.0001) continue;
      const t = punkt(e2, q) / det; if (t > 2e-4 && t < best) best = t;
    }
    roh.set(i, best);
  }
  const aus = new Map(); for (const [i, s] of nach) { const l = [...s].map(j => roh.get(j)).filter(Number.isFinite).sort((a, b) => a - b); aus.set(i, l.length ? l[l.length >> 1] : 0); }
  return aus;
}
// Schnittringe eines Stücks in der Höhe y → [x, z, r]
function ringe(ort, dreiecke, y) {
  const e = new Map(), pk = new Map(), w = k => { while (e.get(k) !== k) k = e.get(k); return k; };
  for (const d of dreiecke) {
    const s = []; for (let k = 0; k < 3; k++) { const i = d[k], j = d[(k + 1) % 3], a = ort[i], b = ort[j]; if ((a[1] < y) !== (b[1] < y)) { const u = (y - a[1]) / (b[1] - a[1]), id = i < j ? i + '_' + j : j + '_' + i; pk.set(id, [a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]); if (!e.has(id)) e.set(id, id); s.push(id); } }
    if (s.length === 2) e.set(w(s[0]), w(s[1]));
  }
  const g = new Map(); for (const id of pk.keys()) { const k = w(id); (g.get(k) ?? g.set(k, []).get(k)).push(pk.get(id)); }
  return [...g.values()].map(q => { const x = q.reduce((a, p) => a + p[0], 0) / q.length, z = q.reduce((a, p) => a + p[1], 0) / q.length; return [x, z, q.reduce((a, p) => a + Math.hypot(p[0] - x, p[1] - z), 0) / q.length]; });
}
const weich = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

// pos: Holz-Eckpunkte (Höhe des ganzen Baums = 1, Fuß auf 0), index: Dreiecke → neue Eckpunkte (gleiche Reihenfolge) und ein Bericht
export function schlank(pos, index, fussRadius) {
  const { ort, von } = verschweissen(pos), st = stuecke(von, index, ort.length).map(d => ({ d, ecken: [...new Set(d.flat())] }));
  for (const s of st) s.tief = Math.min(...s.ecken.map(i => ort[i][1]));
  const stamm = st.filter(s => s.tief < 0.05).sort((a, b) => b.ecken.length - a.ecken.length)[0];
  // Stammachse von unten nach oben verfolgen
  const achse = []; let vor = null;
  for (let f = 0.005; f < 0.96; f += 0.01) { const r = ringe(ort, stamm.d, f).filter(q => q[2] > 0.002), n = vor ? r.filter(q => q[2] > vor[2] * 0.55 && Math.hypot(q[0] - vor[0], q[1] - vor[1]) < vor[2] * 1.2).sort((a, b) => Math.hypot(a[0] - vor[0], a[1] - vor[1]) - Math.hypot(b[0] - vor[0], b[1] - vor[1]))[0] : r.sort((a, b) => b[2] - a[2])[0]; if (n) vor = [n[0], n[1], vor ? Math.min(n[2], vor[2] * 1.02) : n[2]]; achse.push([f, ...vor]); }
  const bei = f => { const u = Math.max(0, Math.min(achse.length - 1.001, (f - 0.005) / 0.01)), i = Math.floor(u), a = achse[i], b = achse[i + 1]; return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * (u - i)); };
  const k0 = Math.min(1, fussRadius / bei(0.01)[2]), neu = ort.map(p => [...p]); let geschoben = 0;
  for (const s of st) {
    const nor = normalen(ort, s.d), dick = dicken(ort, s.d, nor); let dx = 0, dz = 0;
    if (s !== stamm) {   // loses Aststück: rückt um so viel nach innen, wie der Stamm an seiner Ansatzstelle dünner wird
      let nah = null, ab = Infinity; for (const i of s.ecken) { const [x, z] = bei(ort[i][1]), a = Math.hypot(ort[i][0] - x, ort[i][2] - z); if (a < ab) { ab = a; nah = i; } }
      const p = ort[nah], [x, z, r] = bei(p[1]); if (ab < r * 1.6) { const m = s.ecken.reduce((a, i) => [a[0] + ort[i][0] / s.ecken.length, a[1] + ort[i][2] / s.ecken.length], [0, 0]), l = Math.hypot(m[0] - x, m[1] - z) || 1, weg = (1 - faktor(k0, p[1])) * r; dx = (x - m[0]) / l * weg; dz = (z - m[1]) / l * weg; geschoben++; }
    }
    for (const i of s.ecken) {
      const p = ort[i], f = p[1], k = faktor(k0, f), n = nor.get(i), [cx, cz, r] = bei(f), t = Math.min(dick.get(i), r * 2.2) / 2 * (1 - k), ast = [p[0] - n[0] * t + dx, p[1] - n[1] * t, p[2] - n[2] * t + dz];
      if (s !== stamm) { neu[i] = ast; continue; }
      // Stamm: um die Achse verkleinern; was weiter heraussteht als der mittlere Radius (Wurzelzacken), auf 35 % des Überstands
      const ax = p[0] - cx, az = p[2] - cz, a = Math.hypot(ax, az) || 1e-9, ziel = Math.min(a, r) * k + Math.max(0, a - r) * k * 0.35, rad = [cx + ax / a * ziel, p[1], cz + az / a * ziel], u = weich(0.26, 0.34, f);
      neu[i] = rad.map((v, c) => v + (ast[c] - v) * u);
    }
  }
  const aus = new Float32Array(pos.length); for (let i = 0; i < von.length; i++) aus.set(neu[von[i]], i * 3);
  return { pos: aus, k0, stuecke: st.length, geschoben };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions'), { meshopt, normals } = await import('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await import('meshoptimizer');
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const AUS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d/client/modelle/pflanzen'), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  for (const name of ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3']) {
    const datei = path.join(AUS, name + '.glb'), doc = await io.read(datei), wurzel = doc.getRoot(); if (wurzel.listScenes()[0].getExtras()?.z3dSchlank) { console.log(name, 'schon schlank'); continue; }
    // alles in Weltkoordinaten (Knotenmatrix), Quantisierung auflösen
    const teile = []; let u = Infinity, o = -Infinity;
    for (const k of wurzel.listNodes()) { const m = k.getWorldMatrix(); for (const p of k.getMesh()?.listPrimitives() ?? []) {
      const a = p.getAttribute('POSITION'), n = a.getCount(), w = new Float32Array(n * 3), e = []; for (let i = 0; i < n; i++) { const [x, y, z] = a.getElement(i, e); for (let c = 0; c < 3; c++) w[i * 3 + c] = m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c]; u = Math.min(u, w[i * 3 + 1]); o = Math.max(o, w[i * 3 + 1]); }
      teile.push({ k, p, a, w, m });
    } }
    const h = o - u, rinde = teile.filter(t => /^Bark/.test(t.p.getMaterial().getName())); if (rinde.length !== 1) throw new Error(name + ': Rinde nicht eindeutig');
    const [t] = rinde, norm = t.w.map((v, i) => (i % 3 === 1 ? v - u : v) / h), idx = t.p.getIndices().getArray(), r = schlank(norm, idx, /^Pine/.test(name) ? FUSS.nadel : FUSS.laub);
    // zurück in den Raum des Knotens (nur Verschiebung und Maßstab)
    const [sx, sy, sz] = t.k.getWorldScale(), tr = t.k.getWorldTranslation(); if (t.k.getWorldRotation().some((v, i) => Math.abs(v - (i === 3 ? 1 : 0)) > 1e-5)) throw new Error(name + ': Knoten gedreht');
    const roh = new Float32Array(r.pos.length); for (let i = 0; i < roh.length; i += 3) { roh[i] = (r.pos[i] * h - tr[0]) / sx; roh[i + 1] = (r.pos[i + 1] * h + u - tr[1]) / sy; roh[i + 2] = (r.pos[i + 2] * h - tr[2]) / sz; }
    t.p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(roh).setBuffer(wurzel.listBuffers()[0])); wurzel.listScenes()[0].setExtras({ ...wurzel.listScenes()[0].getExtras(), z3dSchlank: 1 });
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(datei, doc);
    console.log(name.padEnd(13), 'Fuß × ' + r.k0.toFixed(2), r.stuecke + ' Stücke,', r.geschoben, 'nachgerückt,', (fs.statSync(datei).size / 1024).toFixed(0) + ' kB');
  }
}
