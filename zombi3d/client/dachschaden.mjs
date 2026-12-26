// 16.12.2026 Gregor: „ein Fenster schwebt in der Luft, das Dach ist irgendwie nicht wirklich eingestürzt“ – zerschossene Dächer als echter Dachstuhl statt Flecken aus Rauschen.
// dachLoch(): Form des Schadens je Haus (Abstand zum Rand in m, > 0 = weg), steht als Abstandsfeld in der Kriegskarte (G, client/kriegsschaden.mjs karte()) und schneidet
// Ziegel, Dachunterseite, Rinnen, Dachfenster und Solarmodule gleich aus (DACH_SD). Dachschaden baut je geladener Hauskachel aus den wirklichen Dachflächen dazu:
// Sparren und Latten (am Rand abgebrochen, teils hängend), die Innenseite der Giebelwände mit Mauerdicke und Fensteröffnung, den Dachboden mit Schutt und hineingestürzte Dachstücke.
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';
import { FELD, feldUV, schuttTeil, schuttMaterial, teileMaterial } from './truemmerformen.mjs';
import { SPAREN } from './sparen.mjs';

export const SD_TEILER = 32, SD_NULL = 128;   // G-Kanal: 128 + 32 · Abstand (m); 0 = heil (−4 m)
export const sdWert = d => Math.max(1, Math.min(255, Math.round(SD_NULL + SD_TEILER * d)));
// Shader: Abstand zum Lochrand an der Weltstelle p (zwischen den 1-m-Feldern geglättet). Braucht tKrieg und uKriegA
export const DACH_SD = `
float dachSd(vec2 p) {
  if (uKriegA.z <= 0.0) return -4.0;
  ivec2 n = textureSize(tKrieg, 0); vec2 t = (p - uKriegA.xy) * uKriegA.zw * vec2(n) - 0.5; ivec2 i = ivec2(floor(t));
  if (i.x < 0 || i.y < 0 || i.x >= n.x - 1 || i.y >= n.y - 1) return -4.0;
  vec2 f = t - vec2(i);
  float g = mix(mix(texelFetch(tKrieg, i, 0).g, texelFetch(tKrieg, i + ivec2(1, 0), 0).g, f.x), mix(texelFetch(tKrieg, i + ivec2(0, 1), 0).g, texelFetch(tKrieg, i + ivec2(1, 1), 0).g, f.x), f.y);
  return (g * 255.0 - ${SD_NULL}.0) / ${SD_TEILER}.0;
}
`;
const glatt = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash01(a * 73 + s, b, 5); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
// Achsen des Hauses: u längs der längsten Wand, v quer
export function hausAchsen(r) {
  let la = 0, w = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > la) { la = l; w = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
  const ux = Math.cos(w), uz = Math.sin(w), o = { w, ux, uz, u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
  for (const p of r) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; o.u0 = Math.min(o.u0, u); o.u1 = Math.max(o.u1, u); o.v0 = Math.min(o.v0, v); o.v1 = Math.max(o.v1, v); }
  return o;
}
// e: { ring, nr, dach }; dach > 0,85 = eingestürzt (nur Reste an einem Giebel und einer Traufe), sonst eine Einschlagstelle, manchmal eine zweite kleinere. Gibt f(x, z) → Abstand zum Rand
export function dachLoch(e) {
  const A = hausAchsen(e.ring), L = A.u1 - A.u0, B = A.v1 - A.v0, h = k => hash01(e.nr, 900 + k, 3), S = e.nr % 997;
  const unruhe = (u, v) => (glatt(u * 0.8, v * 0.8, S) - 0.5) * 1.3 + (glatt(u * 2.3 + 9, v * 2.3, S + 1) - 0.5) * 0.5;
  let grund;
  if (e.dach > 0.85) {
    const ende = h(0) < 0.7 ? Math.min(0.28 * L, 0.9 + 2.4 * h(1)) : -2, seite = Math.min(0.24 * B, 0.5 + 1.5 * h(2)), vorn = h(3) < 0.5, links = h(4) < 0.5;
    grund = (u, v) => Math.min(vorn ? u - A.u0 - ende : A.u1 - ende - u, links ? v - A.v0 - seite : A.v1 - seite - v);
  } else {
    const seite = h(5) < 0.5 ? -1 : 1, k = [{ u: A.u0 + L * (0.28 + 0.44 * h(6)), v: (A.v0 + A.v1) / 2 + seite * B * (0.1 + 0.12 * h(7)), ru: Math.max(1.1, Math.min(4.2, L * (0.2 + 0.08 * h(8)))), rv: Math.max(1.1, Math.min(4, B * (0.27 + 0.08 * h(9)))) }];
    if (h(10) < 0.45 && L > 7) k.push({ u: A.u0 + L * (k[0].u - A.u0 < L / 2 ? 0.82 : 0.18), v: (A.v0 + A.v1) / 2 - seite * B * 0.22, ru: 0.9 + 0.5 * h(11), rv: 0.8 + 0.4 * h(12) });
    grund = (u, v) => Math.max(...k.map(q => (1 - Math.hypot((u - q.u) / q.ru, (v - q.v) / q.rv)) * Math.min(q.ru, q.rv)));
  }
  return (x, z) => { const u = x * A.ux + z * A.uz, v = -x * A.uz + z * A.ux; return grund(u, v) + unruhe(u, v); };
}

