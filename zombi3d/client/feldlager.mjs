// 0.99.0 Feldlager am Bundeswehr-Stützpunkt: Gruppenzelte (hängende Dachbahnen, hochgerollte Seitenplane, Leinen mit Heringen, Tarnnetz), Feldkochherd auf Einachsanhänger,
// Tische, Munitionskisten, Paletten. Alles wird zu drei Netzen zusammengefasst: 'fest' (Holz, Metall, Kisten), 'stoff' (Zeltbahnen, Sonnensegel; beidseitig, Nähte in der Textur),
// 'netz' (Tarnnetze, Alpha-Textur mit Laub- und Stofffetzen). Eigene Bauteile, keine fremden Modelle. Die Kollision liegt auf dem Server und bleibt unberührt.
import * as THREE from 'three';
import { ART, KEIN_BODEN } from './rauchpool.mjs';
import { feldbettGeometrie } from './feldbett.mjs';

const V = THREE.Vector3, M4 = THREE.Matrix4, PI = Math.PI;
const farbe = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const misch = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dunkler = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rausch = (x, z, ph = 0) => 0.5 + 0.25 * Math.sin(x * 1.7 + z * 0.9 + ph) + 0.15 * Math.sin(x * 3.9 - z * 2.3 + ph * 2.1) + 0.1 * Math.sin(x * 8.1 + z * 6.7 + ph * 0.7);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const laenge = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = laenge(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const F = {
  wand: farbe(0x68723f), dach: farbe(0x5f6939), dachHell: farbe(0x7d8350), schmutz: farbe(0x40382a), innen: farbe(0x1f2017), bodenInnen: farbe(0x4a4a37),
  seil: farbe(0x77735a), stange: farbe(0x3d4033), roll: farbe(0x646c40), band: farbe(0x33342a), tuerRand: farbe(0x6e7549),
  stahl: farbe(0x9a9e98), stahlDunkel: farbe(0x5d615b), metall: farbe(0x2c2f2a), rost: farbe(0x5a4a3b), kueche: farbe(0x4f5a3f), kuecheHell: farbe(0x5d6a4b),
  gummi: farbe(0x1c1d1a), felge: farbe(0x585d4f), holz: farbe(0x8d6b3f), holzDunkel: farbe(0x62492c), holzHell: farbe(0xa88b5a), rinde: farbe(0x5a4430),
  palette: farbe(0xa99c80), kiste: farbe(0x4f5a34), kisteDeckel: farbe(0x5e6a3c), stencil: farbe(0xb9a63a), segel: farbe(0x6d7442), rot: farbe(0x8a2c24), grau: farbe(0x7f857e),
  thermo: farbe(0x5c6840), bett: farbe(0x4d5339), decke: farbe(0x6b6a52), lampeRot: farbe(0x7a1f1b), weiss: farbe(0xcfcbb5),
};

// ---------- Netzbauer: Dreiecke mit Eckfarben, Normalen und Textur-Koordinaten; Matrix-Stapel für gedrehte Bauteile ----------
class Netz {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.M = new M4(); this.N = new THREE.Matrix3(); this.stapel = []; this.tmp = new V(); this.n = 0; }
  push(m) { this.stapel.push(this.M); this.M = this.M.clone().multiply(m); this.N.getNormalMatrix(this.M); }
  pop() { this.M = this.stapel.pop(); this.N.getNormalMatrix(this.M); }
  dreieck(a, b, c, na, nb, nc, ca, cb, cc, uvs = null) {
    const g = kreuz(sub(b, a), sub(c, a)), lg = laenge(g); if (lg < 1e-9) return;
    let P = [a, b, c], N = [na, nb, nc], C = [ca, cb, cc], U = uvs;
    if (g[0] * (na[0] + nb[0] + nc[0]) + g[1] * (na[1] + nb[1] + nc[1]) + g[2] * (na[2] + nb[2] + nc[2]) < 0) { P = [a, c, b]; N = [na, nc, nb]; C = [ca, cc, cb]; if (U) U = [U[0], U[2], U[1]]; }
    const W = [], WN = [];
    for (let k = 0; k < 3; k++) { W.push(new V(P[k][0], P[k][1], P[k][2]).applyMatrix4(this.M)); WN.push(new V(N[k][0], N[k][1], N[k][2]).applyNormalMatrix(this.N).normalize()); }
    const ax = Math.abs(WN[0].x + WN[1].x + WN[2].x), ay = Math.abs(WN[0].y + WN[1].y + WN[2].y), az = Math.abs(WN[0].z + WN[1].z + WN[2].z), S = 0.55;
    for (let k = 0; k < 3; k++) {
      this.pos.push(W[k].x, W[k].y, W[k].z); this.nor.push(WN[k].x, WN[k].y, WN[k].z); this.col.push(C[k][0], C[k][1], C[k][2]);
      if (U) this.uv.push(U[k][0], U[k][1]); else if (ay >= ax && ay >= az) this.uv.push(W[k].x * S, W[k].z * S); else if (ax >= az) this.uv.push(W[k].z * S, W[k].y * S); else this.uv.push(W[k].x * S, W[k].y * S);
    }
    this.n++;
  }
  // fertige Geometrie (ohne Index, mit Eckenfarben) übernehmen
  koerper(geo) { const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, v = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)]; for (let i = 0; i < p.count; i += 3) this.dreieck(v(p, i), v(p, i + 1), v(p, i + 2), v(n, i), v(n, i + 1), v(n, i + 2), v(c, i), v(c, i + 1), v(c, i + 2)); }
  // flache Fläche; innen = Punkt im Körperinneren (Normale zeigt davon weg)
  tri(a, b, c, col, innen = null) {
    let n = norm(kreuz(sub(b, a), sub(c, a)));
    if (innen && n[0] * (a[0] - innen[0]) + n[1] * (a[1] - innen[1]) + n[2] * (a[2] - innen[2]) < 0) n = [-n[0], -n[1], -n[2]];
    const C = Array.isArray(col[0]) ? col : [col, col, col]; this.dreieck(a, b, c, n, n, n, C[0], C[1], C[2]);
  }
  viereck(a, b, c, d, col, innen = null) { const C = Array.isArray(col[0]) ? col : [col, col, col, col]; this.tri(a, b, c, [C[0], C[1], C[2]], innen); this.tri(a, c, d, [C[0], C[2], C[3]], innen); }
  // Quader um (cx, cz), Unterkante y0; Seitenflächen unten etwas dunkler (billiger Schattenfall); w = Drehung um die eigene Hochachse
  quader(cx, y0, cz, sx, sy, sz, col, oben = null, w = 0) {
    if (w) this.push(new M4().makeTranslation(cx, 0, cz).multiply(new M4().makeRotationY(w))), cx = 0, cz = 0;
    const hx = sx / 2, hz = sz / 2, mitte = [cx, y0 + sy / 2, cz], dk = dunkler(col, 0.8);
    const v = [[cx - hx, y0, cz - hz], [cx + hx, y0, cz - hz], [cx + hx, y0, cz + hz], [cx - hx, y0, cz + hz], [cx - hx, y0 + sy, cz - hz], [cx + hx, y0 + sy, cz - hz], [cx + hx, y0 + sy, cz + hz], [cx - hx, y0 + sy, cz + hz]];
    for (const [a, b, c, d] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) this.viereck(v[a], v[b], v[c], v[d], [dk, dk, col, col], mitte);
    this.viereck(v[4], v[5], v[6], v[7], oben ?? col, mitte);
    this.viereck(v[0], v[1], v[2], v[3], dk, mitte);
    if (w) this.pop();
  }
  // Prisma/Kegelstumpf von a nach b (Radius r am Anfang, r2 am Ende), n Seiten, weiche Normalen
  stab(a, b, r, n, col, kappe = true, r2 = r, col2 = null) {
    const ax = sub(b, a), l = laenge(ax); if (l < 1e-6) return; const d = [ax[0] / l, ax[1] / l, ax[2] / l];
    const e1 = norm(kreuz(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = kreuz(d, e1), c2 = col2 ?? col;
    const ring = k => { const w = k / n * 2 * PI, u = [e1[0] * Math.cos(w) + e2[0] * Math.sin(w), e1[1] * Math.cos(w) + e2[1] * Math.sin(w), e1[2] * Math.cos(w) + e2[2] * Math.sin(w)]; return u; };
    const flach = n <= 4, sl = (r - r2) / l;
    for (let k = 0; k < n; k++) {
      const u0 = ring(k), u1 = ring(k + 1), um = ring(k + 0.5), nm = norm([um[0] + d[0] * sl, um[1] + d[1] * sl, um[2] + d[2] * sl]);
      const n0 = flach ? nm : norm([u0[0] + d[0] * sl, u0[1] + d[1] * sl, u0[2] + d[2] * sl]), n1 = flach ? nm : norm([u1[0] + d[0] * sl, u1[1] + d[1] * sl, u1[2] + d[2] * sl]);
      const p0 = [a[0] + u0[0] * r, a[1] + u0[1] * r, a[2] + u0[2] * r], p1 = [a[0] + u1[0] * r, a[1] + u1[1] * r, a[2] + u1[2] * r];
      const q0 = [b[0] + u0[0] * r2, b[1] + u0[1] * r2, b[2] + u0[2] * r2], q1 = [b[0] + u1[0] * r2, b[1] + u1[1] * r2, b[2] + u1[2] * r2];
      this.dreieck(p0, p1, q1, n0, n1, n1, col, col, c2); this.dreieck(p0, q1, q0, n0, n1, n0, col, c2, c2);
      if (kappe) {
        this.dreieck(b, q0, q1, d, d, d, c2, c2, c2);
        if (r > 0) this.dreieck(a, p1, p0, [-d[0], -d[1], -d[2]], [-d[0], -d[1], -d[2]], [-d[0], -d[1], -d[2]], col, col, col);
      }
    }
  }
  zyl(cx, y0, cz, r, h, n, col, kappe = true, r2 = r, col2 = null) { this.stab([cx, y0, cz], [cx, y0 + h, cz], r, n, col, kappe, r2, col2); }
  // Fläche aus nu × nv Feldern: pos(u, v) → [x, y, z], fb(u, v, p) → Farbe; hin = Richtung der Vorderseite; uvf(u, v, p) → Textur-Koordinaten (sonst von der Lage)
  gitter(nu, nv, pos, fb, hin = null, uvf = null) {
    const P = [], Nn = [];
    for (let i = 0; i <= nu; i++) { P.push([]); for (let j = 0; j <= nv; j++) P[i].push(pos(i / nu, j / nv)); }
    const nz = [];
    for (let i = 0; i <= nu; i++) { nz.push([]); for (let j = 0; j <= nv; j++) { const a = sub(P[Math.min(i + 1, nu)][j], P[Math.max(i - 1, 0)][j]), b = sub(P[i][Math.min(j + 1, nv)], P[i][Math.max(j - 1, 0)]); nz[i].push(kreuz(a, b)); } }
    for (let i = 0; i <= nu; i++) { Nn.push([]); for (let j = 0; j <= nv; j++) {
      let n = nz[i][j]; if (laenge(n) < 1e-9) { for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0], [1, 1], [-1, -1]]) { const m = nz[i + di]?.[j + dj]; if (m && laenge(m) > 1e-9) { n = m; break; } } }
      Nn[i].push(norm(n)); } }
    let s = 1; if (hin) { const c = Nn[Math.floor(nu / 2)][Math.floor(nv / 2)]; if (c[0] * hin[0] + c[1] * hin[1] + c[2] * hin[2] < 0) s = -1; }
    const A = (i, j) => ({ p: P[i][j], n: s < 0 ? [-Nn[i][j][0], -Nn[i][j][1], -Nn[i][j][2]] : Nn[i][j], c: fb(i / nu, j / nv, P[i][j]), uv: uvf ? uvf(i / nu, j / nv, P[i][j]) : null });
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = A(i, j), b = A(i + 1, j), c = A(i + 1, j + 1), d = A(i, j + 1);
      this.dreieck(a.p, b.p, c.p, a.n, b.n, c.n, a.c, b.c, c.c, uvf ? [a.uv, b.uv, c.uv] : null); this.dreieck(a.p, c.p, d.p, a.n, c.n, d.n, a.c, c.c, d.c, uvf ? [a.uv, c.uv, d.uv] : null);
    }
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere(); return g;
  }
}

