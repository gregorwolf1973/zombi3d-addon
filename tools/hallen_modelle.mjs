// 0.99.49 (Gregor 8.12.: „Keine Holzkisten oder Regale, alles Kunststoff oder Metall“): Ausstattung der Instandsetzungshallen und des Depots, selbst gebaut aus Quadern
// und Prismen mit Eckfarben (keine Texturen, keine fremden Modelle, keine Lizenzfragen). Maße wie in echt (Gitterbox 1,24 × 0,84 × 0,97 m, KLT 600 × 400 mm, Palettenregal
// mit blauen Rahmen und orangen Traversen); Vorderseite +z, Ursprung Mitte/Boden. Ausgabe: zombi3d/client/modelle/innen/<name>.glb
// Aufruf: node tools/hallen_modelle.mjs
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { KL, ECK_FAKTOR } from '../zombi3d/gemeinsam/moebelstoffe.mjs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/innen');
const hex = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
// Stoffklasse je Farbe (client/moebelmaterial.mjs): Lack mit eigener Farbe (Kratzer, Rost), Kunststoff glatt, Gummi dunkel
const KUNSTSTOFF = new Set(['klt', 'kltgrau', 'weiss', 'schwarz']), GUMMI = new Set(['gummi']);
const FARBE = { blau: '#2b5fa8', orange: '#e2701c', stahl: '#8d949a', dunkel: '#3a3e42', zink: '#a9b0b4', schwarz: '#1c1d1f', rot: '#b8231f', gelb: '#e8b51c', grau: '#c8c8c2',
  klt: '#2563b8', kltgrau: '#7d8288', oliv: '#59604a', olivd: '#41473a', weiss: '#e6e6df', gummi: '#202020', motor: '#4a5240', taubenblau: '#6c7e8e' };

