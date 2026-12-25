// Licht bei Nacht (P4): reine Rechnung ohne three.js – welche Fenster leuchten. Fester Zufall je Haus und Wohnung aus den Weltdaten,
// deshalb sehen alle Spieler dasselbe (übers Netz gehen nur die Einstellungen). Gezeichnet in client/nachtlicht.mjs.
import { hashText } from './zufall.mjs';
import { imPolygon } from './kollision.mjs';

// Einstellungen (Verwaltung → Licht bei Nacht)
export const LICHT_VORGABE = { haeuser: 35, laternen: true, kaputt: 15, flackern: 10 };
export function lichtCfg(c = {}) {
  const z = (v, vor) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : vor), o = c ?? {};
  return { haeuser: z(o.haeuser, LICHT_VORGABE.haeuser), laternen: o.laternen !== false, kaputt: z(o.kaputt, LICHT_VORGABE.kaputt), flackern: z(o.flackern, LICHT_VORGABE.flackern) };
}

const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Anteil des künstlichen Lichts zur Dunkelheit d (0..1, gemeinsam/tageszeit.mjs): geht in der Abenddämmerung weich an, morgens weich aus
export const nachtFaktor = d => glatt(0.2, 0.85, d);

// Gleichverteilter Zufallswert 0..1 zu einem Text (nachgemischt: ähnliche Texte → unabhängige Werte)
export function wurf(text) { let h = hashText(text); h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^ h >>> 16) >>> 0) / 4294967296; }

// Flackern: Helligkeit 0,12..1 zur Zeit t (s) und Phase 0..1 (0 = ruhiges Licht). Dieselbe Formel steht als GLSL darunter (Fenster, Boden, Laternen laufen gleich).
export function flackern(t, phase) {
  if (!phase) return 1;
  const p = phase * 6.2831853;
  return Math.sin(t * 13 + p * 7) * Math.sin(t * 4.3 + p * 3) > 0.45 ? 0.12 : 1;
}
export const FLACKER_GLSL = `float nlFlackern(float t, float phase) { if (phase < 0.002) return 1.0; float p = phase * 6.2831853;
  return sin(t * 13.0 + p * 7.0) * sin(t * 4.3 + p * 3.0) > 0.45 ? 0.12 : 1.0; }`;

// ---------- Fenster ----------
export const GESCHOSS = 2.8, WOHNUNG_RASTER = 7;   // m: Fenster desselben Geschosses im selben Rasterfeld gehören zu einer Wohnung
export const WOHNUNG_AN = 0.55, FENSTER_AN = 0.75, FLACKER_FENSTER = 0.05;
// Lichtfarben (sRGB 0..1): warm, warmweiß, kühl (Fernseher/Leuchtstoff), Kerze
export const FENSTER_FARBEN = [
  { id: 'warm', anteil: 0.6, rgb: [1, 0.66, 0.32], stark: 1 },
  { id: 'warmweiss', anteil: 0.22, rgb: [1, 0.84, 0.6], stark: 0.9 },
  { id: 'kuehl', anteil: 0.12, rgb: [0.62, 0.76, 1], stark: 0.75 },
  { id: 'kerze', anteil: 0.06, rgb: [1, 0.48, 0.16], stark: 0.5 },
];
const farbeZu = w => { for (const f of FENSTER_FARBEN) if ((w -= f.anteil) < 0) return f; return FENSTER_FARBEN[0]; };

// Zu welchem Haus (Index in haeuser_grund.json) gehört jedes Fenster? fenster: [{ x, y, z, yaw, … }]; −1 = keines
export function fensterHaeuser(fenster, ringe) {
  const Z = 32, gitter = new Map(), box = ringe.map(r => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0 - 1, z0 - 1, x1 + 1, z1 + 1]; });
  box.forEach((b, k) => { for (let i = Math.floor(b[0] / Z); i <= Math.floor(b[2] / Z); i++) for (let j = Math.floor(b[1] / Z); j <= Math.floor(b[3] / Z); j++) { const s = i + ',' + j; if (!gitter.has(s)) gitter.set(s, []); gitter.get(s).push(k); } });
  return fenster.map(f => {
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), kand = gitter.get(Math.floor(f.x / Z) + ',' + Math.floor(f.z / Z)) ?? [];
    for (const t of [0.3, 0.7, 0.05]) { const x = f.x - nx * t, z = f.z - nz * t; for (const k of kand) if (imPolygon(ringe[k], x, z)) return k; }   // hinter der Wand
    let best = -1, d = 1.2;   // an vorspringenden Teilen (Erker): der nächste Umriss
    for (const k of kand) { const r = ringe[k]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], az = r[j][1], bx = r[i][0] - ax, bz = r[i][1] - az, u = Math.max(0, Math.min(1, ((f.x - ax) * bx + (f.z - az) * bz) / (bx * bx + bz * bz || 1))), e = Math.hypot(f.x - ax - bx * u, f.z - az - bz * u); if (e < d) { d = e; best = k; } } }
    return best;
  });
}

