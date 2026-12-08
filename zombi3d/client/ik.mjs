// Zwei-Knochen-IK (Oberarm–Unterarm–Hand), analytisch und ohne three.js (reine Vektor-Mathematik, damit sie sich testen lässt).
// Eingabe: Schulterpunkt a, Armlängen l1 (Oberarm) und l2 (Unterarm), Zielpunkt der Hand t, Pol-Richtung p (Ellbogen weist dorthin, z. B. nach unten-außen).
// Ausgabe: Ellbogen e und Hand h (Welt); ist das Ziel zu weit (oder zu nah), bleibt der Arm gestreckt (bzw. maximal angewinkelt) und h liegt auf dem Strahl zum Ziel.
const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
const add = (u, v) => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
const mul = (u, s) => [u[0] * s, u[1] * s, u[2] * s];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const len = u => Math.hypot(u[0], u[1], u[2]);
const norm = u => { const l = len(u); return l > 1e-9 ? mul(u, 1 / l) : [0, 0, 0]; };

export function zweiKnochenIK(a, l1, l2, t, p) {
  const roh = sub(t, a), dRoh = len(roh);
  const dir = dRoh > 1e-9 ? mul(roh, 1 / dRoh) : [0, 0, 1];
  const d = Math.min(Math.max(dRoh, Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);   // erreichbarer Abstand
  const ca = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));   // Kosinus des Winkels an der Schulter
  // Pol-Richtung senkrecht zur Schulter-Ziel-Achse (Fallback, wenn der Pol parallel dazu liegt)
  let q = sub(p, mul(dir, dot(p, dir)));
  if (len(q) < 1e-6) { q = sub([0, -1, 0], mul(dir, dir[1] * -1)); if (len(q) < 1e-6) q = sub([1, 0, 0], mul(dir, dir[0])); }
  q = norm(q);
  const e = add(a, add(mul(dir, ca * l1), mul(q, Math.sqrt(Math.max(0, 1 - ca * ca)) * l1)));
  return { ellbogen: e, hand: add(a, mul(dir, d)), erreicht: dRoh <= l1 + l2 - 1e-4 && dRoh >= Math.abs(l1 - l2) + 1e-4 };
}

// Hilfen für Tests/Aufrufer
export const vektor = { sub, add, mul, dot, len, norm };
