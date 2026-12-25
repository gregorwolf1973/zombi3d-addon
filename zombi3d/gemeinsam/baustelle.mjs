// 13.12.2026 Baustelle Lorenzareal (Elbe-/Banater Straße): Wohnblöcke im Rohbau, Kräne, Container, Silo, Baustellentoiletten. Daten: gemeinsam/baustelle_daten.mjs
// (tools/baustelle_bauen.py, Umrisse aus OSM). Server UND Client: Die Blöcke und Geräte sind massive Umrisse in der Kollision (Figuren, Fahrzeuge, Schüsse,
// Sicht, Wegfeld), mit Oberkante (Granaten und Schüsse über niedrige Container). Bauzaun, Kiesberge, Kiesboden und das Räumen von Bäumen/Autos stehen
// schon in den Weltdaten (zaeune.json, hoehe.bin, boden.bin …). Gezeichnet von client/baustelle.mjs. Nur in der Welt „Geretsried“ (bsFuer).
import { BAUSTELLE } from './baustelle_daten.mjs';
import { BS_INNEN_DATEN } from './baustelle_innen_daten.mjs';
import { GESCHOSS_H, TUER_B, TUER_H, WAND_AUSSEN } from './innenplan.mjs';

export const BS = BAUSTELLE;
export const BS_GH = BAUSTELLE.gh;   // Geschosshöhe (m)
export const BS_ATTIKA = 1.0, BS_CONTAINER = { l: 6.06, b: 2.44, h: 2.6 }, BS_SILO = { r: 1.4, h: 10 }, BS_DIXI = { b: 1.1, h: 2.3 }, BS_KRAN = 1.0;   // Kran: halbe Turmbreite

// 13.12. Gregor (Variante A): In vier Rohbau-Blöcken sind Erdgeschoss und 1. OG begehbar (kahl, Beton, ein paar Baustoffe), darüber ist zu. Ihre Geschosse
// sind so hoch wie in den Häusern (GESCHOSS_H 2,8 m), damit Fenster und Decken zum Innenplan passen. Pläne: tools/baustelle_innen.mjs → baustelle_innen_daten.mjs
export const BS_INNEN = [3, 6, 7, 9];
export const bsGh = i => (BS_INNEN.includes(i) ? GESCHOSS_H : BS_GH);
export const BS_SOCKEL = 0.4;   // m: Erdgeschossboden über dem tiefsten Punkt des Umrisses
export const BS_FENSTER = { u0: 1.1, u1: 2.5, y0: 0.85, y1: 2.25 };   // im 3,6-m-Wandfeld (client/baustelle.mjs wandTextur), y über dem Geschossboden
// Öffnungen eines begehbaren Blocks: Haustür in der Mitte der längsten Kante (auf einer Feldgrenze, zwischen zwei Fenstern), Fenster je 3,6-m-Feld in EG und OG.
// Ergebnis { tuer: { kante, u, x, z, nx, nz (nach außen), b, h }, fenster: [{ kante, u (Mitte), e (Geschoss) }] }; Kanten wie im Umriss (Punkt i → i+1)
export function bsOeffnungen(i) {
  const r = BS.bloecke[i].ring, n = r.length; let fl = 0, lang = -1, kl = 0;
  for (let k = 0; k < n; k++) { const p = r[k], q = r[(k + 1) % n]; fl += p[0] * q[1] - q[0] * p[1]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > kl) { kl = L; lang = k; } }
  const s = fl > 0 ? 1 : -1, FW = 3.6, fenster = [];
  const a = r[lang], c = r[(lang + 1) % n], ex = (c[0] - a[0]) / kl, ez = (c[1] - a[1]) / kl, tu = Math.max(FW, Math.min(kl - FW, Math.round(kl / 2 / FW) * FW));
  const tuer = { kante: lang, u: tu, x: a[0] + ex * tu, z: a[1] + ez * tu, nx: s * ez, nz: -s * ex, b: TUER_B, h: TUER_H };
  for (let k = 0; k < n; k++) {
    const p = r[k], q = r[(k + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let f = 0; (f + 1) * FW <= L + 0.3; f++) { const u = f * FW + (BS_FENSTER.u0 + BS_FENSTER.u1) / 2; if (u + 0.7 > L - WAND_AUSSEN - 0.2) break; for (const e of [0, 1]) if (!(e === 0 && k === lang && Math.abs(u - tu) < 1.5)) fenster.push({ kante: k, u, e }); }
  }
  return { tuer, fenster };
}
// Die vorberechneten Pläne in die Innenwelt (gemeinsam/innenwelt.mjs) – Server und Client, nach kollision.setzeInnen (die Umrisse der Blöcke werden dann „tot“, es zählen die Wände)
export function bsInnenEinbauen(innen, kollision) {
  if (!innen || !kollision?.bsTeile || !BS_INNEN_DATEN?.plaene?.length) return [];
  // nur, wenn die Umrisse an derselben Stelle stehen wie beim Erzeugen. Die Blocknummer bleibt draußen: plan.block heißt seit 0.99.390 „Hochhaus mit Treppenhaus“ (gemeinsam/wohnblock.mjs) –
  // damit brach das Bild ab, sobald jemand in die Nähe der Rohbauten kam (behoben 25.12., 0.99.398)
  const plaene = BS_INNEN_DATEN.plaene.filter(p => p.nr === kollision.bsNr + p.block).map(({ block, ...p }) => p);
  return innen.ergaenze({ haeuser: plaene });
}