// Welche Fenster leuchten? haus = fensterHaeuser(…); zustand(k) → Hauszustand (P7) begehbarer Häuser oder null; boden(x, z) → Geländehöhe.
// Ergebnis je Fenster: null (dunkel) oder { rgb, stark, phase (0 = ruhig), ritzen (nur Spalten zwischen Brettern), art, same (Zufall fürs Fensterbild), hoehe (Unterkante über Grund) }
// 20.12. Gregor: „In Königsdorf sind nachts beleuchtete Flächen zu sehen, aber es gibt keine Lichtquelle.“ dunkel(i) → true: Scheibe heraus (ausgebrannt/brennend, kaputt ≥ 2,5): dort brennt keine Lampe mehr
export function fensterPlan({ fenster, haus, zustand = () => null, boden = () => 0, cfg = LICHT_VORGABE, dunkel = () => false }) {
  const anteil = lichtCfg(cfg).haeuser / 100, haeuser = new Map();
  const mitte = new Map();   // Schlüssel je Haus aus seinem ersten Fenster: unabhängig von der Nummerierung bleibt er bei gleichen Weltdaten gleich
  const info = fenster.map((f, i) => {
    const k = haus[i]; if (k < 0) return null;
    const hoehe = f.y - boden(f.x + Math.sin(f.yaw) * 0.6, f.z + Math.cos(f.yaw) * 0.6);
    if (!mitte.has(k)) mitte.set(k, `${Math.round(f.x)}/${Math.round(f.z)}`);
    const w = `${Math.max(0, Math.floor((hoehe + 0.3) / GESCHOSS))}:${Math.floor(f.x / WOHNUNG_RASTER)}:${Math.floor(f.z / WOHNUNG_RASTER)}`;
    let h = haeuser.get(k); if (!h) haeuser.set(k, h = new Map());
    let l = h.get(w); if (!l) h.set(w, l = []); l.push(i);
    return { k, w, hoehe };
  });
  const aus = new Array(fenster.length).fill(null);
  for (const [k, wohnungen] of haeuser) {
    const z = zustand(k), id = 'haus#' + mitte.get(k), lager = z === 'lager';
    if (z === 'ausgebrannt') continue;
    if (!lager && !(wurf(id) < anteil)) continue;   // dunkles Haus
    const keys = [...wohnungen.keys()];
    let an = keys.filter(w => lager || wurf(id + '|' + w) < WOHNUNG_AN);
    if (!an.length) an = [keys.reduce((a, b) => (wurf(id + '|' + b) < wurf(id + '|' + a) ? b : a))];   // ein beleuchtetes Haus hat mindestens eine helle Wohnung
    for (const w of an) {
      const s = id + '|' + w, farbe = lager ? FENSTER_FARBEN[0] : farbeZu(wurf(s + '#farbe')), ruhig = farbe.id !== 'kerze' && wurf(s + '#flacker') >= FLACKER_FENSTER;
      const phase = ruhig || lager ? 0 : 0.05 + 0.9 * wurf(s + '#phase'), liste = wohnungen.get(w);
      let hell = liste.filter(i => wurf(s + '|f' + Math.round(fenster[i].x * 10) + '/' + Math.round(fenster[i].y * 10) + '/' + Math.round(fenster[i].z * 10)) < FENSTER_AN);
      if (!hell.length) hell = [liste[0]];
      for (const i of hell) {
        if (dunkel(i)) continue;
        const f = fenster[i], same = wurf(`${s}|b${Math.round(f.x * 10)}/${Math.round(f.z * 10)}/${Math.round(f.y * 10)}`);
        const ritzen = z === 'verbarrikadiert';
        aus[i] = { rgb: farbe.rgb, stark: farbe.stark * (0.75 + 0.25 * same) * (f.klein ? 0.7 : 1), phase, ritzen, art: farbe.id, same, hoehe: info[i].hoehe, haus: k };
      }
    }
  }
  return aus;
}

