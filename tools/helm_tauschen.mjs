// Test: Gefechtshelm einer BW-Soldatin (Rocketbox Military_Female, Material *_helmet) auf eine andere Rocketbox-Figur setzen.
// Der Helm bleibt gehäutet (Gewichte am Kopf), Knochen werden nach Namen umgehängt; Größe/Lage nach den Kopf-Eckpunkten beider Figuren.
// Aufruf: TIEFER=m KIPP=grad node tools/helm_tauschen.mjs <quelle.glb> <ziel.glb> <ausgabe.glb> [skala-zusatz] [hoch] [vor]
// 10.12. Tobias (bw_m5), Gregors Werte: TIEFER=0.035 KIPP=5 node tools/helm_tauschen.mjs zombi3d/client/modelle/figuren/bw_f1.glb ~/code/zombi3d-quellen/figuren-original/bw_m5.glb zombi3d/client/modelle/figuren/bw_m5.glb 0.89 0.025 -0.008
// (Ziel immer das Original ohne Helm aus zombi3d-quellen/figuren-original, nie die schon bearbeitete Datei)
// 10.12. Gregor: danach bw_m5 und bw_m6 den Helm noch 4° um den Kinnriemen nach hinten gedreht (unterster Helmpunkt als Drehpunkt; Skript ~/code/zombi3d-quellen/helm_kinn/helm_probe.mjs.txt) – nach einem Neubau wiederholen.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from '../zombi3d/client/lib/three.module.js';

const [quelle, ziel, ausgabe, zusatz = "1", hoch = "0", vor = "0"] = process.argv.slice(2);   // hoch/vor: Versatz in m
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const Q = await io.read(quelle), Z = await io.read(ziel);

// Mütze des Ziels entfernen: losgelöstes Teil im Kopfnetz (nicht das größte), das bis zum Scheitel reicht (Feldmütze der Rocketbox-Soldaten)
for (const p of Z.getRoot().listMeshes()[0].listPrimitives().filter(p => /head/.test(p.getMaterial()?.getName() ?? ''))) {
  const P = p.getAttribute('POSITION'), I = p.getIndices().getArray(), n = P.getCount(), par = [...Array(n).keys()], f = x => par[x] === x ? x : (par[x] = f(par[x]));
  const key = new Map(), v = []; for (let i = 0; i < n; i++) { P.getElement(i, v); const k = v.map(x => Math.round(x * 1e4)).join(); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); }
  for (let t = 0; t < I.length; t += 3) { par[f(I[t])] = f(I[t + 1]); par[f(I[t])] = f(I[t + 2]); }
  const K = new Map(); let top = -9; for (let i = 0; i < n; i++) { P.getElement(i, v); const r = f(i), k = K.get(r) ?? { n: 0, y: -9 }; k.n++; k.y = Math.max(k.y, v[1]); K.set(r, k); top = Math.max(top, v[1]); }
  const groesste = [...K].sort((a, b) => b[1].n - a[1].n)[0][0], weg = new Set([...K].filter(([r, k]) => r !== groesste && k.n > 100 && k.y > top - 0.02).map(([r]) => r));
  if (!weg.size) continue;
  const neu = []; for (let t = 0; t < I.length; t += 3) if (!weg.has(f(I[t]))) neu.push(I[t], I[t + 1], I[t + 2]);
  const kappe = []; for (let t = 0; t < I.length; t += 3) if (weg.has(f(I[t]))) kappe.push(I[t], I[t + 1], I[t + 2]);
  p.getIndices().setArray(n > 65535 ? new Uint32Array(neu) : new Uint16Array(neu));
  // Mütze als eigenes Netz „muetze“ (gleiche Ecken, gleiche Haut): das Spiel zeigt sie, wenn kein Helm getragen wird (client/tracht.mjs)
  const mp = Z.createPrimitive().setMaterial(p.getMaterial()).setIndices(Z.createAccessor().setType('SCALAR').setArray(n > 65535 ? new Uint32Array(kappe) : new Uint16Array(kappe)).setBuffer(Z.getRoot().listBuffers()[0]));
  for (const sem of p.listSemantics()) mp.setAttribute(sem, p.getAttribute(sem));
  const hautKnoten = Z.getRoot().listNodes().find(k => k.getSkin());
  Z.getRoot().listScenes()[0].addChild(Z.createNode('muetze').setMesh(Z.createMesh('muetze').addPrimitive(mp)).setSkin(hautKnoten.getSkin()));
  console.log('Mütze abgetrennt:', kappe.length / 3, 'Dreiecke');
}

