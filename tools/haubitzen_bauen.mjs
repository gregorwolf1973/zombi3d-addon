// Gefecht (4.12.2026): Panzerhaubitzen und Quad aus eigenen Formen → zombi3d/client/modelle/fahrzeuge/<art>.glb
// Freie Sketchfab-Haubitzen sind Spiel-Rips (Prüfbericht zombi3d-quellen/sketchfab/gefecht/PRUEFUNG-haubitzen-quad-2026-12-04.md), darum:
//   haubitze – Gegner (erfundene Armee): Wanne aus t80.glb (T-72 von MrTheRich, CC BY, siehe CREDITS), Turm/Rohr eigene Formen nach Art einer 2S19, Abzeichen „N“
//   pzh      – Bundeswehr: Wanne aus leopard.glb, Turm/Rohr eigene Formen nach Art einer Panzerhaubitze 2000, Turm hinten, Eisernes Kreuz
//   quad     – Bundeswehr-Quad, ganz aus eigenen Formen (Räder als rad_vl/vr/hl/hr wie bei den übrigen Fahrzeugen)
//   lynx     – Bundeswehr-Schützenpanzer nach Art eines KF41, ganz aus eigenen Formen (Laufrollen, Kette mit laufender Textur, Turm mit Rohr)
// Knoten wie bei tools/fahrzeuge_bauen.mjs: `turm` (Drehpunkt Turmachse) mit Kind `rohr` (Drehpunkt Schildzapfen), Längsachse z, vorn +z, links +x.
// Vorher müssen t80.glb und leopard.glb gebaut sein (node tools/fahrzeuge_bauen.mjs t80 leopard). Aufruf: node tools/haubitzen_bauen.mjs [haubitze pzh quad lynx]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { fleckTextur, SVG_N, SVG_KREUZ } from './tarnmuster.mjs';

const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
// 0.92.2: t80.glb ist jetzt der T-90 – die 2S19 behält die gebaute T-72-Wanne (Sicherung des alten t80.glb in zombi3d-quellen)
const WANNE = { t80: path.join(os.homedir(), 'code/zombi3d-quellen/sketchfab/gefecht/t72_gebaut_t80.glb') };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;

// ---------- kleine Vektorhilfen ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => a.map(v => v * s);
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));   // '#rrggbb' → linear

// ---------- Netz-Baukasten: flache Dreiecke, Box-UV (Tarnmuster läuft über alle Flächen), Scheitelfarbe ----------
class Netz {
  constructor(uvMeter = 2.5) { this.P = []; this.N = []; this.T = []; this.C = []; this.uvM = uvMeter; }
  dreieck(a, b, c, farbe, mitte, ns = null) {
    let n = norm(kreuz(sub(b, a), sub(c, a)));
    const s = mul(add(add(a, b), c), 1 / 3);
    if (mitte && punkt(n, sub(s, mitte)) < 0) { [b, c] = [c, b]; n = n.map(v => -v); if (ns) ns = [ns[0], ns[2], ns[1]]; }
    const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    [a, b, c].forEach((p, i) => {
      this.P.push(...p); this.N.push(...(ns ? ns[i] : n)); this.C.push(...farbe, 1);
      const [u, v] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]];
      this.T.push(u / this.uvM, -v / this.uvM);
    });
  }
  // gerader Körper: Seitenprofil [[z, y], …] (konvex), halbe Breite hw (Zahl oder Funktion der Höhe y), Mitte in x
  koerper(profil, hw, farbe, xm = 0) {
    const H = typeof hw === 'function' ? hw : () => hw;
    const L = profil.map(([z, y]) => [xm + H(y), y, z]), R = profil.map(([z, y]) => [xm - H(y), y, z]);
    const mitte = mul([...L, ...R].reduce(add, [0, 0, 0]), 1 / (2 * profil.length));
    for (let i = 1; i + 1 < profil.length; i++) { this.dreieck(L[0], L[i], L[i + 1], farbe, mitte); this.dreieck(R[0], R[i], R[i + 1], farbe, mitte); }
    for (let i = 0; i < profil.length; i++) { const j = (i + 1) % profil.length; this.dreieck(L[i], L[j], R[j], farbe, mitte); this.dreieck(L[i], R[j], R[i], farbe, mitte); }
  }
  quader([x0, x1], [y0, y1], [z0, z1], farbe) { this.koerper([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], (x1 - x0) / 2, farbe, (x0 + x1) / 2); }
  // Zylinder/Kegelstumpf von p0 nach p1, Radien r0/r1, glatt schattiert; kappen = Deckel an beiden Enden
  zyl(p0, p1, r0, r1, seg, farbe, kappen = true) {
    const d = norm(sub(p1, p0)), hilf = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = norm(kreuz(d, hilf)), v = kreuz(d, u);
    const ring = (p, r, k) => { const w = k / seg * 2 * Math.PI; return add(p, add(mul(u, r * Math.cos(w)), mul(v, r * Math.sin(w)))); };
    const rn = k => { const w = k / seg * 2 * Math.PI; return norm(add(add(mul(u, Math.cos(w)), mul(v, Math.sin(w))), mul(d, (r0 - r1) / (Math.hypot(...sub(p1, p0)) || 1)))); };
    const mitte = mul(add(p0, p1), 0.5);
    for (let k = 0; k < seg; k++) {
      const a = ring(p0, r0, k), b = ring(p0, r0, k + 1), c = ring(p1, r1, k + 1), e = ring(p1, r1, k), na = rn(k), nb = rn(k + 1);
      this.dreieck(a, b, c, farbe, mitte, [na, nb, nb]); this.dreieck(a, c, e, farbe, mitte, [na, nb, na]);
      if (kappen) { this.dreieck(p0, a, b, farbe, mitte); this.dreieck(p1, c, e, farbe, mitte); }
    }
  }
  primitiv(doc, buf, material, mitFarbe = true, mitUV = true) {
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
    const p = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', new Float32Array(this.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(this.N)));
    if (mitUV) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(this.T)));
    if (mitFarbe) p.setAttribute('COLOR_0', acc('VEC4', new Float32Array(this.C)));
    return p;
  }
}

