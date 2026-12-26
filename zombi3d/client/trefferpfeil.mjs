// Winkel (Grad, im Uhrzeigersinn, 0 = geradeaus) zum Punkt (x, z) von (hx, hz) bei Blickrichtung (bx, bz) – wie fahrklient.mjs richtungsPfeil.
// Der Trefferpfeil selbst (14.12.) steckt seit dem 26.12. in client/schuetzenmarke.mjs (Rahmen um den Schützen und Keil je Schütze).
export function pfeilWinkel(hx, hz, bx, bz, x, z) {
  const dx = x - hx, dz = z - hz, l = Math.hypot(bx, bz) || 1, fx = bx / l, fz = bz / l;
  return Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) * 180 / Math.PI;
}