// drei Netze zugleich: f = fest, s = Stoff, n = Tarnnetz
class Lager {
  constructor() { this.f = new Netz(); this.s = new Netz(); this.n = new Netz(); this.rauch = []; }
  lokal(cx, cy, cz, w) { const m = new M4().makeTranslation(cx, cy, cz).multiply(new M4().makeRotationY(w)); this.f.push(m); this.s.push(m); this.n.push(m); }
  pop() { this.f.pop(); this.s.pop(); this.n.pop(); }
  zahl() { return { fest: this.f.n, stoff: this.s.n, netz: this.n.n, summe: this.f.n + this.s.n + this.n.n }; }
}
const lokalPunkt = (cx, cy, cz, w, x, y, z) => [cx + x * Math.cos(w) + z * Math.sin(w), cy + y, cz - x * Math.sin(w) + z * Math.cos(w)];

// ---------- Leine mit Hering ----------
function leine(L, von, nach, hoeheBoden) {
  L.f.stab(von, nach, 0.011, 3, F.seil, false);
  const r = norm(sub(nach, von)), h = [nach[0], hoeheBoden + 0.05, nach[2]];
  L.f.stab(h, [h[0] + r[0] * 0.13, h[1] - 0.2, h[2] + r[2] * 0.13], 0.016, 4, F.metall, true);   // Hering schräg im Boden
  L.f.stab([h[0] - r[0] * 0.02, h[1] + 0.01, h[2] - r[2] * 0.02], [h[0] + r[0] * 0.02, h[1] + 0.01, h[2] + r[2] * 0.02], 0.03, 5, F.metall, true);
}

