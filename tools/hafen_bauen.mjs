// 24.12. LVL3 Kertsch: Frachter und Portalkran aus freien Modellen (beide CC BY 4.0, CREDITS.md) für client/hafen.mjs aufbereiten.
//   Frachter „Cargo ship“ von hungry_drifter: Achsen wie gemeinsam/hafen.mjs (x = quer v, + zum Kai; y = Höhe über dem Wasser; z = längs u, Bug +), gespiegelt, damit der
//   breite Gang am Aufbau zum Kai zeigt; Reling an den Gangways offen. Knoten: nah, fern.
//   Kran „Port crane Sokol“ von Vitaliy Kovalchuk: Spurweite 10,5 m, ohne Bodenstück und Firmenschriftzug, Haken 7 m höher. Knoten: portal_nah/_fern (fest), oben_nah/_fern (dreht um y);
//   z = Fahrtrichtung (längs), y = 0 Schienenoberkante, Drehachse im Ursprung.
// Aufruf: node tools/hafen_bauen.mjs [frachter] [kran]   Quellen: ../zombi3d-quellen/lvl3-kertsch/modelle/
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, textureCompress, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { SCHIFF as S, KRAN } from '../zombi3d/gemeinsam/hafen.mjs';

const hier = path.dirname(new URL(import.meta.url).pathname), QUELLE = path.join(hier, '..', '..', 'zombi3d-quellen', 'lvl3-kertsch', 'modelle'), ZIEL = path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'hafen');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready; fs.mkdirSync(ZIEL, { recursive: true });

// alle Dreiecke in Weltkoordinaten: { name, mat, e: [Ecke × 3] } mit Ecke = { p, n, u }
function dreiecke(doc) {
  const aus = [], v = [0, 0, 0], w = [0, 0];
  for (const n of doc.getRoot().listNodes()) {
    const me = n.getMesh(); if (!me) continue; const m = n.getWorldMatrix(), tp = q => [0, 1, 2].map(i => m[i] * q[0] + m[4 + i] * q[1] + m[8 + i] * q[2] + m[12 + i]), tn = q => { const r = [0, 1, 2].map(i => m[i] * q[0] + m[4 + i] * q[1] + m[8 + i] * q[2]), l = Math.hypot(...r) || 1; return r.map(x => x / l); };
    for (const p of me.listPrimitives()) { const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), E = i => ({ p: tp(P.getElement(i, v)), n: tn(N.getElement(i, v)), u: [...U.getElement(i, w)] }); for (let i = 0; i < I.length; i += 3) aus.push({ name: n.getName(), mat: p.getMaterial(), e: [E(I[i]), E(I[i + 1]), E(I[i + 2])] }); }
  }
  return aus;
}
const umlegen = (T, f, fn, spiegeln) => T.map(t => { const e = t.e.map(q => ({ p: f(q.p), n: fn(q.n), u: q.u })); return { ...t, e: spiegeln ? [e[0], e[2], e[1]] : e }; });
// Teil eines Dreiecks mit achse < g (vz = 1) bzw. > g (vz = −1) → Dreiecke
function halb(t, achse, g, vz) {
  const o = []; t.e.forEach((a, i) => { const b = t.e[(i + 1) % 3], x = vz * (a.p[achse] - g), y = vz * (b.p[achse] - g); if (x <= 0) o.push(a); if (x < 0 !== y < 0 && x !== y) { const s = x / (x - y), m = (p, q) => p.map((c, k) => c + (q[k] - c) * s); if (s > 0 && s < 1) o.push({ p: m(a.p, b.p), n: m(a.n, b.n), u: m(a.u, b.u) }); } });
  const aus = []; for (let i = 1; i + 1 < o.length; i++) aus.push({ ...t, e: [o[0], o[i], o[i + 1]] }); return aus;
}
// zusammenhängende Teile (gemeinsame Eckpunkte auf 1 mm)
function teile(T) {
  const el = T.map((_, i) => i), wurzel = i => { while (el[i] !== i) i = el[i] = el[el[i]]; return i; }, da = new Map();
  T.forEach((t, i) => t.e.forEach(q => { const s = q.p.map(x => Math.round(x * 1000)).join(); if (da.has(s)) el[wurzel(i)] = wurzel(da.get(s)); else da.set(s, i); }));
  const g = new Map(); T.forEach((t, i) => { const w = wurzel(i); if (!g.has(w)) g.set(w, []); g.get(w).push(t); }); return [...g.values()];
}
const kasten = T => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of T) for (const q of t.e) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.p[i]); hi[i] = Math.max(hi[i], q.p[i]); } return { lo, hi }; };

