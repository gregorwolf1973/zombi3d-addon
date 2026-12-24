// 21.12. Gregor: „Die Panzer sollten etwas unruhiger fahren und wackeln. Das Visier und Zielerfassung aber stabil bleiben.“
// Reine Darstellung der Wanne (client/fahrzeugdarstellung.mjs): Nicken, Rollen, Heben nach gefahrenem Weg, Tempo und Untergrund; beim Anfahren steigt der Bug, beim Bremsen taucht er ein
// und schwingt nach, in Kurven neigt sich die Wanne nach außen. Das Rohr ist stabilisiert (rohrAusgleich). Kamera, Visier, Zielerfassung und Schussbahn rechnen weiter mit der ruhigen Lage.
export const WANKEN = Object.freeze({
  nick: 0.021, roll: 0.015, heben: 0.03,   // rad, rad, m bei vollem Tempo im Gelände
  tempo: 8,                                 // m/s: ab hier volle Unruhe
  fest: 0.4,                                // Anteil auf Straße und Beton
  gas: 0.0085, gasMax: 0.034,               // rad je m/s² Beschleunigung
  kurve: 0.0045, kurveMax: 0.028,           // rad je m/s² Querbeschleunigung
  hz: 6.2, daempfung: 0.3,                  // Federung: rad/s, Dämpfungsgrad
});
const klemm = (v, m) => Math.max(-m, Math.min(m, v)), FEST = new Set(['asphalt', 'beton', 'holz'])   /* gemeinsam/boden.mjs BODEN_ARTEN */;
export const istFest = b => FEST.has(b);
// Zustand je Fahrzeug; phase aus der Kennung, damit eine Kolonne nicht im Gleichtakt wippt
export const wankZustand = (k = 0) => ({ weg: (Number(k) || 0) * 7.31 % 97, v: 0, a: 0, n: 0, nv: 0, r: 0, rv: 0, stark: 0, nick: 0, roll: 0, heben: 0 });
// v = Tempo (m/s, vorzeichenbehaftet), om = Drehrate (rad/s), fest = fester Untergrund
export function wankSchritt(s, dt, v, om, fest = false) {
  dt = Math.min(dt, 0.05); if (!(dt > 0)) return s; const W = WANKEN;
  const a = klemm((v - s.v) / dt, 12); s.v = v; s.a += (a - s.a) * Math.min(1, dt * 7); s.weg += v * dt;
  s.stark += (Math.min(1, Math.abs(v) / W.tempo) * (fest ? W.fest : 1) - s.stark) * Math.min(1, dt * 3);
  const feder = (x, xv, ziel) => { const b = W.hz * W.hz * (ziel - x) - 2 * W.daempfung * W.hz * xv; return [x + (xv + b * dt) * dt, xv + b * dt]; };
  [s.n, s.nv] = feder(s.n, s.nv, klemm(s.a * W.gas, W.gasMax)); [s.r, s.rv] = feder(s.r, s.rv, klemm(v * om * W.kurve, W.kurveMax));
  const w = s.weg, S = Math.sin;
  s.nick = s.n + W.nick * s.stark * (S(w * 0.62) + 0.6 * S(w * 1.37 + 1.1) + 0.3 * S(w * 2.9 + 0.4)) / 1.6;
  s.roll = s.r + W.roll * s.stark * (S(w * 0.47 + 2) + 0.65 * S(w * 1.13 + 0.3) + 0.3 * S(w * 2.45)) / 1.6;
  s.heben = W.heben * s.stark * (S(w * 0.83 + 0.7) + 0.5 * S(w * 1.9)) / 1.5;
  return s;
}
// So viel muss das Rohr gegen die Wanne nicken (rotation.x), damit es im Raum ruhig bleibt; rel = Turmwinkel gegen die Wanne
export const rohrAusgleich = (s, rel) => s.nick * Math.cos(rel) + s.roll * Math.sin(rel);
