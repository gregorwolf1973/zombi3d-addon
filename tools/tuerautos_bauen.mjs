// 16.12.2026 Gregor: Autos, deren Türen und Kofferraum aufgehen („ein Auto, bei dem wir die Türen und den Kofferraum öffnen können“).
// stufenheck = „Generic Sedan Car“ (MMC Works, CC BY 4.0), rostlaube = „Abandoned Generic Sedan 1“ (Rashad Ibrahimli, CC BY 4.0); Quellen: zombi3d/client/modelle/QUELLEN.txt.
// Die Originale liegen nicht im Repo: TUERAUTOS=<Ordner> (Vorgabe ~/code/zombi3d-quellen/sketchfab/tuerautos).
// Gregor: „verringere die Dreiecke so weit möglich ohne sichtbaren Qualitätsverlust“ – erst fällt alles weg, was von außen nie zu sehen ist (auch nicht bei offenen Türen: gerechnet aus
// vielen Blickrichtungen), dann wird je Teil vereinfacht (Fehler in Metern, Normalen zählen mit). Farben stehen in den Eckpunkten, keine Texturen (nur die Rostlaube hat eine).
// Werkstoffe: lack (weiß, bekommt im Spiel die Lackfarbe), fest (alles andere, Farbe je Ecke), glas. Knoten: tuer_vl/vr/hl/hr und kofferraum (Ursprung am Scharnier, extras auf = [Achse, Winkel]), rad_….
// Aufruf: node tools/tuerautos_bauen.mjs [Ziel-Ordner] [Fehler-Faktor]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ZIEL = process.argv[2] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge'), FAKTOR = Number(process.argv[3] ?? 1);
const QUELLE = process.env.TUERAUTOS ?? path.join(os.homedir(), 'code/zombi3d-quellen/sketchfab/tuerautos');
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// ---------- Netze: { teil, klasse, pos[], nor[], uv[], farbe[3], idx[] } in Weltmaßen (m), Front +z, links +x
const mul = (m, v, w) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * w, m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * w, m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * w];
const einheit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const normalMatrix = m => { const [a, b, c, , d, e, f, , g, h, i] = m; return [e * i - f * h, c * h - b * i, b * f - c * e, 0, f * g - d * i, a * i - c * g, c * d - a * f, 0, d * h - e * g, b * g - a * h, a * e - b * d, 0, 0, 0, 0, 1]; };   // Kofaktoren: Richtung stimmt, Länge egal
function lesen(doc, wohin, skala = 1) {   // wohin(Knotennamen aufwärts, Material, Netzmitte) → { teil, klasse, farbe } | null
  const aus = [];
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh(); if (!mesh) continue;
    const namen = []; for (let p = n; p; p = p.getParentNode()) namen.push(p.getName());
    const M = n.getWorldMatrix(), N = normalMatrix(M);
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), No = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), e = [], pos = [], nor = [], uv = [];
      for (let i = 0; i < P.getCount(); i++) { pos.push(...mul(M, P.getElement(i, e), 1).map(x => x * skala)); nor.push(...einheit(mul(N, No.getElement(i, e), 0))); if (U) uv.push(...U.getElement(i, e).slice(0, 2)); }
      const mitte = [0, 1, 2].map(a => { let lo = 1e9, hi = -1e9; for (let i = a; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]); } return (lo + hi) / 2; });
      const w = wohin(namen, p.getMaterial().getName(), mitte); if (!w) continue;
      aus.push({ ...w, mat: p.getMaterial(), pos, nor, uv: U ? uv : null, idx: [...(p.getIndices()?.getArray() ?? Array.from({ length: P.getCount() }, (_, i) => i))] });
    }
  }
  return aus;
}
const grenzen = netze => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const n of netze) for (const i of n.idx) for (let a = 0; a < 3; a++) { const v = n.pos[i * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return { lo, hi }; };
const zahl = netze => netze.reduce((s, n) => s + n.idx.length / 3, 0);
const drehen = (g, w, [x, y, z]) => { const c = Math.cos(w), s = Math.sin(w), [a, b, d] = [x - g.o[0], y - g.o[1], z - g.o[2]]; return g.achse === 'y' ? [a * c + d * s + g.o[0], y, -a * s + d * c + g.o[2]] : [x, b * c - d * s + g.o[1], b * s + d * c + g.o[2]]; };

// ---------- Sichtprüfung: Tiefenpuffer aus vielen Richtungen (parallel), geschlossen und offen; Glas verdeckt nicht. Dreieck bleibt, wenn es irgendwo ein Bildelement gewinnt.
function sichtbar(netze, gelenke, { B = 700, zustaende = [0, 0.5, 1] } = {}) {
  const dreiecke = []; netze.forEach((n, k) => { n.seh = new Uint8Array(n.idx.length / 3); for (let t = 0; t < n.idx.length; t += 3) dreiecke.push([k, t / 3]); });
  const richtungen = []; for (const h of [1, 12, 28, 50, 78]) { const z = h > 70 ? 4 : h > 40 ? 10 : 16; for (let i = 0; i < z; i++) { const a = (i + (h % 2) * 0.5) / z * 2 * Math.PI, e = h * Math.PI / 180; richtungen.push([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]); } }
  for (const auf of zustaende) {
    const orte = netze.map(n => { const g = gelenke[n.teil]; if (!g || !auf) return n.pos; const p = new Float64Array(n.pos.length); for (let i = 0; i < p.length; i += 3) p.set(drehen(g, g.winkel * auf, [n.pos[i], n.pos[i + 1], n.pos[i + 2]]), i); return p; });
    for (const d of richtungen) {
      const r = einheit([d[2], 0, -d[0]]), o = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], tiefe = new Float32Array(B * B).fill(-1e9), wer = new Int32Array(B * B).fill(-1), f = B / 6.4;
      for (const glas of [false, true]) dreiecke.forEach(([k, t], nr) => {   // erst alles Feste (schreibt Tiefe), dann Glas nur vergleichen
        const n = netze[k]; if ((n.klasse === 'glas') !== glas) return; const p = orte[k], q = [0, 1, 2].map(j => { const i = n.idx[t * 3 + j] * 3, x = p[i], y = p[i + 1] - 0.7, z = p[i + 2]; return [(x * r[0] + y * r[1] + z * r[2]) * f + B / 2, (x * o[0] + y * o[1] + z * o[2]) * f + B / 2, x * d[0] + y * d[1] + z * d[2]]; });
        const [a, b, c] = q, det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(det) < 1e-9) return;
        const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), x1 = Math.min(B - 1, Math.floor(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), y1 = Math.min(B - 1, Math.floor(Math.max(a[1], b[1], c[1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det; if (u < 0 || v < 0 || u + v > 1) continue;
          const z = a[2] * u + b[2] * v + c[2] * (1 - u - v), i = y * B + x; if (glas) { if (z > tiefe[i]) n.seh[t] = 1; } else if (z > tiefe[i]) { tiefe[i] = z; wer[i] = nr; }
        }
      });
      for (const nr of wer) if (nr >= 0) { const [k, t] = dreiecke[nr]; netze[k].seh[t] = 1; }
      // kleine Dreiecke ohne eigenes Bildelement: Mitte höchstens 6 mm hinter der Tiefe
      for (const [k, t] of dreiecke) { const n = netze[k]; if (n.seh[t]) continue; const p = orte[k]; let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const i = n.idx[t * 3 + j] * 3; x += p[i] / 3; y += p[i + 1] / 3; z += p[i + 2] / 3; } y -= 0.7; const sx = Math.round((x * r[0] + y * r[1] + z * r[2]) * f + B / 2), sy = Math.round((x * o[0] + y * o[1] + z * o[2]) * f + B / 2); if (sx >= 0 && sy >= 0 && sx < B && sy < B && x * d[0] + y * d[1] + z * d[2] > tiefe[sy * B + sx] - 0.006) n.seh[t] = 1; }
    }
  }
  for (const n of netze) { const neu = []; n.seh.forEach((s, t) => { if (s) neu.push(n.idx[t * 3], n.idx[t * 3 + 1], n.idx[t * 3 + 2]); }); n.idx = neu; }
  return netze.filter(n => n.idx.length);
}

// ---------- Zusammenfassen je Teil und Werkstoff, gleiche Ecken verschweißen, vereinfachen
function buendeln(netze) {
  const m = new Map();
  for (const n of netze) {
    const key = n.teil + '|' + n.klasse; let g = m.get(key); if (!g) m.set(key, g = { teil: n.teil, klasse: n.klasse, v: [], idx: [], karte: new Map() });
    for (const i of n.idx) {
      const e = [...n.pos.slice(i * 3, i * 3 + 3), ...n.nor.slice(i * 3, i * 3 + 3), ...(typeof n.farbe === 'function' ? n.farbe(n, i) : n.farbe), ...(n.uv ? n.uv.slice(i * 2, i * 2 + 2) : [0, 0])];
      const k = e.map((x, a) => Math.round(x * (a < 3 ? 5000 : a < 6 ? 60 : a < 9 ? 200 : 4000))).join(); let j = g.karte.get(k); if (j === undefined) { j = g.v.length; g.karte.set(k, j); g.v.push(e); } g.idx.push(j);
    }
  }
  for (const g of m.values()) { const idx = []; for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = g.idx.slice(t, t + 3); if (a !== b && b !== c && a !== c) idx.push(a, b, c); } g.idx = idx; }
  return [...m.values()];
}
function vereinfachen(g, fehler, { normal = 0.5, farbe = 0.6, uv = 0, rest = 0 } = {}) {
  const n = g.v.length, pos = new Float32Array(n * 3), att = new Float32Array(n * 8); g.v.forEach((e, i) => { pos.set(e.slice(0, 3), i * 3); att.set(e.slice(3, 11), i * 8); });
  const ziel = Math.max(3, Math.floor(g.idx.length * rest / 3) * 3), [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.idx), pos, 3, att, 8, [normal, normal, normal, farbe, farbe, farbe, uv, uv], null, ziel, fehler, ['ErrorAbsolute', 'Prune']);
  return { ...g, idx: [...idx] };
}

