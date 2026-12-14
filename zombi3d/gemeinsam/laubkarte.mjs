// Laubkarte je Weltkachel (12.12./13.12. Gregor: „Laub, immer etwas“) – reine Rechnung ohne three.js (Hintergrund-Worker, Tests).
// n×n×4 Bytes, 1 Bildpunkt = 1 m (Kachel 250 m + schmaler Rand für die Bildfilterung):
//   R = Laubdichte aus den Bäumen (0..1): Laubbäume voll, Haselsträucher halb, Nadelbäume fast nichts; reicht über die Krone hinaus (Wind)
//   G = Abstand zum Rand von Fahrbahn und Parkplatz in m, B = Abstand zum Rand von Pflaster (Gehwege), je kodiert wie die Wegekarte (negativ = drinnen)
//   A = Abstand zu Hauswand, Zaun, Hecke und Mauer (kodiert, nur ≥ 0): dort häuft sich das Laub an
// Die Grafik (client/laubboden.mjs) mischt daraus im Boden-Shader die Laubtextur: Luftbild und gezeichneter Boden gleich.
import { wegeKarte, kodieren, REICHWEITE } from './bodenkarte.mjs';
import { BAUM_QUER } from './baeume.mjs';

export const LAUB_RAND = 3;   // Bildpunkte Rand je Seite
// Baum → [x, z, Kronenradius, Gewicht]: art < 5 Laubbaum, 5..7 Kiefer/Fichte, ≥ 8 Hasel
export function laubQuelle(baeume, artVon) {
  const aus = new Float32Array(baeume.length * 4);
  baeume.forEach(([x, z, h = 6], i) => {
    const art = artVon(x, z), laub = art < 5, hasel = art >= 8;
    const r = laub ? Math.max(3, Math.min(8, h * BAUM_QUER * 0.5)) : hasel ? 2.4 : 2.6;
    aus.set([x, z, r, laub ? 1 : hasel ? 0.55 : 0.1], i * 4);
  });
  return aus;
}
// zaeune: Liste { x0, z0, x1, z1 } oder [art, h, x0, z0, x1, z1]; ringe: Hausumrisse [[x, z], …]
export function laubKachel({ strassen = {}, quelle, ringe = [], zaeune = [], halb, t, px = 1 }) {
  const n = Math.round(t.ka / px) + 2 * LAUB_RAND, fenster = { x0: t.x0 - LAUB_RAND * px, z0: t.z0 - LAUB_RAND * px, px, n };
  const x1 = fenster.x0 + n * px, z1 = fenster.z0 + n * px, R = REICHWEITE;
  const wege = wegeKarte({ strassen: strassen.strassen ?? [], parken: strassen.parken ?? [] }, halb, n, fenster);
  const dichte = new Float32Array(n * n), wand = new Float32Array(n * n).fill(R);
  // Bäume: Dichte nach Abstand (voll bis 0,35 Kronenradius, weich bis 1,7), mehrere zusammen wie Wahrscheinlichkeiten
  for (let q = 0; q < quelle.length; q += 4) {
    const bx = quelle[q], bz = quelle[q + 1], r = quelle[q + 2], w = quelle[q + 3], reich = r * 1.7;
    if (bx < fenster.x0 - reich || bx > x1 + reich || bz < fenster.z0 - reich || bz > z1 + reich) continue;
    const i0 = Math.max(0, Math.floor((bx - reich - fenster.x0) / px)), i1 = Math.min(n - 1, Math.ceil((bx + reich - fenster.x0) / px));
    const j0 = Math.max(0, Math.floor((bz - reich - fenster.z0) / px)), j1 = Math.min(n - 1, Math.ceil((bz + reich - fenster.z0) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(fenster.x0 + (i + 0.5) * px - bx, fenster.z0 + (j + 0.5) * px - bz) / r;
      if (d >= 1.7) continue;
      const u = Math.max(0, Math.min(1, (d - 0.35) / 1.35)), a = w * (1 - u * u * (3 - 2 * u)), k = j * n + i;
      dichte[k] = 1 - (1 - dichte[k]) * (1 - a);
    }
  }
  // Wände: Abstand zu Strecken (Hausumrisse, Zäune)
  const strecke = (ax, az, bx, bz) => {
    if (Math.max(ax, bx) < fenster.x0 - R || Math.min(ax, bx) > x1 + R || Math.max(az, bz) < fenster.z0 - R || Math.min(az, bz) > z1 + R) return;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - fenster.x0) / px)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + R - fenster.x0) / px));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - fenster.z0) / px)), j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + R - fenster.z0) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = fenster.x0 + (i + 0.5) * px, z = fenster.z0 + (j + 0.5) * px, f = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const d = Math.hypot(x - ax - dx * f, z - az - dz * f), k = j * n + i; if (d < wand[k]) wand[k] = d;
    }
  };
  for (const ring of ringe) for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) strecke(ring[b][0], ring[b][1], ring[a][0], ring[a][1]);
  for (const s of zaeune) Array.isArray(s) ? strecke(s[2], s[3], s[4], s[5]) : strecke(s.x0, s.z0, s.x1, s.z1);
  const aus = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) { aus[k * 4] = Math.round(dichte[k] * 255); aus[k * 4 + 1] = wege[k * 4]; aus[k * 4 + 2] = wege[k * 4 + 1]; aus[k * 4 + 3] = kodieren(wand[k]); }
  return { daten: aus, fenster };
}
