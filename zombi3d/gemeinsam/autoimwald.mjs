// Paket L3 (11.12.2026, „Autos mitten im Wald“): Regel, wann ein geparktes Zivilauto „im Wald“ steht, und Lagesuche für Ersatzplätze.
// Ein Auto steht im Wald, wenn es (a) nicht in einer Parkfläche steht, (b) weiter als WEG_MAX von einer befahrbaren Straße (Fahrbahnrand) entfernt ist und
// (c) auf Waldboden steht oder ≥ 2 Bäume im Umkreis von BAUM_R hat. tools/autos_wald.mjs schiebt solche Autos an einen freien Fahrbahnrand; das Gegenstück
// im Test (tests/paket099152_l3_fahrzeuge.test.mjs) prüft die Daten mit derselben Regel. Reine Rechnung, ohne three.js.
import { imPolygon } from './kollision.mjs';

export const BEFAHRBAR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'track', 'living_street']);
export const ZIVIL = new Set(['opel', 'limousine', 'passat', 'golf', 'octavia', 'sprinter', 'bus', 'lada', 'buchanka', 'wolga', 'wolgabock']);
export const LAENGE = { bus: 11.5, sprinter: 5.9 }, BREITE = 2.4, STANDARD_LAENGE = 4.8;
export const WEG_MAX = 3.5, BAUM_R = 8, BAUM_MIN = 2;

const Z = 16, sch = (i, j) => i * 100003 + j;
const einordnen = (m, x0, z0, x1, z1, w) => { for (let a = Math.floor(x0 / Z); a <= Math.floor(x1 / Z); a++) for (let b = Math.floor(z0 / Z); b <= Math.floor(z1 / Z); b++) { const k = sch(a, b); (m.get(k) ?? m.set(k, []).get(k)).push(w); } };

export function waldPruefer({ strassen, parken, boden, baeume }) {
  const wege = new Map(), alle = [];
  for (const s of strassen) {
    if (!BEFAHRBAR.has(s.t) || !s.p || s.p.length < 4) continue;
    for (let i = 0; i + 3 < s.p.length; i += 2) { const w = { ax: s.p[i], az: s.p[i + 1], bx: s.p[i + 2], bz: s.p[i + 3], b: s.b || 3, n: s.n, s }; alle.push(w); einordnen(wege, Math.min(w.ax, w.bx) - 40, Math.min(w.az, w.bz) - 40, Math.max(w.ax, w.bx) + 40, Math.max(w.az, w.bz) + 40, w); }
  }
  const baumR = new Map(); for (const [x, z] of baeume) einordnen(baumR, x, z, x, z, [x, z]);
  const parkR = (parken ?? []).map(p => { const q = []; for (let i = 0; i + 1 < p.length; i += 2) q.push([p[i], p[i + 1]]); return q; });
  const nahe = (m, x, z) => m.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? [];
  const api = {
    wege: alle,
    wegeBei: (x, z) => nahe(wege, x, z),   // Strecken, deren 16-m-Zelle (±40 m Rand) den Punkt enthält
    // Abstand zum Fahrbahnrand der nächsten befahrbaren Straße (Mitte − halbe Breite), plus die Strecke; sucht im 16-m-Raster ±40 m, sonst über alle
    strasse(x, z) {
      let best = Infinity, bw = null;
      const probe = l => { for (const w of l) { const dx = w.bx - w.ax, dz = w.bz - w.az, l2 = dx * dx + dz * dz, u = l2 ? Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / l2)) : 0, d = Math.hypot(x - w.ax - dx * u, z - w.az - dz * u) - w.b / 2; if (d < best) { best = d; bw = w; } } };
      probe(nahe(wege, x, z)); if (best > 40) probe(alle); return { d: best, w: bw };
    },
    baeumeNah: (x, z, r) => { let n = 0; for (let a = Math.floor((x - r) / Z); a <= Math.floor((x + r) / Z); a++) for (let b = Math.floor((z - r) / Z); b <= Math.floor((z + r) / Z); b++) for (const [bx, bz] of baumR.get(sch(a, b)) ?? []) if (Math.hypot(bx - x, bz - z) < r) n++; return n; },
    inParkflaeche: (x, z) => parkR.some(p => imPolygon(p, x, z)),
    waldboden: (x, z) => boden.bei(x, z) === 'wald',
    imWald(a) {
      if (!ZIVIL.has(a.art ?? 'opel') || this.inParkflaeche(a.x, a.z) || this.strasse(a.x, a.z).d <= WEG_MAX) return false;
      return this.waldboden(a.x, a.z) || this.baeumeNah(a.x, a.z, BAUM_R) >= BAUM_MIN;
    },
  };
  return api;
}