// ---------- Lichtfall: Lichtkarte der ganzen Welt ----------
// Quellen: { art: 'fenster', x, z, nx, nz (nach außen), b, hoehe, rgb (sRGB), stark, phase } oder { art: 'laterne', x, z (unter dem Leuchtenkopf), rgb, stark, phase }
export const FENSTER_FALL = { unten: { weit: 5.2, hell: 1, ab: 1.5 }, oben: { weit: 7, hell: 0.35, ab: 2.6 }, grenze: 2.2, hoechstens: 5.2 };   // ab: bis dahin (m vor der Wand) wächst der Schein erst – die eigene Wand bleibt fast dunkel
export const LATERNE_RADIUS = 11, LATERNE_HELL = 0.5;   // m, Stärke unter dem Mast (Fenster zum Vergleich: FENSTER_FALL.hell)

// 25.12. Gregor (Kertsch, Kreisverkehr): „flackert ein Zick-zack-Licht“ – zwei flackernde Laternen 8 m auseinander: die Karte kennt je Feld nur den Takt der
// stärksten, an der Grenze sprang das Licht Feld für Feld von hell nach dunkel. Flackernde Quellen, deren Schein sich berührt, flackern darum im selben Takt
// (wie am selben Kabel); eine Laterne gibt den Takt vor. Ergebnis: neue Liste, Reihenfolge wie vorher.
const scheinWeite = q => (q.art === 'fenster' ? FENSTER_FALL.oben.weit + q.b : LATERNE_RADIUS);
export function gleicherTakt(quellen) {
  const nr = []; quellen.forEach((q, i) => { if (q.phase) nr.push(i); });
  const chef = new Map(nr.map(i => [i, i])), von = i => { while (chef.get(i) !== i) i = chef.get(i); return i; };
  const rang = (i, j) => { const li = quellen[i].art !== 'fenster', lj = quellen[j].art !== 'fenster'; return li === lj ? quellen[i].phase < quellen[j].phase : li; };
  for (let a = 0; a < nr.length; a++) for (let b = a + 1; b < nr.length; b++) {
    const p = quellen[nr[a]], q = quellen[nr[b]], w = scheinWeite(p) + scheinWeite(q), dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz >= w * w) continue;
    const i = von(nr[a]), j = von(nr[b]); if (i !== j) { if (rang(i, j)) chef.set(j, i); else chef.set(i, j); }
  }
  return quellen.map((q, i) => { const c = q.phase ? von(i) : i; return c === i ? q : { ...q, phase: quellen[c].phase }; });
}

// Aus welchen leuchtenden Fenstern fällt Licht nach draußen? Erdgeschoss immer, darüber ein Teil; verbarrikadierte nicht
export function fensterQuellen(fenster, plan) {
  const aus = [];
  plan.forEach((p, i) => {
    if (!p || p.ritzen || p.hoehe > FENSTER_FALL.hoechstens || (p.hoehe > FENSTER_FALL.grenze && p.same > 0.6)) return;
    const f = fenster[i]; aus.push({ art: 'fenster', x: f.x, z: f.z, nx: Math.sin(f.yaw), nz: Math.cos(f.yaw), b: f.sx, hoehe: p.hoehe, rgb: p.rgb, stark: p.stark, phase: p.phase });
  });
  return aus;
}

// Fenster des Safehouse (Zugänge, gemeinsam/innenwelt.mjs): warmes Licht fällt nach draußen (das Safehouse ist immer hell); Mitte ≈ auf der Außenhaut
export function zugangQuellen(innen) {
  return (innen?.fensterListe ?? []).map(t => ({ art: 'fenster', x: t.x + t.nx * 0.2, z: t.z + t.nz * 0.2, nx: t.nx, nz: t.nz, b: t.b, hoehe: t.y0, rgb: FENSTER_FARBEN[0].rgb, stark: 0.8, phase: 0 }));
}

