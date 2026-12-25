// LVL3 Kertsch (24.12.): Meer. meta.json `meer.y` = Wasserspiegel in Spielhöhe (0 m über dem Meer minus zref); überall, wo das Gelände tiefer liegt, steht Wasser. Server und Client.
// Ins flache Wasser am Ufer kann man waten, ab WATEN m Tiefe ist Schluss (Fußgänger, Bots, Fahrzeuge, Wegsuche über Kollision.blockiert). Schüsse und Blicke gehen darüber hinweg.
export const WATEN = 0.7, NASS_AB = 0.03;
export const meerTiefe = (gelaende, x, z) => (gelaende?.meer == null ? 0 : Math.max(0, gelaende.meer - gelaende.terrainAn(x, z)));   // m Wasser über dem Grund
export const imMeer = (gelaende, x, z) => meerTiefe(gelaende, x, z) > NASS_AB;
export const meerEinbauen = (kollision, gelaende) => { if (gelaende.meer != null) kollision.meer = (x, z) => gelaende.terrainAn(x, z) < gelaende.meer - WATEN; };
