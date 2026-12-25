// 25.12.2026 LVL3 Kertsch: Straßenrand aus <Welt>/krim.json (tools/krim_ausstattung.mjs) – Haltestellen, Leitungen, Gasrohre, Schilf und Müll. Maße und Hindernisse, für Server und Client gleich;
// gezeichnet in client/krim.mjs. Zäune, Tore und Betonmauern stehen in zaeune.json (Unterarten ZK, gemeinsam/zaeune.mjs), Lampenmasten im Feld `laternen` von strassen.json.
import { meterAuf } from './krimmass.mjs';
export { meterAuf };
export const HALTE = Object.freeze({ l: 4.6, t: 1.7, h: 2.5, wand: 0.18 });   // sowjetisches Wartehäuschen aus Beton: Länge, Tiefe, Höhe, Wandstärke; offen zur Straße (Blickrichtung w)
export const MAST = Object.freeze({ hoch: 8.3, traverse: 1.7, licht: 6.3, arm: 1.5, draht: [-0.78, -0.36, 0.36, 0.78] });   // Betonmast (client/laternen.mjs): Höhe, Breite der Traversen, Leuchte, Ausleger zur Straße
export const SILO_AB = 20;   // Tanks aus hafen.json ab dieser Höhe sind Getreidesilos (tools/lvl3_quelle.py)
export const ROHR = Object.freeze({ tief: 2.35, hoch: 5.0, r: 0.055, rAnschluss: 0.03, stuetze: 5.5 });   // Gasleitung: Höhe am Straßenrand und über Einfahrten und Querstraßen (m)
// → Hindernisse { x, z, w, l, b, h } für kollision.festDazu (l längs, b quer zur Blickrichtung w = atan2(dx, dz))
export function krimHindernisse(K) {
  if (!K) return []; const aus = [], M = HALTE;
  for (const [x, z, w] of K.halte ?? []) {
    const vx = Math.sin(w), vz = Math.cos(w), qx = vz, qz = -vx, wq = w + Math.PI / 2; aus.push({ x: x - vx * (M.t - M.wand) / 2, z: z - vz * (M.t - M.wand) / 2, w: wq, l: M.l, b: M.wand, h: M.h });
    for (const s of [-1, 1]) aus.push({ x: x + qx * s * (M.l - M.wand) / 2, z: z + qz * s * (M.l - M.wand) / 2, w, l: M.t, b: M.wand, h: M.h });
  }
  return aus;
}
