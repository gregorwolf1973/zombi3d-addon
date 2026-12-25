// Punkt t m weit auf einem Linienzug [x0, z0, x1, z1, …] → { x, z, ux, uz (Richtung), i } oder null hinter dem Ende (gemeinsam/krimstrasse.mjs)
export function meterAuf(p, t) {
  for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; if (t <= l || i + 5 >= p.length && t <= l + 1e-6) return { x: p[i] + dx * t / l, z: p[i + 1] + dz * t / l, ux: dx / l, uz: dz / l, i }; t -= l; }
  return null;
}
export const laenge = p => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
// Linienzug [x, z, …] auf das Quadrat |x|, |z| ≤ r beschneiden → Liste von Linienzügen (Gleise laufen weit über die Karte hinaus, dort gibt es kein Gelände)
export function imQuadrat(p, r) {
  const aus = []; let lauf = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = p.slice(i, i + 4), dx = bx - ax, dz = bz - az; let t0 = 0, t1 = 1, weg = false;
    for (const [d, q] of [[-dx, ax + r], [dx, r - ax], [-dz, az + r], [dz, r - az]]) { if (d === 0) { if (q < 0) weg = true; } else if (d < 0) t0 = Math.max(t0, q / d); else t1 = Math.min(t1, q / d); }
    if (weg || t0 >= t1) { lauf = null; continue; }
    if (!lauf || t0 > 0) aus.push(lauf = [ax + dx * t0, az + dz * t0]); lauf.push(ax + dx * t1, az + dz * t1); if (t1 < 1) lauf = null;
  }
  return aus;
}
