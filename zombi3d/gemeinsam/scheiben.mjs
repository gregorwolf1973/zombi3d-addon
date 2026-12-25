// Scheiben der nicht gepanzerten Fahrzeuge (0.31.0): Server (Stellen, an denen Zombies trommeln, server/ki_auto.mjs) UND Client (Risse, client/scheibenrisse.mjs).
// Maße im Fahrzeugrahmen in m (vor = längs nach vorn, quer = nach rechts, hoch über dem Boden), an den Modellen gemessen (client/modelle/fahrzeuge/):
// s: Seitenscheiben [vorHinten, vorVorn, hochUnten, hochOben, querUnten, querOben]; v: Frontscheibe [vorUnten, vorOben, halbe Breite]; h: Heckscheibe wie v (fehlt: keine).
// Höhen von Front- und Heckscheibe = die der Seitenscheiben. Arten ohne Eintrag (Panzer) sind sicher; offene Fahrzeuge ohne Scheiben gibt es nicht.
import { FAHRZEUGE } from './fahrzeuge.mjs';

export const SCHEIBEN = {
  opel: { s: [-1.25, 0.7, 0.98, 1.32, 0.77, 0.67], v: [1.07, 0.47, 0.6], h: [-2.05, -1.73, 0.55] },
  limousine: { s: [-1.25, 0.6, 0.95, 1.28, 0.76, 0.6], v: [1.06, 0.26, 0.62], h: [-1.8, -1.09, 0.55] },
  passat: { s: [-1.23, 0.96, 0.97, 1.38, 0.84, 0.64], v: [1.23, 0.51, 0.7], h: [-1.85, -1.23, 0.69] },
  bwpkw: { s: [-1.23, 0.96, 0.97, 1.38, 0.84, 0.64], v: [1.23, 0.51, 0.7], h: [-1.85, -1.23, 0.69] },   // 0.99.1 wie der Passat
  octavia: { s: [-1.2, 0.67, 0.99, 1.38, 0.78, 0.6], v: [1.08, 0.4, 0.68], h: [-1.95, -1.56, 0.55] },
  golf: { s: [-1.3, 0.48, 0.86, 1.22, 0.76, 0.6], v: [0.9, 0.32, 0.66], h: [-1.92, -1.58, 0.58] },
  stufenheck: { s: [-1.25, 0.78, 0.98, 1.35, 0.79, 0.64], v: [1.25, 0.42, 0.7], h: [-1.87, -1.08, 0.62] },
  // Kertsch: russische Wagen (Lada und Buchanka mit tools/fahrzeug_glas.mjs gemessen, Wolga an den aufgemalten Scheiben)
  lada: { s: [-0.85, 0.85, 0.97, 1.43, 0.77, 0.7], v: [1.02, 0.7, 0.68], h: [-1.26, -0.94, 0.68] },
  buchanka: { s: [-0.5, 1.72, 1.39, 1.82, 0.9, 0.86], v: [1.92, 1.66, 0.74], h: [-1.9, -1.84, 0.54] },
  wolga: { s: [-1.2, 0.85, 1.02, 1.4, 0.82, 0.68], v: [1.04, 0.55, 0.66], h: [-1.36, -0.9, 0.62] },
  wolgabock: { s: [-1.2, 0.85, 1.02, 1.4, 0.82, 0.68], v: [1.04, 0.55, 0.66], h: [-1.36, -0.9, 0.62] },
  sprinter: { s: [-2.64, 1.98, 1.29, 2.11, 0.96, 0.81], v: [2.15, 1.7, 0.85], h: [-2.9, -2.88, 0.59] },
  iveco: { s: [1.15, 2.16, 1.33, 1.88, 0.96, 0.82], v: [2.5, 2.1, 0.8] },
  polizei: { s: [-1.23, 0.96, 0.97, 1.38, 0.84, 0.64], v: [1.23, 0.51, 0.7], h: [-1.85, -1.23, 0.69] },
  rtw: { s: [1.3, 1.9, 1.3, 1.8, 0.89, 0.82], v: [2.3, 1.97, 0.75] },
  feuerwehr: { s: [1.22, 3.55, 1.66, 2.54, 1.29, 1.23], v: [3.64, 3.52, 1.2] },
  bus: { s: [-5.2, 5.3, 1.17, 2.44, 1.24, 1.2], v: [5.98, 5.7, 1.1] },
  unimog: { s: [1.05, 1.65, 1.62, 2, 0.84, 0.8], v: [1.93, 1.76, 0.75] },
};
export const SEITEN = ['vorn', 'rechts', 'hinten', 'links'];   // Index = seite; Netz: Bit 1 << seite in Fahrzeug.seiten

