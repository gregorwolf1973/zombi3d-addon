// Verstecke in den Häusern (P7): Orte aus den Hausplänen (innen.json: plan.verstecke bzw. plan.og.verstecke), Server und Client rechnen dieselbe Liste.
// x, z = Stelle davor, an der man hinein- und herauskommt (dort sieht auch ein suchender Zombie nach); mx, mz = Mitte des Möbels.
export const VERSTECK_REICH = 1.1;   // m: so nah an der Stelle davor
export const VERSTECK_ARTEN = { schrank: { hinweis: 'E: Im Schrank verstecken', name: 'Schrank' }, bett: { hinweis: 'E: Unters Bett kriechen', name: 'Bett' } };

export function versteckListe(innen) {
  if (!innen) return [];
  return innen.haeuser.flatMap((h, k) => [[h.plan.verstecke ?? [], 0, ''], [h.plan.og?.verstecke ?? [], 1, 'o']]
    .flatMap(([liste, ebene, o]) => liste.map((v, i) => ({ id: `v${h.nr}${o}_${i}`, x: v.x, z: v.z, mx: v.mx, mz: v.mz, art: v.art, ebene, haus: k }))));
}
export function naechstesVersteck(liste, x, z, ebene = 0, r = VERSTECK_REICH) {
  let best = null, bd = r;
  for (const v of liste) { if (v.ebene !== ebene || Math.abs(v.x - x) > bd || Math.abs(v.z - z) > bd) continue; const d = Math.hypot(v.x - x, v.z - z); if (d <= bd) { bd = d; best = v; } }
  return best;
}
