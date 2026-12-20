// 19.12. A400M der Luftwaffe aus „Airbus A400M Atlas — ZM403“ von mgg8 (Sketchfab, CC0): britische Kennzeichen weg, Eisernes Kreuz, „LUFTWAFFE“, 54+03,
// Heckrampe und obere Heckklappe als bewegliche Teile (Gelenk = Knotenursprung, Drehung um x), Propeller als vier drehbare Teile (Achse z), Laderaum innen
// (Innenhaut + Boden), vereinfacht, Texturen WebP, meshopt. Maße in m, Nase +z, oben +y, Räder auf y = 0.
// Aufruf: node tools/a400m_bauen.mjs [ziel.glb]   (Vorgabe: zombi3d/client/modelle/fahrzeuge/a400m.glb; Quelle in ../zombi3d-quellen/sketchfab/a400m/)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, transformMesh, prune, dedup, weld, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const hier = path.dirname(new URL(import.meta.url).pathname);
const QUELLE = path.join(hier, '..', '..', 'zombi3d-quellen', 'sketchfab', 'a400m', 'a400m_zm403.glb');
const ZIEL = process.argv[2] ?? path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'fahrzeuge', 'a400m.glb');   // Quelle (13,7 MB, CC0) liegt außerhalb des Repos
// Palettenspalten (u × 128) der britischen Kennzeichen: 14/18 Kokarden + Leitwerksstreifen (rot/blau), 46 Schrift (ROYAL AIR FORCE, ZM403, 403), 78/82/86 Union Jack
const WEG = new Set([14, 18, 46, 78, 82, 86]), PROP = new Set([66, 70]);
const NABEN_X = [-12.7, -6.8, 6.8, 12.7];   // Gondeln außen/innen (Propellernaben grob; die Mitte wird aus den Dreiecken gemessen)
// Heckrampe: Unterseite des Rumpfs zwischen den Gelenken, nur der mittlere Teil (|x| < RAMPE.breit); Klappe dahinter bis zum Ende der Öffnung
export const RAMPE = { gelenkZ: -2.5, teilZ: -7.8, endeZ: -12.6, breit: 2.15, unten: -0.3 };
export const LADERAUM = { breit: 2.0, boden: 1.45, vorn: 12.5 };
const ABSTAND = 0.03;   // m: Kennzeichen über der Haut

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const doc = await io.read(QUELLE), root = doc.getRoot(), buf = root.listBuffers()[0];

// 1 Alles in Weltkoordinaten (geteilte Netze vorher kopieren)
await doc.transform(flatten());
const gesehen = new Set();
for (const n of root.listNodes()) {
  let me = n.getMesh(); if (!me) continue;
  if (gesehen.has(me)) { const k = doc.createMesh(me.getName()); for (const p of me.listPrimitives()) k.addPrimitive(p.clone()); n.setMesh(me = k); }
  gesehen.add(me); transformMesh(me, n.getWorldMatrix()); n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
const szene = root.listScenes()[0];
for (const n of root.listNodes()) if (!n.getMesh() && n.listChildren().length === 0) n.dispose();

// Hilfen: Dreiecke einer Primitive lesen, neue Primitive aus Dreiecken bauen (ungeschweißt, weld folgt)
const tris = p => { const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), U2 = p.getAttribute('TEXCOORD_1'), I = p.getIndices(), out = [];
  const v = i => ({ p: P.getElement(i, []), n: N ? N.getElement(i, []) : [0, 1, 0], u: U ? U.getElement(i, []) : [0, 0], u2: U2 ? U2.getElement(i, []) : null });
  for (let t = 0; t < I.getCount(); t += 3) out.push([v(I.getScalar(t)), v(I.getScalar(t + 1)), v(I.getScalar(t + 2))]); return out; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const flaeche = t => norm(kreuz(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p))), mitte = t => [0, 1, 2].map(c => (t[0].p[c] + t[1].p[c] + t[2].p[c]) / 3);
