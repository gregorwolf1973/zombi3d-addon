// 15.12. Bäume, Hasel und Büsche der Grafikstufe „Ultra“ aus ez-tree 1.1.0 (MIT, Daniel Greenheck; Rinden CC0 von Poly Haven und TextureCan; 20.12. Eiche, Esche, Espe, Hasel eigene Rinden CC0 von ambientCG/Poly Haven) → zombi3d/client/modelle/pflanzen_ultra/
// Jeder Baum folgt dem Stammprofil der bisherigen Art (gemeinsam/baumprofil.mjs: Neigung, Dicke), damit Kollision, Schüsse, Fällen und Stümpfe unverändert passen.
// Aufruf: node --import ~/code/zombi3d-quellen/grafik/baeume/three-umleitung.mjs tools/baeume_ultra_bauen.mjs   (braucht tools/node_modules)
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module';
import * as THREE from 'three';
const HIER = path.dirname(new URL(import.meta.url).pathname), EZ = path.join(os.homedir(), 'code/zombi3d-quellen/grafik/ez-tree/package');
const WZ = process.env.WERKZEUGE || path.join(os.homedir(), 'code/zombi3d-addon/tools/node_modules'), req = createRequire(path.join(WZ, 'x.js')), lade = async n => import(req.resolve(n));
const { Document, NodeIO } = await lade('@gltf-transform/core'), { ALL_EXTENSIONS } = await lade('@gltf-transform/extensions'), { meshopt, textureCompress, prune, simplify, weld } = await lade('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await lade('meshoptimizer'), sharp = (await lade('sharp')).default;
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const { Tree } = await import(path.join(EZ, 'build/ez-tree.es.js')), { schnittBei, BAUM_QUER } = await import(path.join(HIER, '../zombi3d/gemeinsam/baeume.mjs'));
const { rutenGeometrie } = await import(path.join(HIER, '../zombi3d/client/hasel.mjs'));
const AUS = path.join(HIER, '../zombi3d/client/modelle/pflanzen_ultra'); fs.mkdirSync(AUS, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// name: Vorlage, Blattbild, Rinde, Saat, art = Nummer in BAUM_ARTEN (Stammprofil), aste = Zieldreiecke der Äste, ton = Blattfarbe, aend = Änderungen an der Vorlage
const BAEUME = {
  baum_0: { vor: 'Oak Medium', blatt: 'oak', rinde: 'eiche', saat: 35729, art: 0, aste: 2200, ton: [0.80, 0.92, 0.62], aend: o => { o.leaves.count = 14; o.leaves.size = 3.9; o.branch.children[0] = 9; o.branch.start[1] = 0.36; } },
  baum_1: { vor: 'Ash Medium', blatt: 'ash', rinde: 'esche', saat: 4711, art: 1, aste: 2400, ton: [0.82, 0.92, 0.70], aend: o => { o.leaves.count = 13; o.leaves.size = 4.2; } },
  baum_2: { vor: 'Oak Small', blatt: 'oak', rinde: 'eiche', saat: 912, art: 2, aste: 1800, ton: [0.92, 1.0, 0.66], aend: o => { o.leaves.count = Math.round(o.leaves.count * 2.6); o.leaves.size *= 1.35; } },
  baum_3: { vor: 'Aspen Medium', blatt: 'aspen', rinde: 'espe', saat: 777, art: 3, aste: 2000, ton: [0.95, 1.0, 0.66], aend: o => { o.leaves.count = 40; o.leaves.size = 3.8; o.branch.start[1] = 0.28; } },
  baum_4: { vor: 'Ash Small', blatt: 'ash', rinde: 'esche', saat: 2023, art: 4, aste: 2000, ton: [0.86, 0.98, 0.64], aend: o => { o.leaves.count = Math.round(o.leaves.count * 1.6); o.leaves.size *= 1.3; } },
  baum_5: { vor: 'Pine Medium', blatt: 'pine', rinde: 'pine', saat: 101, art: 5, aste: 1800, ton: [0.62, 0.78, 0.60], aend: o => { o.leaves.count = 18; o.leaves.size *= 1.45; } },
  baum_6: { vor: 'Pine Small', blatt: 'pine', rinde: 'pine', saat: 202, art: 6, aste: 1800, ton: [0.58, 0.76, 0.62], aend: o => { o.leaves.size *= 1.1; } },
  baum_7: { vor: 'Pine Large', blatt: 'pine', rinde: 'pine', saat: 303, art: 7, aste: 1800, ton: [0.66, 0.80, 0.58], aend: o => { o.leaves.size *= 1.25; } },
  hasel: { vor: 'Bush 1', blatt: 'ash', rinde: 'hasel', saat: 55, art: null, ruten: true, laubAb: 0.28, aste: 1500, ton: [0.95, 1.05, 0.66], aend: o => { o.leaves.count = Math.round(o.leaves.count * 1.5); o.leaves.size *= 1.25; } },
  busch_0: { vor: 'Bush 2', blatt: 'oak', rinde: 'hasel', saat: 66, art: null, aste: 500, ton: [0.80, 0.95, 0.62], aend: o => { o.leaves.count = Math.round(o.leaves.count * 3.2); o.leaves.size *= 1.15; o.leaves.start = 0; } },
};
const rgb = p => { const g = p / 255; return g <= 0.04045 ? g / 12.92 : ((g + 0.055) / 1.055) ** 2.4; };
// 20.12. glTF zählt v von oben, three.js von unten: ohne 1 − v lag der Zweigansatz der Blattbilder außen und die Spitze am Ast (Nadeln „falsch herum“).
// Nadelkarten (je 4 Ecken: 0 oben links, 1 Ansatz links, 2 Ansatz rechts, 3 oben rechts): Richtung Ansatz → Spitze zu 65 % auf „vom Stamm weg, 25–40° abwärts“ drehen,
// gestreut je Karte (keine geometrische Ordnung); Breite und Länge bleiben, der Ansatz bleibt am Zweig.
function nadelnHaengen(pb) {
  const V = i => new THREE.Vector3(pb[i * 3], pb[i * 3 + 1], pb[i * 3 + 2]), setze = (i, v) => pb.set([v.x, v.y, v.z], i * 3);
  for (let q = 0; q < pb.length / 12; q++) {
    const i = q * 4, a = V(i + 1), b = V(i + 2), basis = a.clone().add(b).multiplyScalar(0.5), d = V(i).add(V(i + 3)).multiplyScalar(0.5).sub(basis), len = d.length(); if (len < 1e-6) continue;
    const h = Math.sin(q * 12.9898 + 4.1) * 43758.5453, z1 = h - Math.floor(h), z2 = (h * 7.13) - Math.floor(h * 7.13);
    const aussen = new THREE.Vector3(basis.x, 0, basis.z); if (aussen.lengthSq() < 1e-6) aussen.set(d.x, 0, d.z); aussen.normalize();
    const ab = (25 + 15 * z1) * Math.PI / 180, ziel = aussen.clone().multiplyScalar(Math.cos(ab)).add(new THREE.Vector3(0, -Math.sin(ab), 0));
    const quer = new THREE.Vector3(-aussen.z, 0, aussen.x).multiplyScalar((z2 - 0.5) * 0.5); ziel.add(quer).normalize();
    const neu = d.clone().normalize().lerp(ziel, 0.65).normalize().multiplyScalar(len);
    const w = b.clone().sub(a), wn = w.clone().sub(neu.clone().multiplyScalar(w.dot(neu) / (len * len))).normalize().multiplyScalar(w.length());
    const a2 = basis.clone().sub(wn.clone().multiplyScalar(0.5)), b2 = basis.clone().add(wn.clone().multiplyScalar(0.5));
    setze(i + 1, a2); setze(i + 2, b2); setze(i, a2.clone().add(neu)); setze(i + 3, b2.clone().add(neu));
  }
}
const wahl = process.argv.slice(2);
for (const [name, c] of Object.entries(BAEUME)) {
  if (wahl.length && !wahl.includes(name)) continue;
  const t = new Tree(); t.loadPreset(c.vor); t.options.seed = c.saat; c.aend(t.options); t.generate();
  const A = c.ruten ? rutenGeometrie() : t.branchesMesh.geometry, B = t.leavesMesh.geometry, pa = Float32Array.from(A.attributes.position.array), pb = Float32Array.from(B.attributes.position.array);
  if (c.blatt === 'pine') nadelnHaengen(pb);   // 20.12. Gregor („Nadeln falsch herum“): Nadelzweige vom Stamm weg und leicht nach unten
  if (c.ruten) { let hb = 0; for (let i = 1; i < pb.length; i += 3) hb = Math.max(hb, pb[i]); for (let i = 0; i < pa.length; i++) pa[i] *= hb / 3.55; }   // 16.12. Hasel: dieselben Stämmchen wie auf den anderen Stufen (client/hasel.mjs, dort 3,5 m hoch)
  let hoch = 0; for (let i = 1; i < pb.length; i += 3) hoch = Math.max(hoch, pb[i]); for (let i = 1; i < pa.length; i += 3) hoch = Math.max(hoch, pa[i]);
  // Stamm auf die Dicke der Art bringen (Ringe des ersten Asts), alles auf Höhe 1, quer gegen die Stauchung im Spiel (BAUM_QUER), dann entlang der Stammneigung der Art verschieben
  if (c.art !== null) {
    const o = t.options.branch, ring = o.segments[0] + 1, ringe = o.sections[0] + 1;
    const kR = [];   // Stauchung je Stammring [Höhe, Faktor]: Äste schrumpfen mit, sonst säßen dicke Äste am schlanken Stamm (16.12.)
    for (let r = 0; r < ringe; r++) {
      let x = 0, z = 0, y = 0; for (let k = 0; k < ring - 1; k++) { x += pa[(r * ring + k) * 3] / (ring - 1); y += pa[(r * ring + k) * 3 + 1] / (ring - 1); z += pa[(r * ring + k) * 3 + 2] / (ring - 1); }
      const rad = Math.hypot(pa[r * ring * 3] - x, pa[r * ring * 3 + 2] - z) || 1e-6, f = y / hoch, soll = schnittBei(c.art, f)[2] * 0.96 * hoch * BAUM_QUER * Math.max(0.12, 1 - Math.max(0, f - 0.25) * 1.15), k2 = Math.max(0.2, Math.min(2.2, soll / rad)); kR.push([y, k2]);
      for (let k = 0; k < ring; k++) { const i = (r * ring + k) * 3; pa[i] = x + (pa[i] - x) * k2; pa[i + 2] = z + (pa[i + 2] - z) * k2; }
    }
    const uv = A.attributes.uv.array, kBei = y => { let i = 1; while (i < kR.length - 1 && kR[i][0] < y) i++; const [a, b] = [kR[i - 1], kR[i]], u = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return Math.max(0.4, Math.min(1, a[1] + (b[1] - a[1]) * u)); };
    for (let i = ring * ringe, e; i < pa.length / 3; i = e + 1) {   // alle übrigen Ringe: von u = 0 bis u = 1
      e = i; while (e < pa.length / 3 - 1 && uv[e * 2] < 0.9999) e++; const m = [0, 0, 0], n = e - i; if (n < 3) continue;
      for (let j = i; j < e; j++) for (let k = 0; k < 3; k++) m[k] += pa[j * 3 + k] / n;
      const k2 = kBei(m[1]); for (let j = i; j <= e; j++) for (let k = 0; k < 3; k++) pa[j * 3 + k] = m[k] + (pa[j * 3 + k] - m[k]) * k2;
    }
  }
  const quer = c.art !== null ? 1 / BAUM_QUER : 1;
  const legen = p => { for (let i = 0; i < p.length; i += 3) { const f = Math.max(0, p[i + 1] / hoch), [cx, cz] = c.art !== null ? schnittBei(c.art, f) : [0, 0]; p[i] = p[i] / hoch * quer + cx; p[i + 1] /= hoch; p[i + 2] = p[i + 2] / hoch * quer + cz; } }; legen(pa); legen(pb); if (c.art === null) for (let b = 0; b < pb.length; b += 12) { const u = Math.min(pb[b + 1], pb[b + 4], pb[b + 7], pb[b + 10]); if (u < 0.01) for (let k = 1; k < 12; k += 3) pb[b + k] += 0.01 - u; }   // Sträucher: kein Blatt im Boden
  if (c.art === null) { let u = 1; for (let i = 1; i < pb.length; i += 3) u = Math.min(u, pb[i]); for (let i = 1; i < pb.length; i += 3) pb[i] = (c.laubAb ?? 0) + (pb[i] - u) / (1 - u) * (0.98 - (c.laubAb ?? 0)); }   // Laub bis zum Boden; Hasel ab laubAb wie auf „Hoch“: darunter sieht man zwischen den Stämmchen durch, niemand ist je nach Grafikstufe besser versteckt (Messung tools/grafik_durchblick.mjs)
  // Blätter: Normalen vom Kroneninneren nach außen (weiche, runde Beleuchtung statt einzelner Kartenflächen), Innenseite und Unterseite dunkler (Eckfarbe)
  const n = pb.length / 3, kn = new Float32Array(pb.length), farbe = new Float32Array(n * 3); let yU = 1, yO = 0, rM = 0; for (let i = 0; i < n; i++) { yU = Math.min(yU, pb[i * 3 + 1]); yO = Math.max(yO, pb[i * 3 + 1]); rM = Math.max(rM, Math.hypot(pb[i * 3], pb[i * 3 + 2])); }
  const nadel = c.blatt === 'pine', scheibe = new Float32Array(24); for (let i = 0; i < n; i++) { const s = Math.min(23, Math.floor((pb[i * 3 + 1] - yU) / (yO - yU + 1e-6) * 24)); scheibe[s] = Math.max(scheibe[s], Math.hypot(pb[i * 3], pb[i * 3 + 2])); }
  for (let i = 0; i < n; i++) {
    const b = Math.floor(i / 4) * 4, m = [0, 1, 2].map(k => (pb[b * 3 + k] + pb[(b + 1) * 3 + k] + pb[(b + 2) * 3 + k] + pb[(b + 3) * 3 + k]) / 4), y = pb[i * 3 + 1], x = pb[i * 3], z = pb[i * 3 + 2], cy = nadel ? y - 0.06 : yU + (yO - yU) * 0.38;
    const v = new THREE.Vector3(x * BAUM_QUER, (y - cy) * (nadel ? 1 : 0.9), z * BAUM_QUER).normalize(); v.y += 0.25; v.normalize(); kn.set([v.x, v.y, v.z], i * 3);
    const s = Math.min(23, Math.floor((m[1] - yU) / (yO - yU + 1e-6) * 24)), aussen = Math.hypot(m[0], m[2]) / Math.max(scheibe[s], 0.02), h = (m[1] - yU) / (yO - yU), hell = 0.36 + 0.64 * Math.min(1, Math.max(0, (Math.max(aussen, h * h * 1.02) - 0.25) / 0.65)), z1 = Math.abs(Math.sin(b * 12.9898) * 43758.5453) % 1;
    const d = hell * (0.82 + 0.36 * z1) * (0.85 + 0.15 * h); farbe.set([Math.min(1, d * (0.94 + 0.14 * z1)), Math.min(1, d), Math.min(1, d * (1.05 - 0.2 * z1))], i * 3);
  }
  const doc = new Document(), buf = doc.createBuffer(), akz = (a, typ) => doc.createAccessor().setArray(a).setType(typ).setBuffer(buf);
  // 20.12. Rinde je Baumart: eigene Bilder aus zombi3d-quellen/rinden (werkzeug_rinden.py, CC0) vor denen von ez-tree
  const tex = (datei, n) => doc.createTexture(n).setImage(fs.readFileSync(datei.startsWith('bark/') && fs.existsSync(path.join(os.homedir(), 'code/zombi3d-quellen/rinden', path.basename(datei))) ? path.join(os.homedir(), 'code/zombi3d-quellen/rinden', path.basename(datei)) : path.join(EZ, 'src/lib/assets', datei))).setMimeType(datei.endsWith('png') ? 'image/png' : 'image/jpeg');
  const rinde = doc.createMaterial('Bark_' + c.rinde).setBaseColorTexture(tex(`bark/${c.rinde}_color_1k.jpg`, 'rinde')).setNormalTexture(tex(`bark/${c.rinde}_normal_1k.jpg`, 'rinde_n')).setRoughnessFactor(0.95).setMetallicFactor(0);
  const laub = doc.createMaterial('Leaves_' + c.blatt).setBaseColorTexture(tex(`leaves/${c.blatt}_color.png`, 'blatt')).setBaseColorFactor([...c.ton, 1].map(v => Math.min(1, v))).setAlphaMode('MASK').setAlphaCutoff(nadel ? 0.35 : 0.42).setDoubleSided(true).setRoughnessFactor(0.75).setMetallicFactor(0);
  const ts = t.options.bark.textureScale, uvA = Float32Array.from(A.attributes.uv.array); { const rs = c.ruten ? 0 : (t.options.branch.segments[0] + 1) * (t.options.branch.sections[0] + 1); for (let i = 0; i < rs; i++) uvA[i * 2 + 1] = pa[i * 3 + 1] * (c.rinde === 'birch' ? 5 : 4.5); }   // Stamm: Rinde unverzerrt (Textur so hoch wie breit)
  const ma = doc.createPrimitive().setMaterial(rinde).setIndices(akz(Uint32Array.from(A.index.array), 'SCALAR')).setAttribute('POSITION', akz(pa, 'VEC3')).setAttribute('NORMAL', akz(Float32Array.from(A.attributes.normal.array), 'VEC3')).setAttribute('TEXCOORD_0', akz(uvA, 'VEC2'));
  // Äste eindampfen: kleine Zweige verschwinden im Laub
  const sz = doc.createScene(), mb = doc.createMesh('aeste').addPrimitive(ma); sz.addChild(doc.createNode('aeste').setMesh(mb));
  const vor = A.index.count / 3; if (!c.ruten && vor > c.aste) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: c.aste / vor, error: 0.02 }));
  const bl = () => doc.createPrimitive().setMaterial(laub).setIndices(akz(Uint32Array.from(B.index.array), 'SCALAR')).setAttribute('POSITION', akz(pb, 'VEC3')).setAttribute('NORMAL', akz(kn, 'VEC3')).setAttribute('TEXCOORD_0', akz(Float32Array.from(B.attributes.uv.array, (v, i) => (i % 2 ? 1 - v : v)), 'VEC2')).setAttribute('COLOR_0', akz(farbe, 'VEC3'));
  const schreiben = async n => { await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); const z = path.join(AUS, n + '.glb'); await io.write(z, doc); let dr = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) dr += p.getIndices().getCount() / 3; console.log(n.padEnd(12), dr, 'Dreiecke', (fs.statSync(z).size / 1024).toFixed(0), 'KB', 'Breite', (rM * 2 * (c.art !== null ? BAUM_QUER : 1)).toFixed(2), 'Krone ab', yU.toFixed(2)); };
  if (name === 'hasel') { const roh = await io.writeBinary(doc), d2 = await io.readBinary(roh); await d2.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(path.join(AUS, 'hasel_kahl.glb'), d2); }
  sz.addChild(doc.createNode('laub').setMesh(doc.createMesh('laub').addPrimitive(bl()))); await schreiben(name);
}
