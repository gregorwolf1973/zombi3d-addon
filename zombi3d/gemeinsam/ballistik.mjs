// 11.12. Gregor: Geschosse der Panzerfaust und RPG fliegen in der Parabel (Server rechnet, Client zeichnet Flug und Zielfernrohr aus denselben Werten).
export const SCHWERKRAFT = 9.81;
export const abfall = (weg, tempo) => SCHWERKRAFT * weg * weg / (2 * tempo * tempo);   // m unter der Visierlinie nach `weg` m
export const punktBei = (m, d, tempo, s) => [m[0] + d[0] * s, m[1] + d[1] * s - abfall(s, tempo), m[2] + d[2] * s];

// Abschussrichtung, mit der der Bogen ab m durch den Punkt `ziel` geht (Bots, Feinde, Draufsicht halten so selbst höher)
export function richten(m, ziel, tempo) {
  let v = [ziel[0] - m[0], ziel[1] - m[1], ziel[2] - m[2]];
  for (let i = 0; i < 4; i++) { const l = Math.hypot(...v); v = [ziel[0] - m[0], ziel[1] - m[1] + abfall(l, tempo), ziel[2] - m[2]]; }
  const l = Math.hypot(...v) || 1; return v.map(c => c / l);
}

// Bogen in geraden Stücken prüfen. bahn(a, richtung, länge, erstes) → { punkt, art, … } wie kanone.mjs schussBahn.
// → Treffer samt s (m Weg bis dahin) und richtung (Flugrichtung dort); ohne Treffer art 'luft'
export function bogenBahn({ m, d, tempo, weit, bahn, schritt = 8 }) {
  let a = m, s0 = 0, richtung = d;
  while (s0 < weit) {
    const s1 = Math.min(weit, s0 + schritt), b = punktBei(m, d, tempo, s1), v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v);
    richtung = v.map(c => c / l);
    const t = bahn(a, richtung, l, s0 === 0, s0);   // s0: Bahnlänge bis hierher (Flugzeit für fahrende Ziele)
    if (t.art !== 'luft') return { ...t, richtung, s: s0 + Math.min(1, Math.hypot(t.punkt[0] - a[0], t.punkt[1] - a[1], t.punkt[2] - a[2]) / l) * (s1 - s0) };
    a = b; s0 = s1;
  }
  return { punkt: a, art: 'luft', id: null, richtung, s: weit };
}
