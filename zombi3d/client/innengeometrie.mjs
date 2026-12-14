// Geometrie der Innenräume eines Hausplans (M4a): Wände mit Türen-/Fensteröffnungen, Böden, Decken. Reine Funktionen: Plan → BufferGeometry (Weltkoordinaten).
// Wand = Mittellinie a → b mit Dicke d und Höhe RAUM_HOEHE über dem Hausboden yf; Öffnungen oe = [u0, u1, y0, y1, typ] (u = Meter ab a).
import * as THREE from 'three';
import { RAUM_HOEHE, GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { imPolygon, randAbstand } from '../gemeinsam/kollision.mjs';

const WEISS = [1, 1, 1];

// f (Punkt → [r,g,b]) färbt die folgenden Dreiecke je Ecke (P7: Raumfarben, Verschmutzung); ohne f weiß
export class Puffer {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.f = null; }
  tri(a, b, c, n, ua, ub, uc) {   // Einzelwerte statt Spread (0.51.1: weniger Speichermüll beim Hausbau)
    const p = this.p, nn = this.n, uv = this.uv, cc = this.c, f = this.f;
    p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); nn.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]); uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    const ca = f ? f(a) : WEISS, cb = f ? f(b) : WEISS, cq = f ? f(c) : WEISS; cc.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cq[0], cq[1], cq[2]);
  }
  quad(a, b, c, d, n, ua, ub, uc, ud) { this.tri(a, b, c, n, ua, ub, uc); this.tri(a, c, d, n, ua, uc, ud); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}

// Quader entlang der Wand: u0..u1 (Meter ab a), y0..y1 (relativ zu yf), Dicke ±d/2 quer; Flächen: beide Seiten, Enden, Oberseite (unten nie sichtbar)
// farbe = { raum(x, z) → Nummer|−1, von(raum, y) → [r,g,b], weiss(raum) } (P7): die Seitenflächen werden dort geteilt, wo davor der Raum wechselt.
// W = Puffer der weiß gestrichenen Flächen (farbe.weiss, 0.35.0); Enden und Oberseite richten sich nach dem Raum davor (bei Außenwänden: der Innenseite)
function wandkasten(P0, w, ux, uz, nx, nz, yf, u0, u1, y0, y1, farbe = null, W = null, laib = 0) {
  const HH = w.h ?? RAUM_HOEHE; if (y1 > HH) y1 = HH; if (y0 >= y1) return;
  const h = w.d / 2, pt = (u, y, q) => [w.a[0] + ux * u + nx * q, yf + y, w.a[1] + uz * u + nz * q];
  const uvw = (u, y) => [u * 0.5, y * 0.5];
  const hoehen = farbe && y0 < 1.6 && y1 > 1.6 ? [y0, 1.6, y1] : [y0, y1];   // Zwischenkante für den Höhenverlauf (Ruß oben)
  const laeufe = s => {   // Abschnitte gleicher Raumfarbe vor der Seite s
    if (!farbe) return [[u0, u1, -1]];
    const da = u => farbe.raum(w.a[0] + ux * u + nx * s * (h + 0.15), w.a[1] + uz * u + nz * s * (h + 0.15)), n = Math.max(1, Math.ceil((u1 - u0) / 0.2)), roh = [];
    for (let i = 0; i < n; i++) roh.push(da(u0 + (u1 - u0) * (i + 0.5) / n));
    for (let i = 1; i < n; i++) if (roh[i] < 0) roh[i] = roh[i - 1]; for (let i = n - 2; i >= 0; i--) if (roh[i] < 0) roh[i] = roh[i + 1];
    const aus = []; for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; if (aus.length && aus[aus.length - 1][2] === roh[i]) aus[aus.length - 1][1] = b; else aus.push([a, b, roh[i]]); } return aus;
  };
  let P = P0;
  const ton = r => { P = W && r >= 0 && farbe.weiss(r) ? W : P0; P.f = farbe ? q => farbe.von(r, q[1] - yf) : null; };
  const putz = () => { P = W ?? P0; P.f = () => LAIBUNG; };   // 0.99.50 6a: Fensterlaibung der Außenwand verputzt statt tapeziert
  const seiten = [laeufe(1), laeufe(-1)], deckel = seiten[0].find(l => l[2] >= 0) ? 0 : 1, vorn = seiten[deckel][0][2], hinten = seiten[deckel][seiten[deckel].length - 1][2];
  for (let i = 0; i + 1 < hoehen.length; i++) {
    const a = hoehen[i], b = hoehen[i + 1];
    for (const [s0, s1, r] of seiten[0]) { ton(r); P.quad(pt(s0, a, h), pt(s1, a, h), pt(s1, b, h), pt(s0, b, h), [nx, 0, nz], uvw(s0, a), uvw(s1, a), uvw(s1, b), uvw(s0, b)); }       // Seite +n
    for (const [s0, s1, r] of seiten[1]) { ton(r); P.quad(pt(s1, a, -h), pt(s0, a, -h), pt(s0, b, -h), pt(s1, b, -h), [-nx, 0, -nz], uvw(s1, a), uvw(s0, a), uvw(s0, b), uvw(s1, b)); }   // Seite −n
    ton(vorn); if (laib & 1) putz(); P.quad(pt(u0, a, -h), pt(u0, a, h), pt(u0, b, h), pt(u0, b, -h), [-ux, 0, -uz], uvw(0, a), uvw(0.3, a), uvw(0.3, b), uvw(0, b));   // Ende bei u0
    ton(hinten); if (laib & 2) putz(); P.quad(pt(u1, a, h), pt(u1, a, -h), pt(u1, b, -h), pt(u1, b, h), [ux, 0, uz], uvw(0, a), uvw(0.3, a), uvw(0.3, b), uvw(0, b));      // Ende bei u1
  }
  ton(vorn); P.quad(pt(u0, y1, h), pt(u1, y1, h), pt(u1, y1, -h), pt(u0, y1, -h), [0, 1, 0], uvw(u0, 0), uvw(u1, 0), uvw(u1, 0.3), uvw(u0, 0.3));      // Oberseite
  P0.f = null; if (W) W.f = null;
}