// Kopf-Eckpunkte (Hauptgewicht am Knochen Head) einer Primitive sammeln, Bindepose
function kopfBox(doc, ohne) {
  const skin = doc.getRoot().listSkins()[0], namen = skin.listJoints().map(j => j.getName());
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    if (m.getName() === 'muetze') continue;
    if (p.getMaterial()?.getName() === ohne || /helmet/.test(p.getMaterial()?.getName() ?? '')) continue;
    const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), v = [], j = [], w = [], benutzt = new Set(p.getIndices().getArray());
    for (const i of benutzt) {
      J.getElement(i, j); W.getElement(i, w); let b = 0; for (let c = 1; c < 4; c++) if (w[c] > w[b]) b = c;
      if (!/Head$/.test(namen[j[b]])) continue;
      P.getElement(i, v); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); }
    }
  }
  return { lo, hi, c: lo.map((x, i) => (x + hi[i]) / 2), s: hi.map((x, i) => x - lo[i]) };
}
const kq = kopfBox(Q), kz = kopfBox(Z);
console.log('Kopf Quelle', kq.s.map(x => x.toFixed(3)), 'Ziel', kz.s.map(x => x.toFixed(3)));

const helmPrim = Q.getRoot().listMeshes().flatMap(m => m.listPrimitives()).find(p => /helmet/.test(p.getMaterial()?.getName() ?? ''));
if (!helmPrim) throw new Error('kein Helm in ' + quelle);
const jq = Q.getRoot().listSkins()[0].listJoints().map(j => j.getName()), jzNamen = Z.getRoot().listSkins()[0].listJoints().map(j => j.getName());