const vereinen = l => { const m = new Map(); for (const g of l) { const k = g.teil + '|' + g.klasse, a = m.get(k); if (!a) m.set(k, { ...g, v: [...g.v] }); else { const n = a.v.length; a.v.push(...g.v); a.idx = a.idx.concat(g.idx.map(i => i + n)); } } return [...m.values()]; };

// ---------- Schreiben
const WERKSTOFF = {
  lack: { farbe: [1, 1, 1, 1], metall: 0.2, rau: 0.45 }, fest: { farbe: [1, 1, 1, 1], metall: 0.2, rau: 0.45 },   // gleich: geparkt ist beides EIN Netz (client/weltobjekte.mjs teile)
  glas: { farbe: [0.012, 0.016, 0.018, 0.72], metall: 0.2, rau: 0.08, klar: true }, glas_dicht: { farbe: [0.02, 0.026, 0.03, 1], metall: 0.2, rau: 0.12 },
};
async function schreiben(datei, gruppen, gelenke, raeder, textur = null) {
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene(datei), mats = new Map(), acc = (t, f) => doc.createAccessor().setType(t).setArray(f).setBuffer(buf);
  const mat = k => { let m = mats.get(k); if (m) return m; const w = WERKSTOFF[k] ?? { farbe: [1, 1, 1, 1], metall: textur.metall, rau: textur.rau }; m = doc.createMaterial(k).setBaseColorFactor(w.farbe).setMetallicFactor(w.metall).setRoughnessFactor(w.rau).setDoubleSided(true); if (w.klar) m.setAlphaMode('BLEND'); if (k === 'rost') m.setBaseColorTexture(doc.createTexture('rost').setImage(textur.bild).setMimeType('image/webp')); mats.set(k, m); return m; };
  const knoten = new Map();
  for (const g of gruppen) {
    const o = gelenke[g.teil]?.o ?? raeder[g.teil] ?? [0, 0, 0]; let k = knoten.get(g.teil);
    if (!k) { k = doc.createNode(g.teil).setTranslation(o); if (gelenke[g.teil]) k.setExtras({ auf: [gelenke[g.teil].achse, +gelenke[g.teil].winkel.toFixed(3)] }); szene.addChild(k); knoten.set(g.teil, k); }
    const karte = new Map(), v = [], idx = g.idx.map(i => { let j = karte.get(i); if (j === undefined) { j = v.length; karte.set(i, j); v.push(g.v[i]); } return j; });
    const prim = doc.createPrimitive().setMaterial(mat(g.klasse)).setIndices(acc('SCALAR', v.length < 65536 ? new Uint16Array(idx) : new Uint32Array(idx)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(v.flatMap(e => [e[0] - o[0], e[1] - o[1], e[2] - o[2]])))).setAttribute('NORMAL', acc('VEC3', new Float32Array(v.flatMap(e => einheit(e.slice(3, 6))))));
    if (g.klasse === 'fest') prim.setAttribute('COLOR_0', acc('VEC3', new Float32Array(v.flatMap(e => e.slice(6, 9)))));
    if (g.klasse === 'rost') prim.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.flatMap(e => e.slice(9, 11)))));
    const name = g.teil.startsWith('rad_') ? 'netz_rad' : (g.teil + '_' + g.klasse); k.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const ziel = path.join(ZIEL, datei + '.glb'); await io.write(ziel, doc);
  const t = {}; for (const g of gruppen) t[g.klasse] = (t[g.klasse] ?? 0) + g.idx.length / 3;
  console.log(datei.padEnd(16), Math.round(gruppen.reduce((s, g) => s + g.idx.length / 3, 0)), 'Dreiecke', JSON.stringify(t), Math.round(fs.statSync(ziel).size / 1024), 'KB');
}

