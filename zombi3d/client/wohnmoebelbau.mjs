// Werkzeug für Möbelformen (18.12.): Sammler mit Stoffklasse je Eckpunkt (Attribut _stoff wie in den Modelldateien, client/moebelmaterial.mjs), dazu gerundete Kästen,
// Polster, Ringkörper (Wanne, Becken, Klo), Tücher und Griffe. Maße in Metern, Ursprung Mitte/Boden, Vorderseite +z.
import * as THREE from 'three';
import { KL, KLASSEN, PALETTE_HOLZ, PALETTE_STOFF, PALETTE_LACK, ECK_FAKTOR } from '../gemeinsam/moebelstoffe.mjs';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const lage = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
export const h1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rausch(x, z) { const i = Math.floor(x), j = Math.floor(z), f = glatt(0, 1, x - i), g = glatt(0, 1, z - j), q = (a, b) => h1(a * 17.3 + b * 91.7); return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }

// Kasten mit Rundung r; bauch = Wölbung der Oberseite, bauchZ = Wölbung der Vorderseite; innen = Unterteilung der Flächen (für die Wölbung)
export function rundkasten(b, h, t, r, { seg = 1, innen = 1, bauch = 0, bauchZ = 0 } = {}) {
  const H = [b / 2, h / 2, t / 2]; r = Math.min(r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98); const n = seg * 2 + innen, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, N = g.attributes.normal, q = [0, 0, 0], d = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    for (let a = 0; a < 3; a++) {
      const k = Math.round((p.array[i * 3 + a] + 0.5) * n), m = H[a] - r, w = k <= seg ? -r * Math.tan((1 - k / seg) * Math.PI / 4) : k >= n - seg ? r * Math.tan((1 - (n - k) / seg) * Math.PI / 4) : 0;
      q[a] = k <= seg ? -m : k >= n - seg ? m : -m + 2 * m * (k - seg) / innen; d[a] = w;
    }
    const l = Math.hypot(...d) || 1; let nx = d[0] / l, ny = d[1] / l, nz = d[2] / l, x = q[0] + nx * r, y = q[1] + ny * r, z = q[2] + nz * r; const u = x / H[0], v = z / H[2], w = y / H[1];
    if (bauch && ny > 0) { const e = bauch * ny; y += e * (1 - u * u) * (1 - v * v); nx += 2 * u / H[0] * e * (1 - v * v); nz += 2 * v / H[2] * e * (1 - u * u); }
    if (bauchZ && nz > 0) { const e = bauchZ * nz; z += e * (1 - u * u) * (1 - w * w); nx += 2 * u / H[0] * e * (1 - w * w); ny += 2 * w / H[1] * e * (1 - u * u); }
    const s = Math.hypot(nx, ny, nz); p.setXYZ(i, x, y, z); N.setXYZ(i, nx / s, ny / s, nz / s);
  }
  return g;
}
// Ringkörper: ringe = [[halbe Breite, halbe Tiefe, y, Mitte z = 0, Eckigkeit = 2 (2 Ellipse, 6 fast eckig)]] von unten/außen nach oben/innen; deckel schließt den letzten Ring
export function ringkoerper(ringe, n = 28, deckel = true) {
  const p = [], ix = []; ringe.forEach(([a, b, y, mz = 0, e = 2]) => { for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), f = v => Math.sign(v) * Math.abs(v) ** (2 / e); p.push(f(c) * a, y, f(s) * b + mz); } });
  for (let k = 0; k + 1 < ringe.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = k * n + i, B = k * n + j, C = A + n, D = B + n; ix.push(A, C, B, B, C, D); }
  if (deckel) { const m = p.length / 3, l = ringe.at(-1); p.push(0, l[2], l[3] ?? 0); for (let i = 0; i < n; i++) ix.push((ringe.length - 1) * n + i, m, (ringe.length - 1) * n + (i + 1) % n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// Tuch als Gitter: punkt(u, v) → [x, y, z]; Vorderseite oben (u nach rechts, v nach hinten)
export function tuch(nu, nv, punkt, beid = false) {
  const p = [], ix = [], N = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...punkt(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); if (!beid) return g;
  const v = g.toNonIndexed(), r = new THREE.BufferGeometry(), P = v.attributes.position.array, Q = v.attributes.normal.array, pp = [...P], nn = [...Q];
  for (let i = 0; i < P.length; i += 9) for (const k of [0, 6, 3]) { pp.push(P[i + k], P[i + k + 1], P[i + k + 2]); nn.push(-Q[i + k], -Q[i + k + 1], -Q[i + k + 2]); }
  r.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return r;
}

export class Moebelbau {
  constructor(h) { this.h = h; this.p = []; this.n = []; this.c = []; this.s = []; }
  // stoff = Name der Stoffklasse; ton = Helligkeit oder (x, y, z) → Helligkeit; farbe = Eigenfarbe (Klassen eigen_*)
  dazu(geo, stoff, m = null, ton = 1, farbe = null) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); const P = g.attributes.position.array, N = g.attributes.normal.array, k = KL[stoff], C = farbe === null ? null : new THREE.Color(farbe);
    if (k === undefined) throw new Error('Stoffklasse ' + stoff);
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1], f = (typeof ton === 'function' ? ton(P[i], y, P[i + 2]) : ton) * (N[i + 1] < -0.5 ? 0.6 : 1) * (0.74 + 0.26 * glatt(0, 0.16, y)) * ECK_FAKTOR;   // Unterseiten und Bodennähe dunkler
      this.p.push(P[i], y, P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push((C ? C.r : 1) * f, (C ? C.g : 1) * f, (C ? C.b : 1) * f); this.s.push(k / 255, Math.min(1, Math.max(0, y / this.h)));
    }
    return this;
  }
  brett(b, h, t, stoff, x, y, z, { r = 0.005, ton = 1, farbe = null, m = null, seg = 1 } = {}) { return this.dazu(rundkasten(b, h, t, r, { seg }), stoff, (m ?? lage(x, y, z)), ton, farbe); }
  klotz(b, h, t, stoff, x, y, z, ton = 1, farbe = null, rx = 0, ry = 0, rz = 0) { return this.dazu(new THREE.BoxGeometry(b, h, t), stoff, lage(x, y, z, rx, ry, rz), ton, farbe); }
  polster(b, h, t, r, stoff, m, { bauch = 0.02, bauchZ = 0, ton = 1, seg = 2, innen = 3 } = {}) { return this.dazu(rundkasten(b, h, t, r, { seg, innen, bauch, bauchZ }), stoff, m, ton); }
  stab(a, c, r, stoff, { r2 = r, seg = 10, ton = 1, farbe = null } = {}) { const d = c.clone().sub(a), l = d.length(), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).setPosition(a.clone().add(c).multiplyScalar(0.5)); return this.dazu(new THREE.CylinderGeometry(r2, r, l, seg), stoff, m, ton, farbe); }   // r bei a, r2 bei c
  scheibe(r, h, stoff, x, y, z, { r2 = r, seg = 20, ton = 1, farbe = null, rx = 0 } = {}) { return this.dazu(new THREE.CylinderGeometry(r2, r, h, seg), stoff, lage(x, y, z, rx), ton, farbe); }
  rohr(punkte, r, stoff, seg = 14, ton = 1, farbe = null) { return this.dazu(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte), seg, r, 7), stoff, null, ton, farbe); }
  dreh(profil, stoff, x = 0, y = 0, z = 0, seg = 24, ton = 1, farbe = null) { return this.dazu(new THREE.LatheGeometry(profil.map(([a, b]) => new THREE.Vector2(a, b)), seg), stoff, lage(x, y, z), ton, farbe); }
  // Bügelgriff: waagrecht (l entlang x) oder senkrecht; z = Frontfläche
  griff(x, y, z, l, senkrecht = false, stoff = 'metall') { const e = l / 2, a = senkrecht ? V(x, y - e, z + 0.028) : V(x - e, y, z + 0.028), b = senkrecht ? V(x, y + e, z + 0.028) : V(x + e, y, z + 0.028); this.stab(a, b, 0.006, stoff, { seg: 8 }); for (const f of [0.12, 0.88]) { const q = a.clone().lerp(b, f); this.stab(V(q.x, q.y, z), q, 0.0045, stoff, { seg: 6 }); } return this; }
  knauf(x, y, z, r = 0.014, stoff = 'metall') { return this.dazu(new THREE.SphereGeometry(r, 10, 8).scale(1, 1, 0.75), stoff, lage(x, y, z + 0.02)).stab(V(x, y, z), V(x, y, z + 0.02), r * 0.45, stoff, { seg: 7 }); }
  // Front (Tür/Schublade) mit Fuge: rahmen = aufgesetzter Rahmen (Kassette), sonst glatt; z = Vorderkante des Korpus
  front(b, h, stoff, x, y, z, { rahmen = 0, ton = 1 } = {}) {
    this.brett(b - 0.006, h - 0.006, 0.018, stoff, x, y, z + 0.009, { r: 0.003, ton }); if (!rahmen) return z + 0.018;
    const B = b - 0.006, H = h - 0.006, q = z + 0.022; for (const e of [-1, 1]) { this.brett(rahmen, H, 0.009, stoff, x + e * (B - rahmen) / 2, y, q, { r: 0.003, ton }); this.brett(B - 2 * rahmen, rahmen, 0.009, stoff, x, y + e * (H - rahmen) / 2, q, { r: 0.003, ton }); }
    return z + 0.026;
  }
  fuge(b, h, x, y, z) { return this.dazu(new THREE.PlaneGeometry(b, h), 'kunststoff', lage(x, y, z), 0.25); }   // dunkle Fläche hinter den Fronten
  geometrie() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['_stoff', this.s, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}

// Möbelform für Netze ohne Möbelwerkstoff (Garagen): Stoffklasse fest in die Eckenfarbe rechnen; wahl = Nummern der Paletten (Holz, Stoff, Lack)
export function einfarbig(geo, wahl = [2, 4, 0]) {
  const g = geo.clone(), s = g.attributes._stoff, c = g.attributes.color, pal = [null, PALETTE_HOLZ, PALETTE_STOFF, PALETTE_LACK], je = KLASSEN.map(k => { const f = new THREE.Color(k.farbe).multiplyScalar(k.hell / ECK_FAKTOR); if (k.palette) f.multiply(new THREE.Color(pal[k.palette][wahl[k.palette - 1]])); return f; });
  for (let i = 0; i < c.count; i++) { const f = je[Math.round(s.getX(i) * 255)]; c.setXYZ(i, c.getX(i) * f.r, c.getY(i) * f.g, c.getZ(i) * f.b); } g.deleteAttribute('_stoff'); return g;
}