// ---------- Gruppenzelt ----------
// Mitte (cx, cz), Drehung w, lange Achse = z des Zelts; variante 0: ganze Seite +x hochgerollt, 1: halbe Seite -x, 2: ganze Seite -x, 3: geschlossen
function zelt(L, cx, cy, cz, w, lang, breit, wh, fh, variante, boden, nr, opt = {}) {
  const Fz = opt.pal ? { ...F, ...opt.pal } : F;   // 20.12. Auffanglager: weiße/sandfarbene Zelte, ohne Tarnnetz (opt.pal, opt.ohneNetz)
  const hl = lang / 2, hb = breit / 2, bl = (x, z) => { const p = lokalPunkt(cx, 0, cz, w, x, 0, z); return boden(p[0], p[2]) - cy; };
  L.lokal(cx, cy, cz, w);
  const s = L.s, f = L.f, offen = variante === 3 ? 0 : (variante === 0 ? 1 : -1), halb = variante === 1;
  const o0 = halb ? -hl * 0.05 : -hl + 0.95, o1 = hl - 0.95, ph = nr * 1.7;
  const schmutz = (p, g, wand) => Math.max(0, 1 - glatt(0, wand ? 0.75 : 0.4, p[1] - g));
  const wandFarbe = (p, g, ph2) => { const t = rausch(p[0], p[2], ph2); let c = misch(Fz.wand, dunkler(Fz.wand, 0.88), t); c = misch(c, Fz.schmutz, 0.62 * schmutz(p, g, true)); return misch(c, Fz.dachHell, 0.1 * glatt(0.5, 1, p[1] / wh)); };
  const nahtU = z => (z + 40) / 0.9;
  // Seitenwände (bei offener Seite nur Streifen am Rand und oben die Schürze)
  const wandStueck = (sg, z0, z1, y0f) => {
    const len = z1 - z0; if (len < 0.08) return;
    s.gitter(Math.max(2, Math.round(len / 0.7)), 3, (u, v) => { const z = z0 + len * u, g = bl(sg * hb, z), ya = y0f === null ? g : wh - y0f, bauch = Math.sin(v * PI) * 0.05 * Math.sin(z * 2.3 + sg + ph) * (y0f === null ? 1 : 0.5); return [sg * (hb + bauch), ya + (wh - ya) * v, z]; },
      (u, v, p) => wandFarbe(p, bl(sg * hb, p[2]), ph), [sg, 0, 0], (u, v, p) => [nahtU(p[2]), p[1] / 1.8]);
  };
  for (const sg of [-1, 1]) {
    if (sg !== offen) { wandStueck(sg, -hl, hl, null); continue; }
    wandStueck(sg, -hl, o0, null); wandStueck(sg, o1, hl, null); wandStueck(sg, o0, o1, 0.26);
    // hochgerollte Plane: Rolle mit Bändern, Innenseite der Rollenenden dunkel
    const yr = wh - 0.36, xr = sg * (hb + 0.07);
    f.stab([xr, yr, o0 + 0.02], [xr, yr, o1 - 0.02], 0.13, 10, Fz.roll, true, 0.13, dunkler(Fz.roll, 0.55));
    for (let k = 0; k < 4; k++) { const z = o0 + (o1 - o0) * (0.1 + k * 0.27); f.stab([xr, yr, z - 0.025], [xr, yr, z + 0.025], 0.142, 10, Fz.band, false); }
    f.stab([xr, yr, o0 - 0.01], [xr, yr, o0 + 0.05], 0.1, 10, Fz.innen, true);
    f.stab([xr, yr, o1 - 0.05], [xr, yr, o1 + 0.01], 0.1, 10, Fz.innen, true);
    // Innenraum: dunkle Bodenplane, Rückwand wird von innen sichtbar, Feldbetten und ein Tisch
    s.gitter(3, Math.max(3, Math.round(lang / 1.3)), (u, v) => { const x = -hb + 0.15 + (breit - 0.3) * u, z = -hl + 0.15 + (lang - 0.3) * v; return [x, bl(x, z) + 0.035, z]; }, () => Fz.bodenInnen, [0, 1, 0]);
    const nc = Math.min(4, Math.floor((o1 - o0 - 0.5) / 1.1)), sx = -sg;
    for (let k = 0; k < nc; k++) {
      const z = o0 + 0.55 + k * ((o1 - o0 - 1.1) / Math.max(1, nc - 1)) * (nc > 1 ? 1 : 0), x = sx * (hb - 1.25), y = bl(x, z);
      f.push(new M4().makeRotationY(-sx * PI / 2).setPosition(x, y, z)); f.koerper(feldbettGeometrie({ l: 1.9, b: 0.68, h: 0.4, art: [0, 1, 2][(k + Math.round(Math.abs(lang))) % 3], saat: k + 1, fein: false })); f.pop();
    }
    if (o1 - o0 > 3) { const z = o1 - 0.4, x = sx * 0.3, y = bl(x, z); f.quader(x, y + 0.72, z, 0.9, 0.04, 0.6, Fz.holz); for (const [dx, dz] of [[-0.4, -0.25], [-0.4, 0.25], [0.4, -0.25], [0.4, 0.25]]) f.stab([x + dx, y, z + dz], [x + dx, y + 0.72, z + dz], 0.02, 4, Fz.stange, false); f.quader(x + 0.15, y + 0.76, z, 0.5, 0.26, 0.34, F.kiste, F.kisteDeckel, 0.2); }
  }
  // Stirnwände: unten Rechteck, oben Giebeldreieck; vorne (z = +hl) Tür mit Klappe
  for (const sz of [-1, 1]) {
    const z0 = sz * hl;
    const gi = (v0, v1, oben) => s.gitter(oben ? 3 : 4, 2, (u, v) => {
      const vv = v0 + (v1 - v0) * v, wob = Math.sin(u * PI) * Math.sin(vv * PI) * 0.045;
      const x = oben ? (u - 0.5) * 2 * hb * (1 - vv) : (u - 0.5) * 2 * hb, g = bl(x, z0), y = oben ? wh + (fh - 0.02 - wh) * vv : g + (wh - g) * vv;
      return [x, y, z0 + sz * wob]; }, (u, v, p) => wandFarbe(p, bl(p[0], z0), ph + 2 + sz), [0, 0, sz], (u, v, p) => [p[0] / 0.9, p[1] / 1.8]);
    gi(0, 1, false); gi(0, 1, true);
  }
  {   // Tür auf der Vorderseite
    const hz = hl + 0.08, td = Math.min(0.78, hb * 0.38), th = wh * 0.96, g0 = bl(0, hl);
    f.viereck([-td, g0 + 0.02, hz], [td, g0 + 0.02, hz], [td, th, hz], [-td, th, hz], Fz.innen, [0, th / 2, 0]);
    f.tri([-td, th, hz], [td, th, hz], [0, th + (fh - wh) * 0.34, hz], Fz.innen, [0, th / 2, 0]);
    for (const sg of [-1, 1]) f.viereck([sg * td, g0 + 0.02, hz + 0.01], [sg * (td + 0.09), g0 + 0.02, hz + 0.01], [sg * (td + 0.09), th, hz + 0.01], [sg * td, th, hz + 0.01], Fz.tuerRand, [0, th / 2, 0]);
    s.gitter(7, 3, (u, v) => {   // Türklappe, links zur Seite gerafft und festgebunden
      const x0 = -td + 2 * td * u, yo = th + 0.04, tx = -td - 0.02, ty = th * 0.42, xu = tx + (td - tx) * u, yu = ty + (th - ty) * u * u;
      const X = x0 + (xu - x0) * v * (1 - 0.0), Y = yo + (yu - yo) * v, fal = Math.sin(u * 17 + v * 1.5) * 0.045 * (0.3 + v);
      return [X, Y, hl + 0.12 + fal + 0.05 * Math.sin(v * PI)]; }, (u, v, p) => misch(Fz.wand, Fz.schmutz, 0.15 + 0.4 * (1 - p[1] / wh) * 0.4), [0, 0, 1], (u, v, p) => [p[0] / 0.9, p[1] / 1.8]);
    f.stab([-td - 0.04, th * 0.42, hl + 0.12], [-td - 0.04, th * 0.42, hl + 0.24], 0.012, 3, Fz.seil, false);
  }
  // Dach: zwei hängende Bahnen mit Falten, Nähte laufen zur Traufe
  const hlr = hl + 0.28;
  for (const sg of [-1, 1]) {
    s.gitter(Math.max(6, Math.round(lang / 0.9)), 4, (u, v) => {
      const z = -hlr + 2 * hlr * u, q = 1 - (z / hlr) ** 2, ex = hb + 0.24, ey = wh - 0.1 - 0.04 * Math.abs(Math.sin(z * 2.2 + ph));
      const rx = fh - 0.13 * q, x = sg * ex * v, y = rx + (ey - rx) * v - 0.075 * Math.sin(v * PI) * q + 0.018 * Math.sin(z * 3.6 + sg) * v * (1 - v) * 4;
      return [x, y, z]; },
    (u, v, p) => { const t = rausch(p[0], p[2], ph + 4); let c = misch(Fz.dach, dunkler(Fz.dach, 0.85), t); c = misch(c, Fz.dachHell, 0.35 * (1 - v) * rausch(p[2], 0.3, ph)); return misch(c, Fz.schmutz, 0.28 * glatt(0.6, 1, v) * (0.4 + 0.6 * rausch(p[2] * 2, 1, ph))); },
    [sg, 1, 0], (u, v, p) => [nahtU(p[2]), v * 3]);
    // Volant an der Traufe
    s.gitter(Math.max(6, Math.round(lang / 0.9)), 1, (u, v) => { const z = -hlr + 2 * hlr * u, ey = wh - 0.1 - 0.04 * Math.abs(Math.sin(z * 2.2 + ph)); return [sg * (hb + 0.24 + 0.02 * v), ey - 0.17 * v - 0.03 * Math.abs(Math.sin(z * 4.1)) * v, z]; },
      (u, v) => misch(Fz.dach, Fz.schmutz, 0.2 + 0.4 * v), [sg, 0, 0], (u, v, p) => [nahtU(p[2]), 0.5 + v * 0.1]);
  }
  // Firststangen an den Enden, Leinen zu Heringen
  for (const sz of [-1, 1]) {
    f.stab([0, fh - 0.14, sz * (hl - 0.1)], [0, fh - 0.14, sz * (hl + 0.55)], 0.04, 6, Fz.stange, true);
    if (sz < 0) f.stab([0, bl(0, -hl - 0.6), -hl - 0.6], [0, fh + 0.16, -hl - 0.6], 0.04, 6, Fz.stange, true, 0.035);
    else for (const sg of [-1, 1]) f.stab([sg * (td0(hb)) , bl(sg * td0(hb), hl + 0.6), hl + 0.6], [sg * td0(hb), fh - 0.3, hl + 0.6], 0.036, 6, Fz.stange, true);
    const top = sz < 0 ? [0, fh + 0.16, -hl - 0.6] : [0, fh - 0.14, hl + 0.55];
    for (const sg of [-1, 1]) { const px = sg * (hb + 1.5), pz = sz * (hl + 2.2); leine(L, top, [px, bl(px, pz), pz], bl(px, pz)); }
  }
  for (const sg of [-1, 1]) for (const k of [-1, 0, 1].filter(k => hl > 3 || k !== 0)) {
    const z = k * hl * 0.6, ex = hb + 0.26, px = sg * (hb + 1.65), pz = z + k * 0.4;
    leine(L, [sg * ex, wh - 0.28, z], [px, bl(px, pz), pz], bl(px, pz));
  }
  if (!opt.ohneNetz) {
  // Tarnnetz über dem Zelt, an hohen Stangen, Ränder hängen durch
  const hx = hb + 1.55, hz = hl + 1.2, rand = wh + 0.75;
  const nh = (x, z) => { const a = Math.min(1, Math.abs(x) / hx), b = Math.min(1, Math.abs(z) / hz); return rand + (fh + 0.8 - rand) * (1 - Math.pow(a, 1.35)) - 0.2 * (1 - a * a) * (1 - b * b) + 0.05 * Math.sin(x * 1.3 + z * 1.7 + ph) * (0.4 + 0.6 * a) - 0.16 * Math.pow(b, 3); };
  const flip = nr % 2 === 1;
  L.n.gitter(10, 12, (u, v) => { const x = -hx + 2 * hx * u, z = -hz + 2 * hz * v; return [x, nh(x, z), z]; }, () => [1, 1, 1], [0, 1, 0], (u, v) => [flip ? 1 - u : u, flip ? v : 1 - v]);
  for (const [px, pz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [-hx, 0], [hx, 0], [0, -hz]]) {
    const g = bl(px, pz), top = nh(px, pz) - 0.02; f.stab([px, g, pz], [px, top, pz], 0.035, 6, Fz.stange, true, 0.028);
    const ox = px === 0 ? 0 : Math.sign(px), oz = pz === 0 ? 0 : Math.sign(pz), qx = px + ox * 1.9, qz = pz + oz * 1.9; leine(L, [px, top - 0.05, pz], [qx, bl(qx, qz), qz], bl(qx, qz));
  }
  }
  L.pop();
}
const td0 = hb => Math.min(0.78, hb * 0.38) + 0.14;

