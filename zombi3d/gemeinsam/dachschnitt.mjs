// 23.12.2026 Gregor: „manche Häuser haben nur eine Dachhälfte“ – begehbare Häuser haben im Obergeschoss (und in flachen Anbauten im Erdgeschoss) überall volle Raumhöhe;
// wo das echte Dach tiefer liegt, stießen Innenwände, Decke und Möbel durch die Ziegel und verdeckten sie (242 Häuser in Geretsried, 9 in Königsdorf).
// plan.dt = Dachflächen über dem Haus, die tiefer als die Zimmerdecke liegen: [x, y, z] je Ecke, 9 Zahlen je Dreieck (tools/dachschnitt_eintragen.mjs).
// Der Client schneidet daran ab, solange man draußen steht (client/dachschnitt.mjs); Schüsse über dem Dach treffen die verborgenen Wände nicht (innenwelt.mjs strahlHoch).
import { imPolygon, randAbstand } from './kollision.mjs';
export const DACH_LUFT = 0.06;   // m: so weit bleibt der Innenraum unter der Dachfläche
const FELDER = new WeakMap(), RAND = 0.02, SAUM = 0.35;   // m: Dachflächen enden an der Attika etwas innerhalb der Mauer – so weit gelten sie am Hausrand weiter

// (x, z) → Höhe der tiefsten Dachfläche dort, Infinity = keine; null, wenn das Haus keine niedrigen Dachflächen hat
export function dachFeld(plan) {
  if (!plan?.dt?.length) return null;
  let f = FELDER.get(plan); if (f) return f;
  const T = [], d = plan.dt; let unten = Infinity;
  for (let i = 0; i + 8 < d.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = d.slice(i, i + 9), n = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(n) < 1e-4) continue;
    T.push({ ax, ay, az, bx, by, bz, cx, cy, cz, n, x0: Math.min(ax, bx, cx) - RAND, x1: Math.max(ax, bx, cx) + RAND, z0: Math.min(az, bz, cz) - RAND, z1: Math.max(az, bz, cz) + RAND,
      ra: RAND * Math.hypot(cx - bx, cz - bz) / Math.abs(n), rb: RAND * Math.hypot(ax - cx, az - cz) / Math.abs(n), rc: RAND * Math.hypot(bx - ax, bz - az) / Math.abs(n) });
    unten = Math.min(unten, ay, by, cy);
  }
  const tief = (x, z, m) => {   // m = Zugabe um jedes Dreieck (Vielfaches von RAND)
    let y = Infinity; const w = (m - 1) * RAND;
    for (const t of T) {
      if (x < t.x0 - w || x > t.x1 + w || z < t.z0 - w || z > t.z1 + w) continue;
      const a = ((t.bx - x) * (t.cz - z) - (t.bz - z) * (t.cx - x)) / t.n, b = ((t.cx - x) * (t.az - z) - (t.cz - z) * (t.ax - x)) / t.n, c = 1 - a - b;
      if (a < -t.ra * m || b < -t.rb * m || c < -t.rc * m) continue;
      y = Math.min(y, a * t.ay + b * t.by + c * t.cy);
    }
    return y;
  };
  const amRand = (x, z) => randAbstand(plan.ring, x, z) < SAUM || !imPolygon(plan.ring, x, z);
  f = (x, z) => { const y = tief(x, z, 1); return y === Infinity && amRand(x, z) ? tief(x, z, SAUM / RAND) : y; };
  f.unten = unten; FELDER.set(plan, f); return f;
}
