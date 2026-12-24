// Zaun-Unterarten (Gregor 8.12.): jedes ZA_ZAUN-Stück bekommt fest eine Optik – Maschendraht, Lattenzaun, Stabmatte, Jägerzaun. Nur Darstellung (Kollision, Klettern,
// Schüsse bleiben). Reine Rechnung aus Zäunen + Hausumrissen, Server und Client gleich, ohne die Weltdaten zu ändern. Hauszuordnung (Gregor): Häuser, deren Umrisse
// sich berühren (Reihenhäuser), bilden eine Reihe (Union-Find, Kennung = kleinste Hausnummer); jedes Zaunstück gehört zum nächsten Haus bis NAHE_M, und alle Zäune
// einer Reihe haben dieselbe Art. Zäune ohne Haus in der Nähe: Hash über ein grobes Raster (RASTER_M), so bleiben Nachbarstücke gleich.
import { hash01 } from './front.mjs';
import { ZA_ZAUN } from './zaeune.mjs';

export const ZU_MASCHEN = 0, ZU_LATTEN = 1, ZU_STAB = 2, ZU_JAEGER = 3, ZU_BAU = 4;   // 13.12. Bauzaun (Zaeune: s.bau)
export const ZAUN_ANTEIL = [0.4, 0.25, 0.2, 0.15];   // Soll; Jägerzaun ist die harte Obergrenze (0,15 aller Zaunstücke): gebaut wird darunter (JAEGER_BIS)
const MASCHEN_BIS = 0.39, LATTEN_BIS = 0.65, STAB_BIS = 0.85;   // Schwellen auf u ∈ [0,1): darüber Jägerzaun
export const SAAT0 = 43;
export const NAHE_M = 15, RASTER_M = 22, BERUEHR_M = 0.6, NIEDRIG = 1.1;
export const JAEGER_HOEHE = 1.0;

const zelle = (x, z, g) => Math.floor(x / g) * 65536 + Math.floor(z / g);

// Punkte entlang der Umrisse (alle ~0,5 m) → { px, pz, haus } für Berührung und nächstes Haus
function umrissPunkte(ringe) {
  const px = [], pz = [], haus = [];
  ringe.forEach((r, h) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 0.5));
      for (let q = 0; q < n; q++) { px.push(a[0] + (b[0] - a[0]) * q / n); pz.push(a[1] + (b[1] - a[1]) * q / n); haus.push(h); }
    }
  });
  return { px, pz, haus };
}

// 22.12. Startzeit: nur Häuser, deren Umrisskästen sich bis auf rand m nahekommen, können sich berühren – alle anderen überspringen (Ergebnis unverändert). → Uint8Array je Haus
export function mitNachbarn(ringe, rand) {
  const n = ringe.length, K = new Float64Array(n * 4), aus = new Uint8Array(n), folge = [];
  for (let h = 0; h < n; h++) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of ringe[h] ?? []) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } K.set([x0, x1, z0, z1], h * 4); if (x1 >= x0) folge.push(h); }
  folge.sort((a, b) => K[a * 4] - K[b * 4]);
  for (let i = 0; i < folge.length; i++) { const a = folge[i] * 4, bis = K[a + 1] + rand; for (let j = i + 1; j < folge.length; j++) { const b = folge[j] * 4; if (K[b] > bis) break; if (K[b + 2] <= K[a + 3] + rand && K[a + 2] <= K[b + 3] + rand) aus[a / 4] = aus[b / 4] = 1; } }
  return aus;
}
const gemerkt = new WeakMap();   // 22.12. dieselben Umrisse werden beim Start 3–4× gefragt (Zäune, Gärten, Häuser): einmal rechnen
// ringe: [[[x, z], …], …] (haeuser_grund.json) → { reihe: Int32Array je Haus (kleinste Hausnummer der Reihe), nahe(x, z) → { haus, d } | null }
export function hausReihen(ringe) {
  const g = gemerkt.get(ringe); if (g && g.reihe.length === ringe.length) return g;
  const neu = hausReihenRechnen(ringe); gemerkt.set(ringe, neu); return neu;
}
function hausReihenRechnen(ringe) {
  const { px, pz, haus } = umrissPunkte(ringe), G = 4, gitter = new Map();
  px.forEach((x, i) => { const c = zelle(x, pz[i], G); (gitter.get(c) ?? gitter.set(c, []).get(c)).push(i); });
  const eltern = Int32Array.from(ringe, (_, i) => i), wurzel = k => { while (eltern[k] !== k) k = eltern[k] = eltern[eltern[k]]; return k; };
  const vereine = (a, b) => { a = wurzel(a); b = wurzel(b); if (a !== b) { if (a < b) eltern[b] = a; else eltern[a] = b; } };
  const nb = mitNachbarn(ringe, BERUEHR_M);
  for (let i = 0; i < px.length; i++) {
    if (!nb[haus[i]]) continue;
    const ci = Math.floor(px[i] / G), cj = Math.floor(pz[i] / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of gitter.get((ci + a) * 65536 + cj + b) ?? []) {
      if (haus[j] > haus[i] && Math.abs(px[i] - px[j]) < BERUEHR_M && Math.abs(pz[i] - pz[j]) < BERUEHR_M && Math.hypot(px[i] - px[j], pz[i] - pz[j]) < BERUEHR_M) vereine(haus[i], haus[j]);
    }
  }
  const reihe = new Int32Array(ringe.length); for (let h = 0; h < ringe.length; h++) reihe[h] = wurzel(h);
  const nahe = (x, z, max = NAHE_M) => {
    const ci = Math.floor(x / G), cj = Math.floor(z / G), r = Math.ceil(max / G); let best = null;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const j of gitter.get((ci + a) * 65536 + cj + b) ?? []) {
      const d = Math.hypot(x - px[j], z - pz[j]); if (d <= max && (!best || d < best.d)) best = { haus: haus[j], d };
    }
    return best;
  };
  return { reihe, nahe };
}

