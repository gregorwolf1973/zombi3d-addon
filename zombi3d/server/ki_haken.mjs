// Haken schlagen (P6): Wer im Visier eines zielenden Spielers ist oder gerade beschossen wird, läuft je nach Anlage im Zickzack oder geduckt an (ein Teil der
// Zombies, fest je Zombie-ID). z.bedrohtT = so lange wirkt die Bedrohung noch (s); die Wirkung auf die Bewegung rechnet `hakenSchritt` (zombie_ki.mjs).
import { zombieZufall } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';

export const HAKEN_NAH = 3.5, HAKEN_FERN = 30;   // m: nur auf diese Entfernung
export const BEDROHT_S = 1.4, VISIER_WEITE = 35;
const TAKT = 0.2, DUCK_TEMPO = 0.85;
export const ZICK_MIN = 0.8, ZICK_MAX = 1.2;   // s zwischen zwei Seitenwechseln (je Zombie fest)
const winkelAb = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// 0 = läuft gerade an, 1 = Zickzack, 2 = geduckt
export function hakenArt(z, ki) {
  const r = zombieZufall(z.id, 7), a = wert(ki, 'hakenAnteil');
  return r < a * 0.65 ? 1 : r < a ? 2 : 0;
}

// alle Zombies, die in Richtung w (Winkel) vom Schützen q aus liegen (Kegel: kegel rad, dazu ein halber Meter Körperbreite), mit freier Sicht
function markieren(q, w, lebende, kollision, kegel, weite) {
  for (const z of lebende) {
    const dx = z.x - q.x, dz = z.z - q.z, d = Math.hypot(dx, dz);
    if (d > weite || d < 0.5 || (z.ebene ?? 0) !== (q.ebene ?? 0) || winkelAb(Math.atan2(dx, dz), w) > kegel + 0.5 / d) continue;
    if (!(z.bedrohtT > BEDROHT_S - 0.5) && !kollision.sichtfrei(q.x, q.z, z.x, z.z, q.ebene ?? 0)) continue;
    z.bedrohtT = BEDROHT_S;
  }
}

export class Bedrohung {
  constructor() { this.t = 0; }
  schritt(dt, lebende, spieler, kollision) {
    if ((this.t -= dt) > 0) return; this.t = TAKT;
    for (const p of spieler.values()) if (p.zielt) markieren(p, p.blick, lebende, kollision, 0.08, VISIER_WEITE);
  }
  // Schuss von q in Richtung w: auch die knapp Verfehlten merken es
  schuss(q, w, lebende, kollision) { markieren(q, w, lebende, kollision, 0.2, VISIER_WEITE); }
}

// Ausweichbewegung eines bedrohten Zombies auf dem Weg zum Ziel (Abstand d): { dreh (Zuschlag zum Laufwinkel), tempo (Faktor) } oder null
export function hakenSchritt(z, d, ctx, dt) {
  const ki = ctx.einst.ki;
  if (!ki?.haken || !(z.bedrohtT > 0) || d < HAKEN_NAH || d > HAKEN_FERN || z.kriecht) return null;
  const art = hakenArt(z, ki); if (!art) return null;
  if (art === 2) { z.geduckt = true; return { dreh: 0, tempo: DUCK_TEMPO }; }
  if ((z.zickT = (z.zickT ?? 0) - dt) <= 0) { z.zickS = z.zickS ? -z.zickS : zombieZufall(z.id, 8) < 0.5 ? -1 : 1; z.zickT = ZICK_MIN + (ZICK_MAX - ZICK_MIN) * zombieZufall(z.id, 9); }
  return { dreh: z.zickS * wert(ki, 'hakenWinkel'), tempo: 1.1 };
}
