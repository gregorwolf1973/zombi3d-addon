// Test (Gregor 10.12.): Koppel (Gürtel) mit Taschen der BW-Soldatinnen auf eine Rocketbox-Figur übertragen.
// Die Taschen kommen aus dem Ausrüstungsnetz von Military_Female (Material *_equipment, nur Teile auf Gürtelhöhe), der Gürtel selbst ist bei den
// Soldatinnen fest ins Körpernetz eingearbeitet und wird darum als glattes Band um die Hüfte des Ziels neu gebaut (Querschnitt der Körperdreiecke, 64 Teilstücke).
// Beides bleibt gehäutet (Gewichte: Taschen von der Quelle, Knochen nach Namen; Gürtel von der nächsten Körperecke des Ziels).
// Die Figuren sind quantisiert (KHR_mesh_quantization, je Datei eigener Maßstab in den Bindematrizen): gerechnet wird in Metern der Bindepose (D = Knoten·IBM).
// 10.12. Tobias: node tools/koppel_tauschen.mjs zombi3d/client/modelle/figuren/bw_f1.glb zombi3d/client/modelle/figuren/bw_m5.glb zombi3d/client/modelle/figuren/bw_m5.glb (nach helm_tauschen.mjs)
// Aufruf: node tools/koppel_tauschen.mjs <quelle bw_f1.glb> <ziel.glb> <ausgabe.glb>   (Ziel darf schon Helm/Mütze haben; ein alter Knoten „koppel“ wird ersetzt)
// Feinlage über Umgebung (Meter): HOCH (Gürtel samt Taschen), GURTEL (nur Gürtel, Vorgabe 0,05), TASCHEN (nur Taschen, Vorgabe −0,02), AUSSEN (Taschen nach außen), DICKE (Gürtel über dem Körper)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from '../zombi3d/client/lib/three.module.js';

const [quelle, ziel, ausgabe] = process.argv.slice(2);
const HOCH = +(process.env.HOCH ?? 0), GURTEL = +(process.env.GURTEL ?? 0.05), TASCHEN = +(process.env.TASCHEN ?? -0.02),   // Gregor 10.12.: Gürtel 5 cm höher, Taschen 2 cm tiefer
      AUSSEN = +(process.env.AUSSEN ?? 0.004), DICKE = +(process.env.DICKE ?? 0.007);
const BAND = 0.022, SEG = 64, BINS = 72;   // halbe Gürtelbreite (m)
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const F = await io.read(quelle), M = await io.read(ziel);
for (const n of M.getRoot().listNodes().filter(n => n.getName() === 'koppel')) { n.getMesh()?.dispose(); n.dispose(); }

// Netzraum → Meter (Bindepose): D = Weltmatrix eines Knochens · seine inverse Bindematrix (für alle Knochen gleich)
const raum = doc => { const s = doc.getRoot().listSkins()[0], m = []; s.getInverseBindMatrices().getElement(0, m); return new THREE.Matrix4().fromArray(s.listJoints()[0].getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(m)); };
const DF = raum(F), DM = raum(M), DMi = DM.clone().invert(), nF = new THREE.Matrix3().getNormalMatrix(DF), nMi = new THREE.Matrix3().getNormalMatrix(DMi);
const knochen = (doc, name) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(doc.getRoot().listSkins()[0].listJoints().find(j => j.getName() === name).getWorldMatrix()));
const pF = knochen(F, 'Hips'), pM = knochen(M, 'Hips'), sF = knochen(F, 'Spine2'), sM = knochen(M, 'Spine2');
const H_F = new THREE.Vector3(0, 0.125, 0).applyMatrix4(DF).y;   // Gürtelmitte der Soldatinnen: Höhe der D-Ringe (Netzraum y≈0,125)
const sy = (sM.y - pM.y) / (sF.y - pF.y), H_M = pM.y + (H_F - pF.y) * sy + HOCH;
console.log('Hüfte F/M', pF.y.toFixed(3), pM.y.toFixed(3), 'Rumpf-Verhältnis', sy.toFixed(3), 'Gürtelmitte F/M', H_F.toFixed(3), H_M.toFixed(3));

