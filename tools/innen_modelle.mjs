// Möbelmodelle der Innenräume (P7, Oberflächen seit 0.26.1): Kenney „Furniture Kit“ 2.0 und „Survival Kit“ 2.0 sowie zwei Teile aus dem Quaternius „Zombie
// Apocalypse Kit“ (alle CC0) in je EIN Netz umrechnen – ein Zeichenaufruf je Modell, keine Bildtexturen. Je Eckpunkt:
//   COLOR_0  Helligkeit bzw. Eigenfarbe × gebackene Verdeckung (dunklere Ecken, Fugen, Bodennähe) × ECK_FAKTOR
//   _STOFF   (Stoffklasse aus gemeinsam/moebelstoffe.mjs, Höhe 0…1 im Modell) – Muster, Farbe und Abnutzung kommen zur Laufzeit (client/moebelmaterial.mjs)
// Dafür werden die Flächen fein unterteilt, die Verdeckung per Strahlen berechnet und das Netz danach wieder vereinfacht (nur wo sich nichts ändert).
// Aufruf:  node tools/innen_modelle.mjs [Quellordner]   (Vorgabe: „quellen“ aus tools/figuren.json bzw. ~/code/zombi3d-quellen); Ziel zombi3d/client/modelle/innen/<Name>.glb
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, Document, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { MOEBEL, MODELLE } from '../zombi3d/gemeinsam/moebelkatalog.mjs';
import { KL, ECK_FAKTOR } from '../zombi3d/gemeinsam/moebelstoffe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), cfg = JSON.parse(fs.readFileSync(path.join(hier, 'figuren.json'), 'utf8'));
const quellen = process.argv[2] ?? (fs.existsSync(cfg.quellen) ? cfg.quellen : path.join(os.homedir(), 'code', 'zombi3d-quellen'));
const ziel = path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'innen');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const KANTE = 0.11;        // m: längste Kante vor der Verdeckungsrechnung
const STRAHLEN = 56;
const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const matt = (c, satt = 0.72, hell = 0.7) => { const l = lum(c); return c.map(v => (l + (v - l) * satt) * hell); };   // gedeckte Eigenfarbe
const bilder = new Map();
async function bild(tex) {
  const bytes = tex.getImage(), key = Buffer.from(bytes).toString('base64').slice(-80) + bytes.length;
  let b = bilder.get(key);
  if (!b) { const { data, info } = await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); bilder.set(key, (b = { data, ...info })); }
  return b;
}

// ---------------------------------------------------------------- Stoffklassen
const grau = (klasse, hell = 1) => ({ k: KL[klasse], c: [hell, hell, hell] });
const eigen = (klasse, c, satt, hell) => ({ k: KL[klasse], c: matt(c, satt, hell) });
const GRUND = { wood: ['holz'], woodDark: ['holz_dunkel'], carpet: ['stoff'], carpetDarker: ['stoff_dunkel'], carpetBlue: ['stoff'], carpetWhite: ['leinen'], metal: ['metall'], metalLight: ['lack'],
  metalDark: ['metall_dunkel'], metalMedium: ['metall_dunkel', 1.35], glass: ['glas'], plant: ['pflanze'], lamp: ['lampe'], fur: ['fell'], _defaultMat: ['lack'] };