// Helm samt Material/Textur ins Ziel kopieren
const zielMesh = Z.getRoot().listMeshes()[0], zielBuf = Z.getRoot().listBuffers()[0];
const kopie = (acc, arr) => Z.createAccessor().setType(acc.getType()).setArray(arr).setBuffer(zielBuf).setNormalized(acc.getNormalized());
const k = Math.max(kz.s[0] / kq.s[0], kz.s[2] / kq.s[2]) * +zusatz;   // Breite/Tiefe des Kopfes zählt (Höhe enthält Kinn/Hals)
console.log('Skala', k.toFixed(3));
const P = helmPrim.getAttribute('POSITION'), n = P.getCount(), pos = new Float32Array(n * 3), v = [];
for (let i = 0; i < n; i++) {
  P.getElement(i, v);
  pos[i * 3] = kz.c[0] + (v[0] - kq.c[0]) * k;
  pos[i * 3 + 1] = kz.hi[1] + (v[1] - kq.hi[1]) * k + +hoch;   // am Scheitel ausrichten
  pos[i * 3 + 2] = kz.c[2] + (v[2] - kq.c[2]) * k + +vor;
}
// Feinlage in echten Metern (Weltraum der Bindepose, Vorderseite +z): TIEFER=m nach unten, dann KIPP=Grad nach hinten um die Ohrenachse
const tiefer = +(process.env.TIEFER ?? 0), kipp = +(process.env.KIPP ?? 0);
let drehN = null;
if (tiefer || kipp) {
  const skin = Z.getRoot().listSkins()[0], jn = skin.listJoints(), hi = jn.findIndex(j => /Head$/.test(j.getName())), ibm = [];
  skin.getInverseBindMatrices().getElement(hi, ibm);
  const M = new THREE.Matrix4().fromArray(jn[hi].getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm)), Mi = M.clone().invert();
  // Ohren: äußerste Kopfpunkte links/rechts (Welt)
  const pts = []; const w = new THREE.Vector3(), e = [], jj = [], ww = [];
  for (const p of Z.getRoot().listMeshes()[0].listPrimitives()) { const A = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0');
    for (const i of new Set(p.getIndices().getArray())) { J.getElement(i, jj); W.getElement(i, ww); let b = 0; for (let c = 1; c < 4; c++) if (ww[c] > ww[b]) b = c; if (jj[b] !== hi) continue; A.getElement(i, e); pts.push(w.fromArray(e).applyMatrix4(M).clone()); } }
  const xs = pts.map(p => p.x), cx = (Math.min(...xs) + Math.max(...xs)) / 2, halb = (Math.max(...xs) - Math.min(...xs)) / 2, ohr = pts.filter(p => Math.abs(p.x - cx) > halb * 0.85);
  const achse = new THREE.Vector3(cx, ohr.reduce((s, p) => s + p.y, 0) / ohr.length, ohr.reduce((s, p) => s + p.z, 0) / ohr.length);
  console.log('Ohrenachse (Welt)', achse.toArray().map(x => x.toFixed(3)), 'aus', ohr.length, 'Punkten');
  const R = new THREE.Matrix4().makeRotationX(-kipp * Math.PI / 180);   // negativ: Vorderkante (+z) hebt sich
  const T = new THREE.Matrix4().makeTranslation(achse.x, achse.y, achse.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-achse.x, -achse.y - tiefer, -achse.z));
  const G = Mi.clone().multiply(T).multiply(M);
  for (let i = 0; i < n; i++) { w.fromArray(pos, i * 3).applyMatrix4(G); pos.set([w.x, w.y, w.z], i * 3); }
  drehN = new THREE.Matrix3().setFromMatrix4(Mi.clone().multiply(R).multiply(M));
}
const np = Z.createPrimitive().setAttribute('POSITION', Z.createAccessor().setType('VEC3').setArray(pos).setBuffer(zielBuf));
for (const sem of ['NORMAL', 'TEXCOORD_0', 'WEIGHTS_0']) { const a = helmPrim.getAttribute(sem); if (a) { const arr = new Float32Array(a.getCount() * a.getElementSize()), e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); arr.set(e, i * e.length); } if (sem === 'NORMAL' && drehN) { const q = new THREE.Vector3(); for (let k = 0; k < a.getCount(); k++) { q.fromArray(arr, k * 3).applyMatrix3(drehN).normalize(); arr.set([q.x, q.y, q.z], k * 3); } } np.setAttribute(sem, Z.createAccessor().setType(a.getType()).setArray(arr).setBuffer(zielBuf)); } }
{ const a = helmPrim.getAttribute('JOINTS_0'), arr = new Uint16Array(n * 4), e = []; for (let i = 0; i < n; i++) { a.getElement(i, e); for (let c = 0; c < 4; c++) { const z = jzNamen.indexOf(jq[e[c]]); arr[i * 4 + c] = z < 0 ? jzNamen.findIndex(x => /Head$/.test(x)) : z; } } np.setAttribute('JOINTS_0', Z.createAccessor().setType('VEC4').setArray(arr).setBuffer(zielBuf)); }
const idx = helmPrim.getIndices(); np.setIndices(Z.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx.getArray())).setBuffer(zielBuf));
// Material + Textur
const mq = helmPrim.getMaterial(), mz = Z.createMaterial('helm').setBaseColorFactor(mq.getBaseColorFactor()).setRoughnessFactor(mq.getRoughnessFactor()).setMetallicFactor(mq.getMetallicFactor());
for (const [get, set] of [['getBaseColorTexture', 'setBaseColorTexture'], ['getNormalTexture', 'setNormalTexture'], ['getMetallicRoughnessTexture', 'setMetallicRoughnessTexture']]) {
  const t = mq[get](); if (t) mz[set](Z.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType()));
}
np.setMaterial(mz);
{ const k = Z.getRoot().listNodes().find(n => n.getSkin()); Z.getRoot().listScenes()[0].addChild(Z.createNode('helm').setMesh(Z.createMesh('helm').addPrimitive(np)).setSkin(k.getSkin())); }   // eigenes Netz „helm“: sichtbar nur, wenn getragen
await io.write(ausgabe, Z);
console.log('geschrieben', ausgabe);
