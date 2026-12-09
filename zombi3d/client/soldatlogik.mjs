// 0.91.0 reine Logik zu client/soldatpose.mjs (ohne three, auch für Tests): Zeiten, Gewichte der Lagen, Vordermann in der Reihe
export const LAGE_ZEIT = 0.8, DUCK = { tief: 0.22, rumpf: 0.42, kopf: 0.38, zeit: 0.35 }, SCHULTER = { min: 0.55, max: 1.7, winkel: 0.55, blick: 0.7, zeit: 0.25, still: 0.35 };   // still: m/s – nur wer (fast) steht, legt die Hand auf (9.12.)
export const naeher = (ist, soll, dt, zeit) => ist + Math.max(-dt / zeit, Math.min(dt / zeit, soll - ist));

// Gewichte nachführen: lage 0 stehen, 1 knien, 2 liegen (Ziel) → { k, l } (je 0…1); beim Wechsel stehen ↔ liegen geht es über das Knie
export function lageGewichte(w, lage, dt, eilig = false) {   // eilig: er läuft schon los – schneller hoch
  w.l = naeher(w.l, lage === 2 ? 1 : 0, dt, LAGE_ZEIT * (eilig ? 0.45 : 1));
  w.k = naeher(w.k, lage === 1 ? 1 : 0, dt, LAGE_ZEIT * 0.6);
  return { k: Math.max(w.k, Math.sin(Math.PI * w.l) * 0.85), l: w.l };
}

// Vordermann in der Reihe: gleiche Seite, geht, 0,55–1,7 m vor mir, ungefähr in meiner Blickrichtung und gleich ausgerichtet
export function vordermann(ich, andere) {
  let best = null, bd = SCHULTER.max;
  for (const o of andere) {
    if (o === ich) continue;
    const dx = o.x - ich.x, dz = o.z - ich.z, d = Math.hypot(dx, dz); if (d < SCHULTER.min || d > bd) continue;
    const a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - ich.blick), Math.cos(Math.atan2(dx, dz) - ich.blick)));
    const b = Math.abs(Math.atan2(Math.sin(o.blick - ich.blick), Math.cos(o.blick - ich.blick)));
    if (a < SCHULTER.winkel && b < SCHULTER.blick) { best = o; bd = d; }
  }
  return best;
}
