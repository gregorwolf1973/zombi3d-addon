// 23.12. Gregor: „das Abschießen der Feinddrohne ist doch zu schwierig“ – der Klient zeigt fremde Drohnen geglättet und damit bis ≈ 0,5 s hinter ihrer Lage auf dem Server:
// bei 18 m/s rund 6 m. Wer genau auf die sichtbare Drohne zielte, traf nie. Darum merkt sich jede Drohne ihre Spur, und ein Schuss zählt auch, wo sie eben noch war.
export const SPUR = 0.6;   // s
// nach jeder Bewegung: Lage p { x, y, z } der Drohne q merken
export function spurMerken(q, p, dt) {
  const S = q.spur ??= []; for (const e of S) e.t += dt; S.push({ x: p.x, y: p.y, z: p.z, t: 0 }); while (S.length && S[0].t > SPUR) S.shift();
}
// geht der Strahl (o, Richtung d, bis weit m) höchstens r m an der Drohne vorbei – jetzt oder auf ihrer Spur (Strecken zwischen den Punkten, höchstens 1 m Lücke)?
export function spurTreffer(q, p, o, d, weit, r) {
  const nah = (x, y, z) => { const vx = x - o[0], vy = y - o[1], vz = z - o[2], t = vx * d[0] + vy * d[1] + vz * d[2]; return t >= 0 && t <= weit && Math.hypot(vx - d[0] * t, vy - d[1] * t, vz - d[2] * t) <= r; };
  let a = p; if (nah(a.x, a.y, a.z)) return true;
  for (let i = (q.spur?.length ?? 0) - 1; i >= 0; i--) {
    const b = q.spur[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)));
    for (let k = 1; k <= n; k++) if (nah(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, a.z + (b.z - a.z) * k / n)) return true;
    a = b;
  }
  return false;
}
