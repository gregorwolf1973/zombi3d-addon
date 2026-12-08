// Rand und Schutt eines Wandlochs (E6): Mauerwerk an Laibung und Sturz mit herausstehenden Ziegeln, Ziegelkragen um die Öffnung (unter dem abgeplatzten Putz der
// Außenhaut), Schwelle, Schuttrampe nach draußen und lose Brocken. Reine Geometrie in Weltkoordinaten (zwei Netze: Ziegel, Schutt); Materialien in client/innenhaus.mjs.
import * as THREE from 'three';
import { Puffer } from './innengeometrie.mjs';
import { RAUM_HOEHE } from '../gemeinsam/innenplan.mjs';
import { LOCH_HOEHE } from '../gemeinsam/wandloch.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

const KRAGEN = 0.55, AUSSEN = 0.22;   // m: Breite des Ziegelkragens; so weit reicht die Laibung über die Wand hinaus bis zur Außenhaut

export function ziegelTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = mulberry32(7);
  g.fillStyle = '#8f887d'; g.fillRect(0, 0, 256, 256);
  const reihen = 8, h = 256 / reihen, b = 128;
  for (let j = 0; j < reihen; j++) for (let i = -1; i < 2; i++) {
    const x = i * b + (j % 2 ? b / 2 : 0), t = r();
    g.fillStyle = `rgb(${Math.round(128 + t * 50)},${Math.round(58 + t * 26)},${Math.round(42 + t * 18)})`; g.fillRect(x + 3, j * h + 3, b - 6, h - 6);
    g.fillStyle = 'rgba(0,0,0,0.14)'; for (let n = 0; n < 5; n++) g.fillRect(x + 3 + r() * (b - 14), j * h + 3 + r() * (h - 10), 4 + r() * 8, 2 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Viereck mit gewünschter Normale (Reihenfolge wird passend gedreht)
function viereck(P, a, b, c, d, n, uv) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const s = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  if (s >= 0) P.quad(a, b, c, d, n, uv[0], uv[1], uv[2], uv[3]); else P.quad(a, d, c, b, n, uv[0], uv[3], uv[2], uv[1]);
}
// Quader aus drei Achsen (Mitte m, Halbachsen A, B, C als Vektoren); unten = auch die Unterseite
function quader(P, m, A, B, C, k = 2, unten = false) {
  const p = (a, b, c) => [m[0] + A[0] * a + B[0] * b + C[0] * c, m[1] + A[1] * a + B[1] * b + C[1] * c, m[2] + A[2] * a + B[2] * b + C[2] * c];
  const len = v => Math.hypot(v[0], v[1], v[2]) || 1, nrm = (v, s) => { const l = len(v) * s; return [v[0] / l, v[1] / l, v[2] / l]; };
  const la = len(A) * 2 * k, lb = len(B) * 2 * k, lc = len(C) * 2 * k, uv = (x, y) => [[0, 0], [x, 0], [x, y], [0, y]];
  for (const s of [1, -1]) {
    viereck(P, p(s, -1, -1), p(s, 1, -1), p(s, 1, 1), p(s, -1, 1), nrm(A, s), uv(lb, lc));
    if (s > 0 || unten) viereck(P, p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1), nrm(B, s), uv(la, lc));
    viereck(P, p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s), nrm(C, s), uv(la, lb));
  }
}

// 0.99.38: läuft die Außenwand am Ende `e` ('a' | 'b') gerade in eine andere Außenwand weiter? Dann reicht der Ziegelkragen über das Wandende hinaus – der Shader
// (client/innenschnitt.mjs imWandloch) spart die Außenhaut gezackt bis rund 0,4 m über den Lochrand aus, sonst sähe man dort durch die Hauswand
function weiter(plan, w, e) {
  const p = w[e], L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L;
  return plan.waende.some(v => v !== w && v.aus && ['a', 'b'].some(f => { if (Math.hypot(v[f][0] - p[0], v[f][1] - p[1]) > 0.05) return false; const g = v[f === 'a' ? 'b' : 'a'], l = Math.hypot(g[0] - p[0], g[1] - p[1]) || 1; return ((g[0] - p[0]) * ux + (g[1] - p[1]) * uz) / l * (e === 'a' ? -1 : 1) > 0.95; }));
}