// ---------- Feldküche ----------
function rad(f, q0, yc, lc, r, br, lugs = 22) {
  const sg = Math.sign(q0) || 1, a = q0 - br / 2, b = q0 + br / 2;
  for (let k = 0; k < lugs * 2; k++) {
    const w0 = k / (lugs * 2) * 2 * PI, w1 = (k + 1) / (lugs * 2) * 2 * PI, r0 = k % 2 ? r : r - 0.026, r1 = (k + 1) % 2 ? r : r - 0.026;
    const pt = (q, w, rr) => [q, yc + rr * Math.sin(w), lc + rr * Math.cos(w)], n0 = [0, Math.sin((w0 + w1) / 2), Math.cos((w0 + w1) / 2)];
    f.dreieck(pt(a, w0, r0), pt(b, w0, r0), pt(b, w1, r1), n0, n0, n0, F.gummi, F.gummi, F.gummi); f.dreieck(pt(a, w0, r0), pt(b, w1, r1), pt(a, w1, r1), n0, n0, n0, F.gummi, F.gummi, F.gummi);
    for (const [q, sn] of [[a, -1], [b, 1]]) { const nn = [sn, 0, 0], rr = r - 0.03, ri = r * 0.6; const ca = dunkler(F.gummi, 1.5);
      f.dreieck(pt(q, w0, rr), pt(q, w1, rr), pt(q, w1, ri), nn, nn, nn, ca, ca, ca); f.dreieck(pt(q, w0, rr), pt(q, w1, ri), pt(q, w0, ri), nn, nn, nn, ca, ca, ca);
      f.dreieck([q + sn * 0.012, yc, lc], pt(q + sn * 0.012, w1, ri), pt(q + sn * 0.012, w0, ri), nn, nn, nn, F.felge, F.felge, F.felge); }
  }
  f.stab([q0 + sg * 0.02, yc, lc], [q0 + sg * 0.1, yc, lc], 0.07, 8, F.stahlDunkel, true);
  for (let k = 0; k < 5; k++) { const w = k / 5 * 2 * PI; f.stab([q0 + sg * 0.1, yc + Math.sin(w) * 0.12, lc + Math.cos(w) * 0.12], [q0 + sg * 0.12, yc + Math.sin(w) * 0.12, lc + Math.cos(w) * 0.12], 0.014, 5, F.metall, true); }
}
function kotfluegel(f, q0, yc, lc) {
  const sg = Math.sign(q0), qa = q0 - sg * 0.12, qb = q0 + sg * 0.17, R = 0.5;
  for (const [rr, hin] of [[R, [0, 1, 0]], [R - 0.02, [0, -1, 0]]]) f.gitter(8, 2, (u, v) => { const a = 0.1 + (PI - 0.2) * u, q = qa + (qb - qa) * v; return [q, yc + rr * Math.sin(a), lc + rr * Math.cos(a)]; }, () => F.kueche, hin);
  f.gitter(8, 1, (u, v) => { const a = 0.1 + (PI - 0.2) * u, rr = R - 0.02 * v; return [qb, yc + rr * Math.sin(a), lc + rr * Math.cos(a)]; }, () => F.kuecheHell, [sg, 0, 0]);
}
function deckel(f, y, lq, kippen) {
  f.push(new M4().makeTranslation(lq[0], y, lq[1]).multiply(new M4().makeRotationX(kippen)));
  f.stab([0, 0, 0], [0, 0.045, 0], 0.385, 16, F.stahl, true);
  f.stab([0, 0.045, 0], [0, 0.125, 0], 0.37, 16, F.stahl, true, 0.13, F.stahlDunkel);
  f.zyl(0, 0.125, 0, 0.032, 0.055, 6, F.metall);
  f.stab([-0.06, 0.13, 0], [0.06, 0.13, 0], 0.012, 4, F.metall, false);
  f.pop();
}
function kueche(L, t, boden) {
  const f = L.f, s = L.s, cy = boden(t.x, t.z);
  L.lokal(t.x, cy, t.z, t.w);
  const H = (q, l) => { const p = lokalPunkt(t.x, 0, t.z, t.w, q, 0, l); return boden(p[0], p[2]) - cy; };
  // Fahrgestell, Achse, Räder, Kotflügel
  f.quader(0, 0.36, 0, 0.8, 0.12, 2.2, F.metall);
  f.stab([-0.7, 0.43, -0.1], [0.7, 0.43, -0.1], 0.04, 6, F.metall, true);
  for (const q of [-0.66, 0.66]) { rad(f, q, 0.43, -0.1, 0.43, 0.2); kotfluegel(f, q, 0.43, -0.1); }
  // Schrank mit Bedienklappen
  f.quader(0, 0.5, 0, 1.05, 0.5, 1.95, F.kueche, F.stahlDunkel);
  f.quader(0, 1.0, 0, 1.12, 0.06, 1.99, F.stahlDunkel);
  for (const l of [-0.45, 0.45]) {   // geschlossene Klappen links
    f.quader(-0.535, 0.56, l, 0.03, 0.38, 0.85, F.kuecheHell); f.quader(-0.556, 0.7, l + (l < 0 ? 0.3 : -0.3), 0.02, 0.025, 0.12, F.metall);
    for (const dz of [-0.38, 0.38]) f.quader(-0.545, 0.62, l + dz, 0.02, 0.06, 0.05, F.metall);
  }
  f.quader(-0.54, 0.86, -0.78, 0.01, 0.07, 0.3, F.weiss);
  // Rechts: Klappe als Arbeitsplatte ausgeklappt, dahinter der dunkle Schrankraum mit Topf
  f.quader(0.52, 0.52, 0, 0.02, 0.43, 1.0, F.innen);
  f.quader(0.45, 0.62, -0.1, 0.12, 0.16, 0.14, F.stahl); f.zyl(0.4, 0.52, 0.2, 0.09, 0.1, 10, F.stahlDunkel);
  f.quader(0.84, 0.97, 0, 0.64, 0.035, 1.1, F.stahl); f.quader(1.17, 0.94, 0, 0.03, 0.06, 1.1, F.stahlDunkel);
  for (const dz of [-0.45, 0.45]) f.stab([1.1, 0.95, dz], [0.53, 0.62, dz], 0.011, 4, F.metall, false);
  // Kessel mit Griffen und Deckeln
  const kessel = (l, lidArt) => {
    f.zyl(0, 1.06, l, 0.37, 0.4, 16, F.stahl, true, 0.37, dunkler(F.stahl, 0.9)); f.zyl(0, 1.34, l, 0.385, 0.05, 16, F.stahlDunkel); f.zyl(0, 1.07, l, 0.385, 0.04, 16, F.stahlDunkel);
    for (const q of [-1, 1]) { f.stab([q * 0.37, 1.36, l - 0.1], [q * 0.47, 1.36, l - 0.1], 0.012, 4, F.metall, false); f.stab([q * 0.37, 1.36, l + 0.1], [q * 0.47, 1.36, l + 0.1], 0.012, 4, F.metall, false); f.stab([q * 0.47, 1.36, l - 0.1], [q * 0.47, 1.36, l + 0.1], 0.014, 4, F.metall, true); }
    if (lidArt === 0) deckel(f, 1.46, [0, l], 0);
    else { f.push(new M4().makeTranslation(0, 1.46, l + 0.37).multiply(new M4().makeRotationX(0.62)).multiply(new M4().makeTranslation(0, 0.0, -0.37))); deckel(f, 0, [0, 0], 0); f.pop(); }
  };
  kessel(-0.46, 0); kessel(0.46, 1);
  // Feuerung vorn mit Tür, Schornstein
  f.quader(0, 0.5, 1.13, 0.6, 0.5, 0.3, F.stahlDunkel, F.metall); f.quader(0, 0.58, 1.285, 0.4, 0.3, 0.02, F.metall); f.quader(0, 0.7, 1.3, 0.14, 0.04, 0.025, F.stahl);
  f.stab([0, 1.0, 1.15], [0, 2.3, 1.15], 0.075, 10, F.metall, false, 0.07, F.rost); f.stab([0, 1.58, 1.15], [0, 1.62, 1.15], 0.09, 10, F.metall, true);
  f.stab([0, 2.3, 1.15], [0, 2.4, 1.15], 0.13, 10, F.metall, true, 0.015); f.stab([0.0, 2.27, 1.15], [0, 2.31, 1.15], 0.1, 10, F.metall, true);
  for (const k of [0, 2, 4]) { const w = k / 6 * 2 * PI; f.stab([Math.cos(w) * 0.07, 2.3, 1.15 + Math.sin(w) * 0.07], [Math.cos(w) * 0.1, 2.36, 1.15 + Math.sin(w) * 0.1], 0.008, 3, F.metall, false); }
  // Rücklicht, Werkzeugkasten, Deichsel mit Stützrad
  for (const q of [-0.42, 0.42]) { f.quader(q, 0.58, -1.0, 0.1, 0.07, 0.03, F.lampeRot); f.quader(q, 0.58, -0.985, 0.12, 0.09, 0.015, F.metall); }
  f.quader(0, 0.46, -1.26, 0.5, 0.2, 0.46, F.kueche, F.kuecheHell);
  for (const q of [-1, 1]) f.stab([q * 0.3, 0.4, -1.0], [q * 0.03, 0.33, -1.98], 0.034, 4, F.metall, true);
  f.quader(0, 0.285, -2.0, 0.11, 0.09, 0.15, F.metall);
  for (let k = 0; k < 6; k++) { const w0 = k / 6 * 2 * PI, w1 = (k + 1) / 6 * 2 * PI; f.stab([Math.cos(w0) * 0.07, 0.3, -2.12 + Math.sin(w0) * 0.07], [Math.cos(w1) * 0.07, 0.3, -2.12 + Math.sin(w1) * 0.07], 0.012, 4, F.metall, false); }
  f.stab([0, 0.12, -1.55], [0, 0.4, -1.55], 0.025, 6, F.metall, true); f.stab([0, 0.12, -1.55], [0.0, 0.12, -1.55], 0.03, 6, F.metall, true);
  f.stab([-0.03, 0.115, -1.55], [0.03, 0.115, -1.55], 0.11, 10, F.gummi, true); f.stab([0.03, 0.4, -1.55], [0.2, 0.4, -1.55], 0.012, 4, F.metall, true);
  // Holzstapel (links), Gasflaschen
  const sx = -1.42, sl = 0.05, nStamm = [4, 3, 2];
  f.quader(sx + 0.2, 0, sl + 0.3, 0.7, 0.04, 0.12, F.holzDunkel); f.quader(sx + 0.2, 0, sl - 0.3, 0.7, 0.04, 0.12, F.holzDunkel);
  nStamm.forEach((nn, reihe) => { for (let k = 0; k < nn; k++) { const q = sx + (k - (nn - 1) / 2) * 0.115 + 0.2, y = 0.09 + reihe * 0.1, lz = (0.5 + ((k * 7 + reihe * 3) % 5) * 0.02); f.stab([q, y, sl - 0.35 + (k % 2) * 0.03], [q, y, sl - 0.35 + lz + 0.3 + (k % 2) * 0.03], 0.052, 6, F.rinde, true, 0.052, F.rinde); f.stab([q, y, sl - 0.35 + lz + 0.3 + (k % 2) * 0.03], [q, y, sl - 0.35 + lz + 0.3 + (k % 2) * 0.03 + 0.001], 0.048, 6, F.holzHell, true); } });
  for (const q of [0.06, 0.52]) { f.stab([sx + q, 0, sl - 0.36], [sx + q, 0.44, sl - 0.36], 0.02, 4, F.holzDunkel, true); f.stab([sx + q, 0, sl + 0.36], [sx + q, 0.44, sl + 0.36], 0.02, 4, F.holzDunkel, true); }
  [[-0.98, -1.12, F.rot], [-0.74, -1.12, F.grau]].forEach(([q, l, c]) => { f.zyl(q, 0, l, 0.1, 0.5, 9, c, true, 0.1); f.stab([q, 0.5, l], [q, 0.58, l], 0.1, 9, c, true, 0.035); f.zyl(q, 0.58, l, 0.03, 0.06, 6, F.metall); f.stab([q - 0.06, 0.64, l], [q + 0.06, 0.64, l], 0.012, 4, F.metall, true); f.zyl(q, 0.32, l, 0.102, 0.03, 9, dunkler(c, 0.7)); });
  // Ausgabetisch mit Thermobehältern
  const tq = 1.62, tl = 0.2;
  f.quader(tq, 0.84, tl, 0.7, 0.04, 1.7, F.holz); for (const [dq, dl] of [[-0.3, -0.76], [0.3, -0.76], [-0.3, 0.76], [0.3, 0.76]]) f.stab([tq + dq, 0, tl + dl], [tq + dq * 0.85, 0.84, tl + dl * 0.95], 0.022, 4, F.stahlDunkel, false);
  f.quader(tq, 0.3, tl, 0.6, 0.025, 1.55, F.stahlDunkel);
  for (const [dl, dq, h] of [[-0.55, 0.0, 0.5], [0.0, 0.0, 0.5], [0.55, 0.0, 0.42]]) {
    const y = 0.88; f.quader(tq + dq, y, tl + dl, 0.42, h, 0.4, F.thermo, F.kisteDeckel); f.quader(tq + dq, y + h, tl + dl, 0.44, 0.04, 0.42, F.kisteDeckel);
    for (const sg of [-1, 1]) { f.stab([tq + dq + sg * 0.21, y + h - 0.1, tl + dl - 0.08], [tq + dq + sg * 0.27, y + h - 0.1, tl + dl - 0.08], 0.012, 4, F.metall, false); f.stab([tq + dq + sg * 0.27, y + h - 0.1, tl + dl - 0.08], [tq + dq + sg * 0.27, y + h - 0.1, tl + dl + 0.08], 0.012, 4, F.metall, true); f.quader(tq + dq + sg * 0.215, y + h - 0.02, tl + dl, 0.02, 0.05, 0.05, F.metall); }
  }
  f.zyl(tq - 0.16, 0.88, tl + 0.2, 0.09, 0.3, 8, F.stahl); f.zyl(tq + 0.16, 0.88, tl - 0.3, 0.07, 0.04, 8, F.stahlDunkel);
  // Sonnensegel über Ausgabetisch und Arbeitsplatte
  const pol = [[0.78, -1.15, 2.5], [0.78, 1.45, 2.5], [2.45, -1.15, 1.95], [2.45, 1.45, 1.95]];
  for (const [q, l, h] of pol) { const g = H(q, l); f.stab([q, g, l], [q, h + 0.04, l], 0.028, 6, F.stange, true, 0.022); }
  s.gitter(8, 5, (u, v) => { const l = -1.15 + 2.6 * u, q = 0.78 + 1.67 * v, h = 2.5 + (1.95 - 2.5) * v, sag = Math.sin(u * PI) * 0.1 + Math.sin(v * PI) * 0.06 + 0.025 * Math.sin(u * 14 + v * 3); return [q, h - sag, l]; },
    (u, v, p) => misch(misch(F.segel, dunkler(F.segel, 0.86), rausch(p[0] * 2, p[2], 3)), F.schmutz, 0.1 + 0.2 * v), [0, 1, 0], (u, v) => [u * 2.6 / 0.9, v * 1.67 / 1.8]);
  s.gitter(8, 1, (u, v) => { const l = -1.15 + 2.6 * u; return [2.45, 1.95 - 0.1 * Math.sin(u * PI) * 0 - 0.04 - 0.16 * v - 0.02 * Math.abs(Math.sin(u * 22)) * v, l]; }, (u, v) => misch(F.segel, F.schmutz, 0.2), [1, 0, 0], (u, v) => [u * 2.6 / 0.9, 0.6 + v * 0.1]);
  for (const [q, l, h] of pol.slice(2)) { const sg = l < 0 ? -1 : 1; const px = q + 1.0, pl = l + sg * 1.1; leine(L, [q, h + 0.02, l], [px, H(px, pl), pl], H(px, pl)); }
  for (const [q, l, h] of pol.slice(0, 2)) { const px = q - 0.9, pl = l + (l < 0 ? -1 : 1) * 1.0; leine(L, [q, h, l], [px, H(px, pl), pl], H(px, pl)); }
  // Rauchquellen in Weltkoordinaten
  const W = (q, y, l) => lokalPunkt(t.x, cy, t.z, t.w, q, y, l);
  L.rauch.push({ art: 'rauch', p: W(0, 2.42, 1.15) }, { art: 'dampf', p: W(0, 1.5, 0.37 + 0.2) });
  L.pop();
}

