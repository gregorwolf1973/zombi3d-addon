// 21.12. Gregor: „Die Decke im Safehouse echter gestalten, ggf. hohe Halle?“ – Königsdorf: Das Safehouse ist der Hangar des Segelflugplatzes. Bis 0.99.362 hing innen eine
// flache graue Platte auf 2,6 m. Jetzt sieht man das echte Satteldach (First 6 m, Traufe 2,7 bzw. 4,4 m) von unten: Trapezblech, Pfetten, Stahlrahmen aus I-Trägern mit
// Stützen, Windverbände, Lichtplatten, Hallenstrahler; dazu Betonboden und Blechwände über der Brüstung. Nur Darstellung – Kollision und Spielbetrieb bleiben gleich.
import * as THREE from 'three';
import { imPolygon } from '../gemeinsam/kollision.mjs';

// Dach aus welt_koenigsdorf/kacheln/h_1_2.bin: Querachse e (Gefälle), Lage des Firsts auf ihr, Firsthöhe über NN des Spiels, Neigung (10°)
const KOENIGSDORF = { e: [0.98974, 0.14286], s: -333.28, first: 4.4424, neigung: 0.175, lampen: [-9, -1.5, 6] };
let DACH = KOENIGSDORF;   // das Dach der Halle dieser Welt (es gibt immer nur eine)
// 25.12. Gregor: „Das Safehouse in Kertsch hat auch keine Decke“ – dort galten die Maße aus Königsdorf, das Dach lag weit neben der Halle. Rechteckige Hallen rechnen ihr
// Dach jetzt aus dem eigenen Umriss: fast flach (2 % Gefälle), Binder über die kurze Seite, Oberkante = Außenhaut (hoch: Dachhöhe über NN des Spiels).
function rechteckDach(ring, hoch) {
  const [a, b, c] = ring, l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), e = l1 < l2 ? [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1] : [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
  const mx = ring.reduce((s, p) => s + p[0], 0) / 4, mz = ring.reduce((s, p) => s + p[1], 0) / 4, q = Math.min(l1, l2) / 2; return { e, s: mx * e[0] + mz * e[1], first: hoch, neigung: 0.02, lampen: [-0.6 * q, 0, 0.6 * q] };
}
const HAUT = 0.15, PFETTE = 0.14, TRAEGER = 0.34, WAND_H = 2.6;   // Dachblech so weit unter der Außenhaut, Höhen von Pfette und Rahmenträger, Unterkante der Blechwand
const STAHL = [0.5, 0.53, 0.55], ZINK = [0.66, 0.68, 0.69], HELL = [0.86, 0.87, 0.86], DUNKEL = [0.13, 0.14, 0.15];

const zuST = (x, z) => [x * DACH.e[0] + z * DACH.e[1], -x * DACH.e[1] + z * DACH.e[0]];
const zuXZ = (s, t) => [s * DACH.e[0] - t * DACH.e[1], s * DACH.e[1] + t * DACH.e[0]];
export const blechHoehe = (x, z) => DACH.first - HAUT - DACH.neigung * Math.abs(zuST(x, z)[0] - DACH.s);

export function hangarVorbereiten(plan, info = null) {   // info: Eintrag aus haeuser_info.json (zg Gelände, hf Höhe der Außenwand)
  if (!plan?.hangar || plan.hangarHalle) return; DACH = plan.ring.length === 4 && info?.hf ? rechteckDach(plan.ring, info.zg + info.hf - 0.02) : KOENIGSDORF;
  plan.hangarHalle = true; plan.raumH = plan.huelleH = Math.round((DACH.first - plan.yf) * 100) / 100;
}