const BAD = { carpetWhite: ['keramik'], metalLight: ['keramik', 1.05], _defaultMat: ['keramik'], metalDark: ['metall', 0.8] };
const GERAET = { metalMedium: ['kunststoff', 1.5], metalDark: ['kunststoff'], metal: ['kunststoff_hell', 0.75], carpetWhite: ['kunststoff_hell'] };
const KUECHE = { metal: ['kunststoff_hell', 0.72] };   // Arbeitsplatte
const BESONDERS = {
  kitchenFridge: { metalLight: ['lack'], metal: ['lack', 0.86], metalDark: ['kunststoff', 1.6], glass: ['kunststoff'] },
  kitchenFridgeLarge: { metalLight: ['lack'], metalMedium: ['kunststoff', 1.6] },
  kitchenCabinet: KUECHE, kitchenCabinetDrawer: KUECHE,
  kitchenSink: { metal: ['kunststoff_hell', 0.72], metalLight: ['metall', 1.25], _defaultMat: ['metall', 1.1] },
  kitchenStove: { carpetWhite: ['lack'] }, kitchenStoveElectric: { carpetWhite: ['lack'] },
  bathtub: BAD, toilet: BAD, toiletSquare: BAD, bathroomSink: BAD, bathroomSinkSquare: BAD, shower: { ...BAD, glass: ['keramik', 0.62] },   // Milchglas
  washer: { _defaultMat: ['lack'], metalMedium: ['kunststoff', 1.5] }, dryer: { metalMedium: ['kunststoff', 1.5] },
  televisionModern: { ...GERAET, metalDark: ['glas', 0.6], metal: ['kunststoff'] }, televisionVintage: { metalDark: ['glas'], metalMedium: ['kunststoff', 1.4] },
  computerScreen: { metalDark: ['glas', 0.7], metal: ['kunststoff', 1.3] }, laptop: { metalDark: ['glas', 0.7], metal: ['kunststoff_hell', 0.5], metalMedium: ['kunststoff', 1.4] },
  kitchenCoffeeMachine: { ...GERAET, metal: ['metall'], carpetWhite: ['keramik'] }, kitchenMicrowave: { ...GERAET, carpetWhite: ['lack'] }, toaster: { metalMedium: ['kunststoff'] },
  radio: { metalMedium: ['kunststoff', 1.3] }, speaker: { metalMedium: ['kunststoff'] }, chairDesk: { metalMedium: ['kunststoff'] }, coatRack: { metalMedium: ['metall_dunkel'] },
  lampSquareFloor: { metal: ['metall_dunkel'] }, lampRoundFloor: { metal: ['metall_dunkel'] }, lampSquareTable: { metal: ['metall_dunkel'] }, lampRoundTable: { metal: ['metall_dunkel'] },
  rugDoormat: { wood: ['kokos'], woodDark: ['kokos', 0.6] },
  cardboardBoxClosed: { wood: ['pappe'], woodDark: ['pappe', 0.72] }, cardboardBoxOpen: { wood: ['pappe'], woodDark: ['pappe', 0.72] },
  bear: { wood: ['fell', 1.6], metalDark: ['kunststoff'] },
};
function klasseMaterial(modell, name, farbe) {
  if (modell === 'books') return eigen('eigen_matt', farbe, 0.55, name === 'carpetWhite' ? 0.5 : 0.45);
  if (modell === 'pottedPlant' && name !== 'plant') return eigen('eigen_matt', name === 'wood' ? [0.36, 0.13, 0.06] : [0.06, 0.035, 0.02], 1, 1);   // Tontopf und Erde
  const e = BESONDERS[modell]?.[name] ?? GRUND[name];
  if (!e) throw new Error(`${modell}: unbekanntes Material ${name}`);
  return grau(e[0], e[1] ?? 1);
}
// Modelle mit Farbpalette als Bild: Klasse aus der Pixelfarbe (sRGB) und dem Teil
function klasseFarbe(modell, knoten, rgb, lin) {
  const [r, g, b] = rgb, max = Math.max(r, g, b), min = Math.min(r, g, b), hell = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  if (modell === 'absperrung') return eigen('eigen_lack', lin, 0.8, 0.62);
  if (modell.startsWith('bottle')) return max - min < 30 && hell > 0.7 ? eigen('eigen_matt', lin, 0.5, 0.55) : eigen('eigen_glanz', lin, 0.75, 0.38);
  if ((modell === 'feldbett' || modell === 'schlafsack') && knoten === 'blanket') return grau('stoff', Math.min(1.25, Math.max(0.6, hell / 0.5)));
  if ((modell === 'feldbett' || modell === 'schlafsack') && knoten === 'bedroll') return eigen('eigen_stoff', lin, 0.5, 0.45);
  if (knoten === 'paper') return eigen('eigen_matt', lin, 0.5, 0.65);
  if (g > r + 20 && g >= b - 10) return eigen('pflanze', [1, 1, 1], 1, 1);
  if (max - min < 55) {
    if (max < 90) return eigen('eigen_matt', lin, 1, 1);
    if (hell > 0.82) return eigen('eigen_matt', lin, 0.5, 0.6);
    return grau(modell === 'chest' || modell === 'bucket' || modell === 'fass' ? 'rost' : 'metall', Math.min(1.3, Math.max(0.55, hell / 0.6)));
  }
  if (modell === 'fass') return eigen('eigen_lack', [0.28, 0.05, 0.03], 0.9, Math.min(1.2, Math.max(0.6, hell / 0.45)));
  return grau('holz', Math.min(1.35, Math.max(0.55, (hell / 0.52) ** 1.7)));
}

