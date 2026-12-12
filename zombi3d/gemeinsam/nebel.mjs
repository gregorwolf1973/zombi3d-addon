// 0.79.0 Nebelwand aus der Rauchgranate: als Sichtsperre ein Kreis, der in `aufbau` s auf `radius` wächst und zum Ende ausdünnt.
// Der Server prüft damit die Sicht der Soldaten, Wachen und Bots, der Client zeichnet die Wolke (client/rauch.mjs) – beide rechnen mit derselben Zeit.
export const NEBEL = Object.freeze({ zuender: 1.6, dauer: 45, radius: 9, aufbau: 6, ab: 12, durch: 2.5, drift: 0.55 });   // 0.83.0 größer, treibt mit dem Wind (drift × WIND m/s)
export const WIND = Object.freeze([0.5, 0.3]);   // m/s, wie der Rauch im Client (client/rauchpool.mjs)
// Mitte der Wolke nach t s: sie zieht mit dem Wind
// n.w: [x, z] Wind beim Zünden (Schießstand: im Menü eingestellt, server/schiessstand.mjs standWindVektor); fehlt er, gilt WIND
export const nebelMitte = n => { const w = n.w ?? WIND, t = Math.max(0, n.t); return [n.x + w[0] * NEBEL.drift * t, n.z + w[1] * NEBEL.drift * t]; };   // s Zünder, s Dauer, m, s bis voll, s Ausdünnen, m Nebel, durch die man noch sieht
export const nebelRadius = t => t < 0 || t >= NEBEL.dauer ? 0 : NEBEL.radius * Math.min(1, 0.25 + 0.75 * t / NEBEL.aufbau) * Math.min(1, 0.35 + 0.65 * (NEBEL.dauer - t) / NEBEL.ab);
// Sperrt eine Nebelwand die Linie (x0,z0)→(x1,z1)? liste: [{ x, z, t }]. Gesperrt ist, wo mehr als NEBEL.durch m der Linie im Nebel liegen
// (zwei Mann im selben Nebel sehen sich auf kurze Entfernung noch).
export function nebelSperrt(liste, x0, z0, x1, z1) {
  if (!liste?.length) return false;
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < NEBEL.durch) return false;
  const ux = dx / L, uz = dz / L;
  for (const n of liste) {
    const r = nebelRadius(n.t) * 0.85; if (r <= 0) continue;
    const [mx, mz] = nebelMitte(n), t = (mx - x0) * ux + (mz - z0) * uz, h = Math.abs((mx - x0) * uz - (mz - z0) * ux); if (h >= r) continue;
    const halb = Math.sqrt(r * r - h * h), a = Math.max(0, t - halb), b = Math.min(L, t + halb);
    if (b - a > NEBEL.durch) return true;
  }
  return false;
}