import { rahmenVon } from './karte.mjs';
const vollKarte = halb => { const R = rahmenVon(halb); return { x0: R.xw, z0: R.zn, breite: R.g }; };
// 1 = Pixel liegt in einem Haus (dort kein Außenlicht, sonst wären Innenräume von den Laternen beleuchtet)
// ausschnitt (0.36.0): { x0, z0, breite } = quadratisches Stück der Welt statt der ganzen Karte (±halb)
export function hausMaske(ringe, N, halb, ausschnitt = null) {
  const { x0, z0, breite } = ausschnitt ?? vollKarte(halb), m = new Uint8Array(N * N), px = breite / N;
  for (const r of ringe) {
    let u = 1e9, v = -1e9; for (const [, z] of r) { u = Math.min(u, z); v = Math.max(v, z); }
    if (v < z0 || u > z0 + breite) continue;
    for (let j = Math.max(0, Math.floor((u - z0) / px)); j <= Math.min(N - 1, Math.floor((v - z0) / px)); j++) {
      const z = z0 + (j + 0.5) * px, xs = [];
      for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > z) !== (r[b][1] > z)) xs.push((r[b][0] - r[a][0]) * (z - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]);
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / px - 0.5)); i <= Math.min(N - 1, Math.floor((xs[k + 1] - x0) / px - 0.5)); i++) m[j * N + i] = 1;
    }
  }
  return m;
}

// Ergebnis: karte (N×N×4, Zeile 0 = Nord/−z): RGB = einfallendes Licht (linear, 255 = 1), A = flackernder Anteil; phasen (M×M): Phase des dort stärksten flackernden Lichts
export function lichtKarte(wie) { const g = lichtKarteSchritte(wie); for (;;) { const s = g.next(); if (s.done) return s.value; } }
// Dieselbe Rechnung in Häppchen (0.36.0): hält alle `je` Quellen an, damit der Browser dazwischen zeichnen kann. ausschnitt wie bei hausMaske
export function* lichtKarteSchritte({ quellen, maske, N, halb, M = 512, ausschnitt = null, je = 12 }) {
  const { x0, z0, breite } = ausschnitt ?? vollKarte(halb);
  const sum = new Float32Array(N * N * 3), flk = new Float32Array(N * N), phasen = new Uint8Array(M * M), pStark = new Float32Array(M * M), px = breite / N;
  const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), zuX = x => Math.floor((x - x0) / px), zuZ = z => Math.floor((z - z0) / px);
  // freie Bahn von der Quelle zum Pixel (Häuser dazwischen werfen Schatten); die ersten `ab` Meter zählen nicht
  const frei = (ax, az, bx, bz, ab) => { const d = Math.hypot(bx - ax, bz - az); for (let s = ab; s < d - 0.3; s += 0.6) { const i = zuX(ax + (bx - ax) * s / d), j = zuZ(az + (bz - az) * s / d); if (i >= 0 && j >= 0 && i < N && j < N && maske[j * N + i]) return false; } return true; };
  let nr = 0;
  for (const q of quellen) {
    if (++nr % je === 0) yield;
    const [cr, cg, cb] = q.rgb.map(lin), F = q.art === 'fenster' ? (q.hoehe < FENSTER_FALL.grenze ? FENSTER_FALL.unten : FENSTER_FALL.oben) : null;
    const R = F ? F.weit + q.b : LATERNE_RADIUS;
    for (let j = Math.max(0, zuZ(q.z - R)); j <= Math.min(N - 1, zuZ(q.z + R)); j++) for (let i = Math.max(0, zuX(q.x - R)); i <= Math.min(N - 1, zuX(q.x + R)); i++) {
      const k = j * N + i; if (maske[k]) continue;
      const x = x0 + (i + 0.5) * px, z = z0 + (j + 0.5) * px, dx = x - q.x, dz = z - q.z; let I;
      if (F) {   // Fächer vor dem Fenster: nach außen breiter und schwächer
        const s = dx * q.nx + dz * q.nz; if (s < 0 || s > F.weit) continue;
        const t = Math.abs(dx * -q.nz + dz * q.nx), hw = q.b / 2 + 0.15 + s * 0.5; if (t > hw) continue;
        I = F.hell * q.stark * (1 - s / F.weit) ** 1.2 * (1 - glatt(0.45 * hw, hw, t)) * glatt(0.35, F.ab, s);
      } else {
        const d2 = (dx * dx + dz * dz) / (R * R); if (d2 >= 1) continue;
        I = LATERNE_HELL * q.stark * (0.75 * (1 - d2) ** 2 + 0.25 * Math.max(0, 1 - d2 * 9) ** 2);
      }
      if (I < 0.004 || !frei(q.x, q.z, x, z, F ? 0.6 : 0)) continue;
      sum[k * 3] += cr * I; sum[k * 3 + 1] += cg * I; sum[k * 3 + 2] += cb * I;
      if (q.phase) {
        flk[k] += I * (cr + cg + cb);
        const m = Math.floor((j + 0.5) * M / N) * M + Math.floor((i + 0.5) * M / N); if (I > pStark[m]) { pStark[m] = I; phasen[m] = Math.max(1, Math.round(q.phase * 255)); }
      }
    }
  }
  // Takt ein Feld weiter hinaus: am Rand des Scheins mischt die Grafikkarte noch Licht aus dem Nachbarfeld ein, das sonst beim Flackern stehen bliebe
  const rand = []; for (let m = 0; m < M * M; m++) if (!phasen[m]) { const i = m % M, w = (i && phasen[m - 1]) || (i < M - 1 && phasen[m + 1]) || phasen[m - M] || phasen[m + M]; if (w) rand.push(m, w); }
  for (let r = 0; r < rand.length; r += 2) phasen[rand[r]] = rand[r + 1];
  const karte = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const r = sum[k * 3], g = sum[k * 3 + 1], b = sum[k * 3 + 2], s = r + g + b; if (!s) continue;
    const max = Math.max(r, g, b), f = max > 1 ? 255 / max : 255;   // überstrahlt: Farbton behalten
    karte[k * 4] = Math.round(r * f); karte[k * 4 + 1] = Math.round(g * f); karte[k * 4 + 2] = Math.round(b * f); karte[k * 4 + 3] = Math.round(255 * Math.min(1, flk[k] / s));
  }
  return { karte, phasen, N, M, halb };
}

