// Lagerhallen im Gewerbegebiet (P7): offene Halle mit Deckung – Kistenstapel, Regale (durchsuchbar), Paletten, Fässer in lockeren Reihen mit
// Gassen von mindestens 1,2 m; vor dem Tor bleibt Platz. Was nicht passt, bleibt weg; danach prüft innenmoebel.mjs die Erreichbarkeit.
const SORTEN = ['kistenstapel', 'kistenstapel', 'kistenstapel', 'lagerregal', 'lagerregal', 'fass', 'bretterstapel', 'lagerkiste_klein', 'lagerpalette'];
const REGALE_MAX = 8, GASSE = 1.2, TOR_FREI = 4.5;

export function lagerhalle({ plan, rnd, gestellt, gueltig, eintragen }) {
  const ht = plan.tueren.find(t => t.haus); if (!ht) return;
  const ix = -ht.nx, iz = -ht.nz, wIn = Math.atan2(ix, iz), tiefe = Math.hypot(plan.bbox[2] - plan.bbox[0], plan.bbox[3] - plan.bbox[1]);
  const max = Math.min(48, Math.round(plan.raeume[0].flaeche / 11));
  let regale = 0, zahl = 0;
  const stelle = (art, x, z, w) => { if (!gueltig(art, x, z, w, 0, 0, GASSE)) return null; zahl++; return eintragen(art, 0, { x, z, w }); };
  for (let n = 0, v = 0; n < 3 && v < 150; v++) { const d = tiefe * (0.2 + rnd() * 0.6), a = (rnd() - 0.5) * tiefe; if (stelle('versteckschrank', ht.x + ix * d - iz * a, ht.z + iz * d + ix * a, wIn + Math.floor(rnd() * 4) * Math.PI / 2)) n++; }   // Spinde zum Verstecken
  for (let v = 0; v < 300 && regale < 4; v++) { const d = tiefe * (0.15 + rnd() * 0.75), a = (rnd() - 0.5) * tiefe; if (stelle('lagerregal', ht.x + ix * d - iz * a, ht.z + iz * d + ix * a, wIn + Math.floor(rnd() * 4) * Math.PI / 2)) regale++; }   // einige Regale immer
  // Büroecke weit hinten
  for (let v = 0; v < 60; v++) { const d = tiefe * (0.35 + rnd() * 0.5), a = (rnd() - 0.5) * tiefe; if (stelle('schreibtisch', ht.x + ix * d - iz * a, ht.z + iz * d + ix * a, wIn + Math.floor(rnd() * 4) * Math.PI / 2)) break; }
  for (let d = TOR_FREI; d < tiefe && zahl < max; d += 3.3) for (let a = -tiefe / 2; a < tiefe / 2 && zahl < max; a += 3.1) {
    if (rnd() < 0.3) continue;   // offene Stellen
    let art = SORTEN[Math.floor(rnd() * SORTEN.length)]; if (art === 'lagerregal' && regale >= REGALE_MAX) art = 'kistenstapel';
    const dd = d + (rnd() - 0.5) * 1.2, aa = a + (rnd() - 0.5) * 1.2, x = ht.x + ix * dd - iz * aa, z = ht.z + iz * dd + ix * aa;
    const g = stelle(art, x, z, wIn + (rnd() < 0.5 ? 0 : Math.PI / 2) + (art === 'lagerregal' ? 0 : (rnd() - 0.5) * 0.5));
    if (!g) continue;
    if (art === 'lagerregal') regale++;
    else if (art === 'kistenstapel' && rnd() < 0.7) gestellt.push({ art: 'kiste_oben', x: g.x, z: g.z, w: g.w + (rnd() - 0.5) * 0.8, y: 0.75, stk: null, raum: 0, deko: true });
    else if (art === 'lagerpalette') gestellt.push({ art: 'kiste_oben', x: g.x, z: g.z, w: g.w + (rnd() - 0.5) * 0.8, y: 0.15, stk: null, raum: 0, deko: true });
  }
}

// Läden, Märkte, Tankstellen, Apotheken … (0.37.0): dieselbe Halle (ein Raum, Tor als Haustür), aber mit dichten Regalreihen quer zum Eingang, einer Theke (Schreibtisch)
// nahe der Tür und einigen Kühlschränken; Gassen mindestens 1,2 m. plan.thema = Art des Ortes (gemeinsam/orte.mjs)
export function ladenhalle({ plan, rnd, gestellt, gueltig, eintragen }) {
  const ht = plan.tueren.find(t => t.haus); if (!ht) return;
  const ix = -ht.nx, iz = -ht.nz, wIn = Math.atan2(ix, iz), tiefe = Math.hypot(plan.bbox[2] - plan.bbox[0], plan.bbox[3] - plan.bbox[1]);
  const max = Math.min(36, Math.round(plan.raeume[0].flaeche / 14)), kuehl = plan.thema === 'markt' || plan.thema === 'getraenke' || plan.thema === 'tankstelle' || plan.thema === 'laden';
  let zahl = 0;
  const stelle = (art, d, a, w) => { const x = ht.x + ix * d - iz * a, z = ht.z + iz * d + ix * a; if (!gueltig(art, x, z, w, 0, 0, GASSE)) return null; zahl++; return eintragen(art, 0, { x, z, w }); };
  for (let v = 0; v < 40; v++) { const a = (rnd() - 0.5) * Math.min(8, tiefe * 0.5); if (stelle('schreibtisch', 2.4 + rnd() * 1.2, a, wIn + Math.PI / 2)) break; }   // Theke
  if (kuehl) for (let n = 0, v = 0; n < 2 && v < 80; v++) { const d = tiefe * (0.6 + rnd() * 0.3), a = (rnd() - 0.5) * tiefe * 0.8; if (stelle('kuehlschrank', d, a, wIn + Math.PI)) n++; }
  for (let d = TOR_FREI + 0.5; d < tiefe - 1 && zahl < max; d += 3.2) for (let a = -tiefe / 2; a < tiefe / 2 && zahl < max; a += 1.9) {   // Regale in Reihen quer zum Eingang
    if (rnd() < 0.25) continue;
    const g = stelle('ladenregal', d + (rnd() - 0.5) * 0.3, a + (rnd() - 0.5) * 0.2, wIn + Math.PI / 2);
    if (g && rnd() < 0.25) gestellt.push({ art: 'karton_leer', x: g.x, z: g.z, w: g.w, y: 1.9, stk: null, raum: 0, deko: true });
  }
  for (let v = 0, n = 0; n < 4 && v < 120; v++) { const d = tiefe * (0.2 + rnd() * 0.6), a = (rnd() - 0.5) * tiefe; if (stelle(rnd() < 0.5 ? 'kistenstapel' : 'lagerpalette', d, a, wIn + Math.floor(rnd() * 2) * Math.PI / 2)) n++; }
}
