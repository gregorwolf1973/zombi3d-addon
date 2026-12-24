// 24.12.2026 Linienbus neu bauen (Gregor: „Der Bus muss echter aussehen“) → zombi3d/client/modelle/fahrzeuge/bus.glb. Aufruf: node tools/bus_bauen.mjs (nahe Fassung)
// und node tools/bus_bauen.mjs lod (Fernstufe bus_lod.glb; tools/fahrzeuge_lod.mjs ließe die fein gebauten Räder stehen).
// Vorlage: „MAN Lion's City 12G“ von KarpWorkz (CC BY 4.0, zombi3d-quellen/sketchfab/fahrzeuge-neu/bus_man.glb): Aufbau, Türen, Fahrerplatz, Boden und Wandverkleidung.
// Vorher machte tools/fahrzeuge_bauen.mjs daraus eine Hülle mit blinden, blauen Scheiben. Jetzt: durchsichtige Scheiben mit Staub, heller Lack mit blau-grünem Heck, Fugen,
// Klappen und Straßenschmutz im Bild, dazu eigene Teile: Sitze mit Stoffbezug, Haltestangen, Linienanzeigen (370 Wolfratshausen), Kennzeichen, Hinweise an den Türen.
// Lackierung frei erfunden (hell mit Blau und Frischgrün, wie bei den Regionalbussen der Gegend üblich), keine Logos.
// Werkstoffe: karosserie (Eckfarbe × Bild), glas (durchsichtig, eigenes Staubbild), reifen, felge. Knoten rad_vl/vr/hl/hr wie bisher (client/fahrzeugdarstellung.mjs dreht sie).
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ORT = path.dirname(new URL(import.meta.url).pathname), QUELLE = path.join(ORT, '../../zombi3d-quellen/sketchfab/fahrzeuge-neu/bus_man.glb');
const GROB = process.argv.includes('lod'), ZIEL = path.join(ORT, `../zombi3d/client/modelle/fahrzeuge/bus${GROB ? '_lod' : ''}.glb`);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const LAENGE = 12, BAND = 1.17, lin = v => Math.pow(v / 255, 2.2);

