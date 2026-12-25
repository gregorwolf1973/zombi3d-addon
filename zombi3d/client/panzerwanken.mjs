// 21.12. Gregor: „Die Panzer sollten etwas unruhiger fahren und wackeln. Das Visier und Zielerfassung aber stabil bleiben.“
// 25.12. Gregor: „Die Panzer sollen beim Fahren auch sichtbar hin- und her wackeln. Seitlich und hoch runter, aber das Zielvisier soll auf dem anvisierten Punkt bleiben.“ – Ausschläge
// gut verdoppelt, schon bei langsamer Fahrt spürbar, auf Schutt am stärksten; die Wanne schwingt jetzt auf dem Laufwerk (Ketten, Rollen und Räder bleiben am Boden, wippeSetzen).
// Reine Darstellung (client/fahrzeugdarstellung.mjs): Nicken, Rollen, Heben nach gefahrenem Weg, Tempo und Untergrund; beim Anfahren steigt der Bug, beim Bremsen taucht er ein
// und schwingt nach, in Kurven neigt sich die Wanne nach außen. Turm und Rohr sind stabilisiert (zielHalten): sie zeigen im Raum genau dorthin, wohin auch das Visier zeigt.
// Kamera, Visier, Zielerfassung und Schussbahn rechnen weiter mit der ruhigen Lage.
export const WANKEN = Object.freeze({
  nick: 0.046, roll: 0.04, heben: 0.06,    // rad, rad, m bei vollem Tempo im Gelände
  tempo: 8, frueh: 0.6,                     // m/s: ab hier volle Unruhe; darunter (v / tempo) hoch frueh
  fest: 0.45, schutt: 1.35,                 // Anteil auf Straße und Beton, auf dem Schuttberg eines eingestürzten Hauses
  gas: 0.012, gasMax: 0.055,                // rad je m/s² Beschleunigung
  kurve: 0.0075, kurveMax: 0.045,           // rad je m/s² Querbeschleunigung
  hz: 6.2, daempfung: 0.3,                  // Federung: rad/s, Dämpfungsgrad
  dreh: 1.2,                                // m über dem Boden: um diese Höhe schwingt die Wanne
});
const klemm = (v, m) => Math.max(-m, Math.min(m, v)), FEST = new Set(['asphalt', 'beton', 'holz'])   /* gemeinsam/boden.mjs BODEN_ARTEN */;
export const istFest = b => FEST.has(b);
// Zustand je Fahrzeug; phase aus der Kennung, damit eine Kolonne nicht im Gleichtakt wippt
export const wankZustand = (k = 0) => ({ weg: (Number(k) || 0) * 7.31 % 97, v: 0, a: 0, n: 0, nv: 0, r: 0, rv: 0, stark: 0, nick: 0, roll: 0, heben: 0 });
// v = Tempo (m/s, vorzeichenbehaftet), om = Drehrate (rad/s), rau = Stärke des Untergrunds (1 = Gelände, WANKEN.fest, WANKEN.schutt)
export function wankSchritt(s, dt, v, om, rau = 1) {
  dt = Math.min(dt, 0.05); if (!(dt > 0)) return s; const W = WANKEN;
  const a = klemm((v - s.v) / dt, 12); s.v = v; s.a += (a - s.a) * Math.min(1, dt * 7); s.weg += v * dt;
  s.stark += (Math.min(1, Math.abs(v) / W.tempo) ** W.frueh * rau - s.stark) * Math.min(1, dt * 3);
  const feder = (x, xv, ziel) => { const b = W.hz * W.hz * (ziel - x) - 2 * W.daempfung * W.hz * xv; return [x + (xv + b * dt) * dt, xv + b * dt]; };
  [s.n, s.nv] = feder(s.n, s.nv, klemm(s.a * W.gas, W.gasMax)); [s.r, s.rv] = feder(s.r, s.rv, klemm(v * om * W.kurve, W.kurveMax));
  const w = s.weg, S = Math.sin;
  s.nick = s.n + W.nick * s.stark * (S(w * 0.62) + 0.6 * S(w * 1.37 + 1.1) + 0.3 * S(w * 2.9 + 0.4)) / 1.6;
  s.roll = s.r + W.roll * s.stark * (S(w * 0.47 + 2) + 0.65 * S(w * 1.13 + 0.3) + 0.3 * S(w * 2.45)) / 1.6;
  s.heben = W.heben * s.stark * (S(w * 0.83 + 0.7) + 0.5 * S(w * 1.9)) / 1.5;
  return s;
}
// Turm- und Rohrwinkel gegen die geneigte Wanne, damit das Rohr im Raum so steht wie bei ruhiger Wanne: rel = Turm gegen Wanne (rotation.y), rohr = Rohr (rotation.x). → [rel, rohr]
// Wanne = Rx(−nick)·Rz(roll), wie in wippeSetzen; gerechnet wird die Richtung des Rohrs, zurückgedreht um beides
export function zielHalten(s, rel, rohr) {
  const c = Math.cos(rohr), x = Math.sin(rel) * c, y = -Math.sin(rohr), z = Math.cos(rel) * c;
  const cn = Math.cos(s.nick), sn = Math.sin(s.nick), y1 = y * cn - z * sn, z1 = y * sn + z * cn;   // Rx(+nick)
  const cr = Math.cos(s.roll), sr = Math.sin(s.roll), x2 = x * cr + y1 * sr, y2 = y1 * cr - x * sr;   // Rz(−roll)
  return [rel + Math.atan2(Math.sin(Math.atan2(x2, z1) - rel), Math.cos(Math.atan2(x2, z1) - rel)), -Math.asin(klemm(y2, 1))];
}
