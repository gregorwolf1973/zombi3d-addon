// 22.12. Haubitzen-Abschuss (client/haubitzenfeuer.mjs): Werte und Rückstoßkurve ohne three.js (tests/haubitzenfeuer.test.mjs)
export const HF = Object.freeze({
  // Flammen (m): Kern, Feuerball nach vorn, zwei Zungen quer aus der Mündungsbremse, schräg nach hinten
  // 22.12. Gregor: „das Feuer nochmal 20 % kleiner“, 23.12. „nochmal 10 %“: feuer = Maßstab für die übrigen Ballen in client/haubitzenfeuer.mjs
  feuer: 0.72, kern: 3.8, ball: 3.25, vorn: 9.4, quer: 10.8,
  // Feuerbälle: so weit (m) vor der Mündung der vordere; Halbmesser der seitlichen am dicken Ende (schmal ab der Bremse, dann hoch und bauschig; Länge = quer)
  ballVor: 3.25, dick: 2.03, zurueck: 0.45,
  // Seitenstrahlen hängen um neigung (rad) unter die Waagerechte; bei flachem Rohr weniger, damit sie neigWeit m weiter draußen noch neigFrei m über dem Boden sind
  neigung: 0.23, neigWeit: 18, neigFrei: 1.8, rauchFrei: 2.5,
  // Rauch: so weit (m) laufen die Ballen seitlich bzw. nach vorn, dazu ihr Halbmesser; rauchDeck = Deckkraft (23.12. Gregor: „etwas dünner“)
  rauchQuer: 11, rauchVorn: 14, nQuer: 30, nFetzen: 10, nVorn: 28, streck: 0.25, rauchDeck: 0.42,
  // Lichtschein am Tag als Anteil des Nachtwerts
  tagLicht: 0.35,   // 25.12. vorher 0,05: am Tag leuchtete der Abschuss kaum
  // Druckwelle: Staubring am Boden, Ringe (m), auf denen Dreck und Laub hochgerissen werden, Tempo der Welle (m/s)
  ringAb: 4.6, ringBis: 20, nRing: 72, ringe: [5.5, 8.5, 11.5, 14.5, 18], welle: 32, wanneHalb: [2.3, 4.4],
  // Rückstoß: weg = ganzes Fahrzeug rutscht (m), wanne = Aufbau zusätzlich auf der Federung (m), nick/roll (rad), senk (m bei steilem Rohr), rohr (m Rohrrücklauf); 23.12. Gregor: Rückstoß 30 % weniger (Rohrrücklauf bleibt)
  weg: 0.25, wanne: 0.315, nick: 0.069, roll: 0.077, senk: 0.084, rohr: 0.85, omega: 7.5, daempfung: 0.3, rohrHin: 0.09, rohrHalt: 0.21, rohrVor: 0.9,
});
export const istHaubitze = art => art === 'pzh' || art === 'haubitze';
// h: Höhe der Mündung über dem Boden seitlich (m) → Neigung der Seitenstrahlen (rad)
export const seitenNeigung = (h, weit = HF.neigWeit, frei = HF.neigFrei) => Math.min(HF.neigung, Math.atan(Math.max(0, h - frei) / weit));

// ---------- Rückstoßkurve (rein rechnerisch, tests/haubitzenfeuer.test.mjs) ----------
// Gedämpfte Feder: x = 1 entspricht dem größten Ausschlag eines Schusses. Ein neuer Schuss addiert nichts obendrauf (kein Aufschaukeln).
const SQ = Math.sqrt(1 - HF.daempfung ** 2), V0 = HF.omega * Math.exp(HF.daempfung * Math.atan(SQ / HF.daempfung) / SQ);
export const rueckZustand = () => ({ an: false, x: 0, v: 0, t: 99, rohr: 0 });
export function rueckStoss(s) {
  s.v = Math.max(s.v, V0 * Math.max(0, Math.min(1, 1 - s.x)));
  s.t = s.rohr * HF.rohrHin; s.an = true;   // Rohr läuft vom jetzigen Stand aus weiter zurück
}
export function rueckSchritt(s, dt) {
  if (!s.an || !(dt > 0)) return s;
  dt = Math.min(dt, 0.1); const n = Math.ceil(dt * 120), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (-HF.omega * HF.omega * s.x - 2 * HF.daempfung * HF.omega * s.v) * h; s.x += s.v * h; }
  s.t += dt;
  if (s.t < HF.rohrHin) s.rohr = s.t / HF.rohrHin;
  else if (s.t < HF.rohrHalt) s.rohr = 1;
  else { const u = Math.min(1, (s.t - HF.rohrHalt) / HF.rohrVor); s.rohr = 1 - u * u * (3 - 2 * u); }
  if (Math.abs(s.x) < 0.004 && Math.abs(s.v) < 0.03 && s.t > HF.rohrHalt + HF.rohrVor) { s.x = s.v = s.rohr = 0; s.an = false; }
  return s;
}