// vereinigte Strecken [a0, a1] eines Dreiecksnetzes (2D, p = [a, t]) bei t = t0
export function schnittlinie(dreiecke, t0) {
  const l = [];
  for (const d of dreiecke) {
    let a0 = Infinity, a1 = -Infinity;
    for (let i = 0; i < 3; i++) { const p = d[i], q = d[(i + 1) % 3]; if ((p[1] > t0) === (q[1] > t0)) continue; const a = p[0] + (q[0] - p[0]) * (t0 - p[1]) / (q[1] - p[1]); a0 = Math.min(a0, a); a1 = Math.max(a1, a); }
    if (a1 - a0 > 1e-3) l.push([a0, a1]);
  }
  l.sort((p, q) => p[0] - q[0]); const aus = [];
  for (const s of l) { const e = aus[aus.length - 1]; if (e && s[0] <= e[1] + 0.02) e[1] = Math.max(e[1], s[1]); else aus.push([...s]); }
  return aus;
}

const V = (x, y, z) => [x, y, z], plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ein = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
class Netz {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  dreieck(a, b, c, n, ua, ub, uc, f) { this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.uv.push(...ua, ...ub, ...uc); for (let i = 0; i < 3; i++) this.c.push(f[0], f[1], f[2]); }
  viereck(a, b, c, d, n, uv, f) { if (punkt(kreuz(plus(b, a, -1), plus(c, a, -1)), n) < 0) { [b, d] = [d, b]; uv = [uv[0], uv[3], uv[2], uv[1]]; } this.dreieck(a, b, c, n, uv[0], uv[1], uv[2], f); this.dreieck(a, c, d, n, uv[0], uv[2], uv[3], f); }
  // Balken von a nach b, Breite entlang q, Höhe entlang h (Einheitsvektoren); Holz läuft längs
  balken(a, b, q, h, breit, hoch, feld, f, versatz = 0, maserung = 1.6, schlicht = false) {
    const l = Math.min(1, Math.hypot(...plus(b, a, -1)) / maserung), r = versatz * (1 - l), ecke = (p, i, j) => plus(plus(p, q, i * breit / 2), h, j * hoch / 2), laengs = ein(plus(b, a, -1));
    for (const [i0, j0, i1, j1, n, k] of [[-1, 1, 1, 1, h, 1], [1, 1, 1, -1, q, 0.8], [1, -1, -1, -1, plus(V(0, 0, 0), h, -1), 0.55], [-1, -1, -1, 1, plus(V(0, 0, 0), q, -1), 0.8]]) {
      if (schlicht && k === 0.55) continue;
      const b0 = 0.1 + versatz * 0.6, b1 = b0 + 0.25;
      this.viereck(ecke(a, i0, j0), ecke(b, i0, j0), ecke(b, i1, j1), ecke(a, i1, j1), n, [feldUV(feld, r, b0), feldUV(feld, r + l, b0), feldUV(feld, r + l, b1), feldUV(feld, r, b1)], f.map(x => x * k));
    }
    if (!schlicht) for (const [p, n] of [[a, plus(V(0, 0, 0), laengs, -1)], [b, laengs]]) this.viereck(ecke(p, -1, -1), ecke(p, 1, -1), ecke(p, 1, 1), ecke(p, -1, 1), n, [feldUV(FELD.holz, 0.1, 0.1), feldUV(FELD.holz, 0.25, 0.1), feldUV(FELD.holz, 0.25, 0.25), feldUV(FELD.holz, 0.1, 0.25)], [0.9, 0.8, 0.62]);   // helle Bruchstelle
  }
  fertig() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}
const imRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const amRand = (r, x, z) => { let m = Infinity; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };

