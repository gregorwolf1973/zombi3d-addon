// Startplätze. Das Safehouse ist die Kirche (Halle mit Lager, Plan aus innen.json: plan.lager = { start, kiste }): Spieler starten im Innern hinter der Barrikaden-Schikane.
// Ohne Hallenplan (Welt ohne innen.json) Rückfall: Straße vor dem Safehouse (aus haeuser_info.json "start"), verteilt entlang der Straße.
export const lagerVon = innen => innen?.haeuser.find(h => h.plan.lager)?.plan.lager ?? null;

export function startplaetze(start, kollision, baeume, anzahl = 10) {
  let rx = start.rx, rz = start.rz; const l = Math.hypot(rx, rz); rx /= l; rz /= l;
  if ((-rz * (start.hx - start.sx) + rx * (start.hz - start.sz)) < 0) { rx = -rx; rz = -rz; }   // Haus liegt links der Blickrichtung
  const blick = Math.atan2(rx, rz);   // Figur schaut entlang der Straße
  const aus = [];
  for (let k = 0; aus.length < anzahl && k < 80; k++) {
    const ds = Math.ceil(k / 2) * 2.2 * (k % 2 ? 1 : -1), da = ((k >> 1) % 3 - 1) * 1.2;   // vor/zurück entlang der Straße, quer versetzt
    const x = start.sx + rx * ds - rz * da, z = start.sz + rz * ds + rx * da;
    if (kollision.blockiert(x, z, 0.6) || baeume.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 1.5)) continue;
    aus.push({ x, z, blick });
  }
  if (!aus.length) aus.push({ x: start.sx, z: start.sz, blick });
  return aus;
}
