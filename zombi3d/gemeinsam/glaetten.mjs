// 0.64.0 Weiche Darstellung von Zombies und Menschen: Der Server dreht Figuren teils sprunghaft und lässt sie für einen Augenblick stocken.
// Angezeigt wird die Blickrichtung nachgeführt, und „stehen“ gilt erst, wenn es kurz anhält.
export const DREH_SCHNELL = 12, DREH_MAX = 8;   // 1/s Nachführung; höchstens rad/s
export function drehen(alt, ziel, dt) {
  if (alt == null) return ziel;
  const d = Math.atan2(Math.sin(ziel - alt), Math.cos(ziel - alt)), grenze = DREH_MAX * dt;
  const neu = alt + Math.max(-grenze, Math.min(grenze, d * (1 - Math.exp(-DREH_SCHNELL * dt))));
  return Math.atan2(Math.sin(neu), Math.cos(neu));
}
export const STEHEN_AB = 0.25;   // s
// o merkt sich den Zustand; stehen = Nummer der Steh-Bewegung, laufen = Nummern der Gehbewegungen
export function ruhigeAnim(o, anim, dt, stehen = 0, laufen = [1, 2]) {
  if (anim === stehen && laufen.includes(o.zeigt) && (o.stehT = (o.stehT ?? 0) + dt) < STEHEN_AB) return o.zeigt;
  if (anim !== stehen) o.stehT = 0;
  return (o.zeigt = anim);
}
