// 0.79.0 Nebelwand aus der Rauchgranate: als Sichtsperre ein Kreis, der in `aufbau` s auf `radius` wächst und zum Ende ausdünnt.
// Der Server prüft damit die Sicht der Soldaten, Wachen und Bots, der Client zeichnet die Wolke (client/rauch.mjs) – beide rechnen mit derselben Zeit.
export const NEBEL = Object.freeze({ zuender: 1.6, dauer: 45, radius: 9, aufbau: 6, ab: 12, durch: 2.5, drift: 0.55 });   // 0.83.0 größer, treibt mit dem Wind (drift × WIND m/s)
export const WIND = Object.freeze([0.5, 0.3]);   // m/s, wie der Rauch im Client (client/rauchpool.mjs)
// Mitte der Wolke nach t s: sie zieht mit dem Wind
// n.w: [x, z] Wind beim Zünden (Schießstand: im Menü eingestellt, server/schiessstand.mjs standWindVektor); fehlt er, gilt WIND
// 25.12. Seewind in Kertsch: die Wand der Rauchgranate zieht höchstens so schnell ab wie auf den anderen Karten – sonst wäre sie nach 45 s fast 100 m weit weg und deckte niemanden mehr
export const nebelDeckel = (w, hoechstens = 2.3) => { const v = w ? Math.hypot(w[0], w[1]) : 0; return v > hoechstens ? [w[0] * hoechstens / v, w[1] * hoechstens / v] : w; };
export const nebelMitte = n => { const w = n.w ?? WIND, t = Math.max(0, n.t); return [n.x + w[0] * NEBEL.drift * t, n.z + w[1] * NEBEL.drift * t]; };   // s Zünder, s Dauer, m, s bis voll, s Ausdünnen, m Nebel, durch die man noch sieht
export const nebelRadius = t => t < 0 || t >= NEBEL.dauer ? 0 : NEBEL.radius * Math.min(1, 0.25 + 0.75 * t / NEBEL.aufbau) * Math.min(1, 0.35 + 0.65 * (NEBEL.dauer - t) / NEBEL.ab);
// Radius der Sichtsperre: mit der Zeit treiben die Ballen über den Kern hinaus (nachgerechnet am gezeichneten Rauch, tests/sicht_wolken.test.mjs)
export const sperrRadius = t => { const r = nebelRadius(t); return r <= 0 ? 0 : r * 0.85 + 1.5 * Math.max(0, Math.min(1, (t - 4) / 8)) * Math.min(1, (NEBEL.dauer - t) / NEBEL.ab); };
// 21.12. übriger dichter Qualm (server/qualm.mjs): r m in Augenhöhe, d = Dichte (1 = wie Nebel; d < 1 braucht entsprechend mehr Weg)
export const QUALM = Object.freeze({ takt: 300, lee: 0.8, brand: 0.9,   // ms; s Wind, um die der Qualm versetzt steht; Anteil des Brandflächenradius
  auto: { r: 2, d: 1.3, voll: 30, bis: 90 }, panzer: { r: 2.4, d: 1.3, voll: 480, bis: 600 }, knall: { r: [2.8, 3.6], bis: 4 },   // brennend, frisch explodiert [Auto, Panzer] – am Bild vermessen: der Rauch steigt fast ganz über Augenhöhe
  // Einschlagwolke je Stärke: r m am Anfang, je s dazu, höchstens max; sie treibt mit vollem Wind und steht ≈ 40 s. Der Rauchpool fasst `vorrat` Teilchen: neue Einschläge verdrängen alte Wolken
  staub: { bis: 42, ab: 8, vorrat: 640, 1: { r: 6, zu: 0.08, max: 8.2, n: 196 }, 2: { r: 9, zu: 0.15, max: 12, n: 252 }, 3: { r: 11, zu: 0.35, max: 15, n: 308 } } });
export function qualmWrack(panzer, alter) {
  if (alter < 0) return null; const Q = panzer ? QUALM.panzer : QUALM.auto, K = QUALM.knall;
  if (alter < K.bis) return { r: Math.max(Q.r, K.r[panzer ? 1 : 0] * Math.min(1, 0.6 + alter / 2)), d: Q.d };
  if (alter >= Q.bis) return null;
  return { r: Q.r, d: Q.d * (0.35 + 0.65 * Math.min(1, (Q.bis - alter) / (Q.bis - Q.voll))) };
}
export function qualmStaub(s, alter) {
  const S = QUALM.staub, Q = S[s]; if (!Q || alter < 0 || alter >= S.bis) return null;
  const rest = Math.min(1, (S.bis - alter) / S.ab); return { r: Math.min(Q.max, Q.r + Q.zu * alter) * Math.min(1, 0.6 + alter) * (0.6 + 0.4 * rest), d: 0.4 + 0.6 * rest };
}
// Sperrt Nebel oder Qualm die Linie (x0,z0)→(x1,z1)? liste: Nebelwände [{ x, z, t }], scheiben: Qualm [{ x, z, r, d }]. Gesperrt ist, wo zusammen mehr als NEBEL.durch m
// der Linie im Nebel liegen (zwei Mann im selben Nebel sehen sich auf kurze Entfernung noch).
export function nebelSperrt(liste, x0, z0, x1, z1, scheiben = null) {
  if (!liste?.length && !scheiben?.length) return false;
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < NEBEL.durch) return false;
  const ux = dx / L, uz = dz / L; let summe = 0;
  const dazu = (mx, mz, r, d) => {
    const t = (mx - x0) * ux + (mz - z0) * uz, h = Math.abs((mx - x0) * uz - (mz - z0) * ux); if (h >= r) return false;
    const halb = Math.sqrt(r * r - h * h), a = Math.max(0, t - halb), b = Math.min(L, t + halb); if (b > a) summe += (b - a) * d;
    return summe > NEBEL.durch;
  };
  for (const n of liste ?? []) { const r = sperrRadius(n.t); if (r > 0) { const [mx, mz] = nebelMitte(n); if (dazu(mx, mz, r, 1)) return true; } }
  for (const q of scheiben ?? []) if (dazu(q.x, q.z, q.r, q.d ?? 1)) return true;
  return false;
}