function prim(liste, mat, versatz = [0, 0, 0], umdrehen = false) {
  const n = liste.length * 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), mit2 = liste.some(t => t[0].u2), U2 = mit2 ? new Float32Array(n * 2) : null;
  liste.forEach((t, i) => { const r = umdrehen ? [t[0], t[2], t[1]] : t; r.forEach((v, k) => { const j = i * 3 + k; P.set([v.p[0] - versatz[0], v.p[1] - versatz[1], v.p[2] - versatz[2]], j * 3); N.set(umdrehen ? v.n.map(x => -x) : v.n, j * 3); U.set(v.u, j * 2); if (U2) U2.set(v.u2 ?? v.u, j * 2); }); });
  const p = doc.createPrimitive().setMaterial(mat)
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(U).setBuffer(buf));
  if (U2) p.setAttribute('TEXCOORD_1', doc.createAccessor().setType('VEC2').setArray(U2).setBuffer(buf));
  return p;
}
const knoten = (name, liste, ursprung = [0, 0, 0]) => { const me = doc.createMesh(name); for (const [l, m, um] of liste) if (l.length) me.addPrimitive(prim(l, m, ursprung, um)); const k = doc.createNode(name).setTranslation(ursprung); k.addChild(doc.createNode(name + '_netz').setMesh(me)); szene.addChild(k); return k; };   // 20.12. Gelenk als eigener Knoten: meshopt (Quantisierung) verschiebt sonst den Ursprung des Netzknotens in die Teilmitte – Rampe drehte um ihre Mitte
const spalte = v => Math.round(v.u[0] * 128);

// 2 Palette: Kennzeichen merken und entfernen, Propeller abtrennen
const marken = { kokarde: [], schrift: [], flagge: [] }, propT = [[], [], [], []]; let palMat = null;
for (const n of root.listNodes()) {
  const me = n.getMesh(); if (!me) continue;
  for (const p of me.listPrimitives()) {
    if (!p.getMaterial()?.getName().startsWith('PaletteMaterial001')) continue; palMat = p.getMaterial();
    const bleibt = [];
    for (const t of tris(p)) {
      const s = spalte(t[0]);
      if (WEG.has(s)) { (s === 46 ? marken.schrift : s >= 78 ? marken.flagge : marken.kokarde).push(t); continue; }
      if (PROP.has(s)) { const x = mitte(t)[0]; let b = 0; NABEN_X.forEach((nx, i) => { if (Math.abs(x - nx) < Math.abs(x - NABEN_X[b])) b = i; }); propT[b].push(t); continue; }
      bleibt.push(t);
    }
    me.removePrimitive(p); if (bleibt.length) me.addPrimitive(prim(bleibt, p.getMaterial()));
  }
}
// Propeller: Nabe = Mitte (x, y) der Blätter, z = vorderste Ebene der Nabe; Achse z
const propKnoten = propT.map((l, i) => {
  const xs = l.flatMap(t => t.map(v => v.p[0])), ys = l.flatMap(t => t.map(v => v.p[1])), zs = l.flatMap(t => t.map(v => v.p[2]));
  const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  return knoten('propeller_' + i, [[l, palMat]], c);
});

// 3 Rumpf: Rampe und Klappe heraustrennen, Innenhaut (umgedrehte Kopie, nach innen versetzt) für den Laderaum
const innenMat = doc.createMaterial('laderaum').setBaseColorFactor([0.04, 0.045, 0.045, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
const bodenMat = doc.createMaterial('laderaum_boden').setBaseColorFactor([0.055, 0.058, 0.055, 1]).setRoughnessFactor(0.85).setMetallicFactor(0);
const rampeL = [], klappeL = [], rumpfInnen = [], rampeInnen = [], klappeInnen = [];
// nach innen versetzen entlang der Eckennormale; zeigt sie gegen die Fläche (im Modell teils nach innen), umgedreht – so bleiben Nachbarecken deckungsgleich
const nachInnen = (t, f) => { const fn = flaeche(t); return t.map(v => { const g = dot(v.n, fn) < 0 ? -f : f; return { ...v, p: [v.p[0] - v.n[0] * g, v.p[1] - v.n[1] * g, v.p[2] - v.n[2] * g] }; }); };
// Dreieck an einer Ebene (Achse, Wert) teilen → Dreiecke darunter und darüber; Kanten der Rampe werden so gerade statt gezackt
const lerpV = (a, b, t) => ({ p: a.p.map((x, k) => x + (b.p[k] - x) * t), n: norm(a.n.map((x, k) => x + (b.n[k] - x) * t)), u: a.u.map((x, k) => x + (b.u[k] - x) * t), u2: a.u2 ? a.u2.map((x, k) => x + (b.u2[k] - x) * t) : null });
const faecher = poly => { const o = []; for (let i = 1; i + 1 < poly.length; i++) o.push([poly[0], poly[i], poly[i + 1]]); return o; };
function teilen(t, achse, wert) {
  const s = t.map(v => v.p[achse] - wert); if (s.every(x => x <= 1e-6) || s.every(x => x >= -1e-6)) return [t];
  const u = [], o = [];
  for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], sa = s[i], sb = s[(i + 1) % 3];
    (sa < 0 ? u : o).push(a); if ((sa < 0) !== (sb < 0) && Math.abs(sa - sb) > 1e-9) { const m = lerpV(a, b, sa / (sa - sb)); u.push(m); o.push(m); } }
  return [...faecher(u), ...faecher(o)].filter(d => d.length === 3);
}
const SCHNITTE = [[2, RAMPE.gelenkZ], [2, RAMPE.teilZ], [2, RAMPE.endeZ], [0, RAMPE.breit], [0, -RAMPE.breit]];
const zerteilt = t => { let l = [t]; const c = mitte(t); if (c[2] > RAMPE.gelenkZ + 1 || c[2] < RAMPE.endeZ - 1 || Math.abs(c[0]) > RAMPE.breit + 1 || flaeche(t)[1] > -0.1) return l;
  for (const [a, w] of SCHNITTE) l = l.flatMap(d => teilen(d, a, w)); return l; };