// Stellen rund um die Karosserie, an denen Zombies trommeln: [{ vor, quer, seite }]; rand = Abstand der Körpermitte von der Wanne.
// Vorn (und hinten, wo es eine Heckscheibe gibt) an der Stoßstange, seitlich entlang der Seitenscheiben.
const merk = new Map();
export function trommelStellen(art, rand) {
  const key = art + rand; let aus = merk.get(key); if (aus) return aus;
  const m = FAHRZEUGE[art], s = SCHEIBEN[art]; if (!m || !s) return [];
  const L = m.l / 2 + rand, B = Math.max(m.b / 2, s.s[4]) + rand, quer = m.b >= 2.4 ? [-0.8, 0, 0.8] : [-0.42, 0.42];
  aus = quer.map(q => ({ vor: L, quer: q, seite: 0 }));
  if (s.h) aus.push(...quer.map(q => ({ vor: -L, quer: q, seite: 2 })));
  const a = s.s[0] + 0.2, b = s.s[1] - 0.2, n = Math.max(1, Math.floor((b - a) / 0.8) + 1);
  for (let i = 0; i < n; i++) { const vor = n > 1 ? a + (b - a) * i / (n - 1) : (a + b) / 2; aus.push({ vor, quer: B, seite: 1 }, { vor, quer: -B, seite: 3 }); }
  merk.set(key, aus); return aus;
}

// Ecken einer Scheibe knapp vor der Karosserie: { ecken: [unten 2, oben 2] als [quer, hoch, vor] (von außen gegen den Uhrzeigersinn), breite in m }
export function scheibenEcken(art, seite, ab = 0.025, fit = null) {   // fit [zUnten, zOben]: gemessene Lage von Front-/Heckscheibe am Modell (client/scheibenrisse.mjs)
  const s = SCHEIBEN[art]; if (!s) return null;
  const [hinten, vorn, yu, yo, xu, xo] = s.s;
  if (seite === 1 || seite === 3) {
    const r = seite === 1 ? 1 : -1, vo = vorn - Math.abs(s.v[0] - s.v[1]) * 0.7, ho = hinten + (s.h ? Math.abs(s.h[1] - s.h[0]) * 0.7 : 0);   // schräge Säulen: oben kürzer
    const u = [[r * (xu + ab), yu, hinten], [r * (xu + ab), yu, vorn]], o = [[r * (xo + ab), yo, vo], [r * (xo + ab), yo, ho]];
    return { ecken: r > 0 ? [u[1], u[0], o[1], o[0]] : [u[0], u[1], o[0], o[1]], breite: vorn - hinten };
  }
  const q = seite === 0 ? s.v : s.h; if (!q) return null;
  const r = seite === 0 ? 1 : -1, [zu0, zo0, hb] = q, zu = fit ? fit[0] : zu0, zo = fit ? fit[1] : zo0;
  return { ecken: [[-r * hb, yu, zu + r * ab], [r * hb, yu, zu + r * ab], [r * hb * 0.9, yo, zo + r * ab], [-r * hb * 0.9, yo, zo + r * ab]], breite: 2 * hb };
}