// ---------------------------------------------------------------- Quellen lesen: Dreiecke mit Lage, Normale, Farbe, Klasse
function teileVon(name) {
  const l = cfg.lager[name];
  if (l) return (typeof l === 'string' ? [l] : l.teile).map((f, i) => ({ datei: path.join(quellen, f), dy: i ? l.versatzY ?? 0 : 0 }));
  const d = ['kenney-furniture-kit', 'kenney-survival-kit'].map(k => path.join(quellen, 'modelle', k, name + '.glb')).find(p => fs.existsSync(p));
  return d ? [{ datei: d, dy: 0 }] : null;
}
async function dreiecke(name, teile) {
  const aus = [];
  for (const { datei, dy } of teile) {
    const doc = await io.read(datei);
    for (const knoten of doc.getRoot().listNodes()) {
      const netz = knoten.getMesh(); if (!netz) continue;
      const M = knoten.getWorldMatrix();
      for (const p of netz.listPrimitives()) {
        const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), UV = p.getAttribute('TEXCOORD_0'), mat = p.getMaterial(), f = mat?.getBaseColorFactor() ?? [1, 1, 1, 1], tex = mat?.getBaseColorTexture(), b = tex ? await bild(tex) : null;
        const I = p.getIndices(), anz = I ? I.getCount() : P.getCount(), ecke = i => {
          const v = P.getElement(i, []), q = N.getElement(i, []), pos = [0, 1, 2].map(r => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); pos[1] += dy;
          const w = [0, 1, 2].map(r => M[r] * q[0] + M[4 + r] * q[1] + M[8 + r] * q[2]), l = Math.hypot(...w) || 1;
          let s;
          if (b && UV) { const [u, t] = UV.getElement(i, []), x = Math.min(b.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * b.width))), y = Math.min(b.height - 1, Math.max(0, Math.floor((t - Math.floor(t)) * b.height))), o = (y * b.width + x) * 4, rgb = [b.data[o], b.data[o + 1], b.data[o + 2]]; s = klasseFarbe(name, knoten.getName(), rgb, rgb.map((c, r) => linear(c / 255) * f[r])); }
          else s = klasseMaterial(name, mat?.getName() ?? '_defaultMat', f.slice(0, 3));
          return { p: pos, n: w.map(c => c / l), c: s.c, k: s.k };
        };
        for (let i = 0; i + 2 < anz; i += 3) aus.push([0, 1, 2].map(j => ecke(I ? I.getScalar(i + j) : i + j)));
      }
    }
  }
  return aus;
}

