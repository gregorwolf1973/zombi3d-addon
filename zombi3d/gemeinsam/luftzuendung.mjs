// 0.96.0 Airburst-Munition (Gregor): Skyranger 30 und Puma verschießen mit der Maschinenkanone ein Geschoss, das kurz vor dem Ziel (bzw. mit Annäherungszünder bei einer
// Drohne) in der Luft zerlegt wird: Splitterkegel nach vorn gegen Soldaten und Drohnen. Der Puma wählt selbst – Airburst gegen Soldaten, Drohnen und Stellungen,
// das normale Wuchtgeschoss (bisheriges Verhalten) gegen Fahrzeuge, Bäume und Hauswände; der Skyranger schießt immer Airburst. Server (server/fahren.mjs, server/flak.mjs) und Tests; reine Rechnung.
export const LUFTZ = Object.freeze({
  vorlauf: 1.8, minWeit: 4,          // m: so weit vor dem Auftreffpunkt zündet es; nie näher als minWeit an der Mündung
  kegel: 11, winkel: 0.42,           // m Länge des Splitterkegels, Halbwinkel (rad ≈ 24°)
  schaden: 130,                      // in der Kegelspitze; nach hinten (Ende des Kegels) die Hälfte (gemeinsam/kanone.mjs flaechenSchaden)
  drohne: 7,                         // m: Annäherungszünder – eine Drohne so nah am Strahl lässt es zünden und holt sie herunter
  gegen: Object.freeze({ skyranger: 'immer', puma: 'auto' }),
});
// 'luft' (Airburst) oder 'wucht' (Panzergranate/Wuchtgeschoss) für Fahrzeugart und das, was die Bahn trifft (bahnArt: schussBahn → art, fz = trifft ein Fahrzeug)
export function munitionWahl(art, bahnArt) {
  const r = LUFTZ.gegen[art]; if (!r) return 'wucht';
  return r === 'immer' || (bahnArt !== 'auto' && bahnArt !== 'baum' && bahnArt !== 'haus') ? 'luft' : 'wucht';   // 24.12. Gregor: auch gegen Häuser – das Luftsprenggeschoss zündete vor der Wand, der Puma riss nie ein Loch; 0.99.22 Puma gegen Bäume: Wuchtgeschoss, fällt sie wie beim Marder (Gregor)
}
// Zündpunkt entlang des Strahls m + t·d, t ∈ [0, weit] (weit = Abstand bis zum Auftreffpunkt oder Reichweite). drohnen: [{ x, y, z }]
// → { p: [x, y, z], t, drohne: Eintrag | null }; die erste Drohne entlang des Strahls im Zünderradius gewinnt
export function zuendpunkt(m, d, weit, drohnen = []) {
  let best = null;
  for (const q of drohnen) {
    const vx = q.x - m[0], vy = q.y - m[1], vz = q.z - m[2], t = vx * d[0] + vy * d[1] + vz * d[2]; if (t < 0 || t > weit + LUFTZ.drohne) continue;
    if (Math.hypot(vx - d[0] * t, vy - d[1] * t, vz - d[2] * t) > LUFTZ.drohne) continue;
    if (!best || t < best.t) best = { t, drohne: q };
  }
  const t = best ? Math.max(0.5, best.t) : Math.max(LUFTZ.minWeit, weit - LUFTZ.vorlauf);
  return { p: [m[0] + d[0] * t, m[1] + d[1] * t, m[2] + d[2] * t], t, drohne: best?.drohne ?? null };
}
// Liegt q = [x, y, z] im Splitterkegel mit Spitze p und Achse d? → Abstand entlang der Achse oder null (innerhalb 1,5 m um die Spitze immer)
export function imKegel(p, d, q) {
  const vx = q[0] - p[0], vy = q[1] - p[1], vz = q[2] - p[2], l = vx * d[0] + vy * d[1] + vz * d[2], w = Math.hypot(vx, vy, vz);
  if (w <= 1.5) return w;
  if (l <= 0 || l > LUFTZ.kegel) return null;
  return Math.hypot(vx - d[0] * l, vy - d[1] * l, vz - d[2] * l) <= l * Math.tan(LUFTZ.winkel) + 0.4 ? l : null;
}