export const LAIBUNG = [0.8, 0.78, 0.74];
// 0.99.50 6a: Außenwände sind an beiden Enden um die halbe Dicke verlängert, damit die Ecke innen geschlossen ist; an vorspringenden Ecken ragte dieses Stück
// durch die Fassade und zeigte draußen einen Tapetenstreifen. Jetzt reicht jedes Ende nur so weit, wie beide Kanten noch 1 cm im Umriss liegen.
export function endenImUmriss(w, ring, ux, uz, nx, nz, L) {
  const h = w.d / 2, drin = u => [h, -h].every(q => { const x = w.a[0] + ux * u + nx * q, z = w.a[1] + uz * u + nz * q; return imPolygon(ring, x, z) && randAbstand(ring, x, z) >= 0.01; });
  let a = 0, b = L; while (a < Math.min(1.5, L / 2) && !drin(a)) a += 0.01; while (b > Math.max(L - 1.5, a + 0.05) && !drin(b)) b -= 0.01;
  return [drin(a) ? a : 0, drin(b) ? b : L, (drin(a) ? 0 : 1) | (drin(b) ? 0 : 2)];   // Wand in schmalem Vorsprung (passt nirgends hinein): bleibt, Ende verputzt
}

// weiss (Puffer): dorthin kommen die Flächen weiß gestrichener Räume – mehrere Geschosse können ihn teilen (ein Zeichenaufruf je Haus)
export function wandGeometrie(plan, farbe = null, weiss = null, ring = null) {
  const P = new Puffer(), yf = plan.yf;
  for (const w of plan.waende) {
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux, oe = [...(w.oe ?? [])].sort((p, q) => p[0] - q[0]), H = w.h ?? RAUM_HOEHE;
    const [ua, ub, raus = 0] = w.aus && ring ? endenImUmriss(w, ring, ux, uz, nx, nz, L) : [0, L], lb = w.aus ? 3 : 0;   // lb: Laibungen der Außenwand verputzt
    let u = ua, vor = raus & 1;
    for (const o of oe) {
      const o0 = Math.max(o[0], ua), o1 = Math.min(o[1], ub); if (o1 <= o0) { u = Math.max(u, o1); continue; }
      if (o0 > u + 1e-3) wandkasten(P, w, ux, uz, nx, nz, yf, u, o0, 0, H, farbe, weiss, vor | (lb & 2));
      if (o[2] > 0.02) wandkasten(P, w, ux, uz, nx, nz, yf, o0, o1, 0, o[2], farbe, weiss);               // Brüstung unter dem Fenster
      if (o[3] < H - 0.02) wandkasten(P, w, ux, uz, nx, nz, yf, o0, o1, o[3], H, farbe, weiss);   // Sturz über Tür/Fenster
      u = Math.max(u, o1); vor = lb & 1;
    }
    if (ub > u + 1e-3) wandkasten(P, w, ux, uz, nx, nz, yf, u, ub, 0, H, farbe, weiss, vor | (raus & 2));
  }
  return P.geo();
}

