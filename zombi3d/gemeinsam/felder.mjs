// 24.12. Gregor: „mehr Abwechslung auf den Feldern, ein Acker, ein Schlammloch, ein Weizenfeld? Was gibt es dort in Wirklichkeit?“ – Rund um Kertsch: Steppe mit Feldern (Winterweizen und Gerste zuerst,
// dazu Raps und Brache), im Mai Klatschmohn an den Rändern und nördlich der Stadt das Bulganak-Feld, das größte Schlammvulkanfeld der Krim (graue Kegel, blubbernde Schlammseen). Lage hier erfunden.
// Ein Feld ist ein gedrehtes Rechteck mit unruhigem Rand; Feldwege, Häuser und geparkte Autos bleiben frei. Server und Client rechnen dasselbe: Tarnung (gemeinsam/tarnung.mjs), Schlamm bremst
// (gemeinsam/schlamm.mjs), Kegel und Seen im Gelände, Bäume und Büsche weg. Bild: client/felderbild.mjs und Boden-Shader client/feldboden.mjs; Luftbild der Karte: tools/felder_luftbild.py (liest die Listen
// zwischen den DATEN-Marken als JSON).
import { schlammLeer } from './schlamm.mjs';

export const FELD_LISTEN = /*DATEN*/{
  "kertsch": {
    "felder": [
      { "art": "weizen", "x": -252, "z": 161, "a": 66, "b": 17, "w": -0.06 },
      { "art": "acker", "x": -300, "z": 108, "a": 58, "b": 30, "w": -0.06 },
      { "art": "raps", "x": -425, "z": 120, "a": 38, "b": 42, "w": 0.35 },
      { "art": "vulkan", "x": -522, "z": 76, "a": 34, "b": 27, "w": 0 },
      { "art": "weizen", "x": -250, "z": -520, "a": 95, "b": 45, "w": -0.35 },
      { "art": "raps", "x": -462, "z": -553, "a": 52, "b": 45, "w": -0.5 },
      { "art": "acker", "x": -470, "z": -458, "a": 70, "b": 27, "w": 0.1 }
    ],
    "kegel": [
      { "x": -541, "z": 65, "r": 8.5, "h": 3.4 }, { "x": -511, "z": 93, "r": 7, "h": 2.3 }, { "x": -501, "z": 60, "r": 6, "h": 1.6 }
    ],
    "seen": [
      { "x": -521, "z": 74, "r": 7.5 }, { "x": -497, "z": 80, "r": 3.4 }
    ],
    "loecher": [
      { "x": -393, "z": 222, "r": 5.5 }, { "x": -360, "z": 158, "r": 4.2 }, { "x": -150, "z": 142, "r": 4.8 }, { "x": 40, "z": 150, "r": 5 }
    ]
  }
}/*ENDE*/;
// hoehe: Halme in m; liegt, duckt, steht: Faktor auf die Sichtweite der Soldaten (gemeinsam/tarnung.mjs); drin ab dichte
export const FRUCHT = Object.freeze({ weizen: { hoehe: 0.82, liegt: 0.35, duckt: 0.6, steht: 1 }, raps: { hoehe: 1.2, liegt: 0.3, duckt: 0.4, steht: 0.9 },
  gras: { hoehe: 1.2, liegt: 0.3, duckt: 0.4, steht: 1 }, stroh: { hoehe: 1.2, liegt: 0.3, duckt: 0.4, steht: 1 }, halm: { hoehe: 1.2, liegt: 0.3, duckt: 0.4, steht: 1 } });   // 26.12. Streifen am Straßenrand (gemeinsam/hochgras.mjs): hohes Gras grün oder trocken, wilder Weizen
export const FELD_ZELLE = 0.5, MOHN_BREIT = 7;   // m: Raster der Dichte; Streifen mit Klatschmohn um den Weizen
const FREI_AUTO = 2.6, DRIN = 0.5;

