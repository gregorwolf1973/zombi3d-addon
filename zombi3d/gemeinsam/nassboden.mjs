// 20.12. Gregor: „Geräusche, wenn ich (und andere) durch Schlamm oder Wasser laufe.“ Untergrund für Schritte draußen nass? Nur Lesen von
// daten.schlamm (gemeinsam/schlamm.mjs: m Schlamm, w Nässe) und gelaende.erdwerke (Trichter mit Wasser). Liefert { boden, zusatz }:
// boden = 'wasser' | 'schlamm' | der trockene Untergrund; zusatz = zweiter, leiser Klang (Mischform) oder null.
import { imMeer } from './meer.mjs';
export const NASS = Object.freeze({ schlamm: 0.35, leicht: 0.12, pfuetze: 0.6, tiefe: 0.03, zusatzLaut: 0.45 });   // nass = m·w; Schwellen: dichter Schlamm / leichter Schlamm / Pfützen im Schlamm; Wasser ab 3 cm Tiefe

const wasserListen = new WeakMap();
function wasserKrater(ew) {   // Trichter mit Wasser, je Erdwerke-Objekt einmal gesammelt (frische Einschläge haben nie Wasser)
  let l = wasserListen.get(ew); if (!l) { l = ew.T.krater.filter(k => k.wasser); wasserListen.set(ew, l); } return l;
}
// Wasserspiegel eines Trichters wie client/erdwerke.mjs: Sohle + 35 % der Tiefe; steht der Boden hier tiefer, ist es nass
export function imTrichterwasser(gelaende, x, z) {
  const ew = gelaende?.erdwerke; if (!ew) return false;
  for (const k of wasserKrater(ew)) {
    if (Math.hypot(x - k.x, z - k.z) > k.r) continue;
    const o = gelaende.terrainAn(x, z), spiegel = ew.flaeche(k.x, k.z, gelaende.terrainAn(k.x, k.z)).h + k.t * 0.35;
    if (ew.flaeche(x, z, o).h < spiegel - NASS.tiefe) return true;
  }
  return false;
}
// basis = trockener Untergrund (gemeinsam/boden.mjs untergrund), innen = Figur in einem Haus/auf einer Ebene > 0 → nie nass
export function nassUntergrund(daten, x, z, basis, innen = false) {
  if (!innen && daten?.gelaende?.decks?.an(x, z) != null) return { boden: 'beton', zusatz: null };   // LVL3: Kai und Schiffsdeck
  if (!innen && imMeer(daten?.gelaende, x, z)) return { boden: 'wasser', zusatz: null };   // LVL3 Kertsch
  if (innen || basis === 'holz' || basis === 'beton') return { boden: basis, zusatz: null };
  if (imTrichterwasser(daten?.gelaende, x, z)) return { boden: 'wasser', zusatz: null };
  const sm = daten?.schlamm; if (!sm || basis === 'asphalt') return { boden: basis, zusatz: null };
  const [m, w] = sm.an(x, z), nass = m * w;
  if (nass >= NASS.schlamm) return { boden: 'schlamm', zusatz: nass >= NASS.pfuetze ? 'wasser' : null };
  if (nass >= NASS.leicht) return { boden: basis, zusatz: 'schlamm' };
  return { boden: basis, zusatz: null };
}
