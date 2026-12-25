// 24.12.2026 LVL3 Kertsch: Hinweise am Treppenhaus der Hochhäuser (gemeinsam/hochdach.mjs, Ablauf server/hochdach.mjs) – Wegweiser auf dem Dach und das Angebot für E
// Auf dem Dach steht immer angeschrieben, wo es hinuntergeht: Entfernung und Pfeil zur Tür, bezogen auf die Blickrichtung (rad, 0 = +z, π/2 = +x)
const PFEIL = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'];
export const pfeilZu = (dx, dz, blick) => PFEIL[((Math.round((Math.atan2(dx, dz) - blick) / (Math.PI / 4)) % 8) + 8) % 8];
export function hochdachWeg(H, v, blick) {
  const a = H?.ausgang(v); if (!a) return null; const m = Math.max(1, Math.round(a.m)), f = pfeilZu(a.p.x - v.x, a.p.z - v.z, blick);
  return `${f} Treppenhaus nach unten: ${m} m`;
}
// E an der Tür zum Treppenhaus
// hinauf nur mit Blick zur Tür (blick = Blickrichtung): E gehört dort sonst Kisten und Zimmertüren (Gregor, 24.12.: „irgendwie bin ich auf ein Dach gekommen“)
export function hochdachAngebot(H, v, netz, blick = null) {
  const t = H?.tuerBei(v); if (t?.was === 'hinauf' && blick != null) { const T = t.D.tuer, dx = T.x - v.x, dz = T.z - v.z, L = Math.hypot(dx, dz); if (L > 0.3 && (Math.sin(blick) * dx + Math.cos(blick) * dz) / L < 0.6) return null; }
  return t ? { hinweis: t.was === 'hinauf' ? 'E: Treppenhaus – hinauf aufs Dach' : 'E: Treppenhaus – hinunter ins Haus', tun: () => netz.senden2('hochdach') } : null;
}