// ---------- A: Stufenheck
const lin = (...c) => c.map(x => Math.pow(x / 255, 2.2));
const FARBEN = {   // Werkstoff des Originals → Farbe (sRGB) im Spiel
  'suspension-pipe-brakes': lin(118, 120, 122), Plastic_ext_matt: lin(26, 27, 28), engine: lin(40, 40, 40), 'car-bottom': lin(66, 66, 68), 'Metal-dark': lin(50, 50, 52),
  'Metal_-_Chrome_-_Rough': lin(190, 192, 195), Headlight_Metal: lin(96, 98, 102), 'Glass_-_Clear_-_Bumps': lin(205, 210, 214), 'honeycomb-grill-pattern': lin(12, 12, 13), 'honeycomb-grill-pattern-small': lin(12, 12, 13),
  Plastic_ext_gloss: lin(14, 14, 15), 'Glass_-_Red_-_Rough': lin(150, 12, 10), 'Glass_-_Red': lin(105, 8, 8), 'Metal_-_Black_-_Rough_0.2': lin(16, 16, 17), 'Rubber_-_Black': lin(14, 14, 14), 'tire-low': lin(24, 24, 25), MetalStainlessSteelBrushedElongated005_2K: lin(168, 171, 175),
};
async function stufenheck() {
  const doc = await io.read(path.join(QUELLE, 'generic_sedan_car.glb'));
  const bild = async name => { const t = doc.getRoot().listMaterials().find(m => m.getName() === name).getBaseColorTexture(), { data, info } = await sharp(t.getImage()).resize(512, 512).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return (u, v) => { const x = Math.min(511, Math.max(0, Math.floor((u - Math.floor(u)) * 512))), y = Math.min(511, Math.max(0, Math.floor((v - Math.floor(v)) * 512))), i = (y * info.width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; }; };
  const lackBild = await bild('Car_Paint_-_All_Colors'), innenBild = await bild('interior');
  const roh = lesen(doc, (namen, mat, mitte) => {
    const n = namen.find(x => /[a-z]/i.test(x) && !/^Object_\d+$/.test(x)) ?? '', s = mitte[0] > 0 ? 'l' : 'r', v = mitte[2] > 0 ? 'v' : 'h';
    if (/^(spring|shock|engine|radiator|exhaust|frame-front|brake-caliper)/i.test(n)) return null;   // Federn, Dämpfer, Motor, Bremssattel: nie zu sehen (die Haube bleibt zu)
    const teil = /^generic-(tire|wheel)/.test(n) ? 'rad_' + v + s : /^(door-front|side-mirror)/.test(n) ? 'tuer_v' + s : /^door-rear/.test(n) ? 'tuer_h' + s : /^(trunk_|taillight-(back|lens)-trunk|taillight-led|taillight-trim-[lr]_)/.test(n) ? 'kofferraum' : 'karosserie';
    if (/^Windshield Wiper/i.test(n)) return { teil, klasse: 'fest', farbe: FARBEN['Rubber_-_Black'], wischer: true };
    if (/^Glass_ext/.test(mat)) return { teil, klasse: 'glas', farbe: [1, 1, 1] };
    if (mat === 'Glass_-_Clear') return null;   // klare Abdeckung der Scheinwerfer: dahinter sitzen die Einsätze
    if (mat.startsWith('Car_Paint')) return { teil, klasse: 'lack', farbe: [1, 1, 1], lack: true };
    if (mat === 'interior') return { teil, klasse: 'fest', innen: true, farbe: (nz, i) => innenBild(nz.uv[i * 2], nz.uv[i * 2 + 1]).map(x => Math.pow(Math.round(Math.min(255, 34 + x * 1.7) / 12) * 12 / 255, 2.2)) };
    return { teil, klasse: 'fest', farbe: FARBEN[mat] ?? lin(60, 60, 60) };
  });
  // Lack mit schwarzen Zierteilen in der Textur: diese Dreiecke gehören zu „fest“
  const netze = []; for (const n of roh) {
    if (!n.lack) { netze.push(n); continue; }
    const hell = [], dunkel = []; for (let t = 0; t < n.idx.length; t += 3) { const ix = n.idx.slice(t, t + 3); let u = 0, v = 0; for (const i of ix) { u += n.uv[i * 2] / 3; v += n.uv[i * 2 + 1] / 3; } (Math.max(...lackBild(u, v)) < 70 ? dunkel : hell).push(...ix); }
    if (hell.length) netze.push({ ...n, idx: hell, uv: null }); if (dunkel.length) netze.push({ ...n, idx: dunkel, klasse: 'fest', farbe: lin(22, 22, 23), uv: null });
  }
  for (const n of netze) n.uv = n.innen ? n.uv : null;
  const bb = grenzen(netze), ab = [(bb.lo[0] + bb.hi[0]) / 2, bb.lo[1], (bb.lo[2] + bb.hi[2]) / 2]; for (const n of netze) for (let i = 0; i < n.pos.length; i++) n.pos[i] -= ab[i % 3];
  const gelenke = {}; for (const [t, achse, grad] of [['tuer_vl', 'y', -62], ['tuer_vr', 'y', 62], ['tuer_hl', 'y', -60], ['tuer_hr', 'y', 60], ['kofferraum', 'x', 65]]) {
    const g = grenzen(netze.filter(n => n.teil === t)); gelenke[t] = { achse, winkel: grad * Math.PI / 180, o: achse === 'y' ? [t.endsWith('l') ? g.hi[0] - 0.24 : g.lo[0] + 0.24, g.lo[1], g.hi[2]] : [0, g.hi[1] - 0.03, g.hi[2]] };
  }
  const raeder = {}; for (const t of ['rad_vl', 'rad_vr', 'rad_hl', 'rad_hr']) { const g = grenzen(netze.filter(n => n.teil === t)); raeder[t] = [0, 1, 2].map(a => (g.lo[a] + g.hi[a]) / 2); }
  console.log('Original ohne Motor und Federn', zahl(netze), JSON.stringify(grenzen(netze)));
  const sicht = sichtbar(netze, gelenke); console.log('davon je zu sehen', zahl(sicht));
  if (process.env.ROH) await schreiben('stufenheck_roh', buendeln(sicht), gelenke, raeder);
  // Lack: die Wölbung (Normalen) entscheidet, sonst gibt es Beulen im Licht; Innenraum, Räder und Unterboden dürfen gröber sein
  const F = FAKTOR, E = process.env, W = { lack: [Number(E.LF ?? 0.012), Number(E.LN ?? 0.2)], innen: [Number(E.IF ?? 0.035), 0.006], rad: [Number(E.RF ?? 0.009), 0.008], fest: [Number(E.FF ?? 0.011), 0.012], glas: [0.004, 0.01] };
  const fein = [...buendeln(sicht.filter(n => !n.wischer && !n.innen)).map(g => [g, g.teil.startsWith('rad_') ? 'rad' : g.klasse]), ...buendeln(sicht.filter(n => n.innen)).map(g => [g, 'innen'])].map(([g, w]) => { const e = vereinfachen(g, W[w][0] * F, { normal: W[w][1], farbe: w === 'innen' ? 0.05 : 0.02 }); if (E.TEILE) console.log('  ', g.teil, w, g.idx.length / 3, '→', e.idx.length / 3); return e; });
  const wischer = buendeln(sicht.filter(n => n.wischer)).map(g => vereinfachen({ ...g }, 0.02 * F, { normal: 0.002 }));
  await schreiben('stufenheck', vereinen([...fein, ...wischer]), gelenke, raeder);
  // Fernstufe: nur von außen Sichtbares im geschlossenen Zustand, Glas dicht
  for (const n of sicht) if (n.klasse === 'glas') n.klasse = 'glas_dicht';
  const aussen = sichtbar(sicht.filter(n => !n.wischer && !n.innen), gelenke, { zustaende: [0] }); console.log('Fernstufe vorher', zahl(aussen));
  const fern = g => g.klasse === 'lack' ? [Number(E.FL ?? 0.05), { normal: Number(E.FN ?? 0.22) }] : [Number(E.FX ?? 0.06), { normal: 0.004, farbe: 0.03 }];
  const stufe = (name, fern) => schreiben(name, [...buendeln(aussen.filter(n => !n.teil.startsWith('rad_'))).map(g => { const e = vereinfachen(g, ...fern(g)); if (E.TEILE) console.log('   fern', g.teil, g.klasse, e.idx.length / 3); return e; }), ...Object.keys(raeder).map(t => fernRad(t, raeder[t], grenzen(netze.filter(n => n.teil === t))))], {}, raeder);
  await stufe('stufenheck_lod', fern);
  // ganz fern (ab 90 m, client/weltobjekte.mjs): nur Silhouette, Scheiben und Lampen
  await stufe('stufenheck_weit', g => (g.klasse === 'lack' ? [Number(E.WL ?? 0.12), { normal: Number(E.WN ?? 0.18) }] : g.klasse === 'glas_dicht' ? [0.08, { normal: 0.004 }] : [Number(E.WX ?? 0.12), { normal: 0.004, farbe: 0.1 }]));
}

// ---------- B: Rostlaube (Wrack ohne Motor, nicht fahrbar): Haube, Türen und Kofferraum stehen offen, wie im Original; eine Textur (Farbe) bleibt, der Rest wird Werkstoffwert
async function rostlaube() {
  const doc = await io.read(path.join(QUELLE, 'abandoned_generic_sedan_1_-_game_ready.glb')), m = doc.getRoot().listMaterials()[0];
  const bild = g => sharp(m.getBaseColorTexture().getImage()).resize(g, g).modulate({ brightness: 1.9 }).webp({ quality: 82 }).toBuffer();
  const netze = lesen(doc, () => ({ teil: 'karosserie', klasse: 'rost', farbe: [1, 1, 1] }), 0.215), bb = grenzen(netze), ab = [(bb.lo[0] + bb.hi[0]) / 2, bb.lo[1], (bb.lo[2] + bb.hi[2]) / 2]; for (const n of netze) for (let i = 0; i < n.pos.length; i++) n.pos[i] -= ab[i % 3];
  console.log('Rostlaube Original', zahl(netze), JSON.stringify(grenzen(netze)));
  const sicht = sichtbar(netze, {}, { zustaende: [0] }), w = { metall: 0.25, rau: 0.85 }; console.log('davon je zu sehen', zahl(sicht)); const E = process.env;
  if (E.ROH) await schreiben('rostlaube_roh', buendeln(sicht), {}, {}, { ...w, bild: await bild(1024) });
  await schreiben('rostlaube', buendeln(sicht).map(g => vereinfachen(g, Number(E.BF ?? 0.012), { normal: 0.02, uv: 0.3 })), {}, {}, { ...w, bild: await bild(1024) });
  await schreiben('rostlaube_lod', buendeln(sicht).map(g => vereinfachen(g, 0.05, { normal: 0.01, uv: 0.15 })), {}, {}, { ...w, bild: await bild(256) });
}
// Rad der Fernstufe: Reifen als Zylinder, Felge als Scheibe (14-Eck, 70 Dreiecke)
function fernRad(teil, [x, y, z], { lo, hi }) {
  const r = (hi[1] - lo[1]) / 2, b = (hi[0] - lo[0]) / 2 * 0.92, s = x > 0 ? 1 : -1, N = 14, v = [], idx = [], R = lin(24, 24, 25), G = lin(138, 140, 144);
  const ring = (xo, rr, nx, farbe) => { const a = v.length; for (let i = 0; i < N; i++) { const w = i / N * 2 * Math.PI, c = Math.cos(w), d = Math.sin(w); v.push([x + xo, y + c * rr, z + d * rr, nx, nx ? 0 : c, nx ? 0 : d, ...farbe, 0, 0]); } return a; };
  const band = (a, c) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(a + i, a + j, c + j, a + i, c + j, c + i); } }, deckel = a => { for (let i = 1; i < N - 1; i++) idx.push(a, a + i, a + i + 1); };
  band(ring(-s * b, r, 0, R), ring(s * b, r, 0, R)); band(ring(s * b, r, s, R), ring(s * b, r * 0.74, s, R)); deckel(ring(s * b * 0.97, r * 0.75, s, G));
  return { teil, klasse: 'fest', v, idx };
}
await stufenheck(); await rostlaube();