const WEIT = SPAREN ? 70 : 160;
const MAUER = 0.24, TIEFER = 0.14;   // m Mauerdicke; so weit bleibt die Mauerkrone unter der Dachhaut
// 17.12. Gregor: „unten der Boden, dann Luft, dann Schutt als Fläche“ – unter niedrigen Flachdächern hing der Dachboden mitten im Raum (Dach − 2,45 m, oft 1 bis 1,6 m über dem
// Fußboden). Jetzt liegt der Schutt immer auf etwas: in begehbaren Häusern (e.innen: { yf, decken }) auf der obersten Zwischendecke unter dem Dach, sonst auf dem Hausboden (e.zg).
export function schuttBoden(boden, oben, e) {
  const decken = e.innen?.decken ?? 0, yf = e.innen?.yf ?? e.zg + 0.08; if (!Number.isFinite(yf)) return boden;
  for (let k = decken; k > 0; k--) { const d = yf + (k - 1) * 2.8 + 2.62; if (k === decken && boden >= d) return boden; if (oben > d + 0.4) return d; }
  return decken || boden < yf + 2.2 ? yf + 0.02 : boden;
}
// Alle Teile eines Hauses. e: { ring, nr, dach, f: Abstand(x, z) }; dach/flach: Dreiecke [[x,y,z]×3 + n + farbe]; wand: Dreiecke mit Normale; fenster: [{ x, y, z, yaw, sx, sy }]; N: { teile, ziegel, boden, mauer }; decke: Oberkante des obersten Geschosses
export function hausDachBauen(e, dachflaechen, wand, fenster, N, { fein = true } = {}) {
  const h = (k, j = 0) => hash01(e.nr * 7 + j, k, 3), russ = 0.45 + 0.35 * h(1), holz = [0.62 * russ, 0.52 * russ, 0.44 * russ], A = hausAchsen(e.ring), U = [A.ux, 0, A.uz], Q = [-A.uz, 0, A.ux];
  if (!dachflaechen.length) return null;
  // Dachflächen: Dreiecke gleicher Ebene zusammen
  const ebenen = new Map(); let steil = 0, traufe;
  for (const d of dachflaechen) { const k = d.n.map(x => Math.round(x * 12)).join() + '|' + Math.round(punkt(d.n, d.p[0]) * 4), g = ebenen.get(k) ?? ebenen.set(k, { n: d.n, d: [], farbe: d.farbe }).get(k); g.d.push(d.p); if (d.n[1] < 0.985) steil++; }
  const hoehe = (g, x, z) => (punkt(g.n, g.d[0][0]) - g.n[0] * x - g.n[2] * z) / g.n[1];
  // Dachboden: auf Höhe der Mauerkrone (Dachhöhe über der Außenwand), unter dem Flachdach ein Geschoss tiefer; niedrigere Anbauten haben ihren eigenen
  const rand = []; e.ring.forEach((p, i) => { const q = e.ring[(i + 1) % e.ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / 0.7)); for (let k = 0; k < n; k++) rand.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); });
  const inDreieck = (d, x, z) => { let s = 0; for (let i = 0; i < 3; i++) { const p = d[i], q = d[(i + 1) % 3], k = (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]); if (Math.abs(k) < 1e-6) continue; if (s && Math.sign(k) !== s) return false; s = Math.sign(k); } return true; };
  let haupt = null; for (const g of ebenen.values()) {
    g.gross = g.d.reduce((s, d) => s + Math.hypot(...kreuz(plus(d[1], d[0], -1), plus(d[2], d[0], -1))) / 2, 0); g.oben = Math.max(...g.d.flat().map(p => p[1])); g.krone = Infinity;
    if (g.n[1] < 0.985) for (const [x, z] of rand) if (g.d.some(d => inDreieck(d, x, z))) g.krone = Math.min(g.krone, hoehe(g, x, z));
    if (g.n[1] < 0.985 && g.krone < Infinity && (!haupt || g.gross > haupt.gross)) haupt = g;
  }
  traufe = haupt ? Math.max(haupt.krone - 0.05, e.decke ?? -Infinity) : -Infinity; if (haupt && traufe > haupt.oben - 0.8) traufe = haupt.krone - 0.05;
  for (const g of ebenen.values()) g.boden = g.n[1] > 0.985 ? g.oben - 2.45 : haupt && g.oben > traufe + 0.5 ? traufe : (g.krone < Infinity ? g.krone : g.oben - 1) - 0.05;
  for (const g of ebenen.values()) g.boden = schuttBoden(g.boden, g.oben, e);
  if (!haupt) { haupt = [...ebenen.values()].sort((p, q) => q.gross - p.gross)[0]; traufe = haupt.boden; }
  const bodenAn = (x, z) => { for (const g of ebenen.values()) if (g.d.some(d => inDreieck(d, x, z))) return hoehe(g, x, z) > g.boden + 0.25 ? g.boden : null; return null; };
  let nr = 0;
  for (const g of ebenen.values()) {
    const flach = g.n[1] > 0.985, t = flach ? Q : ein([g.n[0], -(g.n[0] ** 2 + g.n[2] ** 2) / g.n[1], g.n[2]]), a = flach ? U : ein(kreuz(g.n, t)), o = g.d[0][0], n = g.n;   // t: hangabwärts, a: längs der Traufe
    const eben = g.d.map(d => d.map(p => [punkt(plus(p, o, -1), a), punkt(plus(p, o, -1), t)])), gedreht = eben.map(d => d.map(p => [p[1], p[0]]));
    const ort = (aa, tt, tief) => plus(plus(plus(o, a, aa), t, tt), n, -tief), sd = p => e.f(p[0], p[2]);
    const grenzen = k => { let x0 = Infinity, x1 = -Infinity; for (const d of eben) for (const p of d) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); } return [x0, x1]; };
    // Stücke einer Linie, die stehen bleiben: verdeckt (tief im heilen Dach) und weggebrochen (weiter als bruch im Loch) fallen weg
    const laufe = (von, bis, stelle, verdeckt, bruch, fn) => { const S = 0.2; let start = null, letzte = von; for (let x = von; ; x = Math.min(bis, x + S)) { const d = sd(stelle(x)), an = d > verdeckt && d < bruch; if (an && start === null) start = x; if ((!an || x >= bis) && start !== null) { const ende = an ? x : letzte; if (ende - start > 0.12) fn(start, ende, d >= bruch, start > von + 0.01 && sd(stelle(start - S)) >= bruch); start = null; } letzte = x; if (x >= bis) break; } };
    const [a0, a1] = grenzen(0), [t0, t1] = grenzen(1), abstand = flach ? 1.1 : 0.78;
    for (let x = a0 + 0.12; x < a1; x += abstand, nr++) {
      const z = h(20 + nr), ganz = !flach && e.dach < 0.85 && z < 0.22, bruch = ganz ? 99 : 0.1 + 1.7 * h(400 + nr) ** 1.5;
      for (const [s0, s1] of schnittlinie(gedreht, x)) laufe(s0 + 0.05, s1 - 0.05, y => ort(x, y, 0), -1.1, bruch, (p, q, weiter, vorher) => {
        const tief = flach ? 0.22 : 0.13; N.teile.balken(ort(x, p, tief), ort(x, q, tief), a, n, flach ? 0.14 : 0.1, flach ? 0.2 : 0.17, FELD.altholz, holz.map(k => k * (0.8 + 0.4 * z)), z);
        // geknickt: das abgebrochene Ende hängt nach innen
        for (const [an, y, vz] of [[weiter, q, 1], [vorher, p, -1]]) if (an && h(800 + nr, vz) < 0.45) { const l = 0.5 + 1.1 * h(820 + nr, vz), w = 0.5 + 0.8 * h(840 + nr, vz), r = ein(plus(plus([0, 0, 0], t, vz * Math.cos(w)), [0, 1, 0], -Math.sin(w) - 0.25)), von = ort(x, y, tief), bis = plus(von, r, l); if (bis[1] > g.boden) N.teile.balken(von, bis, a, ein(kreuz(a, r)), 0.1, 0.16, FELD.altholz, holz, z); }
      });
    }
    if (fein || !flach) for (let y = t0 + 0.2, k = 0; y < t1; y += flach ? 0.45 : fein ? 0.34 : 0.68, k++) {   // Latten (unter Kies: Bewehrungsstahl)
      for (const [s0, s1] of schnittlinie(eben, y)) laufe(s0 + 0.04, s1 - 0.04, x => ort(x, y, 0), -0.45, 0.06 + 0.95 * h(1200 + nr * 3 + k) ** 2, (p, q) => {
        if (flach) N.teile.balken(ort(p, y, 0.12), ort(q, y, 0.12), t, n, 0.02, 0.02, FELD.rost, [0.7, 0.6, 0.5], 0, 1.6, true); else N.teile.balken(ort(p, y, 0.035), ort(q, y, 0.035), t, n, 0.05, 0.035, FELD.holz, holz.map(x => x * (1 + 0.5 * h(1600 + k))), h(1700 + k), 2.4, true);
      });
    }
    nr += 40;
  }
  // Giebelwände: Innenseite mit Mauerdicke, Fensteröffnungen ausgespart
  const waende = new Map();
  for (const d of wand) { if (Math.abs(d.n[1]) > 0.2 || Math.max(d.p[0][1], d.p[1][1], d.p[2][1]) < traufe + 0.15) continue; const k = d.n.map(x => Math.round(x * 12)).join() + '|' + Math.round(punkt(d.n, d.p[0]) * 4); (waende.get(k) ?? waende.set(k, { n: ein([d.n[0], 0, d.n[2]]), d: [] }).get(k)).d.push(d.p); }
  let giebel = 0;
  if (steil) for (const g of waende.values()) {
    const a = [-g.n[2], 0, g.n[0]], o = g.d[0][0], eben = g.d.map(d => d.map(p => [punkt(plus(p, o, -1), a), p[1]])), loch = [];
    for (const f of fenster) { const q = plus([f.x, f.y, f.z], o, -1); if (Math.abs(punkt(q, g.n)) > 0.35 || Math.abs(Math.sin(f.yaw) - g.n[0]) + Math.abs(Math.cos(f.yaw) - g.n[2]) > 0.3 || f.y + f.sy < traufe) continue; const m = punkt(q, a); loch.push([m - f.sx / 2, m + f.sx / 2, f.y + TIEFER, f.y + f.sy + TIEFER]); }
    const stufen = [...new Set([traufe - 0.3, ...eben.flat().map(p => p[1]), ...loch.flatMap(l => [l[2], l[3]])].filter(y => y >= traufe - 0.3).map(y => Math.round(y * 1000) / 1000))].sort((p, q) => p - q);
    const oben = eben.flat().reduce((m, p) => Math.max(m, p[1]), -Infinity), stufe = []; for (let i = 0; i < stufen.length - 1; i++) { const n = Math.max(1, Math.ceil((stufen[i + 1] - stufen[i]) / 0.9)); for (let k = 0; k < n; k++) stufe.push([stufen[i] + (stufen[i + 1] - stufen[i]) * k / n, stufen[i] + (stufen[i + 1] - stufen[i]) * (k + 1) / n]); }
    const welt = (x, y, tief) => [o[0] + a[0] * x - g.n[0] * tief, y - TIEFER, o[2] + a[2] * x - g.n[2] * tief], ton = [0.62 * russ, 0.56 * russ, 0.52 * russ], innen = plus([0, 0, 0], g.n, -1);
    for (const [y0, y1] of stufe) {
      if (y1 - y0 < 0.01 || y0 > oben) continue;
      const u = schnittlinie(eben, y0 + 1e-3), w = schnittlinie(eben, y1 - 1e-3); if (u.length !== w.length) continue;
      u.forEach((s, i) => {
        let teile = [[s[0], s[1], w[i][0], w[i][1], 1, 1]];   // unten links/rechts, oben links/rechts, Rand links/rechts offen
        for (const l of loch) if (l[2] < y1 - 1e-3 && l[3] > y0 + 1e-3) teile = teile.flatMap(q => (l[1] <= Math.max(q[0], q[2]) || l[0] >= Math.min(q[1], q[3]) ? [q] : [[q[0], l[0], q[2], l[0], q[4], 2], [l[1], q[1], l[1], q[3], 2, q[5]]]));
        for (const q of teile) {
          if (q[1] - q[0] < 0.02 && q[3] - q[2] < 0.02) continue;
          const n = Math.max(1, Math.ceil(Math.max(q[1] - q[0], q[3] - q[2]) / 1.1));   // Felder des Oberflächenblatts wiederholen sich nicht: in Stücke bis 1,1 m
          for (let k = 0; k < n; k++) { const x = (z, j) => z[0] + (z[1] - z[0]) * j / n, U0 = [q[0], q[1]], O0 = [q[2], q[3]], br = Math.min(1, (q[1] - q[0]) / n / 1.1), ho = Math.min(1, (y1 - y0) / 0.9); N.mauer.viereck(welt(x(U0, k), y0, MAUER), welt(x(U0, k + 1), y0, MAUER), welt(x(O0, k + 1), y1, MAUER), welt(x(O0, k), y1, MAUER), innen, [feldUV(FELD.mauer, 0, 0), feldUV(FELD.mauer, br, 0), feldUV(FELD.mauer, br, ho), feldUV(FELD.mauer, 0, ho)], ton); }
          for (const [an, x0, x1, vz] of [[q[4], q[0], q[2], -1], [q[5], q[1], q[3], 1]]) if (an === 2 || an && Math.abs(x1 - x0) > 0.02) { const m = ein(kreuz(plus(welt(x1, y1, 0), welt(x0, y0, 0), -1), g.n)), r = punkt(m, a) * vz < 0 ? m.map(v => -v) : m; N.mauer.viereck(welt(x0, y0, 0), welt(x1, y1, 0), welt(x1, y1, MAUER), welt(x0, y0, MAUER), r, [feldUV(FELD.mauer, 0, 0), feldUV(FELD.mauer, 1, 0), feldUV(FELD.mauer, 1, 0.2), feldUV(FELD.mauer, 0, 0.2)], ton.map(v => v * 1.2)); }   // Mauerkrone und Laibung
        }
      });
      giebel++;
    }
  }
  // Dachboden mit Schutt
  const ton0 = [0.42 * russ + 0.1, 0.4 * russ + 0.09, 0.38 * russ + 0.08], kappen = (poly, f) => { const aus = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = f(p), b = f(q); if (a >= 0) aus.push(p); if ((a >= 0) !== (b >= 0)) aus.push(plus(p, plus(q, p, -1), a / (a - b))); }); return aus; };
  for (const g of ebenen.values()) for (const d of g.d) {   // soweit das Dach über dem Dachboden liegt, innerhalb der Außenwände
    let poly = kappen(d, p => p[1] - g.boden - 0.03); const u = p => p[0] * A.ux + p[2] * A.uz, v = p => -p[0] * A.uz + p[2] * A.ux;
    for (const f of [p => u(p) - A.u0 - 0.1, p => A.u1 - 0.1 - u(p), p => v(p) - A.v0 - 0.1, p => A.v1 - 0.1 - v(p)]) if (poly.length) poly = kappen(poly, f);
    for (let i = 1; i < poly.length - 1; i++) { const q = [poly[0], poly[i], poly[i + 1]].map(p => [p[0], g.boden, p[2]]); if (kreuz(plus(q[1], q[0], -1), plus(q[2], q[0], -1))[1] < 0) q.reverse(); N.boden.dreieck(...q, [0, 1, 0], ...q.map(p => [p[0] / 2, p[2] / 2]), ton0); }
  }
  // hineingestürzte Dachstücke: liegen mit einer Kante auf dem Dachboden, die andere lehnt schräg; darunter Latten, drumherum lose Ziegel
  const stuecke = [], L = A.u1 - A.u0, B = A.v1 - A.v0, zahl = Math.round(Math.min(fein ? 14 : 8, (e.dach > 0.85 ? 4 : 2) + L * B / (e.dach > 0.85 ? 16 : 40))), farbe = dachflaechen[0].farbe;
  for (let k = 0, q = 0; k < zahl * 5 && q < zahl; k++) {
    const u = A.u0 + L * h(2000 + k), v = A.v0 + B * h(2100 + k), x = u * A.ux - v * A.uz, z = u * A.uz + v * A.ux, l = 1 + 1.5 * h(2200 + k), b = 0.8 + 1.1 * h(2300 + k);
    if (e.f(x, z) < 0.3 || !imRing(e.ring, x, z) || amRand(e.ring, x, z) < b * 0.5 + 0.25) continue; const unten = bodenAn(x, z); if (unten === null) continue;
    const dreh = A.w + (h(2400 + k) - 0.5) * 1.6 + (h(2450 + k) < 0.5 ? Math.PI : 0), neig = steil ? 0.12 + 0.6 * h(2500 + k) ** 1.6 : 0.1 + 0.35 * h(2500 + k), r = [Math.cos(dreh), 0, Math.sin(dreh)], s = [-Math.sin(dreh) * Math.cos(neig), Math.sin(neig), Math.cos(dreh) * Math.cos(neig)]; let n = ein(kreuz(r, s)); if (n[1] < 0) n = n.map(w => -w);
    const m = [x, unten + 0.07 + Math.sin(neig) * b / 2, z], uv0 = h(2600 + k) * 5, spalten = Math.round(l / 0.3), reihen = Math.round(b / 0.34);
    // Ziegel einzeln: am Rand fehlen welche, das Stück wirkt gebrochen
    for (let i = 0; i < spalten; i++) for (let j = 0; j < reihen; j++) {
      const ra = Math.min(i, j, spalten - 1 - i, reihen - 1 - j); if (h(2700 + k * 40 + i * 7 + j) < (ra === 0 ? 0.5 : 0.1)) continue;
      const c = (p, w) => plus(plus(plus(m, r, (p / spalten - 0.5) * l), s, (w / reihen - 0.5) * b), n, 0.03 + 0.02 * ((i + j) % 2)), T = (p, w) => [uv0 + p / spalten * l, uv0 + w / reihen * b], d = 0.5 + 0.35 * h(2800 + i, j);
      N.ziegel.viereck(c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1), n, [T(i, j), T(i + 1, j), T(i + 1, j + 1), T(i, j + 1)], farbe.map(w => w * Math.pow(d, 1 / 2.2)));
    }
    for (let j = 0; j <= 3; j++) N.teile.balken(plus(plus(m, r, -l / 2 - 0.25 * h(2900 + j, k)), s, (j / 3 - 0.5) * b * 0.9), plus(plus(m, r, l / 2 + 0.25 * h(2950 + j, k)), s, (j / 3 - 0.5) * b * 0.9), s, n, 0.06, 0.05, steil ? FELD.holz : FELD.beton, holz.map(w => w * 1.3), h(2990 + j), 2.4, true);
    stuecke.push([x, z]); q++;
  }
  // lose Teile auf dem Boden unter dem Loch
  const teil = Netz.teile ??= { ziegel: schuttTeil('ziegel', [0.34, 0.025, 0.2]), stein: schuttTeil('stein', [0.24, 0.11, 0.11]), balken: schuttTeil('balken', [1.5, 0.1, 0.1]), brocken: schuttTeil('brocken', [0.45, 0.25, 0.35]) };
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), eins = new THREE.Vector3(1, 1, 1), viel = Math.round(Math.min(fein ? 45 : 18, 10 + L * B * (e.dach > 0.85 ? 0.25 : 0.1)));
  for (let k = 0; k < viel; k++) {
    const x0 = A.u0 + L * h(3000 + k), v = A.v0 + B * h(3100 + k), x = x0 * A.ux - v * A.uz, z = x0 * A.uz + v * A.ux; if (e.f(x, z) < -0.4 || !imRing(e.ring, x, z) || amRand(e.ring, x, z) < 0.35) continue; const unten = bodenAn(x, z); if (unten === null) continue;
    const art = h(3200 + k), g = teil[art < 0.55 ? 'ziegel' : art < 0.7 ? 'stein' : art < 0.84 ? 'brocken' : 'balken'], w = h(3300 + k);
    M.compose(P.set(x, unten + 0.05 + 0.1 * w, z), q.setFromEuler(E.set((w - 0.5) * 0.7, w * 12.6, (h(3400 + k) - 0.5) * 0.6)), eins); const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, c = g.attributes.color, d = new THREE.Vector3(), ton = 0.5 + 0.4 * w;
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).applyMatrix4(M); N.teile.p.push(d.x, d.y, d.z); d.fromBufferAttribute(nn, i).applyQuaternion(q); N.teile.n.push(d.x, d.y, d.z); N.teile.uv.push(uv.getX(i), uv.getY(i)); N.teile.c.push(c.getX(i) * ton, c.getY(i) * ton, c.getZ(i) * ton); }
  }
  return { traufe, steil: steil > 0, giebel, stuecke: stuecke.length };
}

