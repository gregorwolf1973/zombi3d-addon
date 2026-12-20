// 21.12. Gregor: „Das Rohr des Panzerturms sollte ein Hindernis sein.“ Das Kanonenrohr ist eine dünne Strecke im Raum (Schildzapfen → Mündung, dreht mit Turm und
// Rohrwinkel) und sperrt Figuren (Spieler, Bots, Soldaten, Zombies, Zivilisten; nicht Fahrzeuge) nach Höhe der Unterkante über dem Boden an ihrer Stelle:
//   Unterkante < ROHR_STEIG (1,3 m):  nur drüber (Steigen: Leertaste oder kurz dagegen laufen, wie bei niedrigen Möbeln), liegend nur bei ≥ ROHR_LIEGT_FREI (0,4 m)
//   Unterkante < ROHR_GEDUCKT (1,3) … ROHR_STEH (1,8 m): stehend gesperrt, geduckt (Schleichen, Alt) oder liegend frei
//   ab ROHR_STEH: frei.
// Server UND Client rechnen dasselbe (Turm- und Rohrwinkel kommen als 16-Bit-Winkel bzw. 1/100 rad aus dem Fahrzeugzustand, gemeinsam/hindernisse.mjs turmSetzen).
import { TURM, FAHRZEUGE } from './fahrzeuge.mjs';

export const ROHR_R = 0.14, ROHR_STEH = 1.8, ROHR_GEDUCKT = 1.3, ROHR_STEIG = 1.3, ROHR_LIEGT_FREI = 0.4;   // m: halbe Rohrdicke (mit Mantel), Körperhöhen, Grenzen
// Fahrzeuge mit drehendem Turm, für die das Spiel (noch) keine Turmdaten in TURM hat (fahrzeuge.mjs): Maße geschätzt aus Länge, Wanne und Modell
// (vor/seit: Turmachse im Fahrzeugrahmen, zapfenVor: Zapfen vor der Achse, zapfenHoch: Rohrachse über dem Boden, muendung: m vor dem Zapfen)
const EXTRA = {
  t80: { vor: -0.2, seit: 0, zapfenVor: 0.9, zapfenHoch: 1.9, muendung: 4.05 },       // T-90, Rohr ragt 2,2 m vor die Wanne
  btr82: { vor: 0.7, seit: 0, zapfenVor: 0.3, zapfenHoch: 2.65, muendung: 2.9 },
  haubitze: { vor: -1.5, seit: 0, zapfenVor: 1.5, zapfenHoch: 2.4, muendung: 6.3 },   // 2S19
  pzh: { vor: -1.5, seit: 0, zapfenVor: 1.8, zapfenHoch: 2.6, muendung: 5.4 },        // Panzerhaubitze 2000
  lynx: { vor: -0.3, seit: 0, zapfenVor: 0.9, zapfenHoch: 2.55, muendung: 2.9 },
};
export const ROHR = {};
for (const [art, T] of Object.entries(TURM)) ROHR[art] = { vor: T.vor, seit: T.seit, zapfenVor: T.zapfenVor, zapfenHoch: T.zapfenHoch, muendung: T.muendung };
for (const [art, T] of Object.entries(EXTRA)) if (FAHRZEUGE[art]) ROHR[art] = T;
// größte Entfernung des Rohrs von der Kollisionsmitte (für die Rasterzellen des Hindernisses)
export const rohrReich = art => { const R = ROHR[art], F = FAHRZEUGE[art]; return R ? Math.abs(F.kv ?? 0) + Math.hypot(R.vor, R.seit) + R.zapfenVor + R.muendung + ROHR_R + 0.3 : 0; };

// Strecke des Rohrs: Fahrzeugmitte (mx, mz) des Modells, Fahrzeugrichtung w, Turmrichtung turm (Welt), Rohrneigung rohr (rad, auf = positiv), Höhe y0 am Fahrzeug
export function rohrStrecke(art, mx, mz, w, turm, rohr, y0, aus = {}) {
  const R = ROHR[art]; if (!R) return null;
  const ux = Math.sin(w), uz = Math.cos(w), px = mx + R.vor * ux + R.seit * uz, pz = mz + R.vor * uz - R.seit * ux, st = Math.sin(turm), ct = Math.cos(turm), cr = Math.cos(rohr), sr = Math.sin(rohr);
  aus.x0 = px + st * R.zapfenVor; aus.z0 = pz + ct * R.zapfenVor; aus.y0 = y0 + R.zapfenHoch;
  aus.x1 = aus.x0 + st * cr * R.muendung; aus.z1 = aus.z0 + ct * cr * R.muendung; aus.y1 = aus.y0 + sr * R.muendung;
  return aus;
}
// Sperrt das Rohr s einen Körper (Kreis (x, z, r)), der auf der Höhe g steht? hopt: { liegt, geduckt, steig }
export function rohrSperrt(s, x, z, r, g, hopt = null) {
  const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz;
  let t = l2 ? ((x - s.x0) * dx + (z - s.z0) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x - s.x0 - dx * t, ez = z - s.z0 - dz * t, rr = r + ROHR_R; if (ex * ex + ez * ez >= rr * rr) return false;
  const yb = s.y0 + (s.y1 - s.y0) * t - g, unten = yb - ROHR_R, oben = yb + ROHR_R;   // relativ zum Boden des Körpers
  if (oben <= 0) return false;                                                         // Rohr im Boden vergraben
  const grenze = hopt?.liegt ? ROHR_LIEGT_FREI : hopt?.geduckt ? ROHR_GEDUCKT : ROHR_STEH;
  if (unten >= grenze) return false;
  return !(hopt?.steig === 2 && unten < ROHR_STEIG);                                   // darüber steigen
}