// Boden (oben = true) oder Decke (Unterseite) aus den Polygonen der Räume; typen = Filter auf die Bodenart ('holz'|'fliese'|null = alle) per Funktion pro Raum
const imLoch = (T, x, z) => { const dx = x - T.x, dz = z - T.z, l = dx * T.ux + dz * T.uz, q = Math.abs(dx * T.uz - dz * T.ux); return q <= T.B / 2 + 0.03 && Math.abs(l) <= T.L / 2 + 0.03; };
// 13.12. Gregor „Beim Treppenabgang sind ecken“: Quadrate, die nur teilweise in die (gedrehte) Öffnung ragen, standen als Zacken über dem Loch. Jetzt fällt jedes Quadrat weg,
// das die Öffnung berührt (eine Ecke in der Öffnung oder eine Lochecke im Quadrat); die Lücke deckt die Plattenoberseite (plattenO) mit geradem Rand.
const beruehrtLoch = (T, x, z, G) => [[x, z], [x + G, z], [x, z + G], [x + G, z + G]].some(([a, b]) => imLoch(T, a, b)) || lochEcken(T).some(([a, b]) => a > x && a < x + G && b > z && b < z + G);
export function flaechenGeometrie(plan, oben, bodenArt, loch = null, farbe = null) {   // farbe(Raumnummer) → [r,g,b] (P7)
  const P = new Puffer(), y = oben ? plan.yf + 0.005 : plan.yf + RAUM_HOEHE;
  for (const [ri, r] of plan.raeume.entries()) {
    if (bodenArt && bodenArt(r.typ) === false) continue;
    const ton = farbe?.(ri); P.f = ton ? () => ton : null;
    for (const pg of r.polys) {
      if (loch) {   // Treppenöffnung ausschneiden: Raster 0,25 m, nur Quadrate, deren Ecken im Raum liegen und deren Mitte nicht in der Öffnung liegt (Reste unter den Wänden verdeckt)
        const xs = pg.map(p => p[0]), zs = pg.map(p => p[1]), G = 0.25;
        for (let x = Math.floor(Math.min(...xs) / G) * G; x < Math.max(...xs); x += G) for (let z = Math.floor(Math.min(...zs) / G) * G; z < Math.max(...zs); z += G) {
          if (!imPolygon(pg, x + 0.01, z + 0.01) || !imPolygon(pg, x + G - 0.01, z + 0.01) || !imPolygon(pg, x + 0.01, z + G - 0.01) || !imPolygon(pg, x + G - 0.01, z + G - 0.01) || imLoch(loch, x + G / 2, z + G / 2) || beruehrtLoch(loch, x, z, G)) continue;
          const n = oben ? 1 : -1, q = [[x, z], [x + G, z], [x + G, z + G], [x, z + G]].map(a => [a[0], y, a[1]]), uv = q.map(a => [a[0] * 0.4, a[2] * 0.4]);
          if (oben) P.quad(q[0], q[3], q[2], q[1], [0, n, 0], uv[0], uv[3], uv[2], uv[1]); else P.quad(q[0], q[1], q[2], q[3], [0, n, 0], uv[0], uv[1], uv[2], uv[3]);
        }
        continue;
      }
      const pts = pg.map(p => new THREE.Vector2(p[0], p[1])); let tris;
      try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch { continue; }
      for (const [i, j, k] of tris) {
        let a = pts[i], b = pts[j], c = pts[k];
        const nach = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);   // Orientierung: oben = Normale +y
        if ((nach > 0) !== oben) [b, c] = [c, b];
        if (Math.abs(nach) < 1e-6) continue;
        P.tri([a.x, y, a.y], [b.x, y, b.y], [c.x, y, c.y], [0, oben ? 1 : -1, 0], [a.x * 0.4, a.y * 0.4], [b.x * 0.4, b.y * 0.4], [c.x * 0.4, c.y * 0.4]);
      }
    }
  }
  return P.geo();
}