for (const n of root.listNodes()) {
  const me = n.getMesh(); if (!me) continue;
  for (const p of me.listPrimitives()) {
    const mn = p.getMaterial()?.getName() ?? ''; if (!mn.startsWith('a400_fus')) continue;
    const bleibt = [], r = [], k = [];
    for (const t of tris(p).flatMap(zerteilt)) {
      const c = mitte(t), f = flaeche(t);
      const offen = c[2] < RAMPE.gelenkZ && c[2] > RAMPE.endeZ && Math.abs(c[0]) < RAMPE.breit && f[1] < RAMPE.unten;
      if (offen) (c[2] > RAMPE.teilZ ? r : k).push(t); else bleibt.push(t);
      if (c[2] < LADERAUM.vorn && c[2] > RAMPE.endeZ - 1.5 && Math.abs(c[0]) < 2.95) (offen ? (c[2] > RAMPE.teilZ ? rampeInnen : klappeInnen) : rumpfInnen).push(nachInnen(t, 0.06));
    }
    me.removePrimitive(p); if (bleibt.length) me.addPrimitive(prim(bleibt, p.getMaterial()));
    const einseitig = p.getMaterial().clone().setDoubleSided(false);
    rampeL.push([r, einseitig]); klappeL.push([k, einseitig]);
  }
}
const hoeheUnten = (liste, z) => { let best = null; for (const [l] of liste) for (const t of l) for (const v of t) if (Math.abs(v.p[2] - z) < 0.35 && Math.abs(v.p[0]) < 0.5) best = best == null ? v.p[1] : Math.min(best, v.p[1]); return best; };
const gelenkR = [0, hoeheUnten(rampeL, RAMPE.gelenkZ) ?? LADERAUM.boden, RAMPE.gelenkZ], gelenkK = [0, (hoeheUnten(klappeL, RAMPE.teilZ) ?? 3.0), RAMPE.teilZ];   // wie beim echten A400M: Gelenk vorn, die Klappe schwenkt nach oben in den Rumpf
knoten('rampe', [...rampeL, [rampeInnen, bodenMat, true]], gelenkR);
knoten('heckklappe', [...klappeL, [klappeInnen, innenMat, true]], gelenkK);
knoten('laderaum', [[rumpfInnen, innenMat, true]]);
// Boden des Laderaums: Rechteck auf Höhe des Rampengelenks von dort bis vorn
{ const B = LADERAUM.breit, y = gelenkR[1] + 0.02, z0 = RAMPE.gelenkZ, z1 = LADERAUM.vorn, v = (x, z) => ({ p: [x, y, z], n: [0, 1, 0], u: [0, 0] });
  knoten('laderaum_boden', [[[[v(-B, z0), v(B, z0), v(B, z1)], [v(-B, z0), v(B, z1), v(-B, z1)]], bodenMat]]); }

// 4 Vereinfachen (Rampe/Klappe/Propeller behalten ihre Knoten)
await doc.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.0008, lockBorder: true }), prune());

