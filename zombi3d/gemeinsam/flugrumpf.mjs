// 25.12. Gregor: „Bietet alles, wo ich nicht hindurchsehen kann, auch Sichtschutz vor dem Feind?“ – der stehende A400M war Luft: man lief, sah und schoss hindurch. Solange er steht, ist
// sein Rumpf ein Hindernis (gemeinsam/kollision.mjs setzeFlugzeug, Server und Bildschirm gleich): fest für Menschen und Fahrzeuge (außer seiner eigenen Ladung), dicht für Blicke und Kugeln.
// Nur das Heck ist offen: durch die Ladeluke sieht man hinein und hinaus. F = { x, z, w (Nase), y (Boden), ohne (Nummer des geladenen Fahrzeugs) }
export const RUMPF = Object.freeze({ hinten: -8.3, vorn: 14.5, halb: 2.45, hoch: 5.6 });   // m ab der Modellmitte: Ende der Rampe, Nase, halbe Breite, Oberkante

const lokal = (F, x, z) => { const s = Math.sin(F.w), c = Math.cos(F.w), dx = x - F.x, dz = z - F.z; return [dx * s + dz * c, dx * c - dz * s]; };   // [vor, quer]
export function rumpfTrifft(F, x, z, r) {
  const [a, q] = lokal(F, x, z), da = Math.max(RUMPF.hinten - a, 0, a - RUMPF.vorn), dq = Math.max(Math.abs(q) - RUMPF.halb, 0); return da * da + dq * dq < r * r;
}
// Anteil 0…1 der Strecke a → b ({ x, y, z }, y in Weltkoordinaten) bis zum Rumpf, 1 = frei
export function rumpfStrahl(F, a, b) {
  const [a0, q0] = lokal(F, a.x, a.z), [a1, q1] = lokal(F, b.x, b.z), da = a1 - a0, dq = q1 - q0; let t0 = 0, t1 = 1;
  for (const [p, d, von, bis] of [[a0, da, RUMPF.hinten, RUMPF.vorn], [q0, dq, -RUMPF.halb, RUMPF.halb]]) {
    if (Math.abs(d) < 1e-9) { if (p < von || p > bis) return 1; continue; }
    let u = (von - p) / d, v = (bis - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v);
  }
  if (t0 >= t1) return 1;
  const heck = t => a0 + da * t <= RUMPF.hinten + 0.05, drinA = t0 === 0, drinB = t1 === 1, y = t => a.y + (b.y - a.y) * t, oben = F.y + RUMPF.hoch;
  if (drinA && drinB) return 1;                       // beide im Laderaum
  const t = drinA ? t1 : t0; if ((drinA || drinB) && heck(t)) return 1;   // durch die offene Luke hinein oder hinaus
  if (y(t) < oben) return t; if (y(t1) >= oben) return 1;    // darüber hinweg
  return t0 + (t1 - t0) * Math.max(0, Math.min(1, (y(t0) - oben) / Math.max(1e-6, y(t0) - y(t1))));   // von oben auf den Rücken
}