// ---------- Tisch, Kisten, Palette ----------
function tisch(L, t, boden) {
  const f = L.f, y = boden(t.x, t.z); L.lokal(t.x, y, t.z, t.w);
  for (let k = 0; k < 3; k++) f.quader((k - 1) * 0.275, 0.7, 0, 0.265, 0.045, 3.2, misch(F.holz, F.holzDunkel, [0.1, 0.35, 0.2][k]));
  for (const l of [-1.15, 1.15]) f.quader(0, 0.65, l, 0.7, 0.05, 0.08, F.holzDunkel);
  for (const l of [-1.3, 1.3]) for (const q of [-0.3, 0.3]) f.stab([q * 1.3, 0, l + (l < 0 ? -0.05 : 0.05)], [q, 0.7, l], 0.03, 4, F.holzDunkel, false);
  for (const q of [-0.7, 0.7]) {
    f.quader(q, 0.4, 0, 0.3, 0.045, 3.0, F.holz, null);
    for (const l of [-1.15, 1.15]) f.quader(q, 0, l, 0.26, 0.4, 0.05, F.holzDunkel);
  }
  L.pop();
}
function kisten(L, t, boden) {
  const f = L.f, y = boden(t.x, t.z), pal = t.r[0] === 1; L.lokal(t.x, y, t.z, t.w);
  const kiste = (q, l, h, w2) => {
    f.push(new M4().makeTranslation(q, h, l).multiply(new M4().makeRotationY(w2)));
    f.quader(0, 0, 0, 0.55, 0.38, 0.95, F.kiste); f.quader(0, 0.38, 0, 0.58, 0.04, 0.98, F.kisteDeckel);
    for (const l2 of [-0.3, 0.3]) f.quader(0, 0.0, l2, 0.565, 0.38, 0.035, dunkler(F.kiste, 0.78));
    for (const sg of [-1, 1]) { f.stab([sg * 0.285, 0.3, -0.12], [sg * 0.285, 0.3, 0.12], 0.012, 4, F.metall, true); f.quader(0, 0.21, sg * 0.48, 0.16, 0.05, 0.015, F.metall); }
    f.quader(-0.14, 0.425, 0.0, 0.2, 0.004, 0.32, F.stencil); f.quader(0.2, 0.26, 0.0, 0.004, 0.09, 0.4, F.stencil);
    f.pop();
  };
  if (pal) {
    for (const q of [-0.5, 0, 0.5]) f.quader(q, 0.0, 0, 0.14, 0.08, 1.6, F.palette);
    for (let k = 0; k < 5; k++) f.quader(0, 0.08, -0.7 + k * 0.35, 1.2, 0.025, 0.2, misch(F.palette, F.holzDunkel, 0.1 * (k % 3)));
    kiste(0.3, 0.25, 0.105, 0); kiste(0.3, -0.25, 0.105, 0); kiste(-0.3, 0.25, 0.105, 0); kiste(-0.3, -0.25, 0.105, 0); kiste(0, 0, 0.545, 0.2);
  } else { kiste(0, 0, 0, 0); kiste(0, 0.62, 0, 0.1); kiste(0.05, 0.3, 0.42, -0.15); }
  L.pop();
}

