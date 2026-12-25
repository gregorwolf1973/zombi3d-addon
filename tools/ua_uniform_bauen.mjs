// 24.12. Gregor („3 Soldaten der N in ukrainische Uniformen verwandeln, mit ukrainischem Flecktarn … gelbe Tape-Streifen am Helm oder Oberarm“): neue Texturen für die Figuren g_s1, g_s3, g_s4
// (Rocketbox, MIT). Das dunkelgrüne Pixelmuster wird auf die Farben des ukrainischen MM-14 umgerechnet (Sand, Khaki, Oliv, Braun – Falten und Nähte bleiben), das N am Ärmel durch die blau-gelbe
// Flagge ersetzt und gelbes Klebeband um Helm und Oberarme gemalt. Wo das Band liegt, wird am Modell gerechnet (Lage jedes Bildpunkts in der Ruhepose), es läuft also sauber um Arm und Helm.
// Aufruf: node tools/ua_uniform_bauen.mjs → client/modelle/figuren/ua/<textur>.webp
import fs from 'node:fs'; import path from 'node:path';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp';
const FIG = new URL('../zombi3d/client/modelle/figuren/', import.meta.url).pathname, AUS = FIG + 'ua/'; fs.mkdirSync(AUS, { recursive: true });
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
// Band: arme = Seiten, helm = Reif um den Helm; flagge: Rechteck des N in der Textur (1024 px, wird aus dem Bild gesucht)
const PLAN = { g_s1: { arme: ['Left', 'Right'], helm: true }, g_s3: { arme: ['Left', 'Right'], helm: false }, g_s4: { arme: ['Left'], helm: true } };
// kleine N auf den Magazintaschen: [x0, x1, y0, y1, Versatz der Quelle] in Bildpunkten
const KLEIN_N = { g_s1: [[478, 492, 593, 624, -15], [477, 490, 631, 648, -15]], g_s3: [[502, 516, 551, 564, -15]], g_s4: [[628, 643, 638, 668, -16], [653, 667, 636, 668, -13], [630, 644, 676, 692, -16], [652, 666, 674, 691, -13]] };
const klemm = (v, a, b) => Math.max(a, Math.min(b, v)), stufe = (a, b, x) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rausch = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = t => t * t * (3 - 2 * t); return (hash(i, j) * (1 - f(u)) + hash(i + 1, j) * f(u)) * (1 - f(v)) + (hash(i, j + 1) * (1 - f(u)) + hash(i + 1, j + 1) * f(u)) * f(v); };
// Farbleiter nach Helligkeit des alten Musters: Schatten, Oliv, Khaki, Sand
const LEITER = [[0, [10, 9, 7]], [34, [44, 41, 30]], [62, [86, 83, 58]], [92, [128, 121, 88]], [122, [160, 149, 114]], [150, [184, 172, 136]], [255, [226, 214, 178]]];
const leiter = l => { let i = 1; while (LEITER[i][0] < l) i++; const [a, A] = LEITER[i - 1], [b, B] = LEITER[i], t = (l - a) / (b - a); return A.map((v, k) => v + (B[k] - v) * t); };
function umfaerben(px, W, H, kanal) {
  let n = 0;
  for (let p = 0; p < W * H; p++) {
    const o = p * kanal, r = px[o], g = px[o + 1], b = px[o + 2], l = 0.3 * r + 0.59 * g + 0.11 * b, x = p % W, y = (p / W) | 0; if (l < 4) continue;
    const gruen = stufe(1, 9, g - Math.max(r, b) + 3), braun = r > g && r - b > 12 && r - b < 70 && l < 130 && r - g < 32 ? 1 : 0;   // Haut (heller, röter) bleibt
    const k = Math.max(gruen, braun * naheGruen(px, W, H, kanal, x, y)); if (k < 0.02) continue; n++;
    const F = braun && !gruen ? [l * 1.28 + 14, l * 1.0 + 9, l * 0.68 + 5] : leiter(l), fleck = 0.94 + 0.12 * rausch(x / 90, y / 90);
    for (let c = 0; c < 3; c++) px[o + c] = klemm(px[o + c] * (1 - k) + F[c] * fleck * k, 0, 255);
  }
  return n;
}
function naheGruen(px, W, H, kanal, x, y) { let n = 0; for (let j = -12; j <= 12; j += 6) for (let i = -12; i <= 12; i += 6) { const X = klemm(x + i, 0, W - 1), Y = klemm(y + j, 0, H - 1), o = (Y * W + X) * kanal; if (px[o + 1] >= px[o] && px[o + 1] > px[o + 2] + 2) n++; } return n > 7 ? 1 : 0; }
// N (weiß auf dunklem Quadrat) suchen: Block mit vielen hellen, farblosen Punkten auf dunklem Grund links im Bild
function nSuchen(px, W, H, kanal) {
  let best = [0]; for (let y = 60; y < H - 60; y += 3) for (let x = 60; x < W * 0.35; x += 3) { let hell = 0, dunkel = 0; for (let j = -14; j <= 14; j += 4) for (let i = -14; i <= 14; i += 4) { const o = ((y + j) * W + x + i) * kanal, m = Math.min(px[o], px[o + 1], px[o + 2]), M = Math.max(px[o], px[o + 1], px[o + 2]); if (m > 170) hell++; else if (M < 60) dunkel++; } const s = Math.min(hell, 30) + Math.min(dunkel, 30); if (hell > 8 && dunkel > 8 && s > best[0]) best = [s, x, y]; }
  return best[0] ? best.slice(1) : null;
}
const lies = async bild => { const { data, info } = await sharp(bild).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { px: data, W: info.width, H: info.height, kanal: info.channels }; };
for (const [name, plan] of Object.entries(PLAN)) {
  const doc = await io.read(FIG + name + '.glb'), wurzel = doc.getRoot(), haut = wurzel.listSkins()[0], ibm = haut.getInverseBindMatrices().getArray(), gelenke = haut.listJoints().map(j => j.getName());
  // Lage der Gelenke im Netzraum: −Rᵀ·t der umgekehrten Bindematrix (Maßstab herausgerechnet)
  const ort = n => { const i = gelenke.indexOf(n) * 16, m = ibm.slice(i, i + 16), s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2; return [0, 1, 2].map(k => -(m[k * 4] * m[12] + m[k * 4 + 1] * m[13] + m[k * 4 + 2] * m[14]) / s2); };
  const kopf = ort('Head'), huefte = ort('Hips'), d3 = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a)), oben = d3(kopf, huefte).map((v, _, a) => v / len(a)), meter = len(d3(kopf, huefte)) / 0.68;   // Hüfte–Kopf rund 0,68 m
  for (const netz of wurzel.listMeshes()) for (const prim of netz.listPrimitives()) {
    const mat = prim.getMaterial(), art = /_(body|helmet|equipment)$/.exec(mat.getName())?.[1]; if (!art) continue;
    const b = await lies(mat.getBaseColorTexture().getImage()), { px, W, H, kanal } = b;
    const n = art === 'body' ? nSuchen(px, W, H, kanal) : null;
    if (n) {   // Quadrat mit dem N überdecken: Muster von weiter unten, weiche Kante
      const R = 25; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const o = ((n[1] + j) * W + n[0] + i) * kanal, q = ((n[1] + j + 2 * R + 6) * W + n[0] + i) * kanal; for (let c = 0; c < 3; c++) px[o + c] = px[q + c]; }
    }
    if (art === 'body') for (const [x0, x1, y0, y1, d] of KLEIN_N[name]) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let c = 0; c < 3; c++) px[(y * W + x) * kanal + c] = px[(y * W + x + d) * kanal + c];
    const um = umfaerben(px, W, H, kanal);
    if (n) for (let j = -13; j <= 13; j++) for (let i = -21; i <= 21; i++) { const o = ((n[1] + j) * W + n[0] + i) * kanal, rand = Math.abs(i) > 19 || Math.abs(j) > 11, F = rand ? [40, 38, 30] : j < 0 ? [38, 88, 168] : [226, 186, 38], s = 0.86 + 0.18 * rausch(i / 2.2 + 40, j / 2.2); for (let c = 0; c < 3; c++) px[o + c] = klemm(F[c] * s, 0, 255); }
    // Klebeband: jedes Dreieck in der Textur abfahren
    const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), J = prim.getAttribute('JOINTS_0'), G = prim.getAttribute('WEIGHTS_0'), ix = prim.getIndices().getArray(), v = [], el = [0, 0, 0, 0]; let gemalt = 0;
    const tt = mat.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform'); if (tt) console.log(name, art, 'Texturversatz!', tt.getOffset(), tt.getScale());
    for (let i = 0; i < P.getCount(); i++) { const p = P.getElement(i, []), u = U.getElement(i, []), j = J.getElement(i, el).slice(), g = G.getElement(i, []); const w = {}; j.forEach((a, k) => { w[gelenke[a]] = (w[gelenke[a]] ?? 0) + g[k]; }); v.push({ p, u, w }); }
    let hmin = 1e9, hmax = -1e9; if (art === 'helmet') for (const q of v) { const h = dot(d3(q.p, kopf), oben) / meter; hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
    const band = art === 'body' ? plan.arme.map(s => { const a = ort(s + 'Arm'), e = ort(s + 'ForeArm'), r = d3(e, a), l = len(r); return { a, r: r.map(x => x / l), l: l / meter, gelenk: s + 'Arm' }; }) : [];
    if (art === 'helmet') console.log(name, 'Helm Höhe über Kopfgelenk', hmin.toFixed(3), hmax.toFixed(3), 'm'); if (band.length) console.log(name, 'Oberarm', band[0].l.toFixed(3), 'm');
    const gelb = (o, s, x, y, k) => { const F = [232, 190, 30], t = s * (0.93 + 0.1 * rausch(x / 5, y / 5)) * (1 - 0.16 * stufe(0.62, 0.8, rausch(x / 11 + 9, y / 11))); for (let c = 0; c < 3; c++) px[o + c] = klemm(px[o + c] * (1 - k) + F[c] * t * k, 0, 255); };
    if (band.length || (art === 'helmet' && plan.helm)) for (let t = 0; t < ix.length; t += 3) {
      const [A, B, C] = [v[ix[t]], v[ix[t + 1]], v[ix[t + 2]]], X = [A, B, C].map(q => q.u[0] * W), Y = [A, B, C].map(q => q.u[1] * H), f = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(f) < 1e-6) continue;
      if (band.length && !band.some(q => (A.w[q.gelenk] ?? 0) + (B.w[q.gelenk] ?? 0) + (C.w[q.gelenk] ?? 0) > 0.6)) continue;
      for (let y = Math.max(0, Math.floor(Math.min(...Y)) - 1); y <= Math.min(H - 1, Math.ceil(Math.max(...Y)) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...X)) - 1); x <= Math.min(W - 1, Math.ceil(Math.max(...X)) + 1); x++) {
        if (art === 'helmet' && (y < 0.245 * H || (x > 0.33 * W && x < 0.6 * W && y < 0.41 * H))) continue;   // Halterung und Nachtsichtgerät
        const b1 = ((x + 0.5 - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y + 0.5 - Y[0])) / f, b2 = ((X[1] - X[0]) * (y + 0.5 - Y[0]) - (x + 0.5 - X[0]) * (Y[1] - Y[0])) / f, b0 = 1 - b1 - b2, e = -0.6 / Math.sqrt(Math.abs(f)); if (b0 < e || b1 < e || b2 < e) continue;
        const p = [0, 1, 2].map(k => A.p[k] * b0 + B.p[k] * b1 + C.p[k] * b2), o = (y * W + x) * kanal, l = 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2];
        if (band.length) for (const q of band) {
          const r = d3(p, q.a), s = dot(r, q.r) / meter, quer = len(d3(r, q.r.map(z => z * s * meter))) / meter; if (quer > 0.13) continue;
          const m = q.l * 0.6, k = stufe(0.029, 0.026, Math.abs(s - m + 0.004 * (rausch(quer * 60, x / 40) - 0.5))); if (k > 0.01) { gelb(o, klemm(0.55 + l / 210, 0.5, 1.12), x, y, k); gemalt++; }
        } else {
          const h = dot(d3(p, kopf), oben) / meter, m = hmin + (hmax - hmin) * 0.55, gruen = px[o + 1] > 40 && l > 34 && px[o] - px[o + 2] > 6, k = gruen ? stufe(0.02, 0.0175, Math.abs(h - m)) : 0; if (k > 0.01) { gelb(o, klemm(0.6 + l / 330, 0.55, 1.1), x, y, k); gemalt++; }
        }
      }
    }
    const datei = mat.getName() + '.webp'; await sharp(px, { raw: { width: W, height: H, channels: kanal } }).webp({ quality: 84, smartSubsample: true }).toFile(AUS + datei);
    console.log(datei, W + '×' + H, 'umgefärbt', (100 * um / W / H).toFixed(0) + ' %', 'Band', gemalt, 'px', n ? 'N bei ' + n : '', Math.round(fs.statSync(AUS + datei).size / 1024) + ' KB');
  }
}