const koerper = doc => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).find(p => /_body$/.test(p.getMaterial()?.getName() ?? ''));
const welt = (prim, D) => { const P = prim.getAttribute('POSITION'), v = [], o = []; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); o.push(new THREE.Vector3().fromArray(v).applyMatrix4(D)); } return o; };
// Hüftprofil in Höhe h: Schnitt der Körperdreiecke mit der Ebene, größter Abstand je Winkelfach um die Mitte, Lücken auffüllen, glätten
function profil(prim, D, h) {
  const W = welt(prim, D), I = prim.getIndices().getArray(), pts = [];
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = W[I[t + k]], b = W[I[t + (k + 1) % 3]]; if ((a.y - h) * (b.y - h) > 0 || a.y === b.y) continue;
    const f = (h - a.y) / (b.y - a.y); pts.push([a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f]);
  }
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  const r = new Array(BINS).fill(0);
  for (const [x, z] of pts) { const b = Math.floor(((Math.atan2(x - c[0], z - c[1]) / (2 * Math.PI) + 1) % 1) * BINS) % BINS; r[b] = Math.max(r[b], Math.hypot(x - c[0], z - c[1])); }
  for (let b = 0; b < BINS; b++) if (!r[b]) { let l = 1; while (!r[(b - l + BINS) % BINS] && l < BINS) l++; let q = 1; while (!r[(b + q) % BINS] && q < BINS) q++; r[b] = (r[(b - l + BINS) % BINS] * q + r[(b + q) % BINS] * l) / (l + q); }
  let g = r; for (let k = 0; k < 2; k++) g = g.map((_, b) => (g[(b - 1 + BINS) % BINS] + 2 * g[b] + g[(b + 1) % BINS]) / 4);
  const an = w => { const t = ((w / (2 * Math.PI) + 1) % 1) * BINS, b = Math.floor(t) % BINS, f = t - Math.floor(t); return g[b] * (1 - f) + g[(b + 1) % BINS] * f; };
  return { c, an, n: pts.length };
}
const prF = profil(koerper(F), DF, H_F), prM = profil(koerper(M), DM, H_M);
console.log('Profil Punkte F/M', prF.n, prM.n, 'Radius vorn F/M', prF.an(0).toFixed(3), prM.an(0).toFixed(3), 'Seite', prF.an(Math.PI / 2).toFixed(3), prM.an(Math.PI / 2).toFixed(3), 'hinten', prF.an(Math.PI).toFixed(3), prM.an(Math.PI).toFixed(3));

const buf = M.getRoot().listBuffers()[0], haut = M.getRoot().listNodes().find(n => n.getSkin()).getSkin();
const jF = F.getRoot().listSkins()[0].listJoints().map(j => j.getName()), jM = haut.listJoints().map(j => j.getName());
const acc = (typ, arr) => M.createAccessor().setType(typ).setArray(arr).setBuffer(buf);
const mesh = M.createMesh('koppel'), v3 = new THREE.Vector3();
const nachM = (p, arr) => { v3.copy(p).applyMatrix4(DMi); arr.push(v3.x, v3.y, v3.z); };
const normM = (n, arr) => { v3.copy(n).applyMatrix3(nMi).normalize(); arr.push(v3.x, v3.y, v3.z); };

