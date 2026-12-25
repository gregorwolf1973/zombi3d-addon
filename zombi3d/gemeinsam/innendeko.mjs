// Aussehen je Hauszustand (P7): Wand-/Boden-/Deckenfarben, Muster und Spuren (Schmutz, Ruß, Brandlöcher, Blut, Papier …) als flache Abziehbilder.
// Reine Funktionen ohne THREE: Plan → Zahlen; fester Zufall je Haus und Geschoss, deshalb sehen alle Spieler dasselbe. Gezeichnet in client/innendeko.mjs.
import { mulberry32, hashText } from './zufall.mjs';
import { imPolygon } from './kollision.mjs';

// Felder des Bild-Atlas (4 × 4), Reihenfolge = Index
export const SPUR = Object.fromEntries(['schmutz', 'russ', 'brandloch', 'blut', 'schleif', 'papier', 'truemmer', 'riss', 'wasser', 'glas', 'kratzer', 'russwand', 'schimmel', 'hand', 'diele', 'bogen'].map((n, i) => [n, i]));
export const MUSTER_WAND = ['putz', 'streifen', 'rauten'];
export const MUSTER_FLIESE = ['fliese', 'schach'];

const WANDFARBEN = [[1, 1, 1], [1, 0.9, 0.74], [0.78, 0.89, 1], [0.84, 0.97, 0.8], [1, 0.82, 0.78], [0.93, 0.86, 0.62], [0.74, 0.78, 0.82], [0.95, 0.74, 0.55]];
const HOLZFARBEN = [[1, 1, 1], [0.72, 0.62, 0.55], [1.1, 1.05, 0.95], [0.9, 0.7, 0.55], [0.55, 0.5, 0.48]];
const FLIESENFARBEN = [[1, 1, 1], [1, 0.72, 0.55], [0.72, 0.82, 0.9], [0.8, 0.86, 0.72], [0.66, 0.66, 0.68]];
// Helligkeit je Zustand: wand/boden/decke = Faktor, unten = Verschmutzung am Boden, oben = Ruß unter der Decke, moebel = Farbstich der Möbel (alles lineare Werte;
// Abnutzung und Verkohlung der Möbel: gemeinsam/moebelstoffe.mjs)
export const ZUSTAND_LOOK = {
  lager: { wand: 0.92, boden: 0.9, decke: 0.95, unten: 0.85, oben: 1, moebel: [1, 0.98, 0.95], ton: [1, 1, 1] },
  bewohnt: { wand: 0.88, boden: 0.9, decke: 0.92, unten: 0.88, oben: 1, moebel: [1, 0.98, 0.95], ton: [1, 0.98, 0.95] },
  gepluendert: { wand: 0.7, boden: 0.72, decke: 0.78, unten: 0.68, oben: 0.95, moebel: [0.82, 0.77, 0.68], ton: [1, 0.95, 0.87] },
  ausgebrannt: { wand: 0.34, boden: 0.28, decke: 0.16, unten: 0.8, oben: 0.35, moebel: [0.85, 0.8, 0.75], ton: [1, 0.9, 0.83] },
  verbarrikadiert: { wand: 0.62, boden: 0.66, decke: 0.68, unten: 0.7, oben: 0.9, moebel: [0.86, 0.82, 0.75], ton: [0.98, 0.95, 0.9] },
  rohbau: { wand: 0.82, boden: 0.76, decke: 0.85, unten: 0.85, oben: 1, moebel: [1, 1, 1], ton: [1, 0.99, 0.96] },   // 13.12. Baustelle: Sichtbeton, Estrich
};
// Spuren je 10 m² Boden bzw. je 10 m Wand: [Boden, Wand]
const DICHTE = {
  lager: [{ schmutz: 0.25, papier: 0.1 }, { kratzer: 0.15, schmutz: 0.15 }],
  bewohnt: [{ schmutz: 0.5, papier: 0.35 }, { wasser: 0.2, schimmel: 0.25, riss: 0.15 }],
  gepluendert: [{ schmutz: 1.6, papier: 2, truemmer: 0.8, glas: 0.6, blut: 0.35, schleif: 0.2 }, { kratzer: 1.2, schmutz: 1, hand: 0.4, riss: 0.5, blut: 0.3 }],
  ausgebrannt: [{ russ: 2.6, brandloch: 1.1, truemmer: 1.6, glas: 0.4 }, { russwand: 2.6, riss: 1, russ: 0.8 }],
  rohbau: [{ schmutz: 0.9, truemmer: 0.3 }, { schmutz: 0.2, riss: 0.1 }],
  verbarrikadiert: [{ schmutz: 1.5, blut: 0.7, schleif: 0.45, truemmer: 0.6, papier: 0.6 }, { blut: 0.8, hand: 0.8, riss: 0.5, kratzer: 0.6, schimmel: 0.4 }],
};
const BODEN_GROESSE = { schmutz: [0.7, 1.6], russ: [1, 2.2], brandloch: [0.4, 1], blut: [0.35, 1], schleif: [0.8, 1.5], papier: [0.35, 0.7], truemmer: [0.5, 1], glas: [0.35, 0.8] };
const WAND_FORM = { kratzer: [0.4, 0.9, 0.5, 1.5], schmutz: [0.7, 1.4, 0.25, 0.6], hand: [0.25, 0.4, 0.9, 1.5], riss: [0.5, 1.1, 0.7, 2], blut: [0.4, 0.9, 0.5, 1.5], russwand: [0.9, 1.9, 1.4, 1.9], russ: [0.6, 1.4, 1.6, 2.2], wasser: [0.5, 1.2, 1.6, 2.2], schimmel: [0.4, 1, 0.2, 2.2] };   // [Breite von, bis, Mitte-Höhe von, bis]
export const SPUREN_MAX = 150;   // je Geschoss