// ---- Vorlage lesen, in Meter umrechnen (Mitte 0, Boden 0, vorn +z, links +x)
const WEG = /^(Headlight Covers__0|Plane\.061_Material\.005_0|Layer_001\.\d+_Badge Color_0|.*_Badge Color_0)$/;   // verirrte Teile unter und über dem Fahrzeug, Herstellerzeichen
const RAD = /^Circle\.(004|005|007|008|009|02[1-79]|030|033|036|037|038|039)_/;
const src = await io.read(QUELLE), bilder = new Map(), T = [];
for (const t of src.getRoot().listTextures()) { const { data, info } = await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); bilder.set(t, { data, w: info.width, h: info.height }); }
const farbeAn = (b, u, v) => { const x = Math.floor((((u % 1) + 1) % 1) * b.w) % b.w, y = Math.floor((((v % 1) + 1) % 1) * b.h) % b.h, i = (y * b.w + x) * 4; return [lin(b.data[i]), lin(b.data[i + 1]), lin(b.data[i + 2])]; };
for (const n of src.getRoot().listNodes()) {
  const me = n.getMesh(); if (!me || WEG.test(n.getName())) continue; const w = n.getWorldMatrix();
  for (const p of me.listPrimitives()) {
    if (p.getMode() !== 4) continue; const m = p.getMaterial(), pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), ix = p.getIndices(), N = ix ? ix.getCount() : pos.getCount(), f = m.getBaseColorFactor(), b = bilder.get(m.getBaseColorTexture());
    for (let i = 0; i + 2 < N; i += 3) {
      const e = [0, 1, 2].map(k => (ix ? ix.getScalar(i + k) : i + k)), P = e.map(k => { const q = pos.getElement(k, []); return [0, 1, 2].map(j => w[j] * q[0] + w[4 + j] * q[1] + w[8 + j] * q[2] + w[12 + j]); });
      let c = f.slice(0, 3); if (b && uv) { const U = e.map(k => uv.getElement(k, [])), s = [0, 0, 0]; for (const [a, q, r] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3]]) farbeAn(b, U[0][0] * a + U[1][0] * q + U[2][0] * r, U[0][1] * a + U[1][1] * q + U[2][1] * r).forEach((v, k) => { s[k] += v / 4; }); c = c.map((v, k) => v * s[k]); }
      T.push({ P, m: m.getName(), n: n.getName(), c });
    }
  }
}
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of T) for (const p of t.P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
const F = LAENGE / (hi[2] - lo[2]), MX = (lo[0] + hi[0]) / 2, MZ = (lo[2] + hi[2]) / 2;
for (const t of T) t.P = t.P.map(p => [(p[0] - MX) * F, (p[1] - lo[1]) * F, (p[2] - MZ) * F]);
const B0 = [(0.35 - MX) * F, (-0.35 - MX) * F];   // Außenhaut links/rechts
console.log(`Vorlage ${T.length} Dreiecke, Maßstab ${F.toFixed(3)}, Haut ${B0.map(v => v.toFixed(2))}, Höhe ${((hi[1] - lo[1]) * F).toFixed(2)}`);

// ---- Werkstoffe der Vorlage → Farbe (linear) und Behandlung
const LACK = [0.74, 0.75, 0.74], SCHWARZ = [0.022, 0.024, 0.027], KUNST = [0.05, 0.052, 0.055];
const FARBE = {
  'Base_Color': LACK, 'Material.013': LACK, 'Material.016': [0.5, 0.51, 0.51], 'Black_Paint_Inside': SCHWARZ, 'Door_Border': [0.03, 0.03, 0.032], 'Spilter': [0.05, 0.05, 0.05], 'Material.012': SCHWARZ, 'Material.080': SCHWARZ, 'Material.056': SCHWARZ, 'Material.076': SCHWARZ, 'Material.009': KUNST, 'Material.017': KUNST, 'Material.015': KUNST, 'Material.002': KUNST,
  'Material.007': [0.42, 0.43, 0.43], 'Material.066': [0.5, 0.5, 0.49], 'Material.071': [0.05, 0.05, 0.055], 'Material.079': [0.34, 0.35, 0.36], 'Material.054': [0.5, 0.5, 0.5], 'Material.074': [0.3, 0.3, 0.31], 'Material.073': [0.72, 0.5, 0.04],
  'Material.149': [0.035, 0.04, 0.06], 'Material.156': [0.03, 0.03, 0.03], 'Material.031': [0.42, 0.012, 0.01], 'Material.081': [0.6, 0.17, 0.02], 'Material.020': [0.85, 0.87, 0.9], 'Material.046': [0.5, 0.01, 0.01], 'Material.008': SCHWARZ, 'Badge_Color': [0.45, 0.45, 0.46],
};
const JE_FARBE = new Set(['Material.022', 'Material.027', 'Material.001']);   // Leuchten und Strahler: jede Fläche behält ihre Farbe aus dem Bild
// Kleinkram am Armaturenbrett (Knöpfe, Zeiger, Schalterbeschriftung): hinter der Scheibe nicht zu erkennen
const KLEIN = new Set(['Material.041', 'Material.042', 'Material.024', 'Material.025', 'Material.039', 'Material.044', 'Material.051', 'Material.047', 'Material.050', 'Material.049', 'Material.048', 'Material.046', 'Material.040', 'Material.043', 'Material.023', 'Cooling', 'Material.035', 'Speaker', 'Material.064', 'Material.069', 'Material.038', 'Material.058', 'Material.055', 'Radio', 'Material.006']);
const COCKPIT = new Set(['Steering_Wheel', 'Material.052', 'Base_Color.001', 'Material.149', 'Material.156', 'Material.068', 'Material.062', 'Material.061', 'material_0', 'Material.032', 'Material.060', 'Material.063', 'Material.028', 'Material.030', 'Material.018']);
const AUSSEN = new Set(['Base_Color', 'Black_Paint_Inside', 'Door_Border', 'Spilter', 'Material.013', 'Material.016', 'Material.017', 'Material.009', 'Material.022', 'Material.012', 'Material.008']);

const FERN = new Set(['Material.007', 'Material.066', 'Material.072', 'Material.054', 'Material.031', 'Material.020', 'Material.079']);   // was von innen in der Ferne bleibt: Wände, Decke, Boden, Heck

// ---- Netzhelfer: verschweißen, vereinfachen, Normalen mit Knickwinkel
function vereinfachen(tris, fehler, rand) {
  const id = new Map(), pos = [], idx = []; for (const t of tris) for (const p of t.P) { const s = p.map(v => Math.round(v * 5000)).join(); let i = id.get(s); if (i === undefined) { id.set(s, i = pos.length / 3); pos.push(...p); } idx.push(i); }
  const gut = []; for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) gut.push(idx[i], idx[i + 1], idx[i + 2]);
  if (!gut.length) return []; let aus = new Uint32Array(gut); const P = new Float32Array(pos);
  if (fehler) [aus] = MeshoptSimplifier.simplify(aus, P, 3, 0, fehler, rand ? ['LockBorder', 'ErrorAbsolute'] : ['ErrorAbsolute']);
  const r = []; for (let i = 0; i < aus.length; i += 3) r.push([0, 1, 2].map(k => [P[aus[i + k] * 3], P[aus[i + k] * 3 + 1], P[aus[i + k] * 3 + 2]])); return r;
}
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], minus = (a, b) => a.map((v, i) => v - b[i]), punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const flNorm = P => kreuz(minus(P[1], P[0]), minus(P[2], P[0]));
function normalen(liste, knick = 0.8) {   // liste: [{ P, … }] → N je Ecke; glatt nur, wo der Winkel klein ist
  const an = new Map(), n = liste.map(t => flNorm(t.P)), e = n.map(norm);
  liste.forEach((t, i) => t.P.forEach(p => { const s = p.map(v => Math.round(v * 2000)).join(); let l = an.get(s); if (!l) an.set(s, l = []); l.push(i); }));
  liste.forEach((t, i) => { t.N = t.P.map(p => { const s = [0, 0, 0]; for (const j of an.get(p.map(v => Math.round(v * 2000)).join())) if (punkt(e[i], e[j]) > knick) for (let k = 0; k < 3; k++) s[k] += n[j][k]; return norm(s); }); });
}