// ---------- Texturen ----------
// Abzeichen beidseitig (Quadrat 2 cm vor der Seitenfläche x = ±xs), an Knoten `an`
async function abzeichen(doc, buf, an, svg, xs, y, z, g) {
  const tex = doc.createTexture('abz_' + an.getName()).setImage(await sharp(Buffer.from(svg)).png().toBuffer()).setMimeType('image/png');
  const mat = doc.createMaterial('abzeichen').setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  const P = [], N = [], T = [], I = [], h = g / 2, acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  for (const seite of [1, -1]) {
    const s = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(seite * (xs + 0.02), y + h - v * g, z + seite * (h - u * g)); N.push(seite, 0, 0); T.push(u, v); }
    I.push(s, s + 3, s + 2, s, s + 2, s + 1);
  }
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T)));
  an.addChild(doc.createNode('abzeichen').setMesh(doc.createMesh('abzeichen').addPrimitive(prim)));
}
async function mittelfarbe(doc, name) {   // sRGB-Hex der mittleren Texturfarbe eines Materials
  const m = doc.getRoot().listMaterials().find(x => x.getName() === name), st = (await sharp(Buffer.from(m.getBaseColorTexture().getImage())).removeAlpha().stats()).channels;
  return '#' + st.slice(0, 3).map(c => Math.round(c.mean).toString(16).padStart(2, '0')).join('');
}
const hell = (hex, f) => '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');

// Helligkeitsstufen als Scheitelfarbe (multipliziert mit dem Tarnmuster)
const LACK = [1, 1, 1], DUNKEL = [0.55, 0.55, 0.55], SCHWARZ = [0.12, 0.12, 0.12], METALL = [0.3, 0.3, 0.3];

// ---------- Turm und Rohr ersetzen ----------
// t: Turmform (Seitenprofil, halbe Breite), achse = neuer Drehpunkt des Turms (Modellkoordinaten), zapfen = Schildzapfen relativ zur Achse
async function haubitze(art, quelle, t) {
  const doc = await io.read(WANNE[quelle] ?? path.join(AUS, quelle + '.glb')), root = doc.getRoot(), szene = root.listScenes()[0], buf = root.listBuffers()[0];
  const alt = root.listNodes().find(n => n.getName() === 'turm');
  const weg = n => { for (const c of n.listChildren()) weg(c); n.getMesh()?.dispose(); n.dispose(); }; weg(alt);
  for (const n of root.listNodes()) if (t.wanneWeg?.(n)) n.setMesh(null);
  const grund = await mittelfarbe(doc, t.wanneMaterial);
  const tex = doc.createTexture('tarn_' + art).setImage(await fleckTextur(...t.tarn(grund))).setMimeType('image/png');
  const lack = doc.createMaterial('turmlack').setBaseColorTexture(tex).setRoughnessFactor(0.8).setMetallicFactor(0.05);
  const k = t.mass ?? 1;   // Maßstab von Turm, Rohr, Zapfen und Abzeichen (Formen in Metern einer großen Wanne gezeichnet)
  const turm = doc.createNode('turm').setTranslation(t.achse), rohr = doc.createNode('rohr').setTranslation(t.zapfen.map(v => v * k));
  turm.addChild(rohr); szene.addChild(turm);
  const nt = new Netz(t.uvMeter), nr = new Netz(t.uvMeter);
  t.turm(nt); t.rohr(nr);
  if (k !== 1) for (const N of [nt, nr]) N.P = N.P.map(v => v * k);
  turm.setMesh(doc.createMesh('turm').addPrimitive(nt.primitiv(doc, buf, lack)));
  rohr.setMesh(doc.createMesh('rohr').addPrimitive(nr.primitiv(doc, buf, lack)));
  await abzeichen(doc, buf, turm, t.abzeichen.svg, t.abzeichen.x * k, t.abzeichen.y * k, t.abzeichen.z * k, t.abzeichen.g * k);
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82, pattern: /^(tarn|abz)_/ }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, art + '.glb'); await io.write(ziel, doc);
  const b = getBounds(szene); console.log(`${art}: Wannenfarbe ${grund}, Maße x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}, Turm ${nt.P.length / 9} + Rohr ${nr.P.length / 9} Dreiecke`);
}