const r3 = v => Math.round(v * 1000) / 1000;

// Wahl je Haus: Muster und Grundfarben
export function hausStil(id) {
  const rnd = mulberry32(hashText(id + '#stil'));
  return { wand: MUSTER_WAND[Math.floor(rnd() * MUSTER_WAND.length)], fliese: MUSTER_FLIESE[rnd() < 0.35 ? 1 : 0], versatz: Math.floor(rnd() * 97) };
}
const mal = (f, k, t = [1, 1, 1]) => [f[0] * k * t[0], f[1] * k * t[1], f[2] * k * t[2]];

// Weiß gestrichene Räume (0.35.0): Bad und Küche immer, von den übrigen so viele, dass zusammen etwa 4 von 10 Räumen weiß sind; ausgebrannte Häuser und Hallen nie.
// Statt Tapete bekommen sie glatten Putz in neutralem Weiß (ohne den Farbstich des Hauszustands); WEISS_HELL = Helligkeit je Zustand
export const IMMER_WEISS = new Set(['bad', 'kueche', 'wohnkueche', 'treppenhaus']);
export const WEISS_ANTEIL = 0.16;   // Anteil der übrigen Räume
export const WEISS_HELL = { lager: 0.97, bewohnt: 0.97, gepluendert: 0.86, verbarrikadiert: 0.82 };
export function weisseRaeume(plan, geschoss = plan) {
  const nie = !!plan.halle || !WEISS_HELL[plan.zustand], og = geschoss === plan ? '' : 'o';
  return geschoss.raeume.map((r, i) => !nie && (IMMER_WEISS.has(r.typ) || hashText(`${plan.id}#weiss${og}${i}`) % 1000 < WEISS_ANTEIL * 1000));
}

// Grundfarben je Raum eines Geschosses: [{ wand: [r,g,b], holz, fliese, weiss }]
export function raumFarben(plan, geschoss = plan) {
  const L = ZUSTAND_LOOK[plan.zustand] ?? ZUSTAND_LOOK.bewohnt, rnd = mulberry32(hashText(plan.id + '#farbe' + (geschoss === plan ? '' : 'o')));
  const w = a => a[Math.floor(rnd() * a.length)], weiss = weisseRaeume(plan, geschoss), hell = WEISS_HELL[plan.zustand];
  if (plan.rohbau) return geschoss.raeume.map(() => ({ weiss: false, wand: mal([0.86, 0.85, 0.82], L.wand, L.ton), holz: mal([0.8, 0.79, 0.76], L.boden, L.ton), fliese: mal([0.8, 0.79, 0.76], L.boden, L.ton) }));   // 13.12. Rohbau: Beton überall
  return geschoss.raeume.map((r, i) => {
    const wf = r.typ === 'halle' || r.typ === 'lagerhalle' ? [0.86, 0.86, 0.84] : r.typ === 'bad' || r.typ === 'kueche' ? w([[1, 1, 1], [0.85, 0.95, 1], [1, 0.95, 0.82]]) : w(WANDFARBEN);
    return { weiss: weiss[i], wand: weiss[i] ? [hell, hell, hell] : mal(wf, L.wand, L.ton), holz: mal(w(HOLZFARBEN), L.boden, L.ton), fliese: mal(r.typ === 'lagerhalle' ? [0.7, 0.7, 0.68] : w(FLIESENFARBEN), L.boden, L.ton) };
  });
}
// Höhenverlauf an der Wand: unten verschmutzt, oben (Brand) verrußt; y = m über dem Boden. Weiße Wände verschmutzen unten nur leicht (sonst wirkten sie grau).
export function wandVerlauf(zustand, y, weiss = false) {
  const L = ZUSTAND_LOOK[zustand] ?? ZUSTAND_LOOK.bewohnt;
  if (y < 0.02) return weiss ? 1 - (1 - L.unten) * 0.35 : L.unten;
  return y > 1.5 ? L.oben : 1;
}

const raumVon = (raeume, x, z) => raeume.findIndex(r => r.polys.some(pg => imPolygon(pg, x, z)));
const imTreppenloch = (T, x, z, r) => { const dx = x - T.x, dz = z - T.z; return Math.abs(dx * T.uz - dz * T.ux) < T.B / 2 + r && Math.abs(dx * T.ux + dz * T.uz) < T.L / 2 + r; };