export class Dachschaden {
  // k: { scene, schnitt: schnittAnwenden, ziegelMat: Werkstoff der hineingestürzten Dachstücke, fenster: alle Fenster [{ x, y, z, yaw, sx, sy }] }
  constructor(k) { Object.assign(this, k); this.kacheln = new Map(); this.haeuser = []; this.zahl = 0; }
  // neue Kriegslage: [{ ring, nr, dach, f }]
  setzen(haeuser) { this.zahl = 0; this.haeuser = haeuser.map(e => ({ ...e, x0: Math.min(...e.ring.map(p => p[0])) - 1.2, x1: Math.max(...e.ring.map(p => p[0])) + 1.2, z0: Math.min(...e.ring.map(p => p[1])) - 1.2, z1: Math.max(...e.ring.map(p => p[1])) + 1.2 })); for (const i of this.kacheln.keys()) this.bauen(i); }
  dazu(inhalt) { this.kacheln.set(inhalt, []); if (this.haeuser.length) this.bauen(inhalt); }
  weg(inhalt) { this.raeumen(inhalt); this.kacheln.delete(inhalt); }
  raeumen(inhalt) { for (const m of this.kacheln.get(inhalt) ?? []) { this.scene.remove(m); m.geometry.dispose(); } this.kacheln.set(inhalt, []); }
  bauen(inhalt) {
    this.raeumen(inhalt); const je = new Map();
    for (const art of ['dach', 'flach', 'wand']) {
      const g = inhalt.netze[art]?.geometry; if (!g) continue; const bk = g.boundingSphere, nahe = this.haeuser.filter(e => Math.hypot((e.x0 + e.x1) / 2 - bk.center.x, (e.z0 + e.z1) / 2 - bk.center.z) < bk.radius + 30); if (!nahe.length) continue;
      const p = g.attributes.position.array, idx = g.index.array, nn = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < idx.length; i += 3) {
        const q = [idx[i], idx[i + 1], idx[i + 2]], x = (p[q[0] * 3] + p[q[1] * 3] + p[q[2] * 3]) / 3, z = (p[q[0] * 3 + 2] + p[q[1] * 3 + 2] + p[q[2] * 3 + 2]) / 3; let e = null;
        for (const h of nahe) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && (imRing(h.ring, x, z) || amRand(h.ring, x, z) < (art === 'wand' ? 0.25 : 0.7))) { e = h; if (imRing(h.ring, x, z)) break; } if (!e) continue;
        const l = je.get(e) ?? je.set(e, { dach: [], wand: [] }).get(e), P = q.map(j => [p[j * 3], p[j * 3 + 1], p[j * 3 + 2]]), n = ein(kreuz(plus(P[1], P[0], -1), plus(P[2], P[0], -1))), um = n[0] * nn.getX(q[0]) + n[1] * nn.getY(q[0]) + n[2] * nn.getZ(q[0]) < 0 ? -1 : 1, N = n.map(v => v * um);
        if (art === 'wand') l.wand.push({ p: P, n: N }); else if (N[1] > 0.2) l.dach.push({ p: P, n: N, farbe: [c.getX(q[0]), c.getY(q[0]), c.getZ(q[0])] });
      }
    }
    if (!je.size) return; this.zahl += je.size; const teil = new Map(), b0 = inhalt.netze.wand?.geometry.boundingSphere.center ?? { x: 0, z: 0 };   // je Viertel der Kachel eigene Netze: was nicht im Bild ist, wird nicht gezeichnet
    const ganz = { boden: new Netz(), mauer: new Netz() };   // 26.12. Dachböden und Mauern je Kachel in einem Netz: wenige Dreiecke, aber in Geretsried 56 Zeichenaufträge je Bild
    for (const [e, l] of je) { const k = ((e.x0 + e.x1) / 2 > b0.x ? 1 : 0) + ((e.z0 + e.z1) / 2 > b0.z ? 2 : 0), N = teil.get(k) ?? teil.set(k, { teile: new Netz(), ziegel: new Netz(), ...ganz }).get(k); hausDachBauen(e, l.dach, l.wand, this.fenster.filter(w => w.x > e.x0 && w.x < e.x1 && w.z > e.z0 && w.z < e.z1), N, { fein: !SPAREN }); }
    if (!this.mat) { const t = teileMaterial(!SPAREN), teile = this.schnitt(Object.assign(t.clone(), { onBeforeCompile: t.onBeforeCompile, customProgramCacheKey0: () => 'dachteile' })); this.mat = { teile, mauer: teile, boden: this.schnitt(Object.assign(schuttMaterial(!SPAREN).clone(), { customProgramCacheKey0: () => 'dachboden' })), ziegel: this.schnitt(this.ziegelMat) }; }
    for (const [k, n] of [...[...teil.values()].flatMap(N => [['teile', N.teile], ['ziegel', N.ziegel]]), ...Object.entries(ganz)]) if (n.p.length) { const m = new THREE.Mesh(n.fertig(), this.mat[k]); m.name = 'dachschaden_' + k; m.castShadow = !SPAREN && k !== 'boden'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.klein = k === 'teile' || k === 'ziegel'; this.scene.add(m); this.kacheln.get(inhalt).push(m); }
  }
  // je Bild: Sparren, Latten und lose Teile nur bis WEIT m (danach kleiner als ein Bildpunkt), Giebel und Dachboden immer
  aktualisieren(p) { for (const l of this.kacheln.values()) for (const m of l) if (m.userData.klein) { const k = m.geometry.boundingSphere; m.visible = Math.hypot(k.center.x - p.x, k.center.z - p.z) - k.radius < WEIT; } }
}
