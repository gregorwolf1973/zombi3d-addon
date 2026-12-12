// 0.99.152 Gregor 11.12.: Paket L1 – Formen für die selbst gebauten Straßenmöbel (Altglas, Briefkasten, Streugut, Telefonzelle …). Reiner Dreieckssammler ohne three.js
// (testbar): lokale Maße (+z vorn, y hoch, Boden 0) werden mit Ort und Drehung des Möbels in Weltkoordinaten gelegt. Alles landet in einem Netz je Material
// (client/strassenmoebel.mjs); Farben je Ecke (linear), Aufdrucke und Holz über einen gemeinsamen Atlas (client/moebelbau.mjs, ZELLEN).
export const WEISS_UV = [0.03, 0.97];   // Atlas: weiße Zelle oben links

const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Form {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.o = { x: 0, y: 0, z: 0, cs: 1, sn: 0 }; }
  // Ort (Weltmitte x, Boden y, z) und Drehung w um die Senkrechte; lokale +z zeigt nach (sin w, cos w)
  stell(x, y, z, w) { this.o = { x, y, z, cs: Math.cos(w), sn: Math.sin(w) }; }
  get dreiecke() { return this.i.length / 3; }
  // Ecke: lokale Lage, Normale, UV, Farbe (Array oder Funktion (x, y, z) → [r, g, b])
  v(x, y, z, nx, ny, nz, u, vv, f) {
    const { cs, sn } = this.o, l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(this.o.x + x * cs + z * sn, this.o.y + y, this.o.z - x * sn + z * cs); this.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs);
    this.uv.push(u ?? WEISS_UV[0], vv ?? WEISS_UV[1]); this.c.push(...(typeof f === 'function' ? f(x, y, z) : f));
    return this.p.length / 3 - 1;
  }
  // Dreieck so drehen, dass es zur Normalen der Ecke a zeigt
  tri(a, b, c) {
    const P = this.p, N = this.n, u = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], w = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], k = kreuz(u, w);
    if (k[0] * N[a * 3] + k[1] * N[a * 3 + 1] + k[2] * N[a * 3 + 2] < 0) this.i.push(a, c, b); else this.i.push(a, b, c);
  }
  vier(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // ebenes Viereck aus vier lokalen Punkten (rundum, von außen gesehen); uvr [u0, v0, u1, v1]: P0 → (u0, v0), P1 → (u1, v0), P2 → (u1, v1), P3 → (u0, v1); doppelt: auch Rückseite
  quad(P, f, uvr = null, doppelt = false, n = null) {
    const nn = n ?? norm(kreuz([P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]]));
    const r = uvr ?? [WEISS_UV[0], WEISS_UV[1], WEISS_UV[0], WEISS_UV[1]], U = [r[0], r[2], r[2], r[0]], V = [r[1], r[1], r[3], r[3]];
    const k = P.map((q, j) => this.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], U[j], V[j], f)); this.vier(...k);
    if (doppelt) { const h = P.map((q, j) => this.v(q[0], q[1], q[2], -nn[0], -nn[1], -nn[2], U[j], V[j], f)); this.vier(...h); }
  }
  // Quader: Mitte, Maße, Farbe; o.nur: Flächen ['vorn','hinten','rechts','links','oben','unten'] (Vorgabe ohne unten); o.uv: { vorn: rect | [u0, v0, u1, v1, dreh] } oder Funktion (name) → rect;
  // o.band: Unterteilung der senkrechten Flächen (für Farbverläufe)
  box(cx, cy, cz, sx, sy, sz, f, o = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, band = o.band ?? 1;
    const F = {
      vorn: [[cx - hx, cy - hy, cz + hz], [2 * hx, 0, 0], [0, 2 * hy, 0], [0, 0, 1]], hinten: [[cx + hx, cy - hy, cz - hz], [-2 * hx, 0, 0], [0, 2 * hy, 0], [0, 0, -1]],
      rechts: [[cx + hx, cy - hy, cz + hz], [0, 0, -2 * hz], [0, 2 * hy, 0], [1, 0, 0]], links: [[cx - hx, cy - hy, cz - hz], [0, 0, 2 * hz], [0, 2 * hy, 0], [-1, 0, 0]],
      oben: [[cx - hx, cy + hy, cz + hz], [2 * hx, 0, 0], [0, 0, -2 * hz], [0, 1, 0]], unten: [[cx - hx, cy - hy, cz - hz], [2 * hx, 0, 0], [0, 0, 2 * hz], [0, -1, 0]],
    };
    for (const name of o.nur ?? ['vorn', 'hinten', 'rechts', 'links', 'oben']) {
      const [O, U, V, N] = F[name], r = (typeof o.uv === 'function' ? o.uv(name) : o.uv?.[name]) ?? null, nv = (name === 'oben' || name === 'unten') ? 1 : band, k = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= 1; i++) {
        let u = WEISS_UV[0], w = WEISS_UV[1];
        if (r) { const a = r[4] ? j / nv : i, b = r[4] ? i : j / nv; u = r[0] + (r[2] - r[0]) * a; w = r[1] + (r[3] - r[1]) * b; }
        k.push(this.v(O[0] + U[0] * i + V[0] * j / nv, O[1] + U[1] * i + V[1] * j / nv, O[2] + U[2] * i + V[2] * j / nv, N[0], N[1], N[2], u, w, f));
      }
      for (let j = 0; j < nv; j++) this.vier(k[j * 2], k[j * 2 + 1], k[j * 2 + 3], k[j * 2 + 2]);
    }
  }
  // Profil (Liste [a, b]) in der Ebene achse 'z': [x, y], achse 'x': [z, y]; gerade Strecke w0..w1 in der dritten Richtung (z bzw. x). Ecken unter ~50° werden glatt geschattet,
  // o.fase: Rundung/Abschrägung an beiden Enden (m), o.teil: Kanten länger als das werden unterteilt (Farbverlauf), o.kappen false: ohne Stirnflächen, o.uv: (x, y, z) → [u, v]
  profil(pts, w0, w1, f, o = {}) {
    const achse = o.achse ?? 'z';
    let P = pts.map(([a, b]) => achse === 'x' ? [-a, b] : [a, b]), A = 0;
    for (let j = 0; j < P.length; j++) { const q = P[(j + 1) % P.length]; A += P[j][0] * q[1] - q[0] * P[j][1]; }
    if (A < 0) P.reverse();
    if (o.teil) { const Q = []; for (let j = 0; j < P.length; j++) { const a = P[j], b = P[(j + 1) % P.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / o.teil)); for (let m = 0; m < k; m++) Q.push([a[0] + (b[0] - a[0]) * m / k, a[1] + (b[1] - a[1]) * m / k]); } P = Q; }
    const n = P.length, cosG = Math.cos((o.glatt ?? 50) * Math.PI / 180);
    const en = j => { const a = P[j], b = P[(j + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
    const vn = (j, kante) => { const a = en((j - 1 + n) % n), b = en(j), d = a[0] * b[0] + a[1] * b[1]; if (d >= cosG) { const m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1; return [m[0] / l, m[1] / l]; } return kante === j ? b : a; };
    const miter = j => { const a = en((j - 1 + n) % n), b = en(j), m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1, d = (m[0] * a[0] + m[1] * a[1]) / l; return [m[0] / l / Math.max(0.35, d), m[1] / l / Math.max(0.35, d)]; };
    const fase = (o.fase ?? 0) > 0 && (w1 - w0) > 2.2 * o.fase ? o.fase : 0;
    const ringe = fase ? [{ w: w0, I: fase }, { w: w0 + fase, I: 0 }, { w: w1 - fase, I: 0 }, { w: w1, I: fase }] : [{ w: w0, I: 0 }, { w: w1, I: 0 }];
    const abb = (u, y, w) => achse === 'z' ? [u, y, w] : [w, y, -u], abbN = (u, y, w) => achse === 'z' ? [u, y, w] : [w, y, -u];
    const M = P.map((_, j) => miter(j)), uvf = o.uv ?? null;
    const punkt = (j, R, nxy, nw) => {
      const q = abb(P[j][0] - M[j][0] * R.I, P[j][1] - M[j][1] * R.I, R.w), nn = abbN(nxy[0], nxy[1], nw), uv = uvf ? uvf(q[0], q[1], q[2]) : [undefined, undefined];
      return this.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], uv[0], uv[1], f);
    };
    for (let r = 0; r + 1 < ringe.length; r++) {
      const R0 = ringe[r], R1 = ringe[r + 1], tilt = R0.I === R1.I ? 0 : (r === 0 ? -0.9 : 0.9);
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n, a = vn(j, j), b = vn(j2, j);
        this.vier(punkt(j, R0, a, tilt), punkt(j2, R0, b, tilt), punkt(j2, R1, b, tilt), punkt(j, R1, a, tilt));
      }
    }
    if (o.kappen !== false) for (const [R, nw] of [[ringe[0], -1], [ringe[ringe.length - 1], 1]]) {
      let cx = 0, cy = 0; for (const q of P) { cx += q[0] / n; cy += q[1] / n; }
      const cq = abb(cx, cy, R.w), cn = abbN(0, 0, nw), cuv = o.kappeUv ? o.kappeUv(cq[0], cq[1], cq[2]) : [undefined, undefined], m = this.v(cq[0], cq[1], cq[2], cn[0], cn[1], cn[2], cuv[0], cuv[1], f), k = [];
      for (let j = 0; j < n; j++) { const q = abb(P[j][0] - M[j][0] * R.I, P[j][1] - M[j][1] * R.I, R.w), uv = o.kappeUv ? o.kappeUv(q[0], q[1], q[2]) : [undefined, undefined]; k.push(this.v(q[0], q[1], q[2], cn[0], cn[1], cn[2], uv[0], uv[1], f)); }
      for (let j = 0; j < n; j++) this.tri(m, k[j], k[(j + 1) % n]);
    }
  }
  // Rohr/Stab zwischen zwei lokalen Punkten; o.innen: Normalen nach innen (Innenwand eines Lochs), o.kappen false: offen
  rohr(a, b, r, f, n = 6, o = {}) {
    const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), e1 = norm(kreuz(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = kreuz(d, e1), s = o.innen ? -1 : 1, k0 = [], k1 = [];
    for (let i = 0; i < n; i++) {
      const t = i / n * Math.PI * 2, c = Math.cos(t), si = Math.sin(t), nx = (e1[0] * c + e2[0] * si), ny = (e1[1] * c + e2[1] * si), nz = (e1[2] * c + e2[2] * si);
      k0.push(this.v(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx * s, ny * s, nz * s, undefined, undefined, f)); k1.push(this.v(b[0] + nx * r, b[1] + ny * r, b[2] + nz * r, nx * s, ny * s, nz * s, undefined, undefined, f));
    }
    for (let i = 0; i < n; i++) this.vier(k0[i], k0[(i + 1) % n], k1[(i + 1) % n], k1[i]);
    if (o.kappen !== false && !o.innen) for (const [p, q, sg] of [[a, k0, -1], [b, k1, 1]]) { const m = this.v(p[0], p[1], p[2], d[0] * sg, d[1] * sg, d[2] * sg, undefined, undefined, f); for (let i = 0; i < n; i++) this.tri(m, q[i], q[(i + 1) % n]); }
  }
  // Scheibe/Ring in der xy-Ebene bei z: Außenradius ro, Innenradius ri (0 = volle Scheibe), Blick nach nz (+1/-1)
  scheibe(cx, cy, cz, ro, ri, f, n = 10, nz = 1) {
    const aus = [], inn = [];
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); aus.push(this.v(cx + c * ro, cy + s * ro, cz, 0, 0, nz, undefined, undefined, f)); if (ri > 0) inn.push(this.v(cx + c * ri, cy + s * ri, cz, 0, 0, nz, undefined, undefined, f)); }
    if (ri > 0) for (let i = 0; i < n; i++) this.vier(aus[i], aus[(i + 1) % n], inn[(i + 1) % n], inn[i]);
    else { const m = this.v(cx, cy, cz, 0, 0, nz, undefined, undefined, f); for (let i = 0; i < n; i++) this.tri(m, aus[i], aus[(i + 1) % n]); }
  }
  // waagrechte Scheibe (Blick nach oben) bei Höhe cy
  oben(cx, cy, cz, r, f, n = 10) {
    const m = this.v(cx, cy, cz, 0, 1, 0, undefined, undefined, f), k = [];
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; k.push(this.v(cx + Math.cos(t) * r, cy, cz + Math.sin(t) * r, 0, 1, 0, undefined, undefined, f)); }
    for (let i = 0; i < n; i++) this.tri(m, k[i], k[(i + 1) % n]);
  }
  // Begrenzung in Weltkoordinaten (für Prüfungen)
  grenzen() { const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; for (let i = 0; i < this.p.length; i += 3) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], this.p[i + k]); b.max[k] = Math.max(b.max[k], this.p[i + k]); } return b; }
}