function modell() {
  const P = [], N = [], C = [], I = [], K = []; let kl = KL.eigen_lack;
  const quad = (a, b, c, d, n, col) => { const o = P.length / 3; for (const p of [a, b, c, d]) { P.push(...p); N.push(...n); C.push(...col.map(v => v * ECK_FAKTOR), 1); K.push(kl); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const klasse = f => { kl = GUMMI.has(f) ? KL.kunststoff : KUNSTSTOFF.has(f) ? KL.eigen_glanz : KL.eigen_lack; };
  const m = {
    // Quader von (x0, y0, z0) bis (x1, y1, z1)
    q(x0, y0, z0, x1, y1, z1, farbe) {
      const c = hex(FARBE[farbe] ?? farbe); klasse(farbe);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c);
      return m;
    },
    // Prisma mit n Ecken um die Achse 'y' (stehend) oder 'x' (liegend), Mitte (cx, cy, cz), Radius r, Länge L
    rund(cx, cy, cz, r, L, farbe, achse = 'y', n = 10) {
      klasse(farbe); const c = hex(FARBE[farbe] ?? farbe), pt = (w, s) => { const a = Math.cos(w) * r, b = Math.sin(w) * r; return achse === 'y' ? [cx + a, cy + s * L / 2, cz + b] : [cx + s * L / 2, cy + a, cz + b]; };
      const nr = w => achse === 'y' ? [Math.cos(w), 0, Math.sin(w)] : [0, Math.cos(w), Math.sin(w)], ax = achse === 'y' ? [0, 1, 0] : [1, 0, 0];
      for (let i = 0; i < n; i++) { const w0 = i / n * Math.PI * 2, w1 = (i + 1) / n * Math.PI * 2; quad(pt(w1, -1), pt(w0, -1), pt(w0, 1), pt(w1, 1), nr((w0 + w1) / 2), c); }
      const deckel = s => { const mi = achse === 'y' ? [cx, cy + s * L / 2, cz] : [cx + s * L / 2, cy, cz], o = P.length / 3; P.push(...mi); N.push(...ax.map(v => v * s)); C.push(...c.map(v => v * ECK_FAKTOR), 1); K.push(kl); for (let i = 0; i < n; i++) { P.push(...pt(i / n * Math.PI * 2, s)); N.push(...ax.map(v => v * s)); C.push(...c.map(v => v * ECK_FAKTOR), 1); K.push(kl); } for (let i = 0; i < n; i++) { const a = o + 1 + i, b = o + 1 + (i + 1) % n; if ((s > 0) === (achse === 'y')) I.push(o, b, a); else I.push(o, a, b); } };
      deckel(1); deckel(-1); return m;
    },
    P, N, C, I, K,
  };
  return m;
}

const MODELLE = {
  // Palettenregal 2,7 × 1,1 × 4,5 m: blaue Rahmen, orange Traversen auf 3 Ebenen, Gitterroste; Inhalt je Variante
  stahlregal: m => regal(m, ['gitterbox', 'klt', 'fass']),
  stahlregal_b: m => regal(m, ['klt', 'gitterbox', 'klt']),
  stahlregal_c: m => regal(m, ['fass', 'leer', 'gitterbox']),
  gitterbox: m => gitterbox(m, 0, 0, 0),
  klt_stapel: m => { m.q(-0.6, 0, -0.4, 0.6, 0.15, 0.4, 'schwarz'); for (let e = 0; e < 4; e++) for (const [x, z] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) klt(m, x, 0.15 + e * 0.28, z, (e + (x > 0 ? 1 : 0)) % 3 ? 'klt' : 'kltgrau'); },
  werkzeugwagen: m => { m.q(-0.42, 0.12, -0.23, 0.42, 0.95, 0.23, 'rot'); for (let i = 0; i < 5; i++) m.q(-0.4, 0.2 + i * 0.15, 0.23, 0.4, 0.21 + i * 0.15, 0.235, 'dunkel'); m.q(-0.44, 0.95, -0.25, 0.44, 0.99, 0.25, 'gummi'); m.q(-0.48, 0.85, -0.04, -0.44, 0.88, 0.04, 'zink');
    for (const x of [-0.35, 0.35]) for (const z of [-0.17, 0.17]) m.rund(x, 0.06, z, 0.06, 0.04, 'schwarz', 'x', 8); },
  werkbank_stahl: m => { for (const x of [-0.95, 0.95]) for (const z of [-0.35, 0.35]) m.q(x - 0.03, 0, z - 0.03, x + 0.03, 0.86, z + 0.03, 'stahl');
    m.q(-1, 0.86, -0.4, 1, 0.9, 0.4, 'zink'); m.q(0.35, 0.25, -0.38, 0.95, 0.84, 0.38, 'blau'); for (let i = 0; i < 4; i++) m.q(0.37, 0.32 + i * 0.13, 0.38, 0.93, 0.33 + i * 0.13, 0.385, 'dunkel');
    m.q(-0.98, 0.15, -0.38, 0.98, 0.18, 0.38, 'stahl'); m.q(-1, 0.9, -0.4, 1, 1.9, -0.37, 'taubenblau');   // Lochwand
    for (let i = 0; i < 6; i++) m.q(-0.85 + i * 0.3, 1.25 + (i % 2) * 0.2, -0.37, -0.8 + i * 0.3, 1.6 + (i % 3) * 0.1, -0.33, 'dunkel'); },
  schaltschrank: m => { m.q(-0.4, 0.1, -0.2, 0.4, 2.0, 0.2, 'grau'); m.q(-0.4, 0, -0.2, 0.4, 0.1, 0.2, 'dunkel'); m.q(-0.005, 0.15, 0.2, 0.005, 1.95, 0.205, 'dunkel'); m.q(0.25, 1.0, 0.2, 0.28, 1.15, 0.23, 'schwarz');
    m.q(-0.3, 1.6, 0.2, -0.1, 1.8, 0.21, 'gelb'); m.rund(0, 2.06, 0, 0.05, 0.12, 'rot', 'y', 8); },
  spind_stahl: m => { m.q(-0.45, 0.08, -0.25, 0.45, 1.9, 0.25, 'taubenblau'); m.q(-0.45, 0, -0.25, 0.45, 0.08, 0.25, 'dunkel');
    for (const x of [-0.15, 0.15]) m.q(x - 0.005, 0.1, 0.25, x + 0.005, 1.88, 0.255, 'dunkel'); for (const x of [-0.3, 0, 0.3]) { for (let i = 0; i < 4; i++) m.q(x - 0.08, 1.6 + i * 0.05, 0.25, x + 0.08, 1.62 + i * 0.05, 0.256, 'dunkel'); m.q(x + 0.08, 1.0, 0.25, x + 0.11, 1.1, 0.27, 'schwarz'); } },
  stahlfass: m => fass(m, 0, 0, 0, 'blau'),
  ibc: m => { m.q(-0.6, 0, -0.5, 0.6, 0.15, 0.5, 'dunkel'); m.q(-0.55, 0.15, -0.45, 0.55, 1.1, 0.45, 'weiss'); m.rund(0, 1.13, 0, 0.12, 0.06, 'dunkel', 'y', 8); m.q(-0.08, 0.2, 0.45, 0.08, 0.32, 0.55, 'dunkel');
    for (let i = 0; i <= 4; i++) { const x = -0.58 + i * 0.29; m.q(x - 0.012, 0.15, 0.47, x + 0.012, 1.13, 0.49, 'zink'); m.q(x - 0.012, 0.15, -0.49, x + 0.012, 1.13, -0.47, 'zink'); }
    for (let i = 0; i <= 3; i++) { const y = 0.2 + i * 0.3; m.q(-0.59, y, 0.47, 0.59, y + 0.025, 0.49, 'zink'); m.q(-0.59, y, -0.49, 0.59, y + 0.025, -0.47, 'zink'); m.q(-0.59, y, -0.49, -0.57, y + 0.025, 0.49, 'zink'); m.q(0.57, y, -0.49, 0.59, y + 0.025, 0.49, 'zink'); } },
  // Arbeitsbühne 6 × 2 m, Rost auf 1,6 m, gelbes Geländer, Treppe vorn links
  arbeitsbuehne: m => { for (const x of [-2.9, 0, 2.9]) for (const z of [-0.9, 0.9]) m.q(x - 0.05, 0, z - 0.05, x + 0.05, 1.6, z + 0.05, 'stahl');
    m.q(-3, 1.55, -1, 3, 1.62, 1, 'zink'); for (let i = 0; i < 12; i++) m.q(-2.95 + i * 0.5, 1.62, -0.98, -2.93 + i * 0.5, 1.625, 0.98, 'dunkel');
    for (const z of [-0.97, 0.97]) { m.q(-3, 2.66, z - 0.025, 3, 2.71, z + 0.025, 'gelb'); m.q(-3, 2.15, z - 0.015, 3, 2.18, z + 0.015, 'gelb'); for (const x of [-2.97, -1.5, 0, 1.5, 2.97]) m.q(x - 0.025, 1.62, z - 0.025, x + 0.025, 2.71, z + 0.025, 'gelb'); }
    for (const x of [-2.97, 2.97]) m.q(x - 0.025, 2.66, -1, x + 0.025, 2.71, 1, 'gelb');
    for (let i = 0; i < 8; i++) m.q(-3.8 + i * 0.1, i * 0.2, 0.3, -3.5 + i * 0.1, i * 0.2 + 0.05, 0.95, 'zink'); },
  // Turmbock: gelber Stahlrahmen, auf dem ein abgehobener Turm steht (Turm zeichnet client/innenhaus.mjs)
  turmbock: m => { for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) m.q(x - 0.1, 0, z - 0.1, x + 0.1, 1.0, z + 0.1, 'gelb');
    for (const z of [-1.3, 1.3]) m.q(-1.4, 0.9, z - 0.1, 1.4, 1.0, z + 0.1, 'gelb'); for (const x of [-1.3, 1.3]) m.q(x - 0.1, 0.9, -1.4, x + 0.1, 1.0, 1.4, 'gelb');
    for (const x of [-1.3, 1.3]) m.q(x - 0.06, 0.25, -1.3, x + 0.06, 0.32, 1.3, 'dunkel'); },
  kettenstapel: m => { for (let e = 0; e < 5; e++) for (let i = 0; i < 8; i++) m.q(-0.8 + i * 0.2, e * 0.12, -0.33, -0.62 + i * 0.2, e * 0.12 + 0.1, 0.33, e % 2 ? 'dunkel' : 'schwarz'); },
  powerpack: m => { m.q(-1.1, 0, -0.8, 1.1, 0.25, 0.8, 'gelb'); m.q(-1.0, 0.25, -0.7, 0.6, 1.25, 0.7, 'motor'); m.q(0.6, 0.3, -0.6, 1.05, 1.05, 0.6, 'dunkel'); m.q(-0.9, 1.25, -0.55, 0.4, 1.4, 0.55, 'olivd');
    for (let i = 0; i < 4; i++) m.rund(-0.7 + i * 0.4, 1.45, 0.3, 0.06, 0.2, 'stahl', 'y', 6); m.rund(-1.05, 0.8, 0, 0.3, 0.12, 'dunkel', 'x', 12); },
  reifenregal: m => { for (const x of [-1.45, 0, 1.45]) for (const z of [-0.35, 0.35]) m.q(x - 0.04, 0, z - 0.04, x + 0.04, 2.0, z + 0.04, 'blau'); for (const y of [0.1, 1.05]) m.q(-1.5, y, -0.4, 1.5, y + 0.08, 0.4, 'orange');
    for (const y of [0.18, 1.13]) for (let i = 0; i < 6; i++) m.rund(-1.25 + i * 0.5, y + 0.42, 0, 0.42, 0.36, 'gummi', 'x', 12); },
  waffenschrank: m => { m.q(-0.5, 0, -0.25, 0.5, 2.0, 0.25, 'olivd'); m.q(-0.004, 0.05, 0.25, 0.004, 1.95, 0.255, 'schwarz'); m.q(0.06, 1.0, 0.25, 0.14, 1.12, 0.28, 'zink'); m.q(-0.35, 1.7, 0.25, -0.1, 1.82, 0.26, 'gelb'); },
  munkisten: m => { m.q(-0.6, 0, -0.4, 0.6, 0.12, 0.4, 'stahl'); for (let e = 0; e < 3; e++) for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const x = -0.45 + i * 0.6, z = -0.27 + j * 0.27, y = 0.12 + e * 0.3;
    m.q(x - 0.27, y, z - 0.12, x + 0.27, y + 0.28, z + 0.12, 'oliv'); m.q(x - 0.27, y + 0.2, z + 0.12, x + 0.27, y + 0.23, z + 0.125, 'gelb'); m.q(x - 0.05, y + 0.28, z - 0.03, x + 0.05, y + 0.3, z + 0.03, 'dunkel'); } },
  waffengestell: m => { for (const x of [-0.98, 0.98]) m.q(x - 0.03, 0, -0.28, x + 0.03, 1.6, 0.28, 'stahl'); m.q(-1, 0.05, -0.3, 1, 0.12, 0.3, 'stahl'); m.q(-1, 1.2, -0.05, 1, 1.25, 0.05, 'stahl');
    for (let i = 0; i < 9; i++) { const x = -0.85 + i * 0.21; m.q(x - 0.025, 0.12, -0.08, x + 0.025, 1.15, 0.0, 'schwarz'); m.q(x - 0.03, 0.12, -0.02, x + 0.03, 0.42, 0.1, 'olivd'); } },
  // Elektro-Gabelstapler 2,5 × 1,2 × 2,2 m, Gabeln vorn (+z)
  stapler: m => { m.q(-0.55, 0.25, -1.2, 0.55, 1.05, 0.55, 'orange'); m.q(-0.5, 0.25, -1.25, 0.5, 1.2, -0.7, 'dunkel'); m.q(-0.35, 1.05, -0.5, 0.35, 1.15, 0.0, 'schwarz');
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.4]) m.q(x - 0.03, 1.05, z - 0.03, x + 0.03, 2.2, z + 0.03, 'dunkel'); m.q(-0.53, 2.15, -0.53, 0.53, 2.2, 0.43, 'dunkel');
    for (const x of [-0.35, 0.35]) m.q(x - 0.05, 0.1, 0.6, x + 0.05, 2.1, 0.68, 'stahl'); m.q(-0.4, 0.1, 0.68, 0.4, 0.75, 0.72, 'dunkel'); for (const x of [-0.3, 0.3]) m.q(x - 0.05, 0.08, 0.72, x + 0.05, 0.13, 1.25, 'stahl');
    for (const x of [-0.5, 0.5]) { m.rund(x * 1.08, 0.27, 0.3, 0.27, 0.2, 'gummi', 'x', 12); m.rund(x * 1.08, 0.2, -0.85, 0.2, 0.18, 'gummi', 'x', 10); } m.q(-0.3, 0.6, -0.1, 0.3, 1.1, 0.1, 'schwarz'); },
  feuerloescher: m => { m.rund(0, 0.3, 0, 0.08, 0.6, 'rot', 'y', 10); m.q(-0.03, 0.6, -0.03, 0.03, 0.68, 0.03, 'schwarz'); m.q(-0.12, 0.65, -0.01, 0.0, 0.67, 0.01, 'schwarz'); },
};
function klt(m, x, y, z, farbe) { m.q(x - 0.29, y, z - 0.19, x + 0.29, y + 0.27, z + 0.19, farbe); m.q(x - 0.27, y + 0.27, z - 0.17, x + 0.27, y + 0.275, z + 0.17, 'dunkel'); m.q(x - 0.08, y + 0.17, z + 0.19, x + 0.08, y + 0.21, z + 0.195, 'dunkel'); }
function fass(m, x, y, z, farbe) { m.rund(x, y + 0.44, z, 0.29, 0.88, farbe, 'y', 12); for (const h of [0.3, 0.6]) m.rund(x, y + h, z, 0.3, 0.03, 'dunkel', 'y', 12); m.rund(x + 0.15, y + 0.89, z, 0.03, 0.02, 'dunkel', 'y', 6); }
function gitterbox(m, x, y, z) {
  const W = 0.62, T = 0.42, H = 0.97;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.q(x + sx * W - 0.03, y, z + sz * T - 0.03, x + sx * W + 0.03, y + H, z + sz * T + 0.03, 'zink');
  m.q(x - W, y + 0.06, z - T, x + W, y + 0.12, z + T, 'zink'); m.q(x - W + 0.03, y + 0.5, z - T + 0.03, x + W - 0.03, y + 0.55, z + T - 0.03, 'dunkel');   // Boden, Inhalt (Teile)
  for (const sz of [-1, 1]) { m.q(x - W, y + H - 0.04, z + sz * T - 0.015, x + W, y + H, z + sz * T + 0.015, 'zink'); for (let i = 1; i < 10; i++) { const xx = x - W + i * 2 * W / 10; m.q(xx - 0.006, y + 0.12, z + sz * T - 0.006, xx + 0.006, y + H, z + sz * T + 0.006, 'zink'); } }
  for (const sx of [-1, 1]) { m.q(x + sx * W - 0.015, y + H - 0.04, z - T, x + sx * W + 0.015, y + H, z + T, 'zink'); for (let i = 1; i < 7; i++) { const zz = z - T + i * 2 * T / 7; m.q(x + sx * W - 0.006, y + 0.12, zz - 0.006, x + sx * W + 0.006, y + H, zz + 0.006, 'zink'); } }
}
function regal(m, inhalt) {
  for (const x of [-1.35, 1.35]) for (const z of [-0.5, 0.5]) m.q(x - 0.05, 0, z - 0.04, x + 0.05, 4.5, z + 0.04, 'blau');
  for (const x of [-1.35, 1.35]) for (let i = 0; i < 9; i++) m.q(x - 0.02, 0.3 + i * 0.5, -0.5, x + 0.02, 0.33 + i * 0.5, 0.5, 'blau');
  [0.15, 1.6, 3.05].forEach((y, e) => {
    for (const z of [-0.5, 0.5]) m.q(-1.35, y, z - 0.03, 1.35, y + 0.12, z + 0.03, 'orange');
    if (e) for (let i = 0; i < 6; i++) m.q(-1.3 + i * 0.5, y + 0.12, -0.5, -1.15 + i * 0.5, y + 0.14, 0.5, 'zink');
    const art = inhalt[e], y0 = y + 0.14;
    if (art === 'gitterbox') { gitterbox(m, -0.66, y0, 0); gitterbox(m, 0.66, y0, 0); }
    else if (art === 'klt') { for (const x of [-1.0, 0.3]) { m.q(x - 0.3, y0, -0.4, x + 0.9, y0 + 0.12, 0.4, 'schwarz'); for (let s = 0; s < 3; s++) for (const [dx, dz] of [[0, -0.2], [0.6, -0.2], [0, 0.2], [0.6, 0.2]]) klt(m, x + dx, y0 + 0.12 + s * 0.28, dz, s % 2 ? 'kltgrau' : 'klt'); } }
    else if (art === 'fass') for (const x of [-0.95, -0.32, 0.32, 0.95]) fass(m, x, y0, 0, x > 0 ? 'blau' : 'rot');
  });
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready;
let summe = 0;
for (const [name, bau] of Object.entries(MODELLE)) {
  const d = new Document(), b = d.createBuffer(), mt = d.createMaterial('metall').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.35).setRoughnessFactor(0.55);
  const m = modell(); bau(m); let ymax = 0.01; for (let i = 1; i < m.P.length; i += 3) ymax = Math.max(ymax, m.P[i]);
  const acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(b);
  const prim = d.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(m.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.N))).setAttribute('COLOR_0', acc('VEC4', new Float32Array(m.C)))
    .setAttribute('_STOFF', acc('VEC2', Uint8Array.from(m.K.flatMap((k, i) => [k, Math.round(255 * Math.max(0, Math.min(1, m.P[i * 3 + 1] / ymax)))]))).setNormalized(true))
    .setIndices(acc('SCALAR', m.P.length / 3 > 65535 ? new Uint32Array(m.I) : new Uint16Array(m.I))).setMaterial(mt);
  const node = d.createNode(name).setMesh(d.createMesh(name).addPrimitive(prim)); d.createScene().addChild(node);
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path.join(DIR, name + '.glb'), d); const gr = (await import('node:fs')).statSync(path.join(DIR, name + '.glb')).size; summe += gr;
  console.log(name, m.I.length / 3, 'Dreiecke', gr, 'Bytes');
}
console.log('zusammen', summe, 'Bytes');
