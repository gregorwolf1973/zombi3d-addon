// Trefferprüfung Nahkampf (reine Geometrie, Server UND Test): liegt das Ziel im Kegel vor dem Schlagenden?
// blick: Vorwärts = (sin b, cos b) in (x, z), wie überall im Spiel.
import { SCHLAG_REICHWEITE, SCHLAG_HALBWINKEL, ZOMBIE_RADIUS } from './regeln.mjs';

export function imKegel(ax, az, blick, bx, bz, reichweite = SCHLAG_REICHWEITE, halbwinkel = SCHLAG_HALBWINKEL, radius = ZOMBIE_RADIUS) {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
  if (d > reichweite + radius) return false;
  if (d < 0.25) return true;                                   // praktisch im Körper
  let w = Math.atan2(dx, dz) - blick; w = Math.atan2(Math.sin(w), Math.cos(w));
  return Math.abs(w) <= halbwinkel;
}
