// Turmwaffen der Panzer (0.16.0): Mündung, Schussbahn und Einschlag – Server (maßgeblich, server/fahren.mjs) und Client (Zielhilfe, Effekte).
// Vorbild: zombies/server/leopard.mjs (Hauptkanone: Flächenschaden 5 m, in der Mitte voll, am Rand halb); hier zielt und feuert ein Spieler.
import { TURM, lokalZuWelt } from './fahrzeuge.mjs';

export const TURM_TEMPO = 1.0, ROHR_TEMPO = 0.6;   // rad/s
export const WAFFEN_TURM = {
  kanone: { name: 'Kanone', kurz: 'Kanone', reichweite: 400, laerm: 150, laermEinschlag: 70, wrackRadius: 2.5 },      // Leopard: Schaden, Radius und Pause aus der Verwaltung
  mk: { name: 'Bordkanone', kurz: 'MK', reichweite: 250, laerm: 60, laermEinschlag: 25, wrackRadius: 0 },         // Marder (20 mm): Dauerfeuer, kleiner Radius
};
// 25.12. Gregor: der Skyranger feuert dreimal so schnell wie Puma und Marder (echt 1000–1200 Schuss/min gegen 200); nie unter 0,05 s
export const TAKT_FAKTOR = Object.freeze({ skyranger: 1 / 3 });
export const turmPause = (art, pause) => (TAKT_FAKTOR[art] ? Math.max(0.05, pause * TAKT_FAKTOR[art]) : pause);
const HAUS_HOEHE = 8;   // m: so hoch gelten Hauswände für die Granate (Grundrisse haben in der Kollision keine Höhe)

// Zapfen (Drehpunkt des Rohrs), Richtung und Mündung in der Welt; f = { art, x, z, w, turm, rohr }, y0 = Geländehöhe unter dem Fahrzeug
export function muendung(f, y0) {
  const T = TURM[f.art]; if (!T) return null;
  const [px, pz] = lokalZuWelt(f, T.vor, T.seit), st = Math.sin(f.turm), ct = Math.cos(f.turm), cr = Math.cos(f.rohr), sr = Math.sin(f.rohr);
  const zapfen = [px + st * T.zapfenVor, y0 + T.zapfenHoch, pz + ct * T.zapfenVor], d = [st * cr, sr, ct * cr];
  return { achse: [px, y0 + T.hoch, pz], zapfen, d, m: [zapfen[0] + d[0] * T.muendung, zapfen[1] + d[1] * T.muendung, zapfen[2] + d[2] * T.muendung] };
}
// Turm- und Rohrwinkel, mit denen das Rohr auf den Punkt p zeigt
export function zielWinkel(f, y0, p) {
  const T = TURM[f.art], [px, pz] = lokalZuWelt(f, T.vor, T.seit), dx = p[0] - px, dz = p[2] - pz, flach = Math.hypot(dx, dz);
  return { turm: Math.atan2(dx, dz), rohr: Math.max(T.rohrMin, Math.min(T.rohrMax, Math.atan2(p[1] - (y0 + T.zapfenHoch), Math.max(flach - T.zapfenVor, 0.5)))) };
}