// Strecken, auf denen die Linie (fest: s oder t) im Umriss liegt
function strecken(ring, punkt, von, bis, schritt = 0.05) {
  const aus = []; let a = null, q = null;
  for (let k = von; k <= bis + schritt; k += schritt) { if (k <= bis && imPolygon(ring, ...punkt(k))) { a ??= k; q = k; } else if (a !== null) { if (q - a > 0.6) aus.push([a, q]); a = null; } }
  return aus;
}
class Netz {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  viereck(a, b, c, d, n, f, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.dreieck(a, b, c, n, f, [uv[0], uv[1], uv[2]]); this.dreieck(a, c, d, n, f, [uv[0], uv[2], uv[3]]); }
  dreieck(a, b, c, n, f, uv) {   // Umlaufsinn nach der Normale
    const k = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const gut = k[0] * n[0] + k[1] * n[1] + k[2] * n[2] >= 0;
    for (const i of gut ? [0, 1, 2] : [0, 2, 1]) { this.p.push(...[a, b, c][i]); this.n.push(...n); this.c.push(...f); this.u.push(...uv[i]); }
  }
  // Quader von P nach Q (Mitte), Breite b waagerecht quer dazu, Höhe h
  stab(P, Q, b, h, f) {
    const d = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], L = Math.hypot(...d); if (L < 1e-3) return; const z = d.map(v => v / L);
    let x = Math.abs(z[1]) > 0.95 ? [DACH.e[0], 0, DACH.e[1]] : [z[2], 0, -z[0]]; const lx = Math.hypot(...x); x = x.map(v => v / lx);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], E = (o, i, j) => o.map((v, k) => v + x[k] * i * b / 2 + y[k] * j * h / 2);
    for (const [v, w, n] of [[[-1, 1], [1, 1], y], [[1, -1], [-1, -1], y.map(q => -q)], [[1, 1], [1, -1], x], [[-1, -1], [-1, 1], x.map(q => -q)]]) this.viereck(E(P, ...v), E(P, ...w), E(Q, ...w), E(Q, ...v), n, f);
    this.viereck(E(P, -1, -1), E(P, 1, -1), E(P, 1, 1), E(P, -1, 1), z.map(q => -q), f); this.viereck(E(Q, -1, -1), E(Q, 1, -1), E(Q, 1, 1), E(Q, -1, 1), z, f);
  }
  // I-Träger: zwei Flansche und Steg; auf: Richtung der Trägerhöhe
  traeger(P, Q, hoch, breit, f, auf = [0, 1, 0]) {
    const v = (o, k) => o.map((q, i) => q + auf[i] * k), H = hoch / 2 - 0.012;
    if (auf[1]) { this.stab(v(P, H), v(Q, H), breit, 0.024, f); this.stab(v(P, -H), v(Q, -H), breit, 0.024, f); this.stab(P, Q, 0.014, hoch - 0.04, f.map(q => q * 0.9)); return; }
    for (const k of [H, -H]) this.stab(v(P, k), v(Q, k), 0.024, breit, f); this.stab(P, Q, hoch - 0.04, 0.014, f.map(q => q * 0.9));   // Stütze: Höhe längs e
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
// Umriss (s, t) an der Geraden s = grenze abschneiden (seite −1: s kleiner)
function halb(pts, grenze, seite) {
  const aus = [], in_ = p => (p[0] - grenze) * seite >= 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (in_(p)) aus.push(p); if (in_(p) !== in_(q)) { const k = (grenze - p[0]) / (q[0] - p[0]); aus.push([grenze, p[1] + (q[1] - p[1]) * k]); } });
  return aus;
}
function blechTextur() {   // Trapezblech: eine Sicke = eine Kachel (0,25 m), dazu Stöße und etwas Schmutz über 16 Sicken
  const N = 16, B = 32, c = document.createElement('canvas'); c.width = N * B; c.height = 512; const g = c.getContext('2d'); let s = 11; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) for (let x = 0; x < B; x++) { const u = x / B, v = u < 0.42 ? 222 : u < 0.54 ? 222 - (u - 0.42) / 0.12 * 78 : u < 0.88 ? 176 : 144 + (u - 0.88) / 0.12 * 104; g.fillStyle = `rgb(${v},${v + 1},${v})`; g.fillRect(i * B + x, 0, 1, 512); }
  for (let i = 0; i < 26; i++) { const x = z() * c.width, w = 6 + z() * 40, h = 60 + z() * 300, y = z() * 512, v = g.createLinearGradient(x, y, x, y + h); v.addColorStop(0, `rgba(70,58,42,${0.05 + z() * 0.1})`); v.addColorStop(1, 'rgba(70,58,42,0)'); g.fillStyle = v; g.fillRect(x, y, w, h); }
  g.fillStyle = 'rgba(40,42,44,0.35)'; g.fillRect(0, 0, c.width, 2); g.fillStyle = 'rgba(60,62,64,0.8)'; for (let i = 0; i < N; i++) for (const y of [6, 262]) g.fillRect(i * B + 22, y, 3, 3);   // Stoß, Schrauben
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Lage der Rahmen auf der Firstachse: alle rund 5 m, nie vor Tür oder Fenster
function rahmenLagen(plan, t0, t1) {
  const zu = []; for (const w of plan.waende) if (w.aus) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); for (const o of w.oe ?? []) { const T = o.slice(0, 2).map(u => zuST(w.a[0] + (w.b[0] - w.a[0]) * u / L, w.a[1] + (w.b[1] - w.a[1]) * u / L)[1]).sort((a, b) => a - b); if (T[1] - T[0] > 0.8) zu.push([T[0] - 0.35, T[1] + 0.35]); } }
  const n = Math.max(2, Math.round((t1 - t0) / 5)), aus = [];
  for (let i = 0; i <= n; i++) { const soll = t0 + (t1 - t0) * i / n; for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5]) { const t = soll + d; if (t >= t0 && t <= t1 && !zu.some(([a, b]) => t > a && t < b)) { aus.push(t); break; } } }
  return aus;
}
export function hangarLampen(plan) {   // Hallenstrahler: je Feld zwei, 5 m neben dem First
  const T = plan.ring.map(p => zuST(...p)[1]), t0 = Math.min(...T) + 0.55, t1 = Math.max(...T) - 0.55, R = rahmenLagen(plan, t0, t1), aus = [];
  for (let i = 0; i + 1 < R.length; i++) for (const d of DACH.lampen) { const [x, z] = zuXZ(DACH.s + d, (R[i] + R[i + 1]) / 2); if (imPolygon(plan.ring, x, z)) aus.push([x, blechHoehe(x, z) - 0.95, z]); }
  return aus;
}