// ---------- Lichtkarte je Weltkachel (0.36.0) ----------
// So fein wie die frühere Karte der ganzen 500-m-Welt (1024 Bildpunkte je 500 m): je Kachel 512² Licht und 256² Phasen. Gerechnet wird mit `RAND` Bildpunkten
// Überstand (so weit reichen Lichtquellen der Nachbarn und ihre Schattenstrahlen), dann abgeschnitten – das Ergebnis gleicht Punkt für Punkt einer Karte am Stück.
export const KACHEL_N = 512, KACHEL_RAND = 32, QUELLE_WEIT = 15;   // m: weiter reicht keine Lichtquelle (Fenster 7 m + Breite, Laterne 11 m)
export function* lichtKachelSchritte({ t, quellen, ringe, n = KACHEL_N, rand = KACHEL_RAND }) {
  const px = t.ka / n, ausschnitt = { x0: t.x0 - rand * px, z0: t.z0 - rand * px, breite: t.ka + 2 * rand * px }, N = n + 2 * rand, M = N / 2;
  const nah = quellen.filter(q => q.x >= t.x0 - QUELLE_WEIT && q.x <= t.x1 + QUELLE_WEIT && q.z >= t.z0 - QUELLE_WEIT && q.z <= t.z1 + QUELLE_WEIT);
  const maske = hausMaske(ringe, N, 0, ausschnitt);
  const g = yield* lichtKarteSchritte({ quellen: nah, maske, N, halb: 0, M, ausschnitt });
  const m = n / 2, karte = new Uint8Array(n * n * 4), phasen = new Uint8Array(m * m);
  for (let j = 0; j < n; j++) karte.set(g.karte.subarray(((j + rand) * N + rand) * 4, ((j + rand) * N + rand + n) * 4), j * n * 4);
  for (let j = 0; j < m; j++) phasen.set(g.phasen.subarray((j + rand / 2) * M + rand / 2, (j + rand / 2) * M + rand / 2 + m), j * m);
  return { karte, phasen, n, m };
}
