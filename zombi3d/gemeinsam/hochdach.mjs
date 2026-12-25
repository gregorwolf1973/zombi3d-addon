// 24.12.2026 LVL3 Kertsch: begehbare Hochhausdächer (Gregor: „ja“ zu begehbaren Hochhausdächern). Jedes begehbare Haus ab fünf Geschossen hat ein Flachdach als eigene Ebene
// HD_EB, eingebaut wie das Safehouse-Dach (gemeinsam/safedach.mjs): gelaende.hoeheAn, kollision.blockiert/strahl/ebeneNach/sichtfrei kennen sie.
// Hinauf geht es durch eine Stahltür (seit 0.99.390 auf dem Podest der zweiten Treppe, gemeinsam/wohnblock.mjs; aufPodest), oben kommt man aus dem Treppenkopf. Rundum läuft eine Brüstung (HOCHDACH.brust): niemand fällt herunter,
// kniend ist man dahinter gedeckt, stehend sieht und schießt man darüber.
// Daten: client/welt_kertsch/hochdach.json (tools/hochdach_bauen.mjs), damit Server und Client dieselben Aufbauten und Türen haben – auch bevor der Hausplan geladen ist.
// Strecken mit Höhe (Schüsse, Sicht, Würfe) laufen räumlich: Dachhaut, Brüstung und Aufbauten werden zusätzlich zu den Wänden geprüft, also auch Boden ↔ Dach und Dach ↔ Dach.
import { imPolygon, randAbstand } from './kollision.mjs';
import { DACH_EB } from './safedach.mjs';

export const HD_EB = 9;
// brust: Höhe der Brüstung (m über der Dachhaut), wand: Abstand des Körpers zur Dachkante zusätzlich zu seinem Radius, reich: m bis zur Tür (reichOben: vom Dach hinunter), S: s für den Weg durchs Treppenhaus,
// auge: Augenhöhe für Sichtlinien ohne eigene Höhe, haut: so weit reicht die Brüstung unter die Dachhaut
export const HOCHDACH = Object.freeze({ brust: 0.9, dick: 0.3, wand: 0.3, reich: 1.5, reichOben: 2.2, S: 0.5, auge: 1.5, haut: 0.5 });
export const istDach = eb => eb === HD_EB;
export const aufDach = eb => eb === HD_EB || eb === DACH_EB;   // im Freien auf einem Dach (Hochhaus oder Safehouse): Licht, Ton und Regen wie draußen

const schnitt = (x0, z0, dx, dz, a, b) => {   // Anteil auf der Strecke, an dem sie die Kante a → b kreuzt, sonst null
  const ex = b[0] - a[0], ez = b[1] - a[1], n = dx * ez - dz * ex; if (Math.abs(n) < 1e-12) return null;
  const t = ((a[0] - x0) * ez - (a[1] - z0) * ex) / n, s = ((a[0] - x0) * dz - (a[1] - z0) * dx) / n;
  return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? t : null;
};
// Kasten k { x, z, ux, uz, l, b, h } auf der Dachhaut y: Eintritt der Strecke (Anteil) oder null
function kastenStrahl(k, y, x0, y0, z0, dx, dy, dz) {
  let a = 0, b = 1; const px = x0 - k.x, pz = z0 - k.z;
  for (const [o, d, lo, hi] of [[px * k.ux + pz * k.uz, dx * k.ux + dz * k.uz, -k.l / 2, k.l / 2], [px * -k.uz + pz * k.ux, dx * -k.uz + dz * k.ux, -k.b / 2, k.b / 2], [y0, dy, y, y + k.h]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    let t0 = (lo - o) / d, t1 = (hi - o) / d; if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > a) a = t0; if (t1 < b) b = t1; if (a > b) return null;
  }
  return a;
}

