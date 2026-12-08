// 0.61.0 Verstecken: Ein Teil der Menschen läuft bei Zombies nicht einfach weg, sondern hockt sich hinter einen Busch oder Baum (von den Zombies aus gesehen dahinter).
// Wer hockt, wird nicht gejagt – außer ein Zombie kommt ganz nah. Ohne Zombies in der Nähe kommt er wieder heraus.
import { Raster } from '../gemeinsam/raster.mjs';

export const VERSTECK_ANTEIL = 0.45;                       // Anteil der Menschen, die sich verstecken statt nur zu laufen
export const VERSTECK_WEIT = 30, ENTDECKT = 4, SICHER = 10;   // m: Suchumkreis; so nah findet ein Zombie ihn; weiter weg verliert ein Verfolger die Spur
const ABSTAND = 0.45, GEGNER_MIN = 8, BAUM_NACHTEIL = 7;   // m
export const RUHE = 7, HOCKEN_MAX = 90, NEU_NACH = 15;     // s
const JE_WELT = new WeakMap();

const raster = welt => JE_WELT.get(welt) ?? JE_WELT.set(welt, Raster.vonPunkten(welt.deckungen ?? [], v => [v.x, v.z], 16)).get(welt);

// Platz hinter Busch oder Baum für den Menschen bei m, weg von den Gefahren; null = nichts Geeignetes
export function versteckSuchen(welt, m, gefahr, frei, belegt) {
  let best = null, bw = Infinity;
  const nah = gefahr.reduce((a, g) => (Math.hypot(g.x - m.x, g.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? g : a), gefahr[0]);
  for (const v of raster(welt).bereich(m.x - VERSTECK_WEIT, m.z - VERSTECK_WEIT, m.x + VERSTECK_WEIT, m.z + VERSTECK_WEIT)) {
    const dx = v.x - nah.x, dz = v.z - nah.z, l = Math.hypot(dx, dz) || 1, x = v.x + dx / l * (v.r + ABSTAND), z = v.z + dz / l * (v.r + ABSTAND);
    const weg = Math.hypot(x - m.x, z - m.z), note = weg + (v.baum ? BAUM_NACHTEIL : 0);
    if (weg > VERSTECK_WEIT || note >= bw) continue;
    if (gefahr.some(g => { const d = Math.hypot(g.x - x, g.z - z); return d < GEGNER_MIN || d < weg * 0.8; })) continue;
    if (!frei(x, z) || belegt(x, z)) continue;
    best = { x, z, vx: v.x, vz: v.z }; bw = note;
  }
  return best;
}
