// Passt der Körper eines Zombies in gerader Linie von (x0, z0) nach (x1, z1)? Anders als die Sichtlinie zählen auch Baumstämme, Autos,
// Möbel und Bretter (über liegende Stämme steigt er). Proben alle 0,5 m (Kreise überlappen: auch 12-cm-Wände fallen auf); die ersten 0,5 m (er steht schon dort) und die letzten `ende` Meter (Ziel darf an etwas lehnen) zählen nicht.
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { UEBER_STAEMME } from '../gemeinsam/kollision.mjs';

export const GANG_WEIT = 24;   // m: weiter voraus wird nicht geprüft
const SCHRITT = 0.5, RADIUS = ZOMBIE_RADIUS - 0.03;

export function gangFrei(k, x0, z0, x1, z1, eb = 0, ende = 0.8) {
  const l = Math.hypot(x1 - x0, z1 - z0), bis = Math.min(l - ende, GANG_WEIT);
  for (let s = SCHRITT; s <= bis; s += SCHRITT) if (k.blockiert(x0 + (x1 - x0) * s / l, z0 + (z1 - z0) * s / l, RADIUS, eb, UEBER_STAEMME)) return false;
  return !(k.barrikadeZwischen?.(x0, z0, x1, z1, eb));
}