// 5 Kennzeichen als Abziehbilder auf die vereinfachte Haut (Dreiecke im Kasten kopieren, nach außen versetzt, UV aus der Projektion)
const svg = (w, h, inhalt) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inhalt}</svg>`)).png().toBuffer();
// Eisernes Kreuz der Bundeswehr: schwarzes Tatzenkreuz, weißer Rand
// Umriss: Mittelquadrat halbe Breite a, Arme bis R, außen halbe Breite b; weißer Rand als breiter Strich unter dem schwarzen Kreuz
const kreuzPunkte = (() => { const c = 256, a = 36, b = 98, R = 226; return [[c - a, c - a], [c - b, c - R], [c + b, c - R], [c + a, c - a], [c + R, c - b], [c + R, c + b], [c + a, c + a], [c + b, c + R], [c - b, c + R], [c - a, c + a], [c - R, c + b], [c - R, c - b]].map(q => q.join(',')).join(' '); })();
const kreuzSvg = `<polygon points="${kreuzPunkte}" fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="miter"/><polygon points="${kreuzPunkte}" fill="#111"/>`;
const schrift = t => `<text x="50%" y="62%" text-anchor="middle" font-family="DejaVu Sans Condensed, DejaVu Sans, sans-serif" font-weight="bold" font-size="150" fill="#16191b">${t}</text>`;
const BILDER = {
  kreuz: [512, 512, kreuzSvg],
  luftwaffe: [1024, 192, schrift('LUFTWAFFE')],
  kennung: [768, 192, schrift('54+03')],
  flagge: [300, 180, '<rect width="300" height="60" fill="#111"/><rect y="60" width="300" height="60" fill="#dd0000"/><rect y="120" width="300" height="60" fill="#ffce00"/>'],
};
const decalMat = {};
for (const [k, [w, h, s]] of Object.entries(BILDER)) {
  // 2 Pixel durchsichtiger Rand, damit „geklemmte“ UVs außerhalb nichts zeigen
  const bild = await sharp(await svg(w, h, s)).extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const tex = doc.createTexture(k).setImage(bild).setMimeType('image/png');
  const m = doc.createMaterial('kennzeichen_' + k).setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.6).setMetallicFactor(0);
  m.getBaseColorTextureInfo().setWrapS(33071).setWrapT(33071); decalMat[k] = m;
}
const haut = [];   // Dreiecke der Außenhaut nach dem Vereinfachen (ohne Teile, Kennzeichen, Innenleben)
for (const n of szene.listChildren()) { const me = n.getMesh(); if (!me || /rampe|klappe|propeller|laderaum/.test(n.getName())) continue;
  for (const p of me.listPrimitives()) { const mn = p.getMaterial()?.getName() ?? ''; if (/^a400_(fus|wing|fin)/.test(mn)) haut.push(...tris(p)); } }
function abziehbild(name, mat, c, nrm, oben, w, h) {
  nrm = norm(nrm); oben = norm(sub(oben, nrm.map(x => x * dot(oben, nrm)))); const rechts = kreuz(oben, nrm), out = [];
  // Dreieck im Bildkasten zuschneiden (Sutherland-Hodgman in den Bildkoordinaten), Fächer daraus; Punkte nach außen versetzt
  const schneiden = (poly, achse, grenze, vz) => { const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], ia = vz * a.l[achse] <= grenze, ib = vz * b.l[achse] <= grenze;
    if (ia) o.push(a); if (ia !== ib) { const t = (grenze - vz * a.l[achse]) / (vz * (b.l[achse] - a.l[achse])); o.push({ p: a.p.map((x, k) => x + (b.p[k] - x) * t), n: a.n, l: a.l.map((x, k) => x + (b.l[k] - x) * t) }); } } return o; };
  for (const t of haut) {
    if (dot(flaeche(t), nrm) < 0.35) continue;
    let poly = t.map(v => { const d = sub(v.p, c); return { p: v.p, n: v.n, l: [dot(d, rechts), dot(d, oben), dot(d, nrm)] }; });
    if (poly.some(q => Math.abs(q.l[2]) > 0.8)) continue;
    for (const [ax, g, vz] of [[0, w / 2, 1], [0, w / 2, -1], [1, h / 2, 1], [1, h / 2, -1]]) { poly = schneiden(poly, ax, g, vz); if (poly.length < 3) break; }
    if (poly.length < 3) continue;
    const v = q => ({ p: [q.p[0] + nrm[0] * ABSTAND, q.p[1] + nrm[1] * ABSTAND, q.p[2] + nrm[2] * ABSTAND], n: q.n, u: [q.l[0] / w + 0.5, 0.5 - q.l[1] / h] });
    for (let i = 1; i < poly.length - 1; i++) out.push([v(poly[0]), v(poly[i]), v(poly[i + 1])]);
  }
  if (out.length) knoten(name, [[out, mat]]);
  return out.length;
}
// Lage der alten Kennzeichen: Gruppen nach Seite/Ort, Mitte und mittlere Flächennormale
const gruppe = (liste, schluessel) => { const g = {}; for (const t of liste) { const c = mitte(t), k = schluessel(c, flaeche(t)); if (k == null) continue; const e = (g[k] ??= { c: [0, 0, 0], n: [0, 0, 0], z: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); e.z++; const f = flaeche(t); for (let i = 0; i < 3; i++) { e.c[i] += c[i]; e.n[i] += f[i]; e.lo[i] = Math.min(e.lo[i], c[i]); e.hi[i] = Math.max(e.hi[i], c[i]); } }
  for (const e of Object.values(g)) { e.c = e.c.map(x => x / e.z); e.n = norm(e.n); } return g; };
const kok = gruppe(marken.kokarde, (c, f) => c[1] > 8 ? null : Math.abs(c[0]) > 8 ? (c[0] > 0 ? 'fl_r' : 'fl_l') + (f[1] > 0 ? '_o' : '_u') : (c[0] > 0 ? 'rumpf_r' : 'rumpf_l'));
const txt = gruppe(marken.schrift, c => (c[0] > 0 ? 'r' : 'l') + (c[2] > 18.4 ? '_nase' : c[2] > 4 ? '_vorn' : '_hinten'));
const flg = gruppe(marken.flagge, c => c[0] > 0 ? 'r' : 'l');
const bericht = { kokarden: Object.fromEntries(Object.entries(kok).map(([k, e]) => [k, e.c.map(x => +x.toFixed(2))])), schrift: Object.fromEntries(Object.entries(txt).map(([k, e]) => [k, [e.c.map(x => +x.toFixed(2)), e.lo.map(x => +x.toFixed(1)), e.hi.map(x => +x.toFixed(1))]])) };
const Y = [0, 1, 0], VORN = [0, 0, 1];
let zahl = 0;
for (const s of ['r', 'l']) {
  const sx = s === 'r' ? 1 : -1;
  const rk = kok['rumpf_' + s]; if (rk) zahl += abziehbild('kreuz_rumpf_' + s, decalMat.kreuz, [rk.c[0], rk.c[1], rk.c[2] - 1.2], [sx, 0, 0], Y, 1.6, 1.6);
  const hk = txt[s + '_hinten']; if (hk) zahl += abziehbild('kennung_' + s, decalMat.kennung, [hk.c[0], hk.c[1], rk ? rk.c[2] - 3.1 : hk.c[2]], [sx, 0, 0], Y, 2.4, 0.6);
  const vk = txt[s + '_vorn']; if (vk) zahl += abziehbild('luftwaffe_' + s, decalMat.luftwaffe, vk.c, [sx, 0.15, 0], Y, 3.4, 0.64);
  const fl = flg[s]; if (fl) zahl += abziehbild('flagge_' + s, decalMat.flagge, fl.c, [sx, 0, 0], Y, 0.5, 0.3);
  for (const o of ['_o', '_u']) { const w = kok['fl_' + s + o]; if (w) zahl += abziehbild('kreuz_fluegel_' + s + o, decalMat.kreuz, w.c, [0, o === '_o' ? 1 : -1, 0], VORN, 2.0, 2.0); }
}
await doc.transform(prune(), dedup());

// 6 Texturen klein, Kompression
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(ZIEL, doc);
let dreiecke = 0; for (const me of root.listMeshes()) for (const p of me.listPrimitives()) dreiecke += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
console.log(JSON.stringify({ ziel: ZIEL, kb: Math.round(fs.statSync(ZIEL).size / 1024), dreiecke, abziehDreiecke: zahl, gelenkRampe: gelenkR, gelenkKlappe: gelenkK, propeller: propKnoten.map(k => k.getTranslation().map(x => +x.toFixed(2))), ...bericht }, null, 1));