// Art aus u ∈ [0,1); niedrige Zäune (< NIEDRIG) wechseln von Maschendraht/Stabmatte auf Lattenzaun bzw. Jägerzaun (selten, daher unter der Obergrenze)
export function artAusU(u, h = 9) {
  let a = u < MASCHEN_BIS ? ZU_MASCHEN : u < LATTEN_BIS ? ZU_LATTEN : u < STAB_BIS ? ZU_STAB : ZU_JAEGER;
  if (h < NIEDRIG && (a === ZU_MASCHEN || a === ZU_STAB)) a = ((u * 977) % 1) < 0.25 ? ZU_JAEGER : ZU_LATTEN;
  return a;
}

// 9.12. Gregor: zusammenhängende Zaunstücke (Endpunkte < KETTE_M) bilden eine Kette mit EINER Art – sonst wechselte die Optik mitten im Zaun.
// Art der Kette = Mehrheit der Einzelzuordnung (nach Länge gewichtet); Jäger-Obergrenze danach erneut prüfen (ganze Ketten → Maschendraht).
export const KETTE_M = 1;

function ketten(seg, ids) {
  const eltern = Int32Array.from(seg, (_, i) => i), wurzel = k => { while (eltern[k] !== k) k = eltern[k] = eltern[eltern[k]]; return k; };
  const G = 2, gitter = new Map();   // Rasterung der Endpunkte, Zelle 2 m ≥ KETTE_M
  const pkt = (k, x, z) => { const c = zelle(x, z, G); (gitter.get(c) ?? gitter.set(c, []).get(c)).push([k, x, z]); };
  for (const k of ids) { pkt(k, seg[k].x0, seg[k].z0); pkt(k, seg[k].x1, seg[k].z1); }
  for (const l of gitter.values()) for (const [k, x, z] of l) {
    const ci = Math.floor(x / G), cj = Math.floor(z / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [o, ox, oz] of gitter.get(ci * 65536 + cj + b + a * 65536) ?? []) {
      if (o !== k && Math.hypot(x - ox, z - oz) < KETTE_M) { const ra = wurzel(k), rb = wurzel(o); if (ra !== rb) eltern[Math.max(ra, rb)] = Math.min(ra, rb); }
    }
  }
  const jede = new Map(); for (const k of ids) { const r = wurzel(k); (jede.get(r) ?? jede.set(r, []).get(r)).push(k); }
  return [...jede.values()];
}

// seg: Zaeune.seg (Stücke mit art, h, x0, z0, x1, z1); ringe: Hausumrisse → Uint8Array je Stück (nur für ZA_ZAUN belegt, sonst ZU_LATTEN)
export function zaunArten(seg, ringe) {
  const aus = new Uint8Array(seg.length).fill(ZU_LATTEN), { reihe, nahe } = ringe?.length ? hausReihen(ringe) : { reihe: [], nahe: () => null };
  const ids = []; seg.forEach((s, k) => { if (s.bau) aus[k] = ZU_BAU; else if (s.art === ZA_ZAUN && s.sub == null) ids.push(k); });   // Bauzaun (Lorenzareal); Reihenhaus-Grenzen (gemeinsam/reihengaerten.mjs) tragen ihre Unterart selbst
  const basis = new Uint8Array(seg.length);
  for (const k of ids) {
    const s = seg[k], mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2, n = nahe(mx, mz);
    basis[k] = artAusU(n ? hash01(reihe[n.haus], 7, SAAT0) : hash01(Math.floor(mx / RASTER_M), Math.floor(mz / RASTER_M), SAAT0 + 1), s.h);
  }
  const kl = ketten(seg, ids).sort((a, b) => a[0] - b[0]);
  for (const l of kl) {
    const w = [0, 0, 0, 0]; let niedrig = false;
    for (const k of l) { w[basis[k]] += Math.sqrt(seg[k].l2); if (seg[k].h < NIEDRIG) niedrig = true; }
    let a = 0; for (let i = 1; i < 4; i++) if (w[i] > w[a]) a = i;   // bei Gleichstand die kleinere Art (stabil)
    if (niedrig && (a === ZU_MASCHEN || a === ZU_STAB)) a = ZU_LATTEN;
    for (const k of l) aus[k] = a;
  }
  // Obergrenze Jägerzaun: ganze Ketten (kleinste zuerst, dann Reihenfolge) auf Maschendraht, bis ≤ 15 % aller Zaunstücke
  const grenze = Math.floor(ids.length * ZAUN_ANTEIL[ZU_JAEGER]); let jaeger = 0; for (const k of ids) if (aus[k] === ZU_JAEGER) jaeger++;
  if (jaeger > grenze) {
    const jk = kl.filter(l => aus[l[0]] === ZU_JAEGER && !l.some(k => seg[k].h < NIEDRIG)).sort((a, b) => a.length - b.length || a[0] - b[0]);
    for (const l of jk) { if (jaeger <= grenze) break; for (const k of l) aus[k] = ZU_MASCHEN; jaeger -= l.length; }
    for (const l of kl) { if (jaeger <= grenze) break; if (aus[l[0]] === ZU_JAEGER) { for (const k of l) aus[k] = ZU_LATTEN; jaeger -= l.length; } }
  }
  seg.forEach((s, k) => { if (s.art === ZA_ZAUN && s.sub != null) aus[k] = s.sub; });
  return aus;
}
