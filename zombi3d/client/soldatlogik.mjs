// 0.91.0 reine Logik zu client/soldatpose.mjs (ohne three, auch für Tests): Zeiten, Gewichte der Lagen, Vordermann in der Reihe
export const LAGE_ZEIT = 0.8, DUCK = { tief: 0.02, ruecken: [0.16, 0.2, 0.16], hals: -0.07, kopf: -0.41, schulter: 0.12, zeit: 0.5 }, SCHULTER = { min: 0.55, max: 1.7, winkel: 0.55, blick: 0.7, zeit: 0.25, still: 0.35 };   // still: m/s – nur wer (fast) steht, legt die Hand auf (9.12.)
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

// Paket 3a (Gregor: „Stack tritt auf der Stelle“): meldet der Server „geht“ bzw. „rennt“, die Figur kommt aber kaum vom Fleck (Warteplatz an der Tür mit der Hand
// auf der Schulter, Soldat hängt an einem Hindernis), zeigt sie den Stand – vorher lief der Schritt auf der Stelle weiter. vg: gemessenes Tempo in m/s (geglättet)
export const STEHT_UNTER = 0.25;
export function animDarstellung(anim, vg) { return (anim === 'gehen' || anim === 'rennen') && vg !== undefined && vg < STEHT_UNTER ? 'stehen' : anim; }

// 11.12. Gregor: „beim Drehen ruckelt es“ – Blickrichtung weich nachführen: höchstens eine halbe Drehung je Sekunde, sanfter Anlauf und Auslauf.
// e merkt sich lb (gezeigte Richtung) und dv (Drehtempo, rad/s)
export const DREH = { max: Math.PI, an: 12, aus: 5 };
export function weichDrehen(e, soll, dt) {
  if (e.lb === undefined) { e.lb = soll; e.dv = 0; return soll; }
  let d = soll - e.lb; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
  const will = Math.max(-DREH.max, Math.min(DREH.max, d * DREH.aus)), g = DREH.an * dt;
  e.dv = (e.dv ?? 0) + Math.max(-g, Math.min(g, will - (e.dv ?? 0)));
  const s = e.dv * dt;
  if (Math.abs(s) >= Math.abs(d) && s * d >= 0) { e.lb += d; e.dv = 0; } else e.lb += s;
  return e.lb;
}

// 11.12. Gregor: Köpfe drehen. Winkel des Kopfs gegen den Körper (rad, + wie blick): erst zur neuen Richtung (der Körper dreht nach), sonst zum nahen Feind,
// stehend ohne beides ab und zu langsam nach links und rechts (saat = je Figur verschieden). höchstens KOPF.max
export const KOPF = { max: 1.22, tempo: 3.5, sicht: 40, runde: 7 };
const winkel = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI, grenze = (a, g) => Math.max(-g, Math.min(g, a));
export function kopfSoll({ koerper, ziel, feind = null, schaut = false, zeit = 0, saat = 0 }) {
  const dreh = winkel(ziel - koerper);
  if (Math.abs(dreh) > 0.15) return grenze(dreh, KOPF.max);
  if (feind !== null) { const f = winkel(feind - koerper); if (Math.abs(f) < 2.1) return grenze(f, KOPF.max); }   // hinter sich: kein verdrehter Hals
  if (!schaut) return 0;
  const t = zeit / KOPF.runde + saat * 0.618, n = Math.floor(t), z = Math.sin((n + saat) * 12.9898) * 43758.5453, r = z - Math.floor(z);
  return t - n > 0.45 ? 0 : (r < 0.5 ? -1 : 1) * (0.5 + Math.abs(r - 0.5));   // knapp die halbe Zeit zur Seite, sonst geradeaus
}
export function kopfNach(e, soll, dt) { const k = e.kopf ?? 0; e.kopf = k + grenze((soll - k) * Math.min(1, dt * 6), KOPF.tempo * dt); return e.kopf; }

// 16.12. Wie oft wird die Körperhaltung eines Soldaten gerechnet (jedes n-te Bild)? d = Entfernung, vorn = Anteil in Blickrichtung (m, negativ = hinter dem Betrachter), fov = Öffnungswinkel in °:
// im Zielfernrohr zählt die scheinbare Entfernung. Der Ort läuft trotzdem jedes Bild mit.
export const HALTUNG_FERN = 45, HALTUNG_HINTEN = 12;
export function haltungTakt(d, vorn, fov = 60) { if (vorn < 0 && d > HALTUNG_HINTEN) return 4; return d * Math.tan(fov * Math.PI / 360) / Math.tan(Math.PI / 6) > HALTUNG_FERN ? 2 : 1; }