export const bsFuer = meta => !!meta && Math.abs(meta.mitteE - BAUSTELLE.mitteE) < 1 && Math.abs(meta.mitteN - BAUSTELLE.mitteN) < 1;

// Rechteck (Mitte, Winkel w: Längsachse nach (cos w, sin w)) als Umriss
export function rechteck(x, z, l, b, w) {
  const ux = Math.cos(w), uz = Math.sin(w), qx = -uz, qz = ux, L = l / 2, B = b / 2;
  return [[x - ux * L - qx * B, z - uz * L - qz * B], [x + ux * L - qx * B, z + uz * L - qz * B], [x + ux * L + qx * B, z + uz * L + qz * B], [x - ux * L + qx * B, z - uz * L + qz * B]];
}
const kreisRing = (x, z, r, n = 8) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);

// Alle festen Teile: { ring, hoch (m über dem tiefsten Punkt des Umrisses), art }
export function bsTeile() {
  const t = [];
  BS.bloecke.forEach((b, i) => t.push({ ring: b.ring, hoch: b.g * bsGh(i) + (BS_INNEN.includes(i) ? BS_SOCKEL : 0) + BS_ATTIKA, art: 'block' }));
  for (const k of BS.kraene) t.push({ ring: rechteck(k.x, k.z, 2 * BS_KRAN, 2 * BS_KRAN, 0), hoch: k.h, art: 'kran' });
  for (const c of BS.container) t.push({ ring: rechteck(c.x, c.z, BS_CONTAINER.l, BS_CONTAINER.b, c.w), hoch: BS_CONTAINER.h * c.n, art: 'container' });
  for (const s of BS.silo) t.push({ ring: kreisRing(s.x, s.z, BS_SILO.r), hoch: BS_SILO.h, art: 'silo' });
  for (const d of BS.dixi) t.push({ ring: rechteck(d.x, d.z, BS_DIXI.b, BS_DIXI.b, d.w), hoch: BS_DIXI.h, art: 'dixi' });
  return t;
}

// Vor Möbeln, Schildern und Wegfeld aufrufen (Server: server/welt.mjs, Client: client/welt.mjs) – gleiche Reihenfolge auf beiden Seiten
// Z3D_OHNE_BAUSTELLE (nur Tests, tests/hilfe.mjs): das frühere leere Baufeld bleibt der offene Testplatz (offenerPlatz) der Kampftests
const ohneBaustelle = () => typeof process !== 'undefined' && !!process.env?.Z3D_OHNE_BAUSTELLE;
export const bsZaunDaten = d => ohneBaustelle() && d?.l ? { ...d, l: d.l.filter(e => e[6] !== 1) } : d;   // Tests: auch ohne Bauzaun
export function bsEinbauen(kollision, meta) {
  if (!bsFuer(meta) || kollision.bsTeile || ohneBaustelle()) return null;
  const teile = bsTeile(); kollision.bsTeile = teile; kollision.bsNr = kollision.ringeDazu(teile.map(t => t.ring));
  return teile;
}
// Oberkanten, sobald das Gelände da ist: tiefster Geländepunkt des Umrisses + Höhe
export function bsHoehen(kollision, terrain) {
  if (!kollision.bsTeile) return;
  kollision.bsTeile.forEach((t, i) => { const y0 = Math.min(...t.ring.map(([x, z]) => terrain(x, z))); t.y0 = y0; const p = kollision.polys[kollision.bsNr + i]; if (p) p.top = y0 + t.hoch; });
}