// gemeinsame Rohrform: Wiege im Turm, langes Rohr, Rauchabsauger, Mündungsbremse
function rohrForm(n, { laenge, r0, r1, absauger, bremse, pfeffer }) {
  n.zyl([0, 0, -0.45], [0, 0, 0.35], 0.24, 0.24, 12, DUNKEL);
  n.zyl([0, 0, 0.3], [0, 0, laenge], r0, r1, 14, LACK, false);
  const [a0, a1, ar] = absauger;
  n.zyl([0, 0, a0 - 0.12], [0, 0, a0], r0, ar, 14, LACK, false); n.zyl([0, 0, a0], [0, 0, a1], ar, ar, 14, LACK, false); n.zyl([0, 0, a1], [0, 0, a1 + 0.15], ar, r1, 14, LACK, false);
  const [b0, br] = bremse;
  if (pfeffer) {   // „Pfefferstreuer“: zylindrisch mit Reihen dunkler Schlitzringe
    n.zyl([0, 0, b0], [0, 0, laenge], br, br, 12, LACK);
    for (let i = 0; i < 4; i++) { const z = b0 + 0.08 + i * (laenge - b0 - 0.16) / 4; n.zyl([0, 0, z], [0, 0, z + 0.05], br + 0.006, br + 0.006, 12, SCHWARZ, false); }
  } else {   // Doppelkammer: zwei Prallscheiben mit dunklem Spalt dazwischen
    const l = laenge - b0;
    n.zyl([0, 0, b0], [0, 0, b0 + 0.3 * l], br, br, 12, LACK);
    n.zyl([0, 0, b0 + 0.3 * l], [0, 0, b0 + 0.55 * l], r1 * 1.05, r1 * 1.05, 12, SCHWARZ, false);
    n.zyl([0, 0, b0 + 0.55 * l], [0, 0, laenge], br, br * 0.95, 12, LACK);
  }
  n.zyl([0, 0, laenge - 0.01], [0, 0, laenge + 0.005], r1 * 0.7, r1 * 0.7, 10, SCHWARZ);   // Mündung
}
function nebelwerfer(n, x, y, z, seite, anz) {   // Nebelwurfbecher, schräg nach vorn-oben-außen
  for (let i = 0; i < anz; i++) { const p = [x, y + (i % 2) * 0.13, z - Math.floor(i / 2) * 0.16]; n.zyl(p, add(p, [seite * 0.1, 0.12, 0.2]), 0.055, 0.055, 8, DUNKEL); }
}
function antenne(n, x, y, z, h) { n.zyl([x, y, z], [x, y + 0.08, z], 0.05, 0.05, 6, SCHWARZ); n.zyl([x, y + 0.08, z], [x, y + h, z], 0.012, 0.008, 4, SCHWARZ, false); }