// ---- Taschen: Teile des Ausrüstungsnetzes auf Gürtelhöhe, je Teil radial um den Unterschied der Hüftprofile verschoben (Form bleibt) ----
{
  const q = F.getRoot().listMeshes().flatMap(m => m.listPrimitives()).find(p => /_equipment$/.test(p.getMaterial()?.getName() ?? ''));
  const P = q.getAttribute('POSITION'), I = q.getIndices().getArray(), n = P.getCount(), par = [...Array(n).keys()], f = x => par[x] === x ? x : (par[x] = f(par[x]));
  const key = new Map(), v = []; for (let i = 0; i < n; i++) { P.getElement(i, v); const k = v.map(x => Math.round(x * 1e4)).join(); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); }
  for (let t = 0; t < I.length; t += 3) { par[f(I[t])] = f(I[t + 1]); par[f(I[t])] = f(I[t + 2]); }
  const W = welt(q, DF), teil = new Map(), prT = profil(koerper(M), DM, H_M + TASCHEN), prS = prT.c;   // Hüftumfang auf der Höhe, auf der die Taschen jetzt sitzen
  for (let i = 0; i < n; i++) { P.getElement(i, v); const r = f(i), e = teil.get(r) ?? { hi: -9, s: new THREE.Vector3(), n: 0 }; e.hi = Math.max(e.hi, v[1]); e.s.add(W[i]); e.n++; teil.set(r, e); }
  const nehmen = new Set([...teil].filter(([, e]) => e.hi < 0.33).map(([r]) => r));   // Netzraum der Quelle: Brusttaschen und Funkgerät liegen höher
  console.log('Taschen:', nehmen.size, 'von', teil.size, 'Teilen');
  // Texturkoordinaten sind quantisiert: Ausschnitt (KHR_texture_transform an der Farbtextur) gleich einrechnen, das Ziel bekommt echte UV
  const tt = q.getMaterial().getBaseColorTextureInfo()?.getExtension('KHR_texture_transform'), uvOff = tt?.getOffset() ?? [0, 0], uvSk = tt?.getScale() ?? [1, 1];
  if (tt?.getRotation()) throw new Error('Texturdrehung nicht unterstützt');
  console.log('UV-Ausschnitt', uvOff, uvSk);
  const alt2neu = new Map(), pos = [], nor = [], uv = [], jo = [], we = [], N = q.getAttribute('NORMAL'), T = q.getAttribute('TEXCOORD_0'), J = q.getAttribute('JOINTS_0'), WE = q.getAttribute('WEIGHTS_0'), e = [];
  for (let i = 0; i < n; i++) {
    const r = f(i); if (!nehmen.has(r)) continue;
    const t = teil.get(r), cx = t.s.x / t.n, cz = t.s.z / t.n, w = Math.atan2(cx - prF.c[0], cz - prF.c[1]);
    const d = prT.an(w) - prF.an(w) + AUSSEN, p = W[i];
    alt2neu.set(i, pos.length / 3);
    nachM(new THREE.Vector3(p.x - prF.c[0] + prS[0] + Math.sin(w) * d, H_M + (p.y - H_F) * sy + TASCHEN, p.z - prF.c[1] + prS[1] + Math.cos(w) * d), pos);
    N.getElement(i, e); normM(new THREE.Vector3().fromArray(e).applyMatrix3(nF), nor);
    T.getElement(i, e); uv.push(e[0] * uvSk[0] + uvOff[0], e[1] * uvSk[1] + uvOff[1]); WE.getElement(i, e); we.push(...e);
    J.getElement(i, e); for (let c = 0; c < 4; c++) { const z = jM.indexOf(jF[e[c]]); jo.push(z < 0 ? jM.indexOf('Spine') : z); }
  }
  if (process.env.PRUEFEN) for (const r of nehmen) {   // je Tasche: Anteil der Ecken innerhalb des Körperumfangs auf ihrer Höhe
    let drin = 0, n2 = 0, w0 = 0; const t = teil.get(r); for (let i = 0; i < n; i++) { if (f(i) !== r) continue; const k = alt2neu.get(i), x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], pw = new THREE.Vector3(x, y, z).applyMatrix4(DM);
      const pr = profil(koerper(M), DM, pw.y), w = Math.atan2(pw.x - pr.c[0], pw.z - pr.c[1]); if (Math.hypot(pw.x - pr.c[0], pw.z - pr.c[1]) < pr.an(w)) drin++; n2++; w0 = w; if (n2 > 60) break; }
    console.log('Tasche', r, 'Winkel', Math.round(Math.atan2(t.s.x / t.n - prF.c[0], t.s.z / t.n - prF.c[1]) * 180 / Math.PI), 'innen', drin, '/', n2);
  }
  const idx = []; for (let t = 0; t < I.length; t += 3) if (nehmen.has(f(I[t]))) idx.push(alt2neu.get(I[t]), alt2neu.get(I[t + 1]), alt2neu.get(I[t + 2]));
  const mq = q.getMaterial(), mz = M.createMaterial('koppel_taschen').setBaseColorFactor(mq.getBaseColorFactor()).setRoughnessFactor(mq.getRoughnessFactor()).setMetallicFactor(mq.getMetallicFactor());
  for (const [get, set] of [['getBaseColorTexture', 'setBaseColorTexture'], ['getNormalTexture', 'setNormalTexture']]) { const t = mq[get](); if (t) mz[set](M.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType())); }
  mesh.addPrimitive(M.createPrimitive().setMaterial(mz).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv)))
    .setAttribute('JOINTS_0', acc('VEC4', new Uint16Array(jo))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(we))));
  console.log('Taschen-Dreiecke', idx.length / 3);
}