// ---- Bild (2048 × 1024): Seitenansicht (vorn links, für beide Seiten), Front, Heck, Dach, Boden, Stoff, Tafeln
const BW = 2048, BH = 1024, H0 = 0.1, H1 = 3.0;   // Seitenansicht: Höhe H0 … H1 m
const Z = { seite: [0, 0, 2048, 496], front: [0, 512, 440, 500], heck: [448, 512, 440, 500], dach: [896, 512, 500, 104], boden: [896, 624, 512, 128], stoff: [896, 760, 128, 128], ziel: [1032, 760, 640, 84], ziel2: [1032, 852, 320, 72], nr: [1360, 852, 128, 72], schildV: [1496, 852, 300, 64], schildH: [1804, 852, 236, 64], tuer: [1032, 932, 256, 84], regio: [1296, 932, 480, 60], weiss: [1700, 640, 64, 64] };
const uvIn = (z, u, v) => { const [x, y, w, h] = Z[z], a = Math.max(0.002, Math.min(0.998, u)), b = Math.max(0.002, Math.min(0.998, v)); return [(x + 1 + a * (w - 2)) / BW, (y + 1 + b * (h - 2)) / BH]; };
const WEISS = uvIn('weiss', 0.5, 0.5);
async function bild() {
  const [, , sw, sh] = Z.seite, X = z => (6 - z) / 12 * sw, Y = y => (H1 - y) / (H1 - H0) * sh, m = sw / 12;   // m: Bildpunkte je Meter
  const fuge = (z, y0, y1) => `<path d="M${X(z)} ${Y(y0)}V${Y(y1)}" stroke="#3b3d40" stroke-width="1.6" opacity=".8"/><path d="M${X(z) + 1.6} ${Y(y0)}V${Y(y1)}" stroke="#fff" stroke-width="1" opacity=".12"/>`;
  const klappe = (z0, z1, y0, y1) => `<rect x="${X(z1)}" y="${Y(y1)}" width="${(z1 - z0) * m}" height="${(y1 - y0) / (H1 - H0) * sh}" rx="4" fill="none" stroke="#3b3d40" stroke-width="1.6" opacity=".75"/><circle cx="${X(z0 + 0.12)}" cy="${Y(y1 - 0.1)}" r="2.6" fill="#33363a"/><circle cx="${X(z1 - 0.12)}" cy="${Y(y1 - 0.1)}" r="2.6" fill="#33363a"/>`;
  const tafel = (z, bg, inhalt) => { const [x, y, w, h] = Z[z]; return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="${bg}"/>${inhalt(w, h)}</g>`; };
  // Anzeigen als Punktraster (LED), bernsteinfarben: Schrift zeichnen, danach Raster darüber
  const led = (w, h, d) => { let s = ''; for (let x = 0; x < w; x += d) s += `<path d="M${x} 0V${h}" stroke="#0b0c0d" stroke-width="1.1"/>`; for (let y = 0; y < h; y += d) s += `<path d="M0 ${y}H${w}" stroke="#0b0c0d" stroke-width="1.1"/>`; return s; };
  const kz = (w, h, t) => `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="7" fill="#f3f2ec" stroke="#17181a" stroke-width="3"/><rect x="4" y="4" width="${h * 0.52}" height="${h - 8}" rx="4" fill="#1b4fa0"/><text x="${h * 0.3}" y="${h * 0.84}" font-family="DejaVu Sans" font-size="${h * 0.3}" font-weight="bold" fill="#fff" text-anchor="middle">D</text><text x="${(w + h * 0.55) / 2}" y="${h * 0.79}" font-family="DejaVu Sans Condensed, DejaVu Sans" font-size="${Math.min(h * 0.74, (w - h * 1.05) / 7.1)}" font-weight="bold" fill="#131416" text-anchor="middle" textLength="${w - h * 0.9}" lengthAdjust="spacingAndGlyphs">${t}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${BW}" height="${BH}"><rect width="${BW}" height="${BH}" fill="#fff"/>
  <svg x="0" y="0" width="${sw}" height="${sh}">
   <path d="M${X(-2.0)} ${sh}C${X(-3.0)} ${Y(1.0)} ${X(-3.6)} ${Y(2.0)} ${X(-4.6)} 0H${sw}V${sh}Z" fill="#2c6fb4"/>
   <path d="M${X(-1.55)} ${sh}C${X(-2.55)} ${Y(1.0)} ${X(-3.15)} ${Y(2.0)} ${X(-4.15)} 0H${X(-4.6)}C${X(-3.6)} ${Y(2.0)} ${X(-3.0)} ${Y(1.0)} ${X(-2.0)} ${sh}Z" fill="#9cc63c"/>
   ${[5.3, 3.86, 1.98, 0.32, -1.15, -1.95, -3.72, -5.2].map(z => fuge(z, 0.3, 1.24)).join('')}
   ${klappe(0.45, 1.85, 0.42, 1.08)}${klappe(-5.05, -3.95, 0.5, 1.2)}${klappe(-1.02, 0.2, 0.36, 0.42)}
   <path d="M0 ${Y(1.25)}H${sw}" stroke="#44474b" stroke-width="2.4"/><path d="M0 ${Y(2.52)}H${sw}" stroke="#44474b" stroke-width="2"/>
   <circle cx="${X(-4.5)}" cy="${Y(1.0)}" r="15" fill="none" stroke="#33363a" stroke-width="2"/>
  </svg>
  <svg x="${Z.front[0]}" y="${Z.front[1]}" width="440" height="500"><path d="M0 430H440M60 330V500M380 330V500" stroke="#4b4e52" stroke-width="2" opacity=".6"/></svg>
  <svg x="${Z.heck[0]}" y="${Z.heck[1]}" width="440" height="500"><rect width="440" height="500" fill="#2c6fb4"/><path d="M0 0H440V60H0Z" fill="#9cc63c"/><rect x="70" y="250" width="300" height="190" rx="6" fill="none" stroke="#17324f" stroke-width="3"/>${Array.from({ length: 9 }, (_, i) => `<path d="M90 ${340 + i * 10}H350" stroke="#17324f" stroke-width="4"/>`).join('')}</svg>
  <svg x="${Z.dach[0]}" y="${Z.dach[1]}" width="500" height="104"><rect width="500" height="104" fill="#d9dbda"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${60 + i * 62} 0V104" stroke="#8a8d8f" stroke-width="1.5"/>`).join('')}</svg>
  ${tafel('stoff', '#24508c', (w, h) => Array.from({ length: 60 }, (_, i) => { const a = Math.sin(i * 12.99) * 43758.5, r = a - Math.floor(a), b = Math.sin(i * 78.2) * 9631.7, q = b - Math.floor(b); return `<rect x="${r * w}" y="${q * h}" width="${6 + r * 14}" height="4" transform="rotate(${q * 180} ${r * w} ${q * h})" fill="${['#9cc63c', '#6fa7de', '#17355f', '#d6dde6'][i % 4]}" opacity=".75"/>`; }).join(''))}
  ${tafel('ziel', '#0b0c0d', (w, h) => `<text x="18" y="66" font-family="DejaVu Sans" font-weight="bold" font-size="66" fill="#ffab1e">370</text><text x="186" y="62" font-family="DejaVu Sans Condensed, DejaVu Sans" font-weight="bold" font-size="52" fill="#ffab1e" textLength="438" lengthAdjust="spacingAndGlyphs">Wolfratshausen</text>${led(w, h, 4)}`)}
  ${tafel('ziel2', '#0b0c0d', (w, h) => `<text x="8" y="50" font-family="DejaVu Sans" font-weight="bold" font-size="42" fill="#ffab1e">370</text><text x="112" y="30" font-family="DejaVu Sans" font-weight="bold" font-size="22" fill="#ffab1e">Wolfratshausen</text><text x="112" y="58" font-family="DejaVu Sans" font-size="20" fill="#ffab1e">über Geretsried</text>${led(w, h, 4)}`)}
  ${tafel('nr', '#0b0c0d', (w, h) => `<text x="${w / 2}" y="56" font-family="DejaVu Sans" font-weight="bold" font-size="54" fill="#ffab1e" text-anchor="middle">370</text>${led(w, h, 4)}`)}
  ${tafel('schildV', '#17181a', (w, h) => kz(w, h, 'TÖL·B 0370'))}${tafel('schildH', '#17181a', (w, h) => kz(w, h, 'TÖL·B 0370'))}
  ${tafel('tuer', '#1d5da8', (w, h) => `<rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="8" fill="none" stroke="#fff" stroke-width="3"/><circle cx="38" cy="22" r="8" fill="#fff"/><path d="M38 32V52H56L64 68M38 40H54" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="58" r="15" fill="none" stroke="#fff" stroke-width="5"/><path d="M96 26C110 14 136 16 142 40H96ZM92 20L100 40L108 56H138" stroke="#fff" stroke-width="5" fill="#fff" fill-opacity=".9"/><circle cx="110" cy="66" r="7" fill="#fff"/><circle cx="136" cy="66" r="7" fill="#fff"/><text x="204" y="36" font-family="DejaVu Sans" font-size="21" font-weight="bold" fill="#fff" text-anchor="middle">Einstieg</text><text x="204" y="62" font-family="DejaVu Sans" font-size="21" font-weight="bold" fill="#fff" text-anchor="middle">vorn</text>`)}
  ${tafel('regio', '#ffffff', (w, h) => `<text x="${w / 2}" y="46" font-family="DejaVu Sans" font-size="46" font-weight="bold" fill="#2c6fb4" text-anchor="middle" textLength="${w - 24}">Regionalbus</text>`)}
  </svg>`;
  const { data } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // Schmutz: Rauschen über Seite, Front, Heck und Dach; Boden als Sprenkel
  const h = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, weich = t => t * t * (3 - 2 * t);
  const ra = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = weich(x - i), v = weich(y - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }, fbm = (x, y) => ra(x, y) * 0.5 + ra(x * 2.1, y * 2.1) * 0.27 + ra(x * 4.3, y * 4.3) * 0.15 + ra(x * 9, y * 9) * 0.08;
  const SCHLAMM = [122, 101, 74], sanft = (a, b, x) => weich(Math.max(0, Math.min(1, (x - a) / (b - a))));
  const misch = (x, y, d, c = SCHLAMM) => { const i = (y * BW + x) * 3; for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] * (1 - d) + c[k] * d); };
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const z = 6 - x / sw * 12, hoch = H1 - y / sh * (H1 - H0), n = fbm(x / 26, y / 26), l = fbm(x / 5, y / 90);
    let d = (1 - sanft(0.25, 1.0, hoch + (n - 0.5) * 0.32)) * 0.62;   // unten Spritzwasser
    for (const rz of [-2.75, 3.07]) { const a = Math.hypot((z - rz + 0.45) * 0.8, hoch - 0.55); d = Math.max(d, (1 - sanft(0.45, 1.25, a + (n - 0.5) * 0.4)) * 0.62); }   // hinter den Rädern
    d = Math.max(d, sanft(0.58, 0.82, l) * sanft(0.6, 1.2, hoch) * (1 - sanft(1.25, 1.3, hoch)) * 0.45);   // Läufer unter den Fenstern
    misch(x, y, Math.min(0.85, d + n * 0.1));
  }
  for (const [name, c] of [['front', SCHLAMM], ['heck', [70, 62, 52]]]) { const [x0, y0, w, hh] = Z[name]; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const hoch = 1 - y / hh, n = fbm(x / 22 + 40, y / 22); misch(x0 + x, y0 + y, Math.min(0.8, (1 - sanft(0.05, name === 'heck' ? 0.75 : 0.4, hoch + (n - 0.5) * 0.3)) * 0.62 + n * 0.08), c); } }
  { const [x0, y0, w, hh] = Z.dach; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) misch(x0 + x, y0 + y, 0.18 + sanft(0.45, 0.8, fbm(x / 14, y / 14)) * 0.4, [112, 104, 84]); }
  { const [x0, y0, w, hh] = Z.boden; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const r = h(x, y), i = ((y0 + y) * BW + x0 + x) * 3, g = r > 0.985 ? [205, 208, 210] : r > 0.97 ? [60, 92, 140] : r > 0.94 ? [52, 54, 58] : [118, 120, 123], s = 1 - sanft(0.45, 0.75, fbm(x / 20, y / 20)) * 0.35; for (let k = 0; k < 3; k++) data[i + k] = g[k] * s; } }
  return sharp(data, { raw: { width: BW, height: BH, channels: 3 } }).webp({ quality: 86 }).toBuffer();
}
// Scheiben: getönt, am Rand und in Schlieren verstaubt (Kachel 1,2 m)
async function glasBild() {
  const n = 256, d = Buffer.alloc(n * n * 4), T2 = Math.PI * 2 / n, h = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const ra = (x, y, p) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, q = (a, b) => h(((a % p) + p) % p, ((b % p) + p) % p), s = t => t * t * (3 - 2 * t); return (q(i, j) * (1 - s(u)) + q(i + 1, j) * s(u)) * (1 - s(v)) + (q(i, j + 1) * (1 - s(u)) + q(i + 1, j + 1) * s(u)) * s(v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = ra(x / 32, y / 32, 8) * 0.6 + ra(x / 12.8, y / 12.8, 20) * 0.4, l = ra(x / 4, y / 64, 64) , s = Math.max(0, w - 0.42) * 0.9 + Math.max(0, l - 0.72) * 0.7 + (h(x, y) > 0.992 ? 0.12 : 0) + Math.sin(x * T2) * 0, i = (y * n + x) * 4, a = Math.min(0.62, 0.36 + s * 0.55), t = Math.min(1, s * 1.5);
    d[i] = 20 + 130 * t; d[i + 1] = 26 + 118 * t; d[i + 2] = 28 + 92 * t; d[i + 3] = Math.round(a * 255);
  }
  return sharp(d, { raw: { width: n, height: n, channels: 4 } }).webp({ quality: 85, alphaQuality: 90 }).toBuffer();
}

// Dreieck an der Höhe y teilen: [unten, oben]
function teilen(P, y) {
  const r = [[], []]; for (const oben of [0, 1]) { const v = []; for (let i = 0; i < 3; i++) { const a = P[i], b = P[(i + 1) % 3], ia = oben ? a[1] >= y : a[1] <= y, ib = oben ? b[1] >= y : b[1] <= y; if (ia) v.push(a); if (ia !== ib) { const k = (y - a[1]) / (b[1] - a[1]); v.push(a.map((w, j) => w + (b[j] - w) * k)); } } for (let i = 2; i < v.length; i++) r[oben].push([v[0], v[i - 1], v[i]]); }
  return r;
}
// ---- Teile der Vorlage einsortieren
const haut = [], glas = [], raeder = {}, gruppen = new Map();
for (const t of T) {
  const c = t.P.reduce((a, p) => a.map((v, k) => v + p[k] / 3), [0, 0, 0]);
  if (t.m === 'Material') { glas.push(t); continue; }
  if (RAD.test(t.n)) { const k = 'rad_' + (c[2] > 0 ? 'v' : 'h') + (c[0] > 0 ? 'l' : 'r'); (raeder[k] ??= []).push(t); continue; }
  if (KLEIN.has(t.m)) continue;
  const f = JE_FARBE.has(t.m) ? t.c.map(v => Math.round(v * 8) / 8) : null, s = t.n + '|' + t.m + (f ? f.join() : ''); let g = gruppen.get(s); if (!g) gruppen.set(s, g = { m: t.m, f, l: [], c: [0, 0, 0], tuer: /^UVDoor/.test(t.n) }); g.l.push(t); for (let k = 0; k < 3; k++) g.c[k] += t.c[k];
}
for (const g of gruppen.values()) {
  if (GROB && (COCKPIT.has(g.m) || !(AUSSEN.has(g.m) || FERN.has(g.m)))) continue;
  const farbe = FARBE[g.m] ?? g.f ?? g.c.map(v => v / g.l.length), art = AUSSEN.has(g.m) ? 'aussen' : COCKPIT.has(g.m) ? 'cockpit' : 'innen';
  const r = vereinfachen(g.l, GROB ? (art === 'aussen' ? 0.03 : 0.07) : { aussen: 0.004, cockpit: 0.012, innen: 0.008 }[art], !GROB && art !== 'cockpit'); let teil = r.map(P => ({ P, f: farbe, m: g.m, art })); normalen(teil);
  if (g.m === 'Black_Paint_Inside' && !g.tuer) teil = teil.flatMap(t => { const n = norm(flNorm(t.P)), z = (t.P[0][2] + t.P[1][2] + t.P[2][2]) / 3; if (Math.abs(n[1]) > 0.6 || (n[2] > 0.5 && z > 5)) return [t]; const [u, o] = teilen(t.P, BAND), N = p => { let b = 0, d = 1e9; t.P.forEach((q, i) => { const e = Math.hypot(...minus(p, q)); if (e < d) { d = e; b = i; } }); return t.N[b]; }; return [...u.map(P => ({ ...t, P, N: P.map(N), f: LACK, m: 'Base_Color' })), ...o.map(P => ({ ...t, P, N: P.map(N) }))]; });
  haut.push(...teil);
}
// Bild auf Lack, Schwarz und Boden legen: Ansicht nach der Richtung der Fläche
for (const t of haut) {
  const n = norm(flNorm(t.P)), c = t.P.reduce((a, p) => a.map((v, k) => v + p[k] / 3), [0, 0, 0]), an = z => p => z(p);
  t.U = [WEISS, WEISS, WEISS];
  if (t.m === 'Material.072') { t.f = [1, 1, 1]; t.U = t.P.map(p => (Math.abs(n[1]) > 0.5 ? uvIn('boden', (p[2] + 6) / 12, (p[0] + 1.3) / 2.6) : uvIn('boden', (p[2] + p[0] + 7) / 14, p[1] / 2.6))); continue; }
  if (t.m === 'Material.010') { t.f = [0.9, 0.9, 0.9]; t.U = t.P.map(p => uvIn('stoff', (((p[2] - c[2]) * 1.6 + 0.5)), (p[1] - c[1]) * 1.6 + 0.5)); continue; }
  if (t.art !== 'aussen') continue;
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]); let U = null;
  if (ay > 0.6 && c[1] > 2.45 && t.P.every(p => p[1] > 2.4)) { U = an(p => uvIn('dach', (p[2] + 6) / 12, (p[0] + 1.3) / 2.6)); if (t.m === 'Black_Paint_Inside') t.f = [0.62, 0.63, 0.63]; }   // Dachhaut hell statt schwarz
  else if (az > 0.62 && c[2] > 5.2) U = an(p => uvIn('front', (1.3 - p[0]) / 2.6, 1 - (p[1] - 0.1) / 2.9));
  else if (az > 0.62 && c[2] < -5.6) U = an(p => uvIn('heck', (p[0] + 1.3) / 2.6, 1 - (p[1] - 0.1) / 2.9));
  else if (ax > 0.4 && Math.abs(c[0]) > 1.05) U = an(p => uvIn('seite', (6 - p[2]) / 12, (H1 - p[1]) / (H1 - H0)));
  if (U) t.U = t.P.map(U);
}
normalen(glas); for (const t of glas) { const n = norm(flNorm(t.P)); t.U = t.P.map(p => (Math.abs(n[2]) > 0.6 ? [p[0] / 1.2, -p[1] / 1.2] : [p[2] / 1.2, -p[1] / 1.2])); }

// ---- eigene Teile
const vier = (P, U, f) => { haut.push(...[[0, 1, 2], [0, 2, 3]].map(i => { const t = { P: i.map(k => P[k]), f, U: i.map(k => U[k]) }, n = norm(flNorm(t.P)); t.N = [n, n, n]; return t; })); };
const eckig = (liste, f, U = null) => { const l = liste.map(P => ({ P, f, U: U ? P.map(U) : [WEISS, WEISS, WEISS] })); normalen(l, 0.6); haut.push(...l); };
// Strahl gegen die Außenhaut (für Tafeln und Kennzeichen): Achse k, von außen
const treffer = (k, vz, q) => { const [a, b] = [0, 1, 2].filter(i => i !== k); let best = null; for (const t of [...haut, ...glas]) { const [A, B, C] = t.P, d = (B[b] - C[b]) * (A[a] - C[a]) + (C[a] - B[a]) * (A[b] - C[b]); if (Math.abs(d) < 1e-9) continue; const u = ((B[b] - C[b]) * (q[0] - C[a]) + (C[a] - B[a]) * (q[1] - C[b])) / d, v = ((C[b] - A[b]) * (q[0] - C[a]) + (A[a] - C[a]) * (q[1] - C[b])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const w = u * A[k] + v * B[k] + (1 - u - v) * C[k]; if (best === null || w * vz > best * vz) best = w; } return best; };
// Tafel auf eine Seite legen: ansicht 'v' (Front), 'h' (Heck), 'l', 'r'; Mitte (a, y), Breite, Höhe
function tafelAuf(zelle, ansicht, a, y, b, h, ab = 0.012, flach = false) {
  const vorn = ansicht === 'v' || ansicht === 'h', k = vorn ? 2 : 0, vz = ansicht === 'v' || ansicht === 'l' ? 1 : -1, re = { v: 1, h: -1, l: -1, r: 1 }[ansicht];   // re: Richtung „rechts im Bild“ auf der Achse (v: links von uns aus gesehen ist +x … siehe unten)
  const O = (da, dy) => { const q = a + da * (ansicht === 'v' ? 1 : ansicht === 'h' ? -1 : re), yy = y + dy, T0 = vorn ? treffer(2, vz, [q, yy]) : treffer(0, vz, [yy, q]); return vorn ? [q, yy, (T0 ?? vz * 5.6) + vz * ab] : [(T0 ?? vz * 1.25) + vz * ab, yy, q]; };
  const P = [O(-b / 2, -h / 2), O(b / 2, -h / 2), O(b / 2, h / 2), O(-b / 2, h / 2)], tief = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) tief.push(O((i / 8 - 0.5) * b, (j / 4 - 0.5) * h)[k]); const m = tief.sort((x, z) => (x - z) * vz).at(-1); if (!vorn || flach) for (const p of P) p[k] = m; else for (const [u, o] of [[0, 1], [3, 2]]) { const w = Math.max(P[u][2] * vz, P[o][2] * vz) * vz; P[u][2] = P[o][2] = w; }
  // Blick von außen: rechts = Blickrichtung × oben. Front (Blick −z): rechts = +x … also u wächst mit +x
  vier(P, [uvIn(zelle, 0, 1), uvIn(zelle, 1, 1), uvIn(zelle, 1, 0), uvIn(zelle, 0, 0)], [1, 1, 1]);
}
tafelAuf('ziel', 'v', 0, 2.56, 1.86, 0.25); tafelAuf('nr', 'h', -0.62, 2.18, 0.42, 0.24); tafelAuf('ziel2', 'l', 2.55, 2.26, 0.9, 0.2); tafelAuf('ziel2', 'r', 3.35, 2.26, 0.9, 0.2);
tafelAuf('schildV', 'v', 0, 0.415, 0.46, 0.12, 0.006, true); tafelAuf('schildH', 'h', 0, 0.72, 0.52, 0.14, 0.012, true);
tafelAuf('tuer', 'r', 4.23, 1.42, 0.32, 0.105); tafelAuf('tuer', 'r', -0.77, 1.42, 0.32, 0.105); tafelAuf('regio', 'l', 1.15, 0.93, 1.3, 0.16); tafelAuf('regio', 'r', 1.15, 0.93, 1.3, 0.16);
// Quader mit gebrochenen Kanten in x (Sitzkissen, Lehnen): Querschnitt in Breite/Höhe achteckig, um die x-Achse geneigt
function platte([x, y, z], b, h, d, neig, r, f, U) {
  const E = GROB ? [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]] : [[-b / 2 + r, -h / 2], [b / 2 - r, -h / 2], [b / 2, -h / 2 + r], [b / 2, h / 2 - r], [b / 2 - r, h / 2], [-b / 2 + r, h / 2], [-b / 2, h / 2 - r], [-b / 2, -h / 2 + r]], c = Math.cos(neig), s = Math.sin(neig), W = (e, t) => [x + e[0], y + e[1] * c - t * s, z + e[1] * s + t * c], T3 = [];
  for (const t of [d / 2, -d / 2]) for (let i = 1; i < E.length - 1; i++) T3.push(t > 0 ? [W(E[0], t), W(E[i], t), W(E[i + 1], t)] : [W(E[0], t), W(E[i + 1], t), W(E[i], t)]);
  for (let i = 0; i < E.length; i++) { const a = E[i], q = E[(i + 1) % E.length]; T3.push([W(a, d / 2), W(a, -d / 2), W(q, -d / 2)], [W(a, d / 2), W(q, -d / 2), W(q, d / 2)]); }
  eckig(T3, f, U ? p => uvIn('stoff', 0.5 + (p[0] - x) * 1.7, 0.5 - (p[1] - y + p[2] - z) * 1.4) : null);
}
function rohr(a, b, r, f, n = 6) {
  if (GROB) return;
  const d = norm(minus(b, a)), q = norm(kreuz(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = kreuz(d, q), T3 = []; const p = (o, i) => { const k = i / n * Math.PI * 2; return o.map((v, j) => v + (q[j] * Math.cos(k) + w[j] * Math.sin(k)) * r); };
  for (let i = 0; i < n; i++) T3.push([p(a, i), p(b, i), p(b, i + 1)], [p(a, i), p(b, i + 1), p(a, i + 1)]); const l = T3.map(P => ({ P, f, U: [WEISS, WEISS, WEISS] })); normalen(l, 0.2); haut.push(...l);
}
const GRAU = [0.16, 0.165, 0.175], GELB = [0.75, 0.5, 0.03];
const sitz = (x, y, z) => {   // y: Boden; Blick nach vorn
  platte([x, y + 0.43, z], 0.43, 0.42, 0.075, Math.PI / 2 - 0.06, 0.05, [1, 1, 1], true); platte([x, y + 0.8, z - 0.25], 0.43, 0.68, 0.05, -0.16, 0.07, [1, 1, 1], true); if (GROB) return; platte([x, y + 0.79, z - 0.283], 0.44, 0.7, 0.02, -0.16, 0.07, GRAU, false);
  platte([x, y + 0.2, z - 0.05], 0.08, 0.4, 0.28, 0, 0.01, GRAU, false); rohr([x - 0.15, y + 1.16, z - 0.31], [x + 0.15, y + 1.16, z - 0.31], 0.014, GELB, 5);
};
const S = [[-0.95, 0.77, -5.0], [-0.47, 0.77, -5.0], [0.02, 0.77, -5.0], [-0.95, 0.77, -4.15], [-0.47, 0.77, -4.15], [0.95, 0.77, -3.75], [0.47, 0.77, -3.75], [-0.93, 0.95, -2.62], [0.93, 0.95, -2.62],
  ...[-1.5, -0.72, 0.06, 0.84, 1.62].flatMap(z => [[0.95, 0.29, z], [0.47, 0.29, z]]), [-0.95, 0.29, 1.95], [-0.47, 0.29, 1.95], [-0.93, 0.92, 3.15], [0.93, 0.92, 3.15], [-0.95, 0.29, -1.62], [-0.47, 0.29, -1.62]];
for (const s of S) sitz(...s);
for (const [x, z] of [[-0.25, -3.6], [0.24, -3.4], [-0.25, -1.95], [0.24, -1.85], [-0.3, -1.08], [0.24, -0.3], [-0.3, 0.27], [0.24, 1.25], [-0.25, 1.6], [0.24, 2.4], [-0.6, 3.75], [-0.62, 2.45], [0.6, 2.45]]) rohr([x, 0.29, z], [x, 2.6, z], 0.017, GELB);
for (const x of [-0.27, 0.26]) rohr([x, 2.12, -3.7], [x, 2.12, 3.6], 0.016, GELB); rohr([-1.12, 1.15, 0.35], [-1.12, 1.15, 1.6], 0.016, GELB);
// Fahrscheinautomat und Trennscheibe am Fahrerplatz
platte([-0.05, 0.95, 4.55], 0.3, 0.5, 0.24, 0, 0.03, [0.12, 0.13, 0.14], false); platte([-0.05, 0.5, 4.55], 0.12, 0.42, 0.12, 0, 0.01, GRAU, false);

// ---- Räder: Reifen schwarz, Felge hell; vereinfacht
const REIFEN = new Set(['Material.036', 'Material.034']), radNetz = {};
for (const [k, l] of Object.entries(raeder)) {
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const t of l) for (const p of t.P) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], p[i]); b[i] = Math.max(b[i], p[i]); }
  const c = a.map((v, i) => (v + b[i]) / 2), teil = (ist, f) => { const n = {}; for (const t of l) if (REIFEN.has(t.m) === ist) (n[t.n] ??= []).push({ P: t.P.map(p => minus(p, c)) }); const r = Object.values(n).flatMap(x => { const v = vereinfachen(x, GROB ? 0.035 : f, false).map(P => ({ P })); normalen(v, 0.7); return v; }); for (const t of r) t.U = [[0, 0], [0, 0], [0, 0]]; return r; };
  radNetz[k] = { c, r: b.map((v, i) => (v - a[i]) / 2), reifen: teil(true, 0.006), felge: teil(false, 0.007) };
  console.log(`${k}: Mitte ${c.map(v => v.toFixed(2))}, Radius ${radNetz[k].r[1].toFixed(2)}, Reifen ${radNetz[k].reifen.length}, Felge ${radNetz[k].felge.length}`);
}

// ---- Datei schreiben
const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('bus'); doc.createExtension(EXTTextureWebP).setRequired(true);
const tex = (name, daten) => doc.createTexture(name).setMimeType('image/webp').setImage(daten), stoff = (name, r, m) => doc.createMaterial(name).setRoughnessFactor(r).setMetallicFactor(m).setDoubleSided(true);
const MAT = { karosserie: stoff('karosserie', 0.42, 0.05).setBaseColorTexture(tex('bus', GROB ? await sharp(await bild()).resize(1024).webp({ quality: 82 }).toBuffer() : await bild())), glas: stoff('glas', 0.06, 0.1).setBaseColorTexture(tex('busglas', await glasBild())).setAlphaMode('BLEND'), reifen: stoff('reifen', 0.92, 0).setBaseColorFactor([0.03, 0.03, 0.031, 1]), felge: stoff('felge', 0.5, 0.35).setBaseColorFactor([0.42, 0.42, 0.43, 1]) };
function netz(name, liste, mat, farbig) {
  const id = new Map(), p = [], n = [], u = [], f = [], ix = []; for (const t of liste) for (let i = 0; i < 3; i++) { const s = [...t.P[i].map(v => Math.round(v * 1e4)), ...t.N[i].map(v => Math.round(v * 60)), ...t.U[i].map(v => Math.round(v * 4096)), ...(farbig ? t.f.map(v => Math.round(v * 255)) : [])].join(); let k = id.get(s); if (k === undefined) { id.set(s, k = p.length / 3); p.push(...t.P[i]); n.push(...t.N[i]); u.push(...t.U[i]); if (farbig) f.push(...t.f, 1); } ix.push(k); }
  const acc = (typ, a) => doc.createAccessor().setType(typ).setArray(a).setBuffer(buf), pr = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(ix))).setAttribute('POSITION', acc('VEC3', new Float32Array(p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(n)));
  if (mat.getBaseColorTexture()) pr.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(u))); if (farbig) pr.setAttribute('COLOR_0', acc('VEC4', new Float32Array(f)));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr));
}
szene.addChild(netz('karosserie', haut, MAT.karosserie, true)).addChild(netz('glas', glas, MAT.glas, false));
for (const [k, r] of Object.entries(radNetz)) { const h = doc.createNode(k).setTranslation(r.c); h.addChild(netz(k + '_reifen', r.reifen, MAT.reifen, false)).addChild(netz(k + '_felge', r.felge, MAT.felge, false)); szene.addChild(h); }
await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(ZIEL, doc); const nR = Object.values(radNetz).reduce((a, r) => a + r.reifen.length + r.felge.length, 0);
console.log(`Karosserie ${haut.length}, Glas ${glas.length}, Räder ${nR} → zusammen ${haut.length + glas.length + nR} Dreiecke, ${Math.round(fs.statSync(ZIEL).size / 1024)} KB`);