// Spuren eines Geschosses: [{ t, x, y, z, dreh, b, h }] am Boden, [{ t, x, y, z, nx, nz, b, h }] an Wänden. ring = Hausumriss (für die Innenseite der Außenwände)
export function spuren(plan, geschoss = plan) {
  const zustand = plan.zustand, d = DICHTE[zustand] ?? DICHTE.bewohnt, og = geschoss !== plan, yf = geschoss.yf;
  const rnd = mulberry32(hashText(plan.id + '#spur' + (og ? 'o' : ''))), aus = [];
  const zahl = v => Math.floor(v) + (rnd() < v % 1 ? 1 : 0), zwischen = (a, b) => a + rnd() * (b - a);
  const T = og ? plan.treppe : null;
  for (const r of geschoss.raeume) {
    const pts = r.polys.flat(); if (!pts.length) continue;
    const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), z0 = Math.min(...pts.map(p => p[1])), z1 = Math.max(...pts.map(p => p[1]));
    for (const [art, je] of Object.entries(d[0])) {
      for (let n = zahl(je * r.flaeche / 10); n > 0; n--) {
        for (let v = 0; v < 12; v++) {
          const x = zwischen(x0, x1), z = zwischen(z0, z1), [g0, g1] = BODEN_GROESSE[art], g = zwischen(g0, g1), dreh = rnd() * Math.PI * 2;
          if (!r.polys.some(pg => imPolygon(pg, x, z)) || (T && imTreppenloch(T, x, z, g * 0.6))) continue;
          aus.push({ t: SPUR[art], x: r3(x), y: r3(yf + 0.012 + (aus.length % 7) * 0.0012), z: r3(z), dreh: r3(dreh), b: r3(g), h: r3(g) }); break;
        }
      }
    }
  }
  for (const w of geschoss.waende) {
    if (w.h) continue;   // Geländer
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L, frei = []; let u = 0.05;
    for (const o of [...(w.oe ?? [])].sort((p, q) => p[0] - q[0])) { if (o[0] - u > 0.4) frei.push([u, o[0] - 0.03]); u = Math.max(u, o[1] + 0.03); }
    if (L - 0.05 - u > 0.4) frei.push([u, L - 0.05]);
    for (const [u0, u1] of frei) for (const [art, je] of Object.entries(d[1])) for (let n = zahl(je * (u1 - u0) / 10 * (w.aus ? 1 : 2)); n > 0; n--) {
      const [b0, b1, h0, h1] = WAND_FORM[art], b = Math.min(u1 - u0, zwischen(b0, b1)), s = zwischen(u0 + b / 2, u1 - b / 2), y = zwischen(h0, h1), seite = rnd() < 0.5 ? 1 : -1;
      let hoch = art === 'russwand' ? Math.min(2.2, b * 1.3) : art === 'schmutz' ? b * 0.6 : b;
      const mitte = Math.max(hoch / 2 + 0.02, Math.min(2.58 - hoch / 2, y));
      let nx = -uz * seite, nz = ux * seite;
      const px = w.a[0] + ux * s, pz = w.a[1] + uz * s, o = w.d / 2 + 0.006 + (aus.length % 5) * 0.0008;
      if (w.aus && !imPolygon(plan.ring, px + nx * (o + 0.1), pz + nz * (o + 0.1))) { nx = -nx; nz = -nz; }
      if (raumVon(geschoss.raeume, px + nx * (o + 0.15), pz + nz * (o + 0.15)) < 0) continue;
      aus.push({ t: SPUR[art], x: r3(px + nx * o), y: r3(yf + mitte), z: r3(pz + nz * o), nx: r3(nx), nz: r3(nz), b: r3(b), h: r3(hoch) });
    }
  }
  // zu viele (große Hallen): gleichmäßig ausdünnen
  if (aus.length <= SPUREN_MAX) return aus;
  const je = aus.length / SPUREN_MAX; return Array.from({ length: SPUREN_MAX }, (_, i) => aus[Math.floor(i * je)]);
}

// Bretter vor den Fenstern verbarrikadierter Häuser: [{ x, y, z, ux, uz, b, neig }] (Mitte, Wandrichtung, Länge, Schräge)
export function fensterBretter(plan, geschoss = plan) {
  if (plan.zustand !== 'verbarrikadiert') return [];
  const rnd = mulberry32(hashText(plan.id + '#brett' + (geschoss === plan ? '' : 'o'))), aus = [];
  for (const f of geschoss.fenster) {
    const n = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const y = geschoss.yf + f.y0 + (f.y1 - f.y0) * (i + 0.5) / n + (rnd() - 0.5) * 0.15;
      aus.push({ x: r3(f.x - f.nx * 0.09), y: r3(y), z: r3(f.z - f.nz * 0.09), nx: f.nx, nz: f.nz, b: r3(f.b + 0.35 + rnd() * 0.2), neig: r3((rnd() - 0.5) * 0.35) });
    }
  }
  return aus;
}
