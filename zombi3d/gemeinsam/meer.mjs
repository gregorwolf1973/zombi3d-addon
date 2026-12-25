// LVL3 Kertsch (24.12.): Meer. meta.json `meer.y` = Wasserspiegel in Spielhöhe (0 m über dem Meer minus zref); überall, wo das Gelände tiefer liegt, steht Wasser. Server und Client.
// Ins flache Wasser am Ufer kann man waten, ab WATEN m Tiefe ist Schluss (Fußgänger, Bots, Fahrzeuge, Wegsuche über Kollision.blockiert). Schüsse und Blicke gehen darüber hinweg.
// 25.12. Kleine Seen (Gregor: „kleiner See“): meta.seen = [{ y, kasten }], im Kasten gilt dieser Spiegel – er liegt über dem des Meeres.
export const WATEN = 0.7, NASS_AB = 0.03;
export function wasserSpiegel(gelaende, x, z) {   // Höhe der Wasserfläche an der Stelle oder null
  for (const s of gelaende?.seen ?? []) { const k = s.kasten; if (x > k[0] && x < k[2] && z > k[1] && z < k[3]) return s.y; }
  return gelaende?.meer ?? null;
}
export const meerTiefe = (gelaende, x, z) => { const y = wasserSpiegel(gelaende, x, z); return y == null ? 0 : Math.max(0, y - gelaende.terrainAn(x, z)); };   // m Wasser über dem Grund
export const imMeer = (gelaende, x, z) => meerTiefe(gelaende, x, z) > NASS_AB;
export const meerEinbauen = (kollision, gelaende) => { if (gelaende.meer != null || gelaende.seen) kollision.meer = (x, z) => meerTiefe(gelaende, x, z) > WATEN; };
