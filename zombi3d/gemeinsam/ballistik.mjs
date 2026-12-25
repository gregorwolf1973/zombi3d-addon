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

// Plan Ausbildung Schritt 3b (12.12.): Gewehrkugeln fallen und treiben im Wind – weiter als Sofort-Treffer (Strahl), nur versetzt.
// v0 = Mündungsgeschwindigkeit (m/s), verz = Geschwindigkeitsverlust je Meter (Luftwiderstand, vereinfacht linear); mittleres Tempo bis s: v0 − verz · s / 2.
// Fall gegen die Visierlinie bei Fleckschuss FLECK m (Visier und Lauf kreuzen sich dort: bis dahin minimal hoch, danach immer tiefer);
// Windabdrift nach Didion: Querwind × Verzug (Flugzeit − Flugzeit ohne Luftwiderstand). Werte grob nach 5,56/5,45/7,62 mm und .308.
export const KUGEL = { gewehr: { v0: 920, verz: 0.9 }, ak: { v0: 880, verz: 0.9 }, pkm: { v0: 825, verz: 0.6 }, mg3: { v0: 820, verz: 0.6 }, mg5: { v0: 830, verz: 0.6 }, scharf: { v0: 900, verz: 0.4, windF: 1.43 }, g28: { v0: 785, verz: 0.6 }, akgp: { v0: 880, verz: 0.9 } };   // 12.12. G22: .338 Lapua Magnum (flacher, verliert weniger Tempo)
export const FLECK = 100;
const kugelTempo = (k, s) => Math.max(200, k.v0 - k.verz * s / 2);
// m unter der Visierlinie nach s m (negativ = darüber)
export const kugelFall = (art, s) => { const k = KUGEL[art]; return k ? abfall(s, kugelTempo(k, s)) - abfall(FLECK, kugelTempo(k, FLECK)) * s / FLECK : 0; };
// s Verzug durch den Luftwiderstand (Windabdrift = Querwind × Verzug)
export const kugelVerzug = (art, s) => { const k = KUGEL[art]; return k ? s / kugelTempo(k, s) - s / k.v0 : 0; };
// 14.12. Gregor: Lehrwerte echt – windF hebt die Abdrift auf echte Werte (G22/.338 LM auf 300 m: etwa 10 cm bei 3 m/s, 34 cm bei 10 m/s; Fall stimmte schon)
// Versatz [x, y, z] (m) des Treffpunkts nach s m Flug in Richtung d; wind = [x, z] m/s (nur der Anteil quer zur Schussrichtung wirkt)
export function kugelVersatz(art, s, d, wind) {
  if (!KUGEL[art] || !(s > 0)) return [0, 0, 0];
  const hl = Math.hypot(d[0], d[2]) || 1, hx = d[0] / hl, hz = d[2] / hl, wx = wind?.[0] ?? 0, wz = wind?.[1] ?? 0, laengs = wx * hx + wz * hz, t = kugelVerzug(art, s) * (KUGEL[art].windF ?? 1);
  return [(wx - laengs * hx) * t, -kugelFall(art, s), (wz - laengs * hz) * t];
}
// Richtung, unter der der gerade Strahl ab o den versetzten Treffpunkt in s m erreicht (so bleibt der Schuss ein Strahl)
export function kugelRichtung(art, d, s, wind) {
  const v = kugelVersatz(art, s, d, wind); if (!v[0] && !v[1] && !v[2]) return d;
  const p = [d[0] * s + v[0], d[1] * s + v[1], d[2] * s + v[2]], l = Math.hypot(...p) || 1;
  return p.map(c => c / l);
}