// Geschossplatte (Fix 0.6.3): geschlossene Platte über der ganzen Hausgrundfläche (Umriss `ring`), nur die Treppenöffnung `loch` (T) bleibt frei.
// Unterseite (Normale −y) bei yU = Decke von innen; Oberseite (Normale +y) bei yO nur wenn gewünscht (dann liegt sie knapp unter dem Boden des Geschosses darüber
// und schließt alle Lücken zwischen den Raumböden/unter den Wänden); Lochränder als Wangen. Die Räume allein deckten Wandzonen, Ecken und Ränder nicht ab.
const lochEcken = (T, m = 0.03) => { const ax = T.uz, az = -T.ux, a = T.B / 2 + m, l = T.L / 2 + m; return [[-a, -l], [a, -l], [a, l], [-a, l]].map(([q, u]) => [T.x + ax * q + T.ux * u, T.z + az * q + T.uz * u]); };
export function plattenGeometrie(ring, yU, yO = null, loch = null, teil = 'beide', ton = null) {   // teil: 'beide' | 'unten' (nur Decke von innen) | 'oben' (Oberseite + Wangen); ton = [r,g,b]
  const P = new Puffer(); if (ton) P.f = () => ton; let pts = ring.map(p => new THREE.Vector2(p[0], p[1]));
  if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop();
  const hole = loch ? lochEcken(loch).map(p => new THREE.Vector2(p[0], p[1])) : [];
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, hole.length ? [hole] : []); } catch { return P.geo(); }
  const alle = [...pts, ...hole], uv = a => [a.x * 0.4, a.y * 0.4];
  for (const [i, j, k] of tris) {
    let a = alle[i], b = alle[j], c = alle[k];
    const nach = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y); if (Math.abs(nach) < 1e-9) continue;
    const vA = (p, y) => [p.x, y, p.y];
    // Orientierung wie in flaechenGeometrie: nach > 0 ⇒ (a,b,c) zeigt nach oben; Unterseite braucht die umgekehrte Reihenfolge
    const oben = nach > 0 ? [a, b, c] : [a, c, b], unten = nach > 0 ? [a, c, b] : [a, b, c];
    if (teil !== 'oben') P.tri(vA(unten[0], yU), vA(unten[1], yU), vA(unten[2], yU), [0, -1, 0], uv(unten[0]), uv(unten[1]), uv(unten[2]));
    if (yO !== null && teil !== 'unten') P.tri(vA(oben[0], yO), vA(oben[1], yO), vA(oben[2], yO), [0, 1, 0], uv(oben[0]), uv(oben[1]), uv(oben[2]));
  }
  if (loch && yO !== null && teil !== 'unten') {   // Wangen der Öffnung (Normale zeigt in die Öffnung hinein)
    for (let i = 0; i < 4; i++) {
      const a = hole[i], b = hole[(i + 1) % 4], ex = b.x - a.x, ez = b.y - a.y, l = Math.hypot(ex, ez), nx = ez / l, nz = -ex / l, mx = (a.x + b.x) / 2 - loch.x, mz = (a.y + b.y) / 2 - loch.z;
      const s = (nx * mx + nz * mz) > 0 ? -1 : 1;   // nach innen (zum Lochmittelpunkt)
      P.quad([a.x, yU, a.y], [b.x, yU, b.y], [b.x, yO, b.y], [a.x, yO, a.y], [s * nx, 0, s * nz], [0, 0], [1, 0], [1, 1], [0, 1]);
      P.quad([a.x, yO, a.y], [b.x, yO, b.y], [b.x, yU, b.y], [a.x, yU, a.y], [-s * nx, 0, -s * nz], [0, 1], [1, 1], [1, 0], [0, 0]);
    }
  }
  return P.geo();
}