// ---------------------------------------------------------------- Unterteilen, Verdeckung, Vereinfachen
const mitte = (a, b) => { const n = a.n.map((v, i) => v + b.n[i]), l = Math.hypot(...n) || 1; return { p: a.p.map((v, i) => (v + b.p[i]) / 2), n: n.map(v => v / l), c: a.c.map((v, i) => (v + b.c[i]) / 2), k: a.k }; };
// kantenweise unterteilen (beide Nachbarn teilen dieselbe Kante gleich: keine Risse)
function unterteilen(liste, s) {
  const lang = (a, b) => Math.hypot(...a.p.map((v, i) => (v - b.p[i]) * s[i])) > KANTE, aus = [], stapel = [...liste];
  while (stapel.length) {
    const t = stapel.pop(), [a, b, c] = t, L = [lang(a, b), lang(b, c), lang(c, a)], n = L.filter(Boolean).length;
    if (!n) { aus.push(t); continue; }
    if (n === 3) { const ab = mitte(a, b), bc = mitte(b, c), ca = mitte(c, a); stapel.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); continue; }
    // auf die Lage drehen: bei einer Kante ist a–b lang, bei zweien a–b und b–c
    const r = n === 1 ? L.indexOf(true) : (L.indexOf(false) + 1) % 3, [x, y, z] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]], xy = mitte(x, y);
    if (n === 1) stapel.push([x, xy, z], [xy, y, z]);
    else { const yz = mitte(y, z); stapel.push([xy, y, yz], [x, xy, yz], [x, yz, z]); }
  }
  return aus;
}
const RICHTUNGEN = Array.from({ length: STRAHLEN }, (_, i) => { const r = Math.sqrt((i + 0.5) / STRAHLEN), w = i * 2.39996323; return [r * Math.cos(w), r * Math.sin(w), Math.sqrt(1 - r * r)]; });   // kosinusgewichtet
function verdeckung(p, n, waende, boden, weit) {
  const t0 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  const tx = norm(kreuz(t0, n)), ty = kreuz(n, tx);
  const nah = waende.filter(w => w.min[0] <= p[0] + weit && w.max[0] >= p[0] - weit && w.min[1] <= p[1] + weit && w.max[1] >= p[1] - weit && w.min[2] <= p[2] + weit && w.max[2] >= p[2] - weit);
  let summe = 0;
  for (const [a, b, c] of RICHTUNGEN) {
    const dx = tx[0] * a + ty[0] * b + n[0] * c, dy = tx[1] * a + ty[1] * b + n[1] * c, dz = tx[2] * a + ty[2] * b + n[2] * c;
    let best = weit;
    if (dy < -1e-6) { const t = (boden - p[1]) / dy; if (t > 0 && t < best) best = t; }
    for (const w of nah) {
      const { o, u, v } = w, hx = dy * v[2] - dz * v[1], hy = dz * v[0] - dx * v[2], hz = dx * v[1] - dy * v[0], det = u[0] * hx + u[1] * hy + u[2] * hz;
      if (det > -1e-10 && det < 1e-10) continue;
      const f = 1 / det, sx = p[0] - o[0], sy = p[1] - o[1], sz = p[2] - o[2], uu = f * (sx * hx + sy * hy + sz * hz); if (uu < 0 || uu > 1) continue;
      const qx = sy * u[2] - sz * u[1], qy = sz * u[0] - sx * u[2], qz = sx * u[1] - sy * u[0], vv = f * (dx * qx + dy * qy + dz * qz); if (vv < 0 || uu + vv > 1) continue;
      const t = f * (v[0] * qx + v[1] * qy + v[2] * qz); if (t > 1e-4 && t < best) best = t;
    }
    if (best < weit) summe += 1 - (best / weit) ** 2;
  }
  return summe / STRAHLEN;
}