const ARTEN = {
  // Gegner: Turm groß und hoch, fast wannenbreit, mittig; Rohr ~7 m, Doppelkammer-Mündungsbremse
  haubitze: () => haubitze('haubitze', 't80', {
    wanneMaterial: 'Tank', achse: [0, 1.13, -0.3], zapfen: [0, 0.74, 1.95], uvMeter: 2.2, mass: 0.76,   // T-72-Wanne (2,6 Modellmeter breit) → Turm auf 76 %
    tarn: () => ['#a58e66', [['#4e3d30', 16, 0.1], ['#7d6a4c', 12, 0.07]], 512],   // wie die T-72-Wanne: Sand, dunkelbraune Flecken
    turm(n) {
      const hw = y => 1.62 - 0.12 * y / 1.42;
      n.koerper([[-2.75, -0.05], [1.62, -0.05], [1.98, 0.5], [1.78, 1.36], [-2.55, 1.42], [-2.8, 1.1]], hw, LACK);
      n.quader([-0.48, 0.48], [0.3, 1.12], [1.7, 2.18], LACK);                        // Blende
      n.quader([-1.35, 1.35], [0.38, 1.05], [-3.12, -2.78], DUNKEL);                  // Gepäckkorb hinten
      for (const x of [-1.36, 1.36]) n.quader([x - 0.03, x + 0.03], [0.38, 1.08], [-3.15, -2.76], SCHWARZ);
      for (const s of [1, -1]) n.quader(s > 0 ? [1.6, 1.74] : [-1.74, -1.6], [0.15, 0.72], [-2.35, -0.6], DUNKEL);   // Kästen an den Seiten
      n.zyl([-0.78, 1.38, -0.75], [-0.78, 1.62, -0.75], 0.44, 0.42, 14, LACK);       // Kommandantenkuppel
      n.zyl([-0.78, 1.62, -0.75], [-0.78, 1.7, -0.75], 0.32, 0.3, 12, DUNKEL);
      n.quader([-0.92, -0.64], [1.7, 1.9], [-0.35, -0.05], SCHWARZ);                  // MG auf der Kuppel
      n.zyl([-0.78, 1.82, -0.1], [-0.78, 1.82, 0.85], 0.035, 0.03, 6, SCHWARZ);
      n.quader([0.45, 0.95], [1.38, 1.68], [0.35, 0.95], DUNKEL);                     // Richtschützen-Optik
      n.quader([0.55, 0.85], [1.5, 1.62], [0.95, 0.98], SCHWARZ);
      nebelwerfer(n, 1.45, 0.95, 1.25, 1, 6); nebelwerfer(n, -1.45, 0.95, 1.25, -1, 6);
      antenne(n, 1.2, 1.4, -2.3, 2.1); antenne(n, -1.25, 1.4, -2.3, 1.6);
    },
    rohr: n => rohrForm(n, { laenge: 7.1, r0: 0.13, r1: 0.105, absauger: [3.0, 3.95, 0.2], bremse: [6.5, 0.19] }),
    abzeichen: { svg: SVG_N, x: 1.6, y: 0.82, z: -1.25, g: 0.62 },
  }),
  // Bundeswehr: Leopard-Wanne, Turm hinten, kantig mit Schrägen vorn, Rohr ~8 m mit Pfefferstreuer-Bremse; NATO-Dreifarbtarnung
  pzh: () => haubitze('pzh', 'leopard', {
    wanneMaterial: 'Leapord_2', achse: [0, 0.8, -1.55], zapfen: [0, 0.7, 1.72], uvMeter: 3.2,
    tarn: () => ['#3f4a33', [['#4a3a2a', 9, 0.13], ['#1f201c', 8, 0.09]], 512],
    turm(n) {
      const hw = y => 1.66 - 0.1 * y / 1.3;
      n.koerper([[-3.0, -0.05], [1.4, -0.05], [1.8, 0.42], [1.55, 1.24], [-2.85, 1.3], [-3.08, 1.0]], hw, LACK);
      for (const s of [1, -1]) n.koerper([[1.0, 0.1], [1.8, 0.1], [1.8, 1.0], [1.3, 1.16], [1.0, 1.16]], 0.4, LACK, s * 1.2);   // abgeschrägte Vorderecken
      n.quader([-0.42, 0.42], [0.28, 1.04], [1.5, 1.95], LACK);                       // Blende
      for (const s of [1, -1]) n.quader(s > 0 ? [1.64, 1.78] : [-1.78, -1.64], [0.2, 0.95], [-2.7, -0.2], LACK);   // Staukästen
      n.quader([-1.4, 1.4], [0.25, 0.9], [-3.35, -3.05], DUNKEL);                     // Heckkasten
      n.zyl([0.75, 1.27, -1.0], [0.75, 1.5, -1.0], 0.4, 0.38, 14, LACK);              // Kommandantenkuppel rechts
      for (let i = 0; i < 6; i++) { const w = i / 6 * 2 * Math.PI; n.quader([0.75 + 0.33 * Math.cos(w) - 0.05, 0.75 + 0.33 * Math.cos(w) + 0.05], [1.5, 1.6], [-1.0 + 0.33 * Math.sin(w) - 0.05, -1.0 + 0.33 * Math.sin(w) + 0.05], SCHWARZ); }
      n.zyl([-0.8, 1.27, -1.2], [-0.8, 1.42, -1.2], 0.33, 0.33, 12, LACK);            // Ladeschützenluke mit MG3
      n.quader([-0.9, -0.7], [1.45, 1.62], [-1.05, -0.75], SCHWARZ);
      n.zyl([-0.8, 1.55, -0.75], [-0.8, 1.55, 0.25], 0.03, 0.028, 6, SCHWARZ);
      n.quader([0.2, 0.7], [1.27, 1.62], [0.55, 1.15], DUNKEL);                       // Richtoptik
      n.quader([0.28, 0.62], [1.38, 1.55], [1.15, 1.18], SCHWARZ);
      nebelwerfer(n, 1.55, 0.85, 1.35, 1, 4); nebelwerfer(n, -1.55, 0.85, 1.35, -1, 4);
      antenne(n, 1.3, 1.3, -2.7, 2.0); antenne(n, -1.3, 1.3, -2.7, 2.0);
    },
    rohr: n => rohrForm(n, { laenge: 8.0, r0: 0.125, r1: 0.1, absauger: [3.4, 4.55, 0.18], bremse: [7.45, 0.17], pfeffer: true }),
    abzeichen: { svg: SVG_KREUZ, x: 1.66, y: 0.6, z: -1.6, g: 0.45 },
  }),
  quad: bauQuad,
  lynx: bauLynx,
};