// Netze schreiben: teileListe [[name, Dreiecke, Anteil, Fehler]]; Anteil < 1: vereinfachen
async function schreiben(datei, liste, groesse) {
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene(), mats = new Map();
  const stoff = m => { if (mats.has(m)) return mats.get(m); const n = doc.createMaterial(m.getName()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor()), t = q => q && doc.createTexture(q.getName()).setImage(q.getImage()).setMimeType(q.getMimeType()); n.setBaseColorTexture(t(m.getBaseColorTexture())).setNormalTexture(t(m.getNormalTexture())); const orm = t(m.getMetallicRoughnessTexture()); n.setMetallicRoughnessTexture(orm); if (m.getOcclusionTexture() === m.getMetallicRoughnessTexture()) n.setOcclusionTexture(orm); mats.set(m, n); return n; };
  const bericht = {};
  for (const [name, T, anteil, fehler] of liste) {
    const d2 = new Document(), b2 = d2.createBuffer(), me2 = d2.createMesh(name), nach = new Map(); for (const t of T) { if (!nach.has(t.mat)) nach.set(t.mat, []); nach.get(t.mat).push(t); }
    const reihen = [...nach]; for (const [, l] of reihen) { const acc = (k, n, typ) => d2.createAccessor().setType(typ).setArray(new Float32Array(l.flatMap(t => t.e.flatMap(q => q[k])))).setBuffer(b2); me2.addPrimitive(d2.createPrimitive().setAttribute('POSITION', acc('p', 3, 'VEC3')).setAttribute('NORMAL', acc('n', 3, 'VEC3')).setAttribute('TEXCOORD_0', acc('u', 2, 'VEC2'))); }
    d2.createScene().addChild(d2.createNode(name).setMesh(me2)); await d2.transform(weld(), ...(anteil < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: anteil, error: fehler })] : []));
    const me = doc.createMesh(name); let n = 0; me2.listPrimitives().forEach((p, i) => { const pr = doc.createPrimitive().setMaterial(stoff(reihen[i][0])); for (const s of ['POSITION', 'NORMAL', 'TEXCOORD_0']) { const a = p.getAttribute(s); pr.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buf)); } pr.setIndices(doc.createAccessor().setType('SCALAR').setArray(p.getIndices().getArray().slice()).setBuffer(buf)); n += p.getIndices().getCount() / 3; me.addPrimitive(pr); });
    szene.addChild(doc.createNode(name).setMesh(me)); const k = kasten(T); bericht[name] = [n, k.lo.map(x => +x.toFixed(2)), k.hi.map(x => +x.toFixed(2))];
  }
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [groesse, groesse], slots: /baseColorTexture|normalTexture/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 75, resize: [groesse / 2, groesse / 2], slots: /metallicRoughnessTexture|occlusionTexture/ }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(ZIEL, datei); await io.write(ziel, doc); console.log(datei, Math.round(fs.statSync(ziel).size / 1024) + ' KB', JSON.stringify(bericht));
}

const was = process.argv.slice(2);
if (!was.length || was.includes('frachter')) {
  const M = S.modell; let T = dreiecke(await io.read(path.join(QUELLE, 'cargo_ship.glb')));
  T = umlegen(T, ([x, y, z]) => [z - M.quer, y - M.wasser, x - M.laengs], ([x, y, z]) => [z, y, x], true);
  const reling = t => t.e.every(q => q.p[0] > 9.2 && q.p[1] > S.deck + 0.06 && q.p[1] < S.deck + 1.3);
  for (const u of S.gang.u) { const a = u - S.gang.b / 2, b = u + S.gang.b / 2; T = T.flatMap(t => !reling(t) || Math.max(...t.e.map(q => q.p[2])) < a || Math.min(...t.e.map(q => q.p[2])) > b ? [t] : [...halb(t, 2, a, 1), ...halb(t, 2, b, -1)]); }
  await schreiben('frachter.glb', [['nah', T, 0.62, 0.0006], ['fern', T, 0.07, 0.006]], 2048);
}
if (!was.length || was.includes('kran')) {
  let T = dreiecke(await io.read(path.join(QUELLE, 'port_crane_sokol.glb'))).filter(t => t.mat.getName() !== 'Decor');
  // Mitte und Maßstab aus den vier Radwagen
  const rad = T.filter(t => t.e.every(q => q.p[1] < 2.2 && Math.abs(q.p[0]) < 10)), seite = (a, vz) => { const l = rad.flatMap(t => t.e).filter(q => vz * q.p[a] > 3.4 && q.p[1] < 1.9).map(q => q.p[a]); return (Math.min(...l) + Math.max(...l)) / 2; };
  const [x0, x1, z0, z1] = [seite(0, -1), seite(0, 1), seite(2, -1), seite(2, 1)], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, f = KRAN.spur / (z1 - z0), boden = Math.min(...rad.flatMap(t => t.e.map(q => q.p[1])));
  console.log('Radwagen', [x0, x1, z0, z1, boden].map(v => +v.toFixed(2)), 'Maßstab', +f.toFixed(3));
  // Firmenschild an beiden Seiten des Maschinenhauses (eigene Kästen)
  const weg = new Set(); for (const g of teile(T)) { const { lo, hi } = kasten(g); if (lo[0] > -5.7 && hi[0] < -1.9 && lo[1] > 16.3 && hi[1] < 17.1 && Math.max(-lo[2], hi[2]) > 3.8) { g.forEach(t => weg.add(t)); } } console.log('Firmenschild:', weg.size, 'Dreiecke entfernt'); T = T.filter(t => !weg.has(t));
  const oben = t => t.e.reduce((a, q) => a + q.p[1], 0) / 3 > KRAN.drehkranz || t.e.every(q => q.p[0] > 9);
  const legen = ([x, y, z]) => { if (x > 27 && y < 14) y += 7; return [(z - mz) * f, (y - boden) * f, (x - mx) * f]; }, L = umlegen(T, legen, ([x, y, z]) => [z, y, x], true), P = L.filter((_, i) => !oben(T[i])), O = L.filter((_, i) => oben(T[i]));
  await schreiben('kran.glb', [['portal_nah', P, 1, 0], ['oben_nah', O, 1, 0], ['portal_fern', P, 0.16, 0.012], ['oben_fern', O, 0.16, 0.008]], 1024);
}