async function bauen(name) {
  const teile = teileVon(name); if (!teile) return null;
  const roh = await dreiecke(name, teile);
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; for (const t of roh) for (const e of t) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], e.p[i]); max[i] = Math.max(max[i], e.p[i]); }
  // Maße in Metern wie im Spiel (erste Möbelart, die dieses Modell nutzt)
  const art = Object.values(MOEBEL).find(m => (m.varianten ?? [m.modell]).includes(name)), s = [art.b, art.h, art.t].map((m, i) => m / Math.max(1e-6, max[i] - min[i]));
  const meter = p => p.map((v, i) => (v - min[i]) * s[i]), mn = n => { const w = n.map((v, i) => v / s[i]), l = Math.hypot(...w) || 1; return w.map(v => v / l); };
  const waende = roh.map(t => { const [a, b, c] = t.map(e => meter(e.p)); return { o: a, u: b.map((v, i) => v - a[i]), v: c.map((v, i) => v - a[i]), min: [0, 1, 2].map(i => Math.min(a[i], b[i], c[i])), max: [0, 1, 2].map(i => Math.max(a[i], b[i], c[i])) }; });
  const fein = unterteilen(roh, s);
  // gleiche Eckpunkte zusammenfassen
  const index = new Map(), ecken = [], idx = [];
  for (const t of fein) {
    const m = [0, 1, 2].map(i => (t[0].p[i] + t[1].p[i] + t[2].p[i]) / 3), schwer = meter(m);
    for (const e of t) {
      const key = [...e.p.map(v => Math.round(v * 2e4)), ...e.n.map(v => Math.round(v * 60)), ...e.c.map(v => Math.round(v * 120)), e.k].join(',');
      let i = index.get(key); if (i === undefined) { index.set(key, i = ecken.length); ecken.push({ ...e, zur: [0, 0, 0], z: 0 }); }
      const v = ecken[i]; for (let r = 0; r < 3; r++) v.zur[r] += schwer[r]; v.z++; idx.push(i);
    }
  }
  const groesse = Math.max(art.b, art.h, art.t), weit = Math.min(0.45, Math.max(0.08, groesse * 0.4)), hoehe = max[1] - min[1] || 1;
  for (const v of ecken) {
    const p = meter(v.p), n = mn(v.n), z = v.zur.map((c, i) => c / v.z - p[i]), l = Math.hypot(...z) || 1, ein = Math.min(0.018, l * 0.5);
    const q = p.map((c, i) => c + n[i] * 0.003 + z[i] / l * ein);   // ein Stück zur Flächenmitte: an Kanten nicht im Nachbarn stecken
    const occ = verdeckung(q, n, waende, -0.004, weit);
    v.h = Math.min(1, Math.max(0, (v.p[1] - min[1]) / hoehe));
    v.ao = (1 - Math.min(0.72, occ * 1.15)) * (0.86 + 0.14 * Math.min(1, v.h * 2.5));
  }
  // vereinfachen: Unterteilung nur dort behalten, wo sich Verdeckung oder Farbe ändern
  const pos = new Float32Array(ecken.length * 3), attr = new Float32Array(ecken.length * 8);
  ecken.forEach((v, i) => { pos.set(meter(v.p), i * 3); attr.set([v.ao, ...mn(v.n), ...v.c, v.k], i * 8); });
  const [kurz] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, attr, 8, [0.16, 0.2, 0.2, 0.2, 0.3, 0.3, 0.3, 1], null, 0, Math.min(0.009, Math.max(0.0015, groesse * 0.006)), ['ErrorAbsolute']);
  const neuNr = new Map(), behalten = [], I = Array.from(kurz, i => { let n = neuNr.get(i); if (n === undefined) { neuNr.set(i, n = behalten.length); behalten.push(ecken[i]); } return n; });
  return { ecken: behalten, idx: I, vorher: roh.length };
}

const namen = process.env.NUR ? process.env.NUR.split(',') : MODELLE;
let n = 0, bytes = 0, tris = 0, tris0 = 0; const fehlen = [];
for (const name of namen) {
  const g = await bauen(name);
  if (!g) { fehlen.push(name); continue; }
  const neu = new Document().setLogger(new Logger(Logger.Verbosity.WARN)), puffer = neu.createBuffer(), E = g.ecken;
  const acc = (arr, art) => neu.createAccessor().setType(art).setArray(arr).setBuffer(puffer);
  const byte = v => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const prim = neu.createPrimitive()
    .setAttribute('POSITION', acc(Float32Array.from(E.flatMap(e => e.p)), 'VEC3')).setAttribute('NORMAL', acc(Int8Array.from(E.flatMap(e => e.n), v => Math.round(v * 127)), 'VEC3').setNormalized(true))
    .setAttribute('COLOR_0', acc(Uint8Array.from(E.flatMap(e => e.c.map(c => byte(c * e.ao * ECK_FAKTOR)))), 'VEC3').setNormalized(true))
    .setAttribute('_STOFF', acc(Uint8Array.from(E.flatMap(e => [e.k, byte(e.h)])), 'VEC2').setNormalized(true))
    .setIndices(acc(E.length > 65535 ? Uint32Array.from(g.idx) : Uint16Array.from(g.idx), 'SCALAR'))
    .setMaterial(neu.createMaterial('moebel').setMetallicFactor(0).setRoughnessFactor(0.8));
  neu.createScene().addChild(neu.createNode(name).setMesh(neu.createMesh(name).addPrimitive(prim)));
  await neu.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const aus = path.join(ziel, name + '.glb'); await io.write(aus, neu); n++; bytes += fs.statSync(aus).size; tris += g.idx.length / 3; tris0 += g.vorher;
  if (process.env.LAUT) console.log(name, g.vorher, '→', g.idx.length / 3, 'Dreiecke,', fs.statSync(aus).size, 'B');
}
console.log(`${n} Modelle, ${(bytes / 1024).toFixed(0)} KB, Dreiecke ${tris0} → ${tris}; ohne Quelle: ${fehlen.join(', ') || '–'}`);