// ---------- Gesamtaufbau ----------
const entp = ([x, z, w, ...r]) => ({ x: x / 100, z: z / 100, w: w / 1000, r });
export function baueFeldlager(m, boden) {
  const L = new Lager();
  (m.zelte ?? []).forEach((e, i) => { if (!e) return; const t = entp(e), gross = t.r[0]; zelt(L, t.x, boden(t.x, t.z), t.z, t.w, gross ? 8.4 : 6.2, gross ? 5.0 : 3.8, gross ? 1.7 : 1.4, gross ? 3.4 : 2.6, i % 4, boden, i, m.zeltOpt?.[i] ?? {}); });
  if (m.kueche) kueche(L, entp(m.kueche), boden);
  for (const e of m.tische ?? []) if (e) tisch(L, entp(e), boden);
  for (const e of m.kisten ?? []) if (e) kisten(L, entp(e), boden);
  return { fest: L.f.geometrie(), stoff: L.s.geometrie(), netz: L.n.geometrie(), rauch: L.rauch, zahl: L.zahl() };
}

// ---------- Texturen (nur im Browser) ----------
function leinwand(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
function texStoff() {   // Gewebe mit feinem Rauschen, senkrechte Naht (Doppelnaht) bei u = 0
  const n = 256, c = leinwand(n), g = c.getContext('2d'), d = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gew = ((x >> 1) + (y >> 1)) % 2 ? 6 : 0, r = (Math.random() - 0.5) * 18, fleck = Math.sin(x * 0.07 + y * 0.03) * 6 + Math.sin(x * 0.19 - y * 0.11) * 4;
    let v = 232 + gew + r + fleck; const dn = Math.min(x, n - 1 - x);
    if (dn < 3) v -= 55; else if (dn < 10 && (dn === 5 || dn === 9) && y % 6 < 4) v -= 28;
    v = Math.max(0, Math.min(255, v)); const k = (y * n + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255;
  }
  g.putImageData(d, 0, 0); return c;
}
function texFest() {
  const n = 128, c = leinwand(n), g = c.getContext('2d'), d = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 228 + (Math.random() - 0.5) * 26 + Math.sin(x * 0.4) * 4 * Math.sin(y * 0.05); const k = (y * n + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = Math.max(0, Math.min(255, v)); d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
}
function texNetz() {   // Tarnnetz: Flecktarn-Fetzen auf lockerem Netz, Ränder mit Fransen
  const S = 1024, c = leinwand(S), g = c.getContext('2d'); let sd = 11; const z = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const cols = ['#2f3a22', '#3f4a2a', '#57603a', '#6a5a38', '#202219', '#767a52', '#3a4326'], rd = k => Math.min(k, 1 - k);
  g.strokeStyle = 'rgba(32,36,24,0.7)'; g.lineWidth = 2;
  for (let k = 0; k <= S; k += 26) { g.beginPath(); g.moveTo(k + (z() - 0.5) * 3, S * 0.03); g.lineTo(k, S * 0.97); g.stroke(); g.beginPath(); g.moveTo(S * 0.03, k); g.lineTo(S * 0.97, k + (z() - 0.5) * 3); g.stroke(); }
  for (let i = 0; i < 850; i++) {
    const x = z(), y = z(), e = Math.min(rd(x), rd(y)); if (z() > glatt(0.0, 0.1, e) * 0.97 + 0.02) continue;
    const cx = x * S, cy = y * S, r = (12 + z() * 28) * (0.55 + 0.45 * glatt(0, 0.15, e)), n = 5 + Math.floor(z() * 3), a0 = z() * 6.28, lang = 1.3 + z() * 1.2;
    g.fillStyle = cols[Math.floor(z() * cols.length)]; g.globalAlpha = 0.93; g.beginPath();
    for (let k = 0; k < n; k++) { const w = a0 + k / n * 6.283, rr = r * (0.55 + 0.7 * z()) * (k % 2 ? lang : 1); g.lineTo(cx + Math.cos(w) * rr, cy + Math.sin(w) * rr * 0.7); }
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 1500; i++) {   // Fransen am Rand: dünne Stoffstreifen
    const side = Math.floor(z() * 4), p = z(), l = 18 + z() * 70, w = 3 + z() * 7; let x = p * S, y = z() * 26; g.fillStyle = cols[Math.floor(z() * cols.length)];
    const dx = (z() - 0.5) * 14;
    g.save(); g.translate(S / 2, S / 2); g.rotate(side * Math.PI / 2); g.translate(-S / 2, -S / 2);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w / 2 + dx, y + l); g.closePath(); g.fill(); g.restore();
  }
  return c;
}
const tex = (c, wdh = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wdh) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };

export class Feldlager {
  constructor(m, boden, szene) {
    this.szene = szene; this.acc = 0; const d = baueFeldlager(m, boden); this.rauch = d.rauch; this.zahl = d.zahl;
    const web = typeof document !== 'undefined';
    this.tex = web ? [tex(texStoff()), tex(texFest()), tex(texNetz(), false)] : [];
    this.mat = [
      new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex[1] ?? null }),
      new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex[0] ?? null, side: THREE.DoubleSide }),
      new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex[2] ?? null, side: THREE.DoubleSide, alphaTest: 0.45, transparent: false }),
    ];
    this.meshes = [d.fest, d.stoff, d.netz].map((g, i) => { const me = new THREE.Mesh(g, this.mat[i]); me.castShadow = true; me.receiveShadow = i < 2; me.matrixAutoUpdate = false; me.updateMatrix(); szene.add(me); return me; });
  }
  aktualisieren(dt, kam, pool) {
    if (!pool || !this.rauch.length) return; this.acc += dt; if (this.acc < 0.3) return; this.acc = 0;
    for (const q of this.rauch) {
      if (Math.hypot(kam.position.x - q.p[0], kam.position.z - q.p[2]) > 120) continue;
      pool.boden = KEIN_BODEN; const j = () => (Math.random() - 0.5) * 0.05;
      if (q.art === 'rauch') pool.neu(ART.RAUCH, q.p[0] + j(), q.p[1], q.p[2] + j(), 0.05 + j(), 0.35, j(), 0.07, 0.5, 0.2, 3.6, 0.5, 0.28);
      else pool.neu(ART.NEBEL, q.p[0] + j(), q.p[1], q.p[2] + j(), j(), 0.25, j(), 0.08, 0.4, 0.07, 1.8, 0.8, 0.12);
    }
  }
  abbauen() {
    for (const me of this.meshes) { this.szene.remove(me); me.geometry.dispose(); }
    for (const m of this.mat) m.dispose(); for (const t of this.tex) t.dispose();
  }
}
