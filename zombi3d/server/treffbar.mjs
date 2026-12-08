// Darf ein Angriff von z das Ziel überhaupt erreichen? Geprüft bei JEDEM Treffer im Augenblick der Wirkung (nicht nur beim Ausholen): gleiches Geschoss,
// keine Wand/geschlossene Tür dazwischen und kein Zugang, durch den man nur sehen kann (Bretter, Fenster).
export function treffbar(z, ziel, kollision) {
  const eb = z.ebene ?? 0;
  return eb === (ziel.ebene ?? 0) && kollision.sichtfrei(z.x, z.z, ziel.x, ziel.z, eb) && !kollision.barrikadeZwischen(z.x, z.z, ziel.x, ziel.z, eb);
}
