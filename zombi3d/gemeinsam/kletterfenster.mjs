// 0.99.50 (Gregor, Punkt 6b Stufe 1): Spieler klettern durch zerschossene Erdgeschossfenster in gewöhnliche Häuser und wieder hinaus.
// Grundlage ist plan.fenster der Innenpläne (nur Erdgeschoss; x/z 0,45 m hinter der Fassade, nx/nz nach innen, y0/y1 über dem Boden). Ob eine Scheibe kaputt ist,
// weiß nur der Client (client/scheibenbruch.mjs: Schüsse, Druckwellen, Kriegsschaden): Er bietet das Klettern an und schickt 'fklettern' mit der Fenster-Id. Der Server
// (server/fensterklettern.mjs) prüft Haus, Abstand und einen freien Platz auf der anderen Seite. Safehouse-Fenster (plan.zugaenge) laufen weiter über die Barrikaden.
// 0.99.58 (Stufe 2): Bots und Zombies steigen hindurch, sobald ein Client das Fenster als kaputt meldet (server/fensterklettern.mjs, Innen.fensterOeffnen).
export const KF = { bruestung: 1.3, hoehe: 0.8, breite: 0.5, reich: 1.5, quer: 0.2, tiefe: 0.45, weg: [0.9, 1.2, 0.7, 1.4], rein: [0.55, 0.8, 0.4, 1.0, 1.3, 1.6], seitlich: [0, 0.3, -0.3, 0.6, -0.6] };   // 9.12. mehr Landeplätze (vorher fand jedes 7. Fenster drinnen keinen)   // weg/rein: m vor der Fassade bzw. hinter der Innenwandkante

// Fenster aller betretbaren Häuser (ohne Safehouse und Großhallen) → Map Haus-Index → Liste
export function kletterFenster(innen) {
  const aus = new Map();
  for (const h of innen?.haeuser ?? []) {
    const p = h.plan; if (!p?.fenster?.length || h.zugaenge || p.gross || !h.haustuer) continue;
    const l = [];
    p.fenster.forEach((f, i) => {
      if (f.y0 > KF.bruestung || f.y1 - f.y0 < KF.hoehe || f.b < KF.breite) return;
      l.push({ id: `${p.id}/${i}`, hk: h.k, x: f.x - f.nx * KF.tiefe, z: f.z - f.nz * KF.tiefe, nx: f.nx, nz: f.nz, b: f.b, y0: f.y0, y1: f.y1, yf: p.yf });
    });
    if (l.length) aus.set(h.k, l);
  }
  return aus;
}
// > 0: innen, < 0: draußen (Abstand zur Fassade)
export const fensterSeite = (f, x, z) => (x - f.x) * f.nx + (z - f.z) * f.nz;
// nächstes Fenster in Reichweite von (x, z) im Erdgeschoss oder null
export function naechstesFenster(innen, liste, x, z, eb = 0) {
  if (eb || !liste?.size) return null;
  let best = null, bd = KF.reich;
  for (const h of innen.nahe(x, z, KF.reich + 0.5)) for (const f of liste.get(h.k) ?? []) {
    const d = Math.abs(fensterSeite(f, x, z)), q = Math.abs(-(x - f.x) * f.nz + (z - f.z) * f.nx); if (q > f.b / 2 + KF.quer || d >= bd) continue;
    best = f; bd = d;
  }
  return best;
}
// Ankunftsplatz auf der anderen Seite (frei von Wänden und Möbeln) oder null; frei(x, z, rein) = nicht blockiert (rein: innen im Haus f.hk)
export function fensterZiel(f, x, z, frei) {
  const s = fensterSeite(f, x, z) > 0 ? -1 : 1;   // von innen nach draußen bzw. umgekehrt
  for (const w of s > 0 ? KF.rein : KF.weg) for (const q of KF.seitlich) {
    const t = s > 0 ? KF.tiefe + w : w, px = f.x + s * f.nx * t - f.nz * q, pz = f.z + s * f.nz * t + f.nx * q;
    if (frei(px, pz, s > 0)) return { x: px, z: pz };
  }
  return null;
}