export class Hochdaecher {
  // daten: hochdach.json { daecher: [{ nr, y, yo (Boden des 1. OG), u: [ux, uz], tuer: [x, z, nx, nz], unten: [x, z], oben: [x, z, blick], kaesten: [[art, x, z, l, b, h]], masten: [[x, z, h, Fuß über der Dachhaut]] }] }, ringe: haeuser_grund.json
  constructor(daten, ringe) {
    this.liste = []; this.nachNr = new Map(); this.yMin = Infinity; this.yMax = -Infinity;
    for (const d of daten.daecher) {
      const ring = ringe[d.nr]; if (!ring) continue;
      const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), [ux, uz] = d.u;
      const D = { nr: d.nr, y: d.y, yo: d.yo, ring, bbox: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], ux, uz,
        tuer: { x: d.tuer[0], z: d.tuer[1], nx: d.tuer[2], nz: d.tuer[3] }, unten: { x: d.unten[0], z: d.unten[1] }, oben: { x: d.oben[0], z: d.oben[1], blick: d.oben[2] },
        kaesten: d.kaesten.map(([art, x, z, l, b, h]) => ({ art, x, z, l, b, h, ux, uz })), masten: (d.masten ?? []).map(([x, z, h, fuss]) => ({ x, z, h, fuss })) };
      D.hoch = Math.max(HOCHDACH.brust, ...D.kaesten.map(k => k.h)); this.liste.push(D); this.nachNr.set(D.nr, D);
      this.yMin = Math.min(this.yMin, D.y); this.yMax = Math.max(this.yMax, D.y + D.hoch);
    }
  }
  // Dach, über dem (x, z) liegt, sonst null
  an(x, z) { for (const D of this.liste) { const b = D.bbox; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && imPolygon(D.ring, x, z)) return D; } return null; }
  // liegt (x, y, z) auf einem Dach oder an seiner Brüstung? (Einschläge)
  bei(x, y, z, r = 0.9) { for (const D of this.liste) { const b = D.bbox; if (y > D.y - 0.6 && x >= b[0] - r && x <= b[2] + r && z >= b[1] - r && z <= b[3] + r && (imPolygon(D.ring, x, z) || randAbstand(D.ring, x, z) <= r)) return D; } return null; }
  blockiert(x, z, r = 0.3) {
    const D = this.an(x, z); if (!D || randAbstand(D.ring, x, z) < r + HOCHDACH.wand) return true;
    for (const k of D.kaesten) {
      const dx = x - k.x, dz = z - k.z, a = Math.max(0, Math.abs(dx * k.ux + dz * k.uz) - k.l / 2), b = Math.max(0, Math.abs(dz * k.ux - dx * k.uz) - k.b / 2);
      if (a * a + b * b < r * r) return true;
    }
    return false;
  }
  // kleinster Anteil 0..1 der Strecke, an dem sie Dachhaut, Brüstung oder einen Aufbau trifft; 1 = frei
  strahl(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, ho = Math.max(y0, y1), ti = Math.min(y0, y1); let best = 1;
    if (ho < this.yMin - HOCHDACH.haut || ti > this.yMax) return 1;
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
    for (const D of this.liste) {
      const b = D.bbox; if (ho < D.y - HOCHDACH.haut || ti > D.y + D.hoch || bx < b[0] || ax > b[2] || bz < b[1] || az > b[3]) continue;
      if ((y0 - D.y) * (y1 - D.y) < 0) { const t = (D.y - y0) / dy; if (t < best && imPolygon(D.ring, x0 + dx * t, z0 + dz * t)) best = t; }
      for (let i = 0, j = D.ring.length - 1; i < D.ring.length; j = i++) {
        const t = schnitt(x0, z0, dx, dz, D.ring[j], D.ring[i]); if (t === null || t >= best) continue;
        const y = y0 + dy * t; if (y > D.y - HOCHDACH.haut && y < D.y + HOCHDACH.brust) best = t;
      }
      for (const k of D.kaesten) { const t = kastenStrahl(k, D.y, x0, y0, z0, dx, dy, dz); if (t !== null && t < best) best = t; }
    }
    return best;
  }
  // Tür zum Treppenhaus in Reichweite: unten im 1. Obergeschoss oder oben am Treppenkopf → { D, was: 'hinauf' | 'hinab' } oder null
  tuerBei(v, reich = null) {
    const eb = v.ebene ?? 0; if (eb !== 1 && eb !== HD_EB) return null; reich ??= eb === 1 ? HOCHDACH.reich : HOCHDACH.reichOben;
    for (const D of this.liste) { const p = eb === 1 ? D.unten : D.oben; if (Math.abs(v.x - p.x) < reich && Math.hypot(v.x - p.x, v.z - p.z) <= reich && (eb === 1 ? this.imHaus(D, v) && this.aufPodest(D, v) : this.an(v.x, v.z) === D)) return { D, was: eb === 1 ? 'hinauf' : 'hinab' }; }
    return null;
  }
  // 25.12. Haus mit Treppenhaus (gemeinsam/wohnblock.mjs): die Dachtür erreicht man nur vom Podest über der zweiten Treppe, nicht durch die Wand aus der Wohnung daneben
  aufPodest(D, v) { const i = this.innen, h = i?.haeuser[i.nachNr.get(D.nr) ?? -1]; return !h?.plan.og?.treppe2 || (i.hochImHaus(h, v.x, v.z) ?? 0) > 2; }
  // Tür nach unten für jemanden auf dem Dach → { D, p, m } oder null (Anzeige client/dachweg.mjs)
  ausgang(v) { const D = v.ebene === HD_EB ? this.an(v.x, v.z) : null; return D ? { D, p: D.oben, m: Math.hypot(D.oben.x - v.x, D.oben.z - v.z) } : null; }
  // Einschlag am oder auf einem Dach → { hk: Nummer in Innen.haeuser, eb: HD_EB } (Form wie server/kriegswaffen.mjs hausTreffer) oder null
  treffer(x, y, z) { const D = this.bei(x, y, z); return D?.hk != null ? { hk: D.hk, eb: HD_EB } : null; }
  imHaus(D, v) { return imPolygon(D.ring, v.x, v.z); }
  // Schützenplätze hinter der Brüstung: [{ x, z, e, blick, fx, fz, y }] (Form wie server/gegner_stellung.mjs stellungsPosten), alle schritt m eine Stelle, innen m hinter der Kante
  posten(D, schritt = 6, innen = 0.75) {
    const aus = [];
    for (let i = 0, j = D.ring.length - 1; i < D.ring.length; j = i++) {
      const a = D.ring[j], b = D.ring[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let nx = -uz, nz = ux; if (!imPolygon(D.ring, (a[0] + b[0]) / 2 + nx * 0.4, (a[1] + b[1]) / 2 + nz * 0.4)) { nx = -nx; nz = -nz; }   // nach innen
      const n = Math.max(1, Math.round(L / schritt));
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) / n * L, fx = a[0] + ux * s, fz = a[1] + uz * s, x = fx + nx * innen, z = fz + nz * innen;
        if (!this.blockiert(x, z, 0.35)) aus.push({ x, z, e: HD_EB, blick: Math.atan2(-nx, -nz), fx, fz, y: D.y + HOCHDACH.brust });
      }
    }
    return aus;
  }
}

