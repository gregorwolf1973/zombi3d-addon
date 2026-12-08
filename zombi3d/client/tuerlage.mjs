// Lage des gezeichneten Haustürblatts: das eingebackene Türmodell (haeuser_inst.bin) am Plan-Türpunkt, sonst der Plan-Türpunkt selbst.
// Rein rechnerisch (ohne three), damit tests/tuerlage.test.mjs sie prüft. d = Plan-Haustür { x, z, nx, nz }, baked = Liste der eingebackenen Türen { x, z, yaw, farbe? }.
export function tuerLage(d, baked, yf = 0, grenze = 0.6) {
  let b = null, bd = Infinity;
  for (const a of baked) { const e = Math.hypot(a.x - d.x, a.z - d.z); if (e < bd) { bd = e; b = a; } }
  if (b && bd < grenze) return b;   // nächste Tür weiter weg gehört zum Nachbarhaus (Kirche u. a. haben kein eingebackenes Modell)
  return { x: d.x, y: yf, z: d.z, yaw: Math.atan2(d.nx, d.nz), farbe: b?.farbe ?? [0.5, 0.35, 0.25] };
}