// plan = Hausplan, oeffnungen = lochOeffnungen(haus) (gemeinsam/wandloch.mjs), hoehe(x, z) = Boden (Gelände samt Rampe). → { ziegel, schutt } (BufferGeometry)
export function lochrandGeometrie(plan, oeffnungen, hoehe) {
  const Z = new Puffer(), S = new Puffer(), yf = plan.yf;
  for (const o of oeffnungen) {
    const H = o.h ?? LOCH_HOEHE;   // 0.99.38 ein geschlucktes Fenster macht das Loch höher
    const w = plan.waende[o.wi], { ux, uz, nx, nz, u0, u1 } = o, hd = o.d / 2, qa = o.aus ? hd + AUSSEN : hd + 0.004, qi = -hd - 0.004, r = mulberry32(Math.round((o.x * 31 + o.z * 17 + u0 * 7) * 100) | 0);
    const pt = (u, y, q) => [w.a[0] + ux * u + nx * q, yf + y, w.a[1] + uz * u + nz * q], U = [ux, 0, uz], N = [nx, 0, nz], k = 2;
    // Laibungen und Sturz (Mauerwerk im Wandquerschnitt)
    viereck(Z, pt(u0 + 0.004, 0, qi), pt(u0 + 0.004, 0, qa), pt(u0 + 0.004, H, qa), pt(u0 + 0.004, H, qi), U, [[0, 0], [(qa - qi) * k, 0], [(qa - qi) * k, H * k], [0, H * k]]);
    viereck(Z, pt(u1 - 0.004, 0, qi), pt(u1 - 0.004, 0, qa), pt(u1 - 0.004, H, qa), pt(u1 - 0.004, H, qi), [-ux, 0, -uz], [[0, 0], [(qa - qi) * k, 0], [(qa - qi) * k, H * k], [0, H * k]]);
    viereck(Z, pt(u0, H - 0.004, qi), pt(u1, H - 0.004, qi), pt(u1, H - 0.004, qa), pt(u0, H - 0.004, qa), [0, -1, 0], [[0, 0], [(u1 - u0) * k, 0], [(u1 - u0) * k, (qa - qi) * k], [0, (qa - qi) * k]]);
    // Ziegelkragen auf der Außenseite der Wand (sichtbar, wo die Außenhaut weggebrochen ist) – nur Außenwände
    if (o.aus) {
      const q = hd + 0.012, a = weiter(plan, w, 'a') ? u0 - KRAGEN : Math.max(0, u0 - KRAGEN), b = weiter(plan, w, 'b') ? u1 + KRAGEN : Math.min(o.L, u1 + KRAGEN), oben = Math.min(w.h ?? RAUM_HOEHE, H + KRAGEN);
      const fl = (ua, ub, ya, yb) => { if (ub - ua > 0.01 && yb - ya > 0.01) viereck(Z, pt(ua, ya, q), pt(ub, ya, q), pt(ub, yb, q), pt(ua, yb, q), N, [[ua * k, ya * k], [ub * k, ya * k], [ub * k, yb * k], [ua * k, yb * k]]); };
      fl(a, u0, 0, H); fl(u1, b, 0, H); fl(a, b, H, oben);
    }
    // herausstehende Ziegel an Laibungen und Sturz: gezackter Rand
    const zahn = Math.min(0.26, (u1 - u0) * 0.09), qm = (qa + qi) / 2, qh = (qa - qi) / 2;
    for (const [seite, ub] of [[1, u0], [-1, u1]]) for (let y = 0.12 + r() * 0.2; y < H - 0.15; y += 0.2 + r() * 0.35) {
      const l = zahn * (0.35 + r() * 0.65), c = pt(ub + seite * l / 2, y, qm);
      quader(Z, c, [ux * l / 2, 0, uz * l / 2], [0, 0.055, 0], [nx * qh, 0, nz * qh], k, true);
    }
    for (let u = u0 + 0.15 + r() * 0.3; u < u1 - 0.2; u += 0.3 + r() * 0.5) { const l = 0.06 + r() * 0.12; quader(Z, pt(u, H - l / 2, qm), [ux * 0.11, 0, uz * 0.11], [0, l / 2, 0], [nx * qh, 0, nz * qh], k, true); }
    // Schwelle (unter der Wand fehlt der Raumboden)
    viereck(S, pt(u0, 0.006, qi - 0.02), pt(u1, 0.006, qi - 0.02), pt(u1, 0.006, qa + 0.02), pt(u0, 0.006, qa + 0.02), [0, 1, 0], [[0, 0], [u1 - u0, 0], [u1 - u0, qa - qi], [0, qa - qi]]);
    // Schuttrampe nach draußen: folgt dem begehbaren Boden (Innen.boden: Rampe vom Hausboden zum Gelände)
    if (o.aus) {
      const nu = 5, nq = 4, pu = i => u0 - 0.35 + (u1 - u0 + 0.7) * i / nu, pq = j => qa + 0.02 + 1.55 * j / nq, gp = [];
      for (let j = 0; j <= nq; j++) for (let i = 0; i <= nu; i++) { const p = pt(pu(i), 0, pq(j)), rand = i === 0 || i === nu || j === nq; p[1] = j === 0 ? yf + 0.006 : hoehe(p[0], p[2]) + (rand ? 0.01 : 0.03 + r() * 0.07); gp.push(p); }
      for (let j = 0; j < nq; j++) for (let i = 0; i < nu; i++) { const a = gp[j * (nu + 1) + i], b = gp[j * (nu + 1) + i + 1], c = gp[(j + 1) * (nu + 1) + i + 1], d = gp[(j + 1) * (nu + 1) + i]; viereck(S, a, b, c, d, [0, 1, 0], [[a[0] * 0.5, a[2] * 0.5], [b[0] * 0.5, b[2] * 0.5], [c[0] * 0.5, c[2] * 0.5], [d[0] * 0.5, d[2] * 0.5]]); }
    }
    // lose Brocken: draußen mehr, drinnen weniger; Ziegel und Putzstücke gemischt
    const brocken = (q0, q1, n) => {
      for (let i = 0; i < n; i++) {
        const u = u0 - 0.4 + r() * (u1 - u0 + 0.8), q = q0 + r() * (q1 - q0), s = 0.07 + r() * r() * 0.2, dreh = r() * Math.PI, kipp = (r() - 0.5) * 0.7, p = pt(u, 0, q);
        const y = Math.abs(q) > hd + 0.3 ? hoehe(p[0], p[2]) : yf, c = Math.cos(dreh), sn = Math.sin(dreh);
        quader(r() < 0.6 ? Z : S, [p[0], y + s * 0.45, p[2]], [c * s * 1.5, kipp * s, sn * s * 1.5], [0, s * 0.6, 0], [-sn * s, 0, c * s], 3);
      }
    };
    if (o.aus) { brocken(hd + 0.3, hd + 2.3, 16); brocken(-hd - 1.3, -hd - 0.25, 7); } else { brocken(hd + 0.25, hd + 1.2, 7); brocken(-hd - 1.2, -hd - 0.25, 7); }
  }
  return { ziegel: Z.geo(), schutt: S.geo() };
}