// ---------- Quad (Bundeswehr, Bronzegrün) ----------
async function bauQuad() {
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('quad'); doc.getRoot().setDefaultScene(szene);
  const OLIV = lin('#4a4f3a'), OLIV2 = lin('#3a3f2e'), SCHW = lin('#1c1c1c'), GRAU = lin('#3b3b3b'), LICHT = lin('#d8d8c8'), ROT = lin('#8a1a14');
  const karo = doc.createMaterial('karosserie').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.7).setMetallicFactor(0.05).setDoubleSided(true);
  const reifen = doc.createMaterial('reifen').setBaseColorFactor([0.035, 0.035, 0.035, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
  const felge = doc.createMaterial('felge').setBaseColorFactor([...lin('#3d4232'), 1]).setRoughnessFactor(0.6).setMetallicFactor(0.2);
  const n = new Netz();
  n.quader([-0.3, 0.3], [0.2, 0.42], [-0.78, 0.8], SCHW);                                          // Rahmen
  n.quader([-0.24, 0.24], [0.28, 0.62], [-0.28, 0.32], GRAU);                                      // Motor
  n.quader([-0.32, 0.32], [0.42, 0.68], [-0.3, 0.2], OLIV2);                                       // Seitenverkleidung
  n.koerper([[0.15, 0.63], [0.95, 0.63], [1.03, 0.7], [0.96, 0.78], [0.5, 0.8], [0.15, 0.86]], 0.6, OLIV);   // Vorderkotflügel über den Rädern
  n.koerper([[-1.0, 0.65], [-0.2, 0.65], [-0.2, 0.85], [-0.95, 0.81], [-1.04, 0.73]], 0.6, OLIV);            // Hinterkotflügel
  n.koerper([[-0.65, 0.84], [0.12, 0.84], [0.1, 0.97], [-0.6, 0.99]], 0.19, SCHW);                           // Sitzbank
  n.koerper([[0.08, 0.82], [0.45, 0.82], [0.42, 0.96], [0.12, 0.99]], 0.21, OLIV2);                          // Tank/Konsole
  for (const s of [1, -1]) n.quader(s > 0 ? [0.3, 0.55] : [-0.55, -0.3], [0.38, 0.41], [-0.3, 0.22], SCHW);  // Trittbretter
  n.zyl([0, 0.88, 0.42], [0, 1.08, 0.36], 0.03, 0.03, 8, SCHW);                                    // Lenksäule und Lenker
  n.zyl([-0.38, 1.08, 0.35], [0.38, 1.08, 0.35], 0.019, 0.019, 8, SCHW);
  for (const s of [1, -1]) n.zyl([s * 0.28, 1.08, 0.35], [s * 0.4, 1.08, 0.35], 0.03, 0.03, 8, SCHW);
  for (const s of [1, -1]) { n.quader([s * 0.22 - 0.07, s * 0.22 + 0.07], [0.7, 0.76], [1.0, 1.04], LICHT); n.quader([s * 0.2 - 0.04, s * 0.2 + 0.04], [0.72, 0.76], [-1.04, -1.0], ROT); }
  const gitter = (y, z0, z1) => {   // Gepäckträger aus Rohren
    for (const x of [-0.5, 0.5]) n.zyl([x, y, z0], [x, y, z1], 0.016, 0.016, 6, SCHW);
    for (const z of [z0, (z0 + z1) / 2, z1]) n.zyl([-0.5, y, z], [0.5, y, z], 0.016, 0.016, 6, SCHW);
    for (const x of [-0.25, 0, 0.25]) n.zyl([x, y, z0], [x, y, z1], 0.01, 0.01, 4, SCHW);
  };
  gitter(0.9, 0.45, 0.95); gitter(0.9, -0.45, -1.0);
  n.zyl([-0.36, 0.45, 1.1], [0.36, 0.45, 1.1], 0.028, 0.028, 8, SCHW);                             // Rammbügel
  for (const s of [1, -1]) n.zyl([s * 0.36, 0.45, 1.1], [s * 0.3, 0.66, 1.0], 0.025, 0.025, 8, SCHW);
  n.quader([0.27, 0.44], [0.91, 1.26], [-0.98, -0.51], OLIV2);                                      // Kanister liegend hinten links
  n.zyl([0.355, 1.2, -0.51], [0.355, 1.24, -0.46], 0.025, 0.025, 8, SCHW);
  for (const [x, z] of [[0.46, 0.6], [-0.46, 0.6], [0.46, -0.6], [-0.46, -0.6]]) n.zyl([Math.sign(x) * 0.25, 0.34, z * 0.9], [x * 0.85, 0.3, z], 0.025, 0.025, 6, SCHW);   // Querlenker
  szene.addChild(doc.createNode('karosserie').setMesh(doc.createMesh('karosserie').addPrimitive(n.primitiv(doc, buf, karo, true, false))));
  // Räder: Reifen (stollig: Ringe mit kleinem Versatz) und Felge, Drehpunkt in der Radmitte
  const R = 0.3, B = 0.22;
  for (const [name, x, z] of [['rad_vl', 0.46, 0.6], ['rad_vr', -0.46, 0.6], ['rad_hl', 0.46, -0.6], ['rad_hr', -0.46, -0.6]]) {
    const s = Math.sign(x), r = new Netz(), f = new Netz();
    r.zyl([-B / 2, 0, 0], [B / 2, 0, 0], R - 0.04, R - 0.04, 20, [1, 1, 1]);
    for (let k = 0; k < 26; k++) {   // Stollen: flache Quader am Umfang, abwechselnd links/rechts versetzt
      const w = k / 26 * 2 * Math.PI, vor = r.P.length;
      r.quader(k % 2 ? [-B / 2, 0.02] : [-0.02, B / 2], [-0.02, 0.02], [-0.028, 0.028], [1, 1, 1]);
      r.P.splice(vor, r.P.length - vor, ...rotiere(r.P.slice(vor), w, R - 0.03)); r.N.splice(vor, r.N.length - vor, ...rotiere(r.N.slice(vor), w, 0));
    }
    f.zyl([s * (B / 2 - 0.05), 0, 0], [s * (B / 2 + 0.005), 0, 0], 0.17, 0.15, 12, [1, 1, 1]);
    f.zyl([s * (B / 2), 0, 0], [s * (B / 2 + 0.03), 0, 0], 0.05, 0.04, 8, [1, 1, 1]);
    const k = doc.createNode(name).setTranslation([x, R, z]);
    k.addChild(doc.createNode(name + '_reifen').setMesh(doc.createMesh('reifen').addPrimitive(r.primitiv(doc, buf, reifen, false, false))));
    k.addChild(doc.createNode(name + '_felge').setMesh(doc.createMesh('felge').addPrimitive(f.primitiv(doc, buf, felge, false, false))));
    szene.addChild(k);
  }
  const kn = szene.listChildren()[0];
  await abzeichen(doc, buf, kn, SVG_KREUZ, 0.6, 0.715, 0.55, 0.13);
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256], quality: 85 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, 'quad.glb'); await io.write(ziel, doc);
  const b = getBounds(szene); console.log(`quad: Maße x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`);
}
// ---------- Lynx (Bundeswehr-Schützenpanzer nach Art eines KF41), ganz eigene Formen in echten Metern ----------
// Knoten: `wanne`, `turm` (Achse) > `rohr` (Schildzapfen), je Seite rolle_<l|r>1…8 (Treibrad vorn, 6 Doppel-Laufrollen, Leitrad hinten; Drehpunkt = Achse),
// `kette_l`/`kette_r` mit extras.kette = [0 (u läuft längs), UV je Meter am Boden in Fahrtrichtung] wie bei tools/fahrzeuge_bauen.mjs.
const GLIED = 0.16;   // Kettenglied in Metern = eine Texturkachel in u
// Kettenband um Kreise [z, y, r]: äußere Bahn = konvexe Hülle (gegen den Uhrzeigersinn, z nach rechts, y nach oben → unten läuft sie nach +z), Dicke T, Breite x0..x1
function kettenBand(x0, x1, kreise, T) {
  const pkt = [];
  for (const [z, y, r] of kreise) for (let k = 0; k < 48; k++) { const w = k / 48 * 2 * Math.PI; pkt.push([z + (r + T) * Math.cos(w), y + (r + T) * Math.sin(w)]); }
  pkt.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), unten = [], oben = [];
  for (const p of pkt) { while (unten.length >= 2 && kr(unten.at(-2), unten.at(-1), p) <= 0) unten.pop(); unten.push(p); }
  for (const p of [...pkt].reverse()) { while (oben.length >= 2 && kr(oben.at(-2), oben.at(-1), p) <= 0) oben.pop(); oben.push(p); }
  const h = [...unten.slice(0, -1), ...oben.slice(0, -1)], n = h.length;
  const kn = h.map((p, i) => { const q = h[(i + 1) % n], d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; });   // Kantennormale (z, y) nach außen
  const en = h.map((_, i) => { const a = kn[(i + n - 1) % n], b = kn[i], m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1; return [m[0] / l, m[1] / l]; });
  const innen = h.map((p, i) => [p[0] - en[i][0] * T, p[1] - en[i][1] * T]);
  const P = [], N = [], UV = [], tri = (a, b, c, nn, ta, tb, tc) => { P.push(...a, ...b, ...c); N.push(...nn, ...nn, ...nn); UV.push(...ta, ...tb, ...tc); };
  const q4 = (a, b, c, d, nn, ta, tb, tc, td) => { tri(a, b, c, nn, ta, tb, tc); tri(a, c, d, nn, ta, tc, td); };
  let s = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, l = Math.hypot(h[j][0] - h[i][0], h[j][1] - h[i][1]), u0 = s / GLIED, u1 = (s + l) / GLIED; s += l;
    const A = (x, p) => [x, p[1], p[0]], no = [0, kn[i][1], kn[i][0]], ni = no.map(v => -v);
    q4(A(x0, h[i]), A(x1, h[i]), A(x1, h[j]), A(x0, h[j]), no, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);                       // Lauffläche außen
    q4(A(x0, innen[i]), A(x0, innen[j]), A(x1, innen[j]), A(x1, innen[i]), ni, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);       // innen
    for (const [x, sx] of [[x0, -1], [x1, 1]]) q4(A(x, h[i]), A(x, h[j]), A(x, innen[j]), A(x, innen[i]), [sx, 0, 0], [u0, 0], [u1, 0], [u1, 0.08], [u0, 0.08]);   // Flanken
  }
  return { P, N, UV, laenge: s };
}
async function bauLynx() {
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('lynx'); doc.getRoot().setDefaultScene(szene);
  const tarn = doc.createTexture('tarn_lynx').setImage(await fleckTextur('#3f4a33', [['#4a3a2a', 9, 0.13], ['#1f201c', 8, 0.09]], 512)).setMimeType('image/png');
  const lack = doc.createMaterial('lack').setBaseColorTexture(tarn).setRoughnessFactor(0.8).setMetallicFactor(0.05);
  const kSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#262622"/><rect x="18" width="28" height="64" fill="#4d4d45"/><rect x="22" y="27" width="20" height="10" fill="#33332e"/><rect x="0" y="0" width="64" height="3" fill="#1a1a17"/><rect x="0" y="61" width="64" height="3" fill="#1a1a17"/></svg>';
  const ktex = doc.createTexture('kette_lynx').setImage(await sharp(Buffer.from(kSvg)).png().toBuffer()).setMimeType('image/png');
  const kmat = doc.createMaterial('kette').setBaseColorTexture(ktex).setRoughnessFactor(0.85).setMetallicFactor(0.2).setDoubleSided(true);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const UVM = 2.2;   // Meter je Musterkachel

  // Wanne
  const w = new Netz(UVM);
  w.koerper([[-3.55, 0.5], [3.2, 0.5], [3.62, 1.2], [2.45, 1.92], [-3.5, 1.92], [-3.62, 1.75]], 1.22, LACK);              // Rumpf zwischen den Ketten
  w.koerper([[-3.5, 1.15], [3.0, 1.15], [3.45, 1.4], [2.45, 1.92], [-3.5, 1.92]], 1.78, LACK);                            // Oberwanne über den Ketten
  for (const s of [1, -1]) {
    w.koerper([[-3.35, 0.6], [2.85, 0.6], [3.15, 1.16], [-3.4, 1.16]], 0.025, LACK, s * 1.815);                          // Schürzen
    for (const z of [-2.2, -1.0, 0.2, 1.4, 2.5]) w.quader(s > 0 ? [1.838, 1.852] : [-1.852, -1.838], [0.62, 1.14], [z - 0.02, z + 0.02], DUNKEL);   // Fugen der Schürzenplatten
    w.quader(s > 0 ? [0.95, 1.25] : [-1.25, -0.95], [1.22, 1.36], [3.38, 3.56], SCHWARZ);                                // Scheinwerfer
    w.zyl([s * 0.75, 0.85, 3.4], [s * 0.75, 0.85, 3.62], 0.06, 0.06, 8, DUNKEL);                                          // Abschlepphaken
    w.quader(s > 0 ? [1.2, 1.72] : [-1.72, -1.2], [1.92, 2.18], [-3.42, -2.55], LACK);                                    // Staukästen hinten
    w.quader(s > 0 ? [0.95, 1.15] : [-1.15, -0.95], [1.5, 1.62], [-3.64, -3.6], [0.6, 0.12, 0.08]);                       // Rückleuchten
  }
  w.zyl([0.72, 1.9, 1.95], [0.72, 1.99, 1.95], 0.34, 0.32, 14, DUNKEL);                                                    // Fahrerluke
  w.quader([0.55, 0.9], [1.92, 2.04], [2.25, 2.4], SCHWARZ);                                                               // Winkelspiegel
  w.quader([-1.55, -0.35], [1.92, 1.95], [1.25, 2.3], DUNKEL);                                                              // Motorgitter vorn rechts
  for (let i = 0; i < 7; i++) { const z = 1.32 + i * 0.14; w.quader([-1.5, -0.4], [1.95, 1.965], [z, z + 0.05], SCHWARZ); }
  w.quader([-1.7, -1.45], [1.92, 2.35], [0.6, 0.85], DUNKEL);                                                               // Auspuffschacht
  w.quader([-0.85, 0.85], [0.68, 1.78], [-3.66, -3.6], DUNKEL);                                                             // Heckrampe
  w.quader([-0.75, 0.75], [0.78, 1.7], [-3.68, -3.66], LACK);
  w.quader([-0.42, 0.42], [1.92, 1.97], [-2.9, -1.9], DUNKEL);                                                              // Dachluken Kampfraum
  const wanne = doc.createNode('wanne').setMesh(doc.createMesh('wanne').addPrimitive(w.primitiv(doc, buf, lack)));
  szene.addChild(wanne);

  // Turm (Drehpunkt in der Achse) und Rohr (Drehpunkt im Schildzapfen)
  const ACHSE = [0, 1.92, -0.4], ZAPFEN = [0, 0.45, 1.65];
  const t = new Netz(UVM), r = new Netz(UVM);
  t.zyl([0, 0, 0], [0, 0.12, 0], 1.05, 1.05, 20, DUNKEL);
  t.koerper([[-1.55, 0.1], [1.2, 0.1], [1.75, 0.45], [1.45, 0.82], [-1.45, 0.85], [-1.75, 0.5]], y => 1.3 - 0.15 * y, LACK);
  t.quader([-1.2, 1.2], [0.2, 0.75], [-2.05, -1.7], LACK);                                                                  // Turmheck
  t.quader([-0.36, 0.36], [0.2, 0.72], [1.5, 1.95], LACK);                                                                  // Blende
  t.zyl([-0.7, 0.84, -0.6], [-0.7, 1.15, -0.6], 0.17, 0.15, 12, DUNKEL);                                                    // Rundblickperiskop Kommandant
  t.quader([-0.95, -0.45], [1.15, 1.45], [-0.85, -0.35], LACK);
  t.quader([-0.85, -0.55], [1.21, 1.38], [-0.36, -0.33], SCHWARZ);
  t.quader([0.45, 0.95], [0.8, 1.12], [0.55, 1.2], LACK);                                                                   // Richtschützenoptik
  t.quader([0.52, 0.88], [0.86, 1.06], [1.2, 1.23], SCHWARZ);
  t.quader([1.14, 1.36], [0.5, 0.7], [-0.25, 0.25], DUNKEL);                                                                // Lenkflugkörper-Werfer links (zwei Rohre)
  t.quader([1.34, 1.76], [0.38, 0.86], [-0.95, 0.9], LACK);
  for (const y of [0.5, 0.74]) t.zyl([1.55, y, 0.9], [1.55, y, 0.93], 0.09, 0.09, 10, SCHWARZ);
  t.quader([0.15, 0.55], [0.85, 0.95], [-1.4, -0.9], DUNKEL);                                                               // Ladeschützenluke
  nebelwerfer(t, 1.2, 0.82, -1.25, 1, 4); nebelwerfer(t, -1.2, 0.82, -1.25, -1, 4);
  antenne(t, -1.0, 0.85, -1.65, 1.8); antenne(t, 1.0, 0.85, -1.65, 1.4);
  r.zyl([0, 0, -0.2], [0, 0, 0.45], 0.16, 0.16, 12, DUNKEL);                                                                // Wiege
  r.zyl([0, 0, 0.4], [0, 0, 1.4], 0.11, 0.1, 12, LACK);                                                                     // Rohrmantel
  r.zyl([0, 0, 1.38], [0, 0, 3.3], 0.072, 0.064, 12, LACK, false);                                                          // 35-mm-Rohr
  r.zyl([0, 0, 3.3], [0, 0, 3.55], 0.095, 0.095, 12, DUNKEL);                                                               // Mündungsmesser
  r.zyl([0, 0, 3.545], [0, 0, 3.56], 0.045, 0.045, 8, SCHWARZ);
  r.zyl([0.26, -0.06, 0.2], [0.26, -0.06, 0.75], 0.03, 0.03, 6, SCHWARZ);                                                   // Koax-MG
  const turm = doc.createNode('turm').setTranslation(ACHSE), rohr = doc.createNode('rohr').setTranslation(ZAPFEN);
  turm.setMesh(doc.createMesh('turm').addPrimitive(t.primitiv(doc, buf, lack))); rohr.setMesh(doc.createMesh('rohr').addPrimitive(r.primitiv(doc, buf, lack)));
  turm.addChild(rohr); szene.addChild(turm);

  // Laufwerk: Treibrad vorn, 6 Doppel-Laufrollen, Leitrad hinten; Kette außen 1.22..1.78
  const XM = 1.5, RAD = [[3.05, 0.82, 0.28, 'treib'], ...[2.35, 1.45, 0.55, -0.35, -1.25, -2.15].map(z => [z, 0.42, 0.36, 'lauf']), [-3.05, 0.72, 0.28, 'leit']];
  const rollenNetz = {};
  const rolle = (r0, art) => {
    const k = art + r0; if (rollenNetz[k]) return rollenNetz[k];
    const n = new Netz(UVM);
    if (art === 'lauf') for (const s of [1, -1]) {
      const a = s * 0.04, b = s * 0.24;
      n.zyl([a, 0, 0], [b, 0, 0], r0, r0, 18, SCHWARZ);                       // Gummibandage
      n.zyl([b, 0, 0], [b + s * 0.006, 0, 0], r0 - 0.06, r0 - 0.07, 18, LACK); // Radscheibe
      n.zyl([b, 0, 0], [b + s * 0.03, 0, 0], 0.09, 0.07, 10, METALL);          // Nabe
    } else {
      n.zyl([-0.22, 0, 0], [0.22, 0, 0], r0 - 0.03, r0 - 0.03, 16, DUNKEL);
      for (const s of [1, -1]) n.zyl([s * 0.22, 0, 0], [s * 0.25, 0, 0], 0.1, 0.08, 10, METALL);
      if (art === 'treib') for (let i = 0; i < 12; i++) {                      // Zähne
        const vor = n.P.length; n.quader([-0.2, 0.2], [-0.04, 0.04], [-0.05, 0.05], DUNKEL);
        n.P.splice(vor, n.P.length - vor, ...rotiere(n.P.slice(vor), i / 12 * 2 * Math.PI, r0 - 0.02)); n.N.splice(vor, n.N.length - vor, ...rotiere(n.N.slice(vor), i / 12 * 2 * Math.PI, 0));
      }
    }
    return rollenNetz[k] = doc.createMesh('rolle_' + k).addPrimitive(n.primitiv(doc, buf, lack));
  };
  const T = 0.07;
  for (const [seite, x] of [['l', XM], ['r', -XM]]) {
    RAD.forEach(([z, y, r0, art], i) => {
      const h = doc.createNode('rolle_' + seite + (i + 1)).setTranslation([x, y, z]);
      h.addChild(doc.createNode('rolle_' + seite + (i + 1) + '_netz').setMesh(rolle(r0, art))); szene.addChild(h);
    });
    const band = kettenBand(x - 0.28, x + 0.28, RAD.filter((_, i) => i <= 1 || i >= RAD.length - 2).map(([z, y, r0]) => [z, y, r0]), T);
    const prim = doc.createPrimitive().setMaterial(kmat).setAttribute('POSITION', acc('VEC3', new Float32Array(band.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(band.N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(band.UV)));
    const k = doc.createNode('kette_' + seite).setExtras({ kette: [0, +(1 / GLIED).toFixed(4)] });
    k.addChild(doc.createNode('kette_' + seite + '_netz').setMesh(doc.createMesh('kette').addPrimitive(prim))); szene.addChild(k);
    if (seite === 'l') console.log(`lynx: Kette ${band.laenge.toFixed(2)} m, ${band.P.length / 9} Dreiecke je Seite`);
  }
  await abzeichen(doc, buf, wanne, SVG_KREUZ, 1.852, 0.9, -2.75, 0.42);
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path.join(AUS, 'lynx.glb'), doc);
  const b = getBounds(szene); console.log(`lynx: Maße x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}, Wanne ${w.P.length / 9}, Turm ${t.P.length / 9}, Rohr ${r.P.length / 9} Dreiecke`);
}
// Punkte (flaches Feld x,y,z,…) um die x-Achse drehen; bei Positionen vorher um `r` in y verschieben (Stollen sitzt am Reifenumfang)
function rotiere(feld, w, r) {
  const aus = [];
  for (let i = 0; i < feld.length; i += 3) { const x = feld[i], y = feld[i + 1] + r, z = feld[i + 2]; aus.push(x, y * Math.cos(w) - z * Math.sin(w), y * Math.sin(w) + z * Math.cos(w)); }
  return aus;
}

const wahl = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ARTEN);
for (const a of wahl) { if (!ARTEN[a]) { console.log(`${a}: unbekannt`); continue; } await ARTEN[a](); console.log(`${a}: ${(fs.statSync(path.join(AUS, a + '.glb')).size / 1024).toFixed(0)} KB`); }