// Türblatt (Haustür): Ursprung = Drehpunkt (Scharnier) am Boden, Blatt läuft nach +x, Dicke in z; Füllung + Rahmenleisten + Klinke + dunkle Glasfläche
export function tuerBlattGeometrie(b = 1.04, h = 2.05, d = 0.05) {
  const P = new Puffer(), box = (x0, x1, y0, y1, z0, z1, farbe) => {
    const q = (a, bb, c, dd, n) => P.quad(a, bb, c, dd, n, [0, 0], [1, 0], [1, 1], [0, 1]);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  };
  box(0, b, 0, h, -d / 2, d / 2);
  box(b - 0.18, b - 0.1, 0.95, 1.08, d / 2, d / 2 + 0.06);   // Klinke (außen)
  box(b - 0.18, b - 0.1, 0.95, 1.08, -d / 2 - 0.06, -d / 2);   // Klinke (innen)
  return P.geo();
}

// Treppe T (Mitte x/z, Achse u nach oben, Länge L, Breite B, Höhe h) als 12 Stufen; Stufenoberkante auf 60 % der Stufe, damit sie zum linearen Höhenverlauf der Figur passt
export function treppeGeometrie(T, yf, ton = null) {
  const P = new Puffer(); if (ton) P.f = () => ton; const N = 12, run = T.L / N, rise = T.h / N, ax = T.uz, az = -T.ux;   // Querachse (cos w, −sin w) = (uz, −ux)
  const pt = (a, l, y) => [T.x + ax * a + T.ux * l, y, T.z + az * a + T.uz * l];
  for (let i = 0; i < N; i++) {
    const l0 = -T.L / 2 + i * run, l1 = l0 + run, y1 = yf + (i + 0.6) * rise, y0 = yf + Math.max(0, i - 0.4) * rise, b = T.B / 2;
    P.quad(pt(-b, l0, y1), pt(-b, l1, y1), pt(b, l1, y1), pt(b, l0, y1), [0, 1, 0], [0, 0], [0, 1], [1, 1], [1, 0]);   // Trittfläche (Normale +y)
    P.quad(pt(b, l0, y0), pt(-b, l0, y0), pt(-b, l0, y1), pt(b, l0, y1), [-T.ux, 0, -T.uz], [0, 0], [1, 0], [1, 1], [0, 1]);   // Stirnseite (zeigt nach unten die Treppe hinab)
  }
  return P.geo();
}
export { GESCHOSS_H };

// 0.99.47 Großhalle (gemeinsam/grosshalle.mjs): Lichthof als „Loch“ für plattenGeometrie (Rechteck aus vier Ecken) und Quader für Kran, Kranbahn und Geländerpfosten
export function hofLoch(hof) {
  const [p0, p1, , p3] = hof, ex = p1[0] - p0[0], ez = p1[1] - p0[1], L = Math.hypot(ex, ez), B = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  return { x: hof.reduce((s, p) => s + p[0], 0) / 4, z: hof.reduce((s, p) => s + p[1], 0) / 4, ux: ex / L, uz: ez / L, L, B };
}
// liste: [{ a: [x, z], b: [x, z], y0, y1, b2 (halbe Breite) }] – Quader längs a → b
export function quaderGeometrie(liste, ton = null) {
  const P = new Puffer(); if (ton) P.f = () => ton;
  for (const q of liste) {
    const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = uz * q.b2, nz = -ux * q.b2;
    const e = (p, s, y) => [p[0] + nx * s, y, p[1] + nz * s], A = q.a, B = q.b;
    const s = [[e(A, -1, q.y0), e(B, -1, q.y0), e(B, -1, q.y1), e(A, -1, q.y1), [-uz, 0, ux]], [e(B, 1, q.y0), e(A, 1, q.y0), e(A, 1, q.y1), e(B, 1, q.y1), [uz, 0, -ux]],
      [e(A, -1, q.y1), e(B, -1, q.y1), e(B, 1, q.y1), e(A, 1, q.y1), [0, 1, 0]], [e(A, 1, q.y0), e(B, 1, q.y0), e(B, -1, q.y0), e(A, -1, q.y0), [0, -1, 0]],
      [e(A, 1, q.y0), e(A, -1, q.y0), e(A, -1, q.y1), e(A, 1, q.y1), [-ux, 0, -uz]], [e(B, -1, q.y0), e(B, 1, q.y0), e(B, 1, q.y1), e(B, -1, q.y1), [ux, 0, uz]]];
    for (const [a, b, c, d, n] of s) P.quad(a, b, c, d, n, [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  return P.geo();
}