// ---- Gürtel: Band um das Hüftprofil des Ziels (Außenseite, Ober- und Unterkante), Gewichte der nächsten Körperecke ----
{
  const kp = koerper(M), KJ = kp.getAttribute('JOINTS_0'), KW = kp.getAttribute('WEIGHTS_0'), KP = welt(kp, DM);
  const pos = [], nor = [], jo = [], we = [], idx = [], e = [];
  const naechste = p => { let best = -1, bd = 1e9; KP.forEach((k, i) => { const d = (k.x - p.x) ** 2 + (k.y - p.y) ** 2 * 4 + (k.z - p.z) ** 2; if (d < bd) { bd = d; best = i; } }); return best; };
  const ecke = (p, nrm) => { const k = naechste(p); nachM(p, pos); normM(nrm, nor); KJ.getElement(k, e); jo.push(...e); KW.getElement(k, e); we.push(...e); return pos.length / 3 - 1; };
  const prG = profil(kp, DM, H_M + GURTEL), o = prG.c, ring = []; for (let s = 0; s <= SEG; s++) { const w = s / SEG * 2 * Math.PI; ring.push({ ra: prG.an(w) + DICKE, ri: prG.an(w) - 0.004, sx: Math.sin(w), cz: Math.cos(w) }); }
  const oben = H_M + GURTEL + BAND, unten = H_M + GURTEL - BAND;
  const reihe = (r, y, ny) => ring.map(g => { const R = r(g); return ecke(new THREE.Vector3(o[0] + g.sx * R, y, o[1] + g.cz * R), ny ? new THREE.Vector3(0, ny, 0) : new THREE.Vector3(g.sx, 0, g.cz)); });
  const band = (a, b) => { for (let s = 0; s < SEG; s++) idx.push(a[s], b[s], a[s + 1], a[s + 1], b[s], b[s + 1]); };
  band(reihe(g => g.ra, oben, 0), reihe(g => g.ra, unten, 0));       // Außenseite
  band(reihe(g => g.ri, oben, 1), reihe(g => g.ra, oben, 1));        // Oberkante
  band(reihe(g => g.ra, unten, -1), reihe(g => g.ri, unten, -1));    // Unterkante
  const mz = M.createMaterial('koppel_guertel').setBaseColorFactor([0.055, 0.06, 0.032, 1]).setRoughnessFactor(0.92).setMetallicFactor(0).setDoubleSided(true);
  mesh.addPrimitive(M.createPrimitive().setMaterial(mz).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor)))
    .setAttribute('JOINTS_0', acc('VEC4', new Uint16Array(jo))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(we))));
  let u = 0; for (let s = 1; s <= SEG; s++) u += Math.hypot(ring[s].sx * ring[s].ra - ring[s - 1].sx * ring[s - 1].ra, ring[s].cz * ring[s].ra - ring[s - 1].cz * ring[s - 1].ra);
  console.log('Gürtel-Dreiecke', idx.length / 3, 'Umfang', u.toFixed(2), 'm');
}
M.getRoot().listScenes()[0].addChild(M.createNode('koppel').setMesh(mesh).setSkin(haut));
await io.write(ausgabe, M);
console.log('geschrieben', ausgabe);