export const feldListe = meta => FELD_LISTEN[meta?.ort] ?? null;   // ort: Kennung der Karte in meta.json (nach jedem Weltbau eintragen)
const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function rausch(x, z) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t; }
const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Felder {
  // strassen: Liste aus strassen.json; ringe: Hausgrundrisse; autos: geparkte Fahrzeuge
  constructor(L, { strassen = [], ringe = [], autos = [] } = {}) {
    this.kegel = L.kegel; this.seen = L.seen; this.loecher = L.loecher;
    this.felder = L.felder.map((f, nr) => {
      const F = { ...f, nr, c: Math.cos(f.w), s: Math.sin(f.w), rand: f.art === 'weizen' ? MOHN_BREIT : 0 }, R = Math.hypot(f.a, f.b) + F.rand + 2; F.kasten = [f.x - R, f.z - R, f.x + R, f.z + R];
      if (FRUCHT[f.art] || f.art === 'acker') this.raster(F, strassen, ringe, autos); return F;
    });
  }
  // Lage im Feld: u längs, v quer
  lage(F, x, z) { const dx = x - F.x, dz = z - F.z; return [dx * F.c + dz * F.s, dz * F.c - dx * F.s]; }
  welt(F, u, v) { return [F.x + u * F.c - v * F.s, F.z + u * F.s + v * F.c]; }
  // Abstand zum Feldrand in m (innen negativ), leicht unruhig
  abstand(F, u, v) { const w = (rausch(u / 9 + F.nr * 7.3, v / 9 + 3.1) - 0.5) * (F.wellen ?? 2.2); return Math.max(Math.abs(u) - F.a, Math.abs(v) - F.b) + w; }
  // Dichte je Zelle (0…1): Rand, Feldwege, Häuser, Autos frei; Lücken im Bestand. platt: niedergewalzt (0…1), nur im Client gefüllt
  raster(F, strassen, ringe, autos) {
    const Z = FELD_ZELLE, m = F.rand + 1, nu = F.nu = Math.ceil((F.a + m) * 2 / Z), nv = F.nv = Math.ceil((F.b + m) * 2 / Z), D = F.dichte = new Uint8Array(nu * nv), W = F.weg = new Uint8Array(nu * nv).fill(255); F.platt = new Uint8Array(nu * nv); F.m = m;
    const zelle = (u, v) => [Math.floor((u + F.a + m) / Z), Math.floor((v + F.b + m) / Z)], frei = (u, v, r) => {   // Kreis r freihalten, weicher Saum 0,8 m
      const [i0, j0] = zelle(u - r - 0.8, v - r - 0.8), [i1, j1] = zelle(u + r + 0.8, v + r + 0.8);
      for (let j = Math.max(0, j0); j <= Math.min(nv - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nu - 1, i1); i++) { const d = Math.hypot((i + 0.5) * Z - F.a - m - u, (j + 0.5) * Z - F.b - m - v), k = j * nu + i, f = glatt(r, r + 0.8, d) * 255; if (f < W[k]) W[k] = f; }
    };
    const nah = (x, z, r) => x > F.kasten[0] - r && x < F.kasten[2] + r && z > F.kasten[1] - r && z < F.kasten[3] + r;
    for (const s of strassen) for (let i = 0; i + 3 < s.p.length; i += 2) { if (Math.max(s.p[i], s.p[i + 2]) < F.kasten[0] - 6 || Math.min(s.p[i], s.p[i + 2]) > F.kasten[2] + 6 || Math.max(s.p[i + 1], s.p[i + 3]) < F.kasten[1] - 6 || Math.min(s.p[i + 1], s.p[i + 3]) > F.kasten[3] + 6) continue; const L = Math.hypot(s.p[i + 2] - s.p[i], s.p[i + 3] - s.p[i + 1]); for (let t = 0; t <= L; t += 0.7) { const x = s.p[i] + (s.p[i + 2] - s.p[i]) * t / (L || 1), z = s.p[i + 1] + (s.p[i + 3] - s.p[i + 1]) * t / (L || 1); if (nah(x, z, 6)) frei(...this.lage(F, x, z), Math.max(1.2, s.b ?? 2) / 2 + 0.2); } }
    for (const a of autos) if (nah(a.x, a.z, 4)) frei(...this.lage(F, a.x, a.z), FREI_AUTO);
    for (const r of ringe) { if (!r?.length || !r.some(p => nah(p[0], p[1], 3))) continue; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= L; t += 0.7) frei(...this.lage(F, a[0] + (b[0] - a[0]) * t / (L || 1), a[1] + (b[1] - a[1]) * t / (L || 1)), 1.5); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * nu + i, u = (i + 0.5) * Z - F.a - m, v = (j + 0.5) * Z - F.b - m, d = this.abstand(F, u, v); D[k] = d > 0.4 ? 0 : 255 * glatt(0.4, -0.5, d) * (F.art === 'acker' ? 1 : 0.55 + 0.45 * glatt(0.16, 0.3, rausch(u / 6 + 40, v / 6 + F.nr))) * W[k] / 255; }
  }
  zelleAn(F, x, z) { const [u, v] = this.lage(F, x, z), i = Math.floor((u + F.a + F.m) / FELD_ZELLE), j = Math.floor((v + F.b + F.m) / FELD_ZELLE); return i < 0 || j < 0 || i >= F.nu || j >= F.nv ? -1 : j * F.nu + i; }
  *bei(x, z) { for (const F of this.felder) if (x > F.kasten[0] && x < F.kasten[2] && z > F.kasten[1] && z < F.kasten[3]) yield F; }
  dichteAn(F, x, z) { const k = F.dichte ? this.zelleAn(F, x, z) : -1; return k < 0 ? 0 : F.dichte[k] / 255; }
  // hoher Bestand an der Stelle: 'weizen' | 'raps' | null
  fruchtAn(x, z) { for (const F of this.bei(x, z)) if (FRUCHT[F.art] && this.dichteAn(F, x, z) > DRIN) return F.art; return null; }
  // Faktor auf die Sichtweite: p = { x, z, ebene, hingelegt, geduckt }
  plattAn(x, z) { for (const F of this.bei(x, z)) { const k = FRUCHT[F.art] && F.platt ? this.zelleAn(F, x, z) : -1; if (k >= 0 && F.platt[k] > 127) return true; } return false; }   // 26.12. niedergewalzt: verbirgt nicht mehr
  tarnung(p) { if (p.ebene > 0) return 1; const a = this.plattAn(p.x, p.z) ? null : this.fruchtAn(p.x, p.z); return a ? FRUCHT[a][p.hingelegt ? 'liegt' : p.geduckt || p.schleicht ? 'duckt' : 'steht'] : 1; }
  // in einem Feld, See oder Kegel (Bäume, Büsche und Steine weg)?
  drin(x, z, r = 0) { for (const F of this.bei(x, z)) { const [u, v] = this.lage(F, x, z); if (this.abstand(F, u, v) < r + (F.art === 'vulkan' ? 0 : 0.5)) return true; } return this.loecher.some(l => Math.hypot(x - l.x, z - l.z) < l.r + r); }
  // Schlammkarte (gemeinsam/schlamm.mjs): Acker lockere Erde, Schlammlöcher und Vulkanfeld nass
  schlamm(meta) {
    const sm = schlammLeer(meta), { R, N, ox, oz, m, w } = sm, punkt = (x0, z0, x1, z1, f) => { for (let i = Math.max(0, Math.floor((x0 - ox) / R)); i <= Math.min(N - 1, Math.ceil((x1 - ox) / R)); i++) for (let j = Math.max(0, Math.floor((z0 - oz) / R)); j <= Math.min(N - 1, Math.ceil((z1 - oz) / R)); j++) { const [a, b] = f(ox + i * R, oz + j * R), k = i * N + j; m[k] = Math.max(m[k], a); w[k] = Math.max(w[k], b); } };
    for (const F of this.felder) {
      if (F.art === 'acker') punkt(...F.kasten, (x, z) => [0.5 * this.dichteAn(F, x, z), 0.1 * this.dichteAn(F, x, z)]);
      if (F.art === 'vulkan') punkt(...F.kasten, (x, z) => { const [u, v] = this.lage(F, x, z), d = glatt(0.5, -4, this.abstand(F, u, v)); return [0.8 * d, d * (0.12 + 0.35 * glatt(0.5, 0.75, rausch(x / 7, z / 7)))]; });
    }
    for (const s of this.seen) punkt(s.x - s.r - 5, s.z - s.r - 5, s.x + s.r + 5, s.z + s.r + 5, (x, z) => { const d = Math.hypot(x - s.x, z - s.z); return [glatt(s.r + 4, s.r, d), glatt(s.r + 2.5, s.r - 0.5, d)]; });
    for (const l of this.loecher) punkt(l.x - l.r - 4, l.z - l.r - 4, l.x + l.r + 4, l.z + l.r + 4, (x, z) => { const d = Math.hypot(x - l.x, z - l.z) + (rausch(x / 2.7, z / 2.7) - 0.5) * 2.4; return [glatt(l.r + 2.5, l.r * 0.7, d), 0.92 * glatt(l.r + 0.8, l.r * 0.5, d)]; });
    return sm;
  }
  // Kegel, Seen und Mulden ins Gelände (einmal je Gelände, vor den Kacheln)
  hoehen(gel) {
    if (gel.felderDrin) return; gel.felderDrin = true; const { hoehe: h, nh, raster: g, r } = gel, ueber = (x, z, R, f) => { for (let j = Math.max(0, Math.ceil((z - R + r.oz) / g)); j <= Math.min(nh - 1, (z + R + r.oz) / g); j++) for (let i = Math.max(0, Math.ceil((x - R + r.ox) / g)); i <= Math.min(nh - 1, (x + R + r.ox) / g); i++) { const d = Math.hypot(i * g - r.ox - x, j * g - r.oz - z); if (d < R) h[j * nh + i] = f(h[j * nh + i], d); } };
    for (const k of this.kegel) ueber(k.x, k.z, k.r, (y, d) => y + k.h * (d < 1.6 ? 0.82 : (1 - (d - 1.6) / (k.r - 1.6)) ** 1.25));
    for (const s of this.seen) { s.y = gel.grundAn(s.x, s.z); ueber(s.x, s.z, s.r + 9, (y, d) => y + (s.y - y) * (1 - glatt(s.r + 3, s.r + 9, d))); }
    for (const l of this.loecher) { l.y = gel.grundAn(l.x, l.z); ueber(l.x, l.z, l.r + 5, (y, d) => y + (l.y - y) * (1 - glatt(l.r + 0.5, l.r + 5, d))); }
  }
  // Fahrzeug (Kreis r) walzt den Bestand nieder → true, wenn sich etwas geändert hat (Client: Bild, Server: Sichtschutz)
  walzen(x, z, r, stark = 1) {
    let neu = false; for (const F of this.bei(x, z)) { if (!FRUCHT[F.art]) continue; const [u, v] = this.lage(F, x, z), Z = FELD_ZELLE, i0 = Math.max(0, Math.floor((u - r + F.a + F.m) / Z)), i1 = Math.min(F.nu - 1, Math.floor((u + r + F.a + F.m) / Z)), j0 = Math.max(0, Math.floor((v - r + F.b + F.m) / Z)), j1 = Math.min(F.nv - 1, Math.floor((v + r + F.b + F.m) / Z)), w = Math.round(255 * stark);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * F.nu + i; if (F.dichte[k] && F.platt[k] < w && Math.hypot((i + 0.5) * Z - F.a - F.m - u, (j + 0.5) * Z - F.b - F.m - v) < r) { F.platt[k] = w; neu = true; } } }
    return neu;
  }
}
export const felderBauen = (meta, o) => { const L = feldListe(meta); return L ? new Felder(L, o) : null; };
// Listen [x, z, …] bereinigen: Bäume und Büsche nicht in Feldern
export function felderFreiraeumen(fe, liste, r = 0.8) { if (!fe || !liste?.length) return 0; const v = liste.length; for (let i = liste.length - 1; i >= 0; i--) if (fe.drin(liste[i][0], liste[i][1], r)) liste.splice(i, 1); return v - liste.length; }