// Gerade Schussbahn ab der Mündung: erster Treffer mit Gelände, Haus, Baum, Fahrzeug (nicht das eigene, Index k) oder Zombie; sonst Ende der Reichweite.
// zombies: [{ id, x, z }] (lebende, Erdgeschoss). Liefert { punkt: [x, y, z], art: boden|haus|baum|auto|zombie|luft, id? }
export function schussBahn({ m, d, reichweite, kollision, gelaende, zombies = [], k = -1, ohne = null, zaun = false, zaunAb = 0 }) {   // zaun (25.12.): 'hart' = Mauern und Betonplatten halten das Geschoss auf, 'alle' = auch Latten, Blech, Maschendraht (ab zaunAb m) → Ergebnis mit zaun: Nummer des Stücks   // ohne(k): Fahrzeug k hier übergehen (11.12. fahrende prüft die Rakete selbst)
  const flach = Math.hypot(d[0], d[2]) || 1e-6, ex = m[0] + d[0] * reichweite, ez = m[2] + d[2] * reichweite;
  // 0.99.54 Boden mit Hausböden (gelaende.hoeheAn): in Hallen unter dem Geländeniveau (Depot: 2 m tiefer) traf die Panzerfaust sofort „den Boden“
  const hoeheBei = t => m[1] + d[1] * reichweite * t, hb = gelaende.hoeheAn ? (x, z) => gelaende.hoeheAn(x, z, 0) : (x, z) => gelaende.terrainAn(x, z), boden = t => hb(m[0] + (ex - m[0]) * t, m[2] + (ez - m[2]) * t);
  let best = 1, art = 'luft', id = null;
  // Gelände: in 1,5-m-Schritten, dann eingrenzen
  const n = Math.ceil(reichweite / 1.5);
  for (let i = 1; i <= n; i++) {
    const t = i / n; if (hoeheBei(t) > boden(t)) continue;
    let a = (i - 1) / n, b = t; for (let j = 0; j < 8; j++) { const c = (a + b) / 2; if (hoeheBei(c) > boden(c)) a = c; else b = c; }
    best = b; art = 'boden'; break;
  }
  // 24.12. Gregor: Wände in oberen Geschossen – mit bekannten Firsthöhen zählt die echte Höhe des Hauses (vorher flog alles über 8 m durch die Hochhäuser hindurch)
  const hoch = kollision.mitHoehen ? [m[1], hoeheBei(1), true] : null, th = kollision.strahl(m[0], m[2], ex, ez, 0, null, hoch);
  if (th < best && (hoch || hoeheBei(th) < boden(th) + HAUS_HOEHE)) { best = th; art = 'haus'; }
  const tb = kollision.baumStrahl(m[0], m[2], ex, ez, (kb, t) => hoeheBei(t) < boden(t) + (kollision.baeume[kb][2] ?? 6));
  if (tb < best) { best = tb; art = 'baum'; }
  if (kollision.hind) { const ta = kollision.hind.strahl(m[0], m[2], ex, ez, (t, a) => a.k !== k && !ohne?.(a.k) && hoeheBei(t) < boden(t) + a.h); if (ta < best) { best = ta; art = 'auto'; } }
  const L = flach * reichweite; let zk = -1;
  if (zaun && kollision.zaeune) { const q = kollision.zaeune.strahlSpreng(m[0], m[2], ex, ez, t => hoeheBei(t) - boden(t), zaun === 'alle', zaunAb / L); if (q.t < best) { best = q.t; art = 'boden'; zk = q.k; } }
  for (const z of zombies) {
    const t = ((z.x - m[0]) * d[0] + (z.z - m[2]) * d[2]) / flach / L; if (t <= 0 || t >= best) continue;
    const qx = m[0] + (ex - m[0]) * t, qz = m[2] + (ez - m[2]) * t; if (Math.hypot(qx - z.x, qz - z.z) > 0.6) continue;
    const h = hoeheBei(t) - boden(t); if (h < -0.3 || h > (z.hingelegt ? 0.7 : z.geduckt ? 1.4 : 2.1)) continue;   // 21.12. Haltung zählt: wer hinter dem Drachenzahn kniet oder liegt, wird nicht mehr getroffen, als stünde er
    best = t; art = 'zombie'; id = z.id; zk = -1;
  }
  return { punkt: [m[0] + (ex - m[0]) * best, hoeheBei(best), m[2] + (ez - m[2]) * best], art, id, t: best, ...(zk >= 0 ? { zaun: zk } : {}) };
}
// Flächenschaden: in der Mitte voll, am Rand die Hälfte, außerhalb nichts
export const flaechenSchaden = (schaden, radius, abstand) => (abstand > radius ? 0 : schaden * (1 - 0.5 * abstand / radius));
