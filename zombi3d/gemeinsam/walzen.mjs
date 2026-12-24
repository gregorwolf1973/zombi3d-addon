// Plattgewalzte Fahrzeuge (0.26.1): reine Zahlen ohne THREE. Aus dem Fahrzeugindex k folgt ein fester Zufall – alle Spieler (auch später Beigetretene) sehen
// dieselbe zerknautschte Form, dieselben Räder, Splitter, Trümmer und denselben Ölfleck. Fahrzeugrahmen: x quer, y hoch (0 = Boden), z längs nach vorn (m).
import { mulberry32, hashText } from './zufall.mjs';

const klemm = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const weich = (a, b, v) => { const t = klemm((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// glattes Rauschen −1 … 1 über den Raum
function rauschen3(seed) {
  const h = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ seed; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), m = (a, b, t) => a + (b - a) * t;
    return m(m(m(h(i, j, k), h(i + 1, j, k), u), m(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), u), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
  };
}

export const BODEN_ZONE = 0.16;   // m: darunter wird kaum gestaucht (Unterboden)
// Glasband je Art: Anteil der Fahrzeughöhe von der Fensterunterkante bis zur Dachkante (für geborstene Scheiben)
export const GLAS_BAND = { polizei: [0.5, 0.8], rtw: [0.46, 0.7], sprinter: [0.5, 0.84] };
export const glasBand = art => (art?.startsWith('anh_') ? [2, 3] : GLAS_BAND[art] ?? [0.62, 0.92]);   // Anhänger haben kein Glas (die dunkle Plane bekäme sonst Scherben)

// Form eines Wracks: k = Fahrzeugindex, L/B/H = Länge, Breite, Höhe des Modells in m
export function walzPlan(k, L, B, H) {
  const r = mulberry32(hashText('walz#' + k)), z = (a, b) => a + r() * (b - a), hoch = Math.min(1.35, Math.max(1, H / 1.6));   // hohe Aufbauten bleiben etwas höher
  const plan = {
    k, L, B, H,
    motor: z(0.56, 0.7) * hoch, kabine: z(0.32, 0.44) * hoch, heck: z(0.45, 0.62) * hoch,   // Resthöhen: Motorblock am höchsten, Dach am tiefsten
    schief: z(0.1, 0.24) * (r() < 0.5 ? -1 : 1),                                              // eine Seite tiefer
    bauch: [z(0.05, 0.16), z(0.05, 0.16)],                                                    // ausgebeulte Seiten (links, rechts)
    dellen: Array.from({ length: 5 }, () => ({ x: z(-0.45, 0.45) * B, z: z(-0.45, 0.45) * L, r: z(0.28, 0.75), t: z(0.07, 0.19) })),
    spur: { w: z(-0.5, 0.5), v: z(-0.25, 0.25) * L, t: z(0.07, 0.13) },                       // Abdruck der Kette: schräge Rinne
    seed: hashText('walzform#' + k) | 0,
  };
  plan.n = rauschen3(plan.seed); plan.n2 = rauschen3(plan.seed ^ 0x5bd1e995);
  return plan;
}

// Resthöhe (Deckel) über dem Punkt (x, z)
export function deckel(p, x, z) {
  const u = klemm(z / (p.L / 2), -1, 1), vorn = weich(0.28, 0.6, u), hinten = weich(0.4, 0.75, -u);
  let h = p.kabine + (p.motor - p.kabine) * vorn + (p.heck - p.kabine) * hinten;
  h *= 1 + p.schief * klemm(x / (p.B / 2), -1, 1);
  h += 0.11 * p.n(x * 2.1, 0.5, z * 1.7) + 0.05 * p.n2(x * 5.3, 1.5, z * 4.7);
  for (const d of p.dellen) { const q = ((x - d.x) ** 2 + (z - d.z) ** 2) / (d.r * d.r); if (q < 1) h -= d.t * (1 - q) ** 2; }
  const s = (z - p.spur.v) - x * p.spur.w, q = Math.abs(s) / 0.38; if (q < 1) h -= p.spur.t * (1 - q * q);
  return Math.max(0.2, h);
}

// Punkt des heilen Fahrzeugs → Punkt des Wracks: [x, y, z, knick 0 … 1 (wie stark gestaucht)]
export function walzPunkt(p, x, y, z) {
  const grund = BODEN_ZONE * 0.9, platz = Math.max(0.06, deckel(p, x, z) - grund);
  // monoton: was oben war, bleibt oben (kein Durchstoßen); nach oben immer dichter an den Deckel gepresst
  let ny = y <= BODEN_ZONE ? y * 0.9 : grund + platz * (1 - Math.exp(-(y - BODEN_ZONE) / (platz * 1.5)));
  const knick = klemm((y - ny) / Math.max(0.4, p.H * 0.6)), a = 0.25 + 0.75 * weich(0, 0.5, knick);
  const mitte = weich(0.05, 0.45, y / p.H) * (0.5 + 0.5 * weich(1, 0.55, Math.abs(z) / (p.L / 2)));
  const seite = x >= 0 ? 1 : 0, aus = 1 + (p.bauch[seite] * (0.6 + 0.7 * p.n(z * 1.4, seite * 7.3, y * 2))) * mitte;
  const nx = x * aus + 0.07 * a * p.n2(x * 3.4, y * 3.4, z * 3.4);
  const nz = z * (1 + 0.025 * knick) + 0.08 * a * p.n2(x * 3.1 + 11, y * 3.1, z * 3.1);
  ny += 0.06 * a * p.n(x * 4.3 + 5, y * 4.3, z * 4.3);
  return [nx, Math.max(0.01, ny), nz, knick];
}

// Räder: r = Liste { x, y, z, r (Radius), einzeln } im Fahrzeugrahmen → je Rad { x, y, z, sturz (rad um z), dreh (rad um y), hoch (Stauchung), ab (liegt daneben) }
export function radPlan(p, raeder) {
  const r = mulberry32(hashText('rad#' + p.k)), z = (a, b) => a + r() * (b - a), losNr = r() < 0.65 ? Math.floor(r() * Math.max(1, raeder.length)) : -1;
  return raeder.map((q, i) => {
    const s = q.x >= 0 ? 1 : -1, platt = r() < 0.5, a = z(0.22, 0.75), dreh = z(-0.45, 0.45), raus = z(0.08, 0.24), laengs = z(-0.14, 0.14);
    if (!q.einzeln) return { x: q.x, y: q.r * 0.55, z: q.z + laengs * 0.4, sturz: z(-0.07, 0.07), dreh: dreh * 0.15, hoch: z(0.5, 0.65), ab: false };   // Achspaar: nur gestaucht
    if (i === losNr) return { x: q.x + s * z(0.55, 1.15), y: q.r * 0.3, z: q.z + z(-0.6, 0.6), sturz: s * (Math.PI / 2 - z(0, 0.12)), dreh: z(-1.2, 1.2), hoch: 1, ab: true };   // abgerissen, liegt flach daneben
    if (platt) return { x: q.x + s * raus, y: q.r * 0.52, z: q.z + laengs, sturz: s * z(0.05, 0.2), dreh, hoch: z(0.5, 0.65), ab: false };
    return { x: q.x + s * (raus + 0.08), y: q.r * (0.45 + 0.5 * Math.cos(a)), z: q.z + laengs, sturz: -s * a, dreh, hoch: z(0.85, 1), ab: false };   // schräg abstehend (oben nach innen eingeknickt)
  });
}

// Trümmer rund um das Wrack: Splitter (Glas), Brocken (Blech/Kunststoff), Ölflecken – alle im Fahrzeugrahmen am Boden
export const SPLITTER_JE = 44, BROCKEN_JE = 14, FLECKEN_JE = 2;
export function truemmerPlan(k, L, B) {
  const r = mulberry32(hashText('scherben#' + k)), z = (a, b) => a + r() * (b - a);
  const rand = (nah, weit) => {   // Punkt neben bzw. vor/hinter dem Wrack, meist dicht dran
    if (r() < 0.76) return [(r() < 0.5 ? -1 : 1) * (B / 2 + nah + (r() ** 2) * weit), z(-0.38, 0.32) * L];
    return [z(-0.5, 0.5) * B, (r() < 0.5 ? -1 : 1) * (L / 2 + nah + (r() ** 2) * weit)];
  };
  const splitter = Array.from({ length: SPLITTER_JE }, () => { const [x, zz] = rand(0.05, 1.2); return { x, z: zz, dreh: z(0, 6.283), kipp: z(-0.25, 0.25), s: z(0.035, 0.13) }; });
  const brocken = Array.from({ length: BROCKEN_JE }, (_, i) => { const [x, zz] = rand(0.15, 1.6); return { x, z: zz, dreh: z(0, 6.283), kipp: z(-0.5, 0.5), s: i < 3 ? z(0.32, 0.6) : z(0.07, 0.24), lack: r() < 0.55 }; });
  const seite = r() < 0.5 ? -1 : 1;
  const flecken = [{ x: seite * B * z(0.5, 0.75), z: L * z(0.15, 0.4), s: z(1.8, 2.6), dreh: z(0, 6.283) }, { x: -seite * B * z(0.45, 0.75), z: L * z(-0.4, 0.05), s: z(0.8, 1.4), dreh: z(0, 6.283) }];
  return { splitter, brocken, flecken };
}

// Übergang: die Welle läuft von der Seite des Panzers durch das Wrack. lauf = 0 … 1 (Lage des Punkts in Walzrichtung), t = Sekunden seit Beginn → Fortschritt 0 … 1
export const WALZ_LAUF = 0.55, WALZ_PUNKT = 0.5, WALZ_DAUER = WALZ_LAUF + WALZ_PUNKT;
export const walzFortschritt = (t, lauf) => weich(0, 1, (t - klemm(lauf) * WALZ_LAUF) / WALZ_PUNKT);