// gelaende und kollision um die Dächer erweitern (server/welt.mjs, client/welt.mjs), nach dachEinbauen
export function hochdachEinbauen(gelaende, kollision, daten, ringe) {
  if (!daten?.daecher?.length || !gelaende || gelaende.hoch) return gelaende?.hoch ?? null;
  const H = new Hochdaecher(daten, ringe), hAlt = gelaende.hoeheAn.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => (eb === HD_EB ? H.an(x, z)?.y ?? gelaende.terrainAn(x, z) : hAlt(x, z, eb));
  gelaende.hoch = H; if (!kollision) return H;
  const alt = {}; for (const n of ['blockiert', 'strahl', 'strahlOben', 'ebeneNach', 'sichtfrei', 'moebelHub', 'steigAuf', 'dachAn']) alt[n] = kollision[n]?.bind(kollision);
  kollision.blockiert = (x, z, r = 0.3, eb = 0, hopt = null) => (eb === HD_EB ? H.blockiert(x, z, r) : alt.blockiert(x, z, r, eb, hopt));
  const auge = (x, z, e) => gelaende.hoeheAn(x, z, e) + HOCHDACH.auge;
  const mitDach = f => (x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) => {
    if (eb === HD_EB && !hoch) { const y = auge(x0, z0, HD_EB); hoch = [y, y]; }
    const t = f(x0, z0, x1, z1, eb === HD_EB ? 0 : eb, zaehlt, hoch); if (!hoch || t <= 0) return t;
    return Math.min(t, H.strahl(x0, hoch[0], z0, x1, hoch[1], z1));
  };
  kollision.strahl = mitDach(alt.strahl); if (alt.strahlOben) kollision.strahlOben = mitDach(alt.strahlOben);
  kollision.ebeneNach = (x, z, eb) => (eb === HD_EB ? (H.an(x, z) ? HD_EB : 0) : alt.ebeneNach(x, z, eb));
  kollision.moebelHub = (x, z, eb = 0) => (eb === HD_EB ? 0 : alt.moebelHub(x, z, eb)); kollision.steigAuf = (x, z, r, eb = 0) => (eb === HD_EB ? false : alt.steigAuf(x, z, r, eb));
  // Dachhöhe für Granaten: genau die Dachhaut (sonst läge sie 0,4 m darüber)
  kollision.dachAn = (x, z) => H.an(x, z)?.y ?? alt.dachAn(x, z);
  kollision.sichtfrei = (x0, z0, x1, z1, e0 = 0, e1 = e0) => (e0 !== HD_EB && e1 !== HD_EB ? alt.sichtfrei(x0, z0, x1, z1, e0, e1) : kollision.strahl(x0, z0, x1, z1, 0, null, [auge(x0, z0, e0), auge(x1, z1, e1)]) >= 1);
  const innen = kollision.innen ?? gelaende.innen; if (innen && !innen.hoch) innenErweitern(innen, H);
  kollision.hoch = H; return H;
}
// Häuser: Einschläge auf dem Dach gehören zur Ebene HD_EB; Wege zu jemandem auf dem Dach führen zur Tür im 1. Obergeschoss, auf dem Dach geradeaus
function innenErweitern(innen, H) {
  innen.hoch = H; H.innen = innen; for (const h of innen.haeuser) { const D = H.nachNr.get(h.nr); if (D) D.hk = h.k; } const eb = innen.ebeneBei.bind(innen), le = innen.lenken.bind(innen);
  innen.ebeneBei = (x, y, z, r) => (y > H.yMin - 0.6 && H.bei(x, y, z, r) ? HD_EB : eb(x, y, z, r));
  innen.lenken = (zx, zz, px, pz, ze = 0, pe = 0, wer = null) => {
    if (ze === HD_EB) return { x: px, z: pz, tuer: null };
    const D = pe === HD_EB ? H.an(px, pz) : null; return D ? le(zx, zz, D.unten.x, D.unten.z, ze, 1, wer) : le(zx, zz, px, pz, ze, pe === HD_EB ? 0 : pe, wer);
  };
}