export function hangarBauen(haeuser, plan, add) {
  const M = haeuser.mat, yf = plan.yf, ST = plan.ring.map(p => zuST(...p)), S = ST.map(p => p[0]), T = ST.map(p => p[1]), t0 = Math.min(...T), t1 = Math.max(...T), s0 = Math.min(...S), s1 = Math.max(...S);
  if (!M.hallenblech) {
    M.hallenblech = haeuser.matNeu({ vertexColors: true, map: blechTextur(), emissive: 0x23262a, roughness: 0.6, metalness: 0.15 });
    M.hallenstahl = haeuser.matNeu({ vertexColors: true, emissive: 0x15171a, roughness: 0.55, metalness: 0.25 });
    M.lichtplatte = haeuser.matNeu({ color: 0xb8c4c8, emissive: 0xdfeaf2, emissiveIntensity: 1, roughness: 0.5 });
    M.hallenlampe = haeuser.matNeu({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 2.2 });
  }
  const P = (s, t, unter = 0) => { const [x, z] = zuXZ(s, t); return [x, blechHoehe(x, z) - unter, z]; };
  // Dachblech: zwei Flächen, Sicken vom First zur Traufe
  const blech = new Netz();
  for (const seite of [-1, 1]) {
    const pts = halb(ST, DACH.s, seite), n = [seite * DACH.neigung * -DACH.e[0], -1, seite * DACH.neigung * -DACH.e[1]], l = Math.hypot(...n), N = n.map(v => v / l);
    for (const tri of THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(...p)), [])) blech.dreieck(...tri.map(i => P(...pts[i])), N, HELL, tri.map(i => [pts[i][1] / 4, (pts[i][0] - DACH.s) / 6]));
  }
  // Blechwände über der gemauerten Brüstung (2,6 m) bis unters Dach, an den Giebeln mit Knick am First
  const stahl = new Netz();
  for (const w of plan.waende) {
    if (!w.aus) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L; let nx = -uz, nz = ux;
    if (!imPolygon(plan.ring, w.a[0] + ux * L / 2 + nx * 0.6, w.a[1] + uz * L / 2 + nz * 0.6)) { nx = -nx; nz = -nz; }
    const o = w.d / 2 + 0.005, X = (u, y, ab = o) => [w.a[0] + ux * u + nx * ab, y, w.a[1] + uz * u + nz * ab], sa = zuST(w.a[0] + nx * o, w.a[1] + nz * o)[0], sb = zuST(w.b[0] + nx * o, w.b[1] + nz * o)[0];
    const innenecke = u => imPolygon(plan.ring, ...[0, 2].map(i => X(u, 0, 0.3)[i])) ? w.d / 2 + 0.02 : 0;   // an einspringenden Ecken verlängern, sonst klafft dort ein Spalt nach draußen
    const U = [-innenecke(-0.3), L + innenecke(L + 0.3)]; if ((sa - DACH.s) * (sb - DACH.s) < 0) U.splice(1, 0, L * (DACH.s - sa) / (sb - sa));
    for (let i = 0; i + 1 < U.length; i++) {
      const [a, b] = [U[i], U[i + 1]], pa = X(a, 0), pb = X(b, 0), ya = blechHoehe(pa[0], pa[2]) + 0.03, yb = blechHoehe(pb[0], pb[2]) + 0.03, y0 = yf + WAND_H - 0.03; if (Math.max(ya, yb) < y0 + 0.05) continue;
      blech.viereck(X(a, y0), X(b, y0), X(b, Math.max(y0, yb)), X(a, Math.max(y0, ya)), [nx, 0, nz], [0.8, 0.83, 0.85], [[a / 4, 0], [b / 4, 0], [b / 4, (yb - y0) / 6], [a / 4, (ya - y0) / 6]]);
      if (Math.max(ya, yb) > y0 + 0.2) stahl.stab(X(a, y0 + 0.05, o + 0.04), X(b, y0 + 0.05, o + 0.04), 0.09, 0.12, STAHL);   // Wandriegel
    }
  }
  // Eckpfosten an einspringenden Ecken: deckt den Stoß der Wandbleche ab
  plan.ring.forEach((p, i) => {
    const v = plan.ring.at(i - 1), n = plan.ring[(i + 1) % plan.ring.length], l1 = Math.hypot(p[0] - v[0], p[1] - v[1]), l2 = Math.hypot(n[0] - p[0], n[1] - p[1]), a = [(p[0] - v[0]) / l1, (p[1] - v[1]) / l1], b = [(n[0] - p[0]) / l2, (n[1] - p[1]) / l2];
    if (Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.4 || !imPolygon(plan.ring, p[0] + (a[0] - b[0]) * 0.3, p[1] + (a[1] - b[1]) * 0.3)) return;
    const y = blechHoehe(...p) - 0.02; if (y > yf + WAND_H) stahl.stab([p[0], yf + WAND_H - 0.03, p[1]], [p[0], y, p[1]], 0.38, 0.38, STAHL);
  });
  // Pfetten längs, Rahmen quer
  for (let s = DACH.s - Math.ceil((DACH.s - s0) / 1.9) * 1.9 + 0.95; s < s1; s += 1.9) for (const [a, b] of strecken(plan.ring, t => zuXZ(s, t), t0, t1)) stahl.stab(P(s, a, PFETTE / 2), P(s, b, PFETTE / 2), 0.07, PFETTE, ZINK);
  const R = rahmenLagen(plan, t0 + 0.55, t1 - 0.55), tief = PFETTE + TRAEGER / 2;
  for (const t of R) for (const [a, b] of strecken(plan.ring, s => zuXZ(s, t), s0, s1)) {
    const A = a + 0.32, B = b - 0.32, K = A < DACH.s && B > DACH.s ? [A, DACH.s, B] : [A, B];
    for (let i = 0; i + 1 < K.length; i++) stahl.traeger(P(K[i], t, tief), P(K[i + 1], t, tief), TRAEGER, 0.18, STAHL);
    for (const [s, r] of [[A, 1], [B, -1]]) {   // Stütze mit Fußplatte, Voute zum Träger
      const q = P(s + r * 0.14, t, tief), [x, , z] = q; stahl.traeger([x, yf, z], [x, q[1], z], 0.28, 0.18, STAHL, [DACH.e[0], 0, DACH.e[1]]);
      stahl.stab([x, yf + 0.01, z], [x, yf + 0.03, z], 0.4, 0.4, DUNKEL); if (q[1] - yf > 3) stahl.stab([x, q[1] - 0.75, z], P(s + r * 1.1, t, tief + TRAEGER / 2), 0.1, 0.08, STAHL);
    }
    if (K.length === 3) stahl.stab(P(DACH.s - 0.35, t, tief + 0.16), P(DACH.s + 0.35, t, tief + 0.16), 0.2, 0.1, STAHL);   // Firststoß
  }
  // Windverbände (Rundstahl) in den Endfeldern
  for (const [i, k] of [[0, 1], [R.length - 2, R.length - 1]]) for (const [a, b] of [[DACH.s - 9, DACH.s - 0.6], [DACH.s + 0.6, DACH.s + 7.5]]) {
    const ok = [a, b].every(s => [R[i], R[k]].every(t => imPolygon(plan.ring, ...zuXZ(s, t)))); if (!ok) continue;
    stahl.stab(P(a, R[i], 0.2), P(b, R[k], 0.2), 0.025, 0.025, DUNKEL); stahl.stab(P(b, R[i], 0.2), P(a, R[k], 0.2), 0.025, 0.025, DUNKEL);
  }
  // Lichtplatten im Dach (tags hell, nachts dunkel: lichtplattenHell) und Hallenstrahler
  const platte = new Netz(), lampe = new Netz(), W = [1, 1, 1];
  for (let i = 0; i + 1 < R.length; i++) for (const [a, b] of [[DACH.s - 7.6, DACH.s - 1.0], [DACH.s + 1.0, DACH.s + 6.7]]) {
    const m = (R[i] + R[i + 1]) / 2, n = [0, -1, 0]; if (![a, b].every(s => imPolygon(plan.ring, ...zuXZ(s, m - 0.5)) && imPolygon(plan.ring, ...zuXZ(s, m + 0.5)))) continue;
    platte.viereck(P(a, m - 0.5, 0.012), P(b, m - 0.5, 0.012), P(b, m + 0.5, 0.012), P(a, m + 0.5, 0.012), n, W);
  }
  for (const [x, y, z] of hangarLampen(plan)) {
    stahl.stab([x, y + 0.2, z], [x, blechHoehe(x, z), z], 0.012, 0.012, DUNKEL); stahl.stab([x, y + 0.08, z], [x, y + 0.24, z], 0.16, 0.16, DUNKEL); stahl.stab([x, y, z], [x, y + 0.08, z], 0.44, 0.44, [0.2, 0.21, 0.22]);
    lampe.viereck([x - 0.19, y - 0.004, z - 0.19], [x + 0.19, y - 0.004, z - 0.19], [x + 0.19, y - 0.004, z + 0.19], [x - 0.19, y - 0.004, z + 0.19], [0, -1, 0], W);
  }
  add('decke', blech.geo(), M.hallenblech); add('stahl', stahl.geo(), M.hallenstahl); if (platte.p.length) add('lichtplatten', platte.geo(), M.lichtplatte); if (lampe.p.length) add('hallenlampen', lampe.geo(), M.hallenlampe);
}
export function lichtplattenHell(mat, nacht) { if (mat) mat.emissiveIntensity = 0.02 + 0.98 * (1 - Math.min(1, Math.max(0, nacht))); }
