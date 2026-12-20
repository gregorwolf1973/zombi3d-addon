// 0.71.0 Gefecht: Deckung suchen. Volle Deckung = von der Gefahr aus nicht zu sehen (Haus, hohe Hecke, Mauer), mit „Guckpunkt“ daneben, von dem aus man schießen kann;
// niedrige Deckung = Auto oder Baumstamm unmittelbar zwischen Platz und Gefahr (geduckt dahinter, zum Schießen aufstehen).
import { gangFrei } from './ki_gang.mjs';

const RINGE = [1.8, 3.5, 5.5, 8, 11, 14, 18, 23], WINKEL = 12, PRUEF_MAX = 48, RADIUS = 0.45, NIEDRIG_VOR = 1.8, ABSTAND_NEBEN = 1.5;
const GUCK = [0.8, 1.5, 2.4];
// 20.12. Gregor: „Soldaten sollen unter Beschuss Deckung in den Gräben suchen, außer es gibt einen Kampfstand oder eine Hauswand etc.; wenn es nichts gibt, dann natürlich in den Graben.“
// Rangfolge: 1) Kampfstand, 2) Haus/Mauer (volle Deckung; nur wenn nicht viel weiter als der Graben), 3) Grabenpunkt (Tiefe ≥ GRABEN_TIEFE), 4) Auto/Baum/Busch. Ohne Erdwerke (Geretsried) bleibt alles wie vorher.
export const GRABEN_R = 20, GRABEN_TIEFE = 1.0, GRABEN_SCHRITT = 3, GRABEN_PRUEF = 24, HAUS_VORSPRUNG = 8, DUCK_AUGE = 1.0, FEIND_AUGE = 1.55;
// Ist der Platz p (in Graben oder Kampfstand) vor der Gefahr verdeckt? Geduckt (Kopf DUCK_AUGE über der Sohle) gegen das Auge des Schützen, mit der Erdwerke-Sichtlinie (Wall, Wand, Brustwehr)
export function grabenGedeckt(k, gefahr, p) {
  const ew = k.erdwerke; if (!ew) return false;
  return ew.verdeckt({ x: gefahr.x, y: ew.flaeche(gefahr.x, gefahr.z).h + FEIND_AUGE, z: gefahr.z }, { x: p.x, y: ew.flaeche(p.x, p.z).h + DUCK_AUGE, z: p.z });
}
// 20.12. Gregor: Guckpunkt im Graben = nahe Grabenstelle (≤ GRABEN_GUCK m, auch Kampfstand/Grabenende), an der das stehende Auge die Gefahr über die Wallkante sieht; null = bleibt geduckt
export const GRABEN_GUCK = 6;
export function grabenGuck(k, gefahr, p) {
  const ew = k.erdwerke, eb = p.e ?? 0; if (!ew) return null;
  const a = { x: gefahr.x, y: ew.flaeche(gefahr.x, gefahr.z).h + FEIND_AUGE, z: gefahr.z };
  for (const c of grabenKandidaten(k, p, GRABEN_GUCK)) {
    if (Math.hypot(c.x - p.x, c.z - p.z) < 0.5 || (!c.stand && !ew.drin(c.x, c.z)) || k.blockiert(c.x, c.z, RADIUS, eb)) continue;
    if (ew.verdeckt(a, { x: c.x, y: ew.flaeche(c.x, c.z).h + FEIND_AUGE, z: c.z }) || !gangFrei(k, p.x, p.z, c.x, c.z, eb, 0)) continue;
    return { x: c.x, z: c.z, e: eb };
  }
  return null;
}
// Kampfstände und Grabenpunkte um z (bis r m), nahe zuerst: { x, z, stand }; nur Zellen des Erdwerke-Rasters, keine Vollsuche
function grabenKandidaten(k, z, r) {
  const ew = k.erdwerke; if (!ew?.T || (!ew.T.abschnitte.length && !ew.T.taschen.length)) return [];
  const Z = 8, R = ew.R, segs = new Set(), tas = new Set(), out = [];
  for (let i = Math.floor((z.x - r) / Z); i <= Math.floor((z.x + r) / Z); i++) for (let j = Math.floor((z.z - r) / Z); j <= Math.floor((z.z + r) / Z); j++) {
    const c = R.m.get(R.key(i, j)); if (!c) continue; for (const s of c.s) segs.add(s); for (const t of c.t) tas.add(t);
  }
  for (const t of tas) { const d = Math.hypot(t.x - z.x, t.z - z.z); if (d <= r) out.push({ x: t.x, z: t.z, stand: true, d }); }
  for (const s of segs) {
    const t0 = Math.max(0, Math.min(s.L, (z.x - s.a[0]) * s.u[0] + (z.z - s.a[1]) * s.u[1]));
    for (let q = 0; q <= s.L + 1e-6; q += GRABEN_SCHRITT) for (const t of q === 0 ? [t0] : [t0 + q, t0 - q]) {
      if (t < 0 || t > s.L) continue;
      const x = s.a[0] + s.u[0] * t, zz = s.a[1] + s.u[1] * t, d = Math.hypot(x - z.x, zz - z.z); if (d <= r) out.push({ x, z: zz, stand: false, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

// liegt unmittelbar vor p (zur Gefahr hin) ein großer Busch? Er hält keine Kugeln auf, verbirgt aber den Liegenden
export function hinterBusch(k, p, gefahr) {
  if (!k.buesche?.length) return false;
  const dx = gefahr.x - p.x, dz = gefahr.z - p.z, d = Math.hypot(dx, dz) || 1;
  return k.kreiseBei(p.x + dx / d * 0.9, p.z + dz / d * 0.9, 0.4, { baeumeFrei: true }).length > 0;
}
export function niedrigGedeckt(k, p, gefahr) {
  const dx = gefahr.x - p.x, dz = gefahr.z - p.z, d = Math.hypot(dx, dz); if (d < NIEDRIG_VOR + 1) return false;
  const x = p.x + dx / d * NIEDRIG_VOR, z = p.z + dz / d * NIEDRIG_VOR;
  return (k.baeume.length && k.baumStrahl(p.x, p.z, x, z) < 1) || (!!k.hind && k.hind.strahl(p.x, p.z, x, z) < 1) || hinterBusch(k, p, gefahr);
}
function guckpunkt(k, p, gefahr, eb) {
  const zu = Math.atan2(gefahr.x - p.x, gefahr.z - p.z);
  for (const d of GUCK) for (const s of [1, -1]) {
    const w = zu + s * Math.PI / 2, x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
    if (!k.blockiert(x, z, RADIUS, eb) && k.sichtfrei(x, z, gefahr.x, gefahr.z, eb, gefahr.e ?? 0) && gangFrei(k, p.x, p.z, x, z, eb, 0)) return { x, z, e: eb };
  }
  return null;
}
// o: { min, max: erlaubter Abstand zur Gefahr; wunsch: bevorzugter Abstand; radius: so weit weg vom eigenen Platz; voll: nur volle Deckung (Verstecken);
//      seite: -1/1 = auf dieser Seite umgehen; belegt: Plätze der Kameraden; neben: so viel Abstand (m) zu ihnen, 0.99.1 Bots: 5 m;
//      0.99.18 buesche: false = Büsche zählen nicht (Bots: Gregor „rennen gegen Büsche“ – ein Busch ist nur Sichtschutz, kein Laufziel);
//      20.12. graben: false = keine Gräben/Kampfstände, grabenR: so weit (m) werden sie gesucht (Beschuss: GRABEN_R) }
// Rückgabe { x, z, e, voll, guck, graben?, stand? } oder null
export function deckungSuchen(z, gefahr, k, rnd, o = {}) {
  const { min = 8, max = 80, wunsch = 30, radius = 14, voll = false, seite = 0, belegt = [], neben = ABSTAND_NEBEN, buesche = true, graben: graben_ = true, grabenR = Math.max(radius, 14) } = o, eb = z.ebene ?? 0;
  const zu = Math.atan2(gefahr.x - z.x, gefahr.z - z.z), kand = [];
  for (const r of RINGE) {
    if (r > radius) break;
    const dreh = rnd() * Math.PI;
    for (let i = 0; i < WINKEL; i++) {
      const w = dreh + i / WINKEL * Math.PI * 2, x = z.x + Math.sin(w) * r, zz = z.z + Math.cos(w) * r, dg = Math.hypot(gefahr.x - x, gefahr.z - zz);
      if (dg < min || dg > max) continue;
      kand.push({ x, z: zz, note: r * 0.8 + Math.abs(dg - wunsch) * 0.5 - (seite ? Math.sin(w - zu) * seite * r * 0.6 : 0) + rnd() });
    }
  }
  if (!voll && buesche) for (const b of k.kreiseBei(z.x, z.z, radius, { baeumeFrei: true })) {   // Plätze hinter großen Büschen
    const dg = Math.hypot(gefahr.x - b.x, gefahr.z - b.z) || 1, br = b.tief + Math.hypot(b.x - z.x, b.z - z.z) - radius, x = b.x - (gefahr.x - b.x) / dg * (br + 0.6), zz = b.z - (gefahr.z - b.z) / dg * (br + 0.6), g = Math.hypot(gefahr.x - x, gefahr.z - zz);
    if (g >= min && g <= max) kand.push({ x, z: zz, note: Math.hypot(x - z.x, zz - z.z) * 0.8 + Math.abs(g - wunsch) * 0.5 - 2 + rnd() });
  }
  kand.sort((a, b) => a.note - b.note);
  // 20.12. Gräben/Kampfstände (nur oben auf der Ebene 0 und nur mit Erdwerken): erst Kampfstand, dann Haus/Mauer, dann Graben, dann Auto/Baum/Busch
  let stand = null, graben = null;
  if (graben_ && !eb && k.erdwerke) {
    let g = 0;
    for (const c of grabenKandidaten(k, z, grabenR)) {
      if (g >= GRABEN_PRUEF || (stand && graben)) break;
      if (!c.stand && graben) continue;
      const dg = Math.hypot(gefahr.x - c.x, gefahr.z - c.z); if (dg < min || dg > max) continue;
      if (k.blockiert(c.x, c.z, RADIUS, eb) || belegt.some(b => Math.hypot(b.x - c.x, b.z - c.z) < neben)) continue;
      const ew = k.erdwerke; if (!c.stand && ew.boden(c.x, c.z) - ew.flaeche(c.x, c.z).h < GRABEN_TIEFE) continue;
      g++;
      if (!grabenGedeckt(k, gefahr, c) || !gangFrei(k, z.x, z.z, c.x, c.z, eb, 0)) continue;
      const p = { x: c.x, z: c.z, e: eb, voll: true, guck: null, graben: true, stand: c.stand, d: c.d };
      if (c.stand) stand ??= p; else if (!graben) { p.guck = grabenGuck(k, gefahr, p); graben = p; }
    }
    if (stand) return stand;
  }
  let n = 0, weich = null;
  for (const c of kand) {
    if (n >= PRUEF_MAX) break;
    if (k.blockiert(c.x, c.z, RADIUS, eb) || belegt.some(b => Math.hypot(b.x - c.x, b.z - c.z) < neben)) continue;
    n++;
    const zuSehen = k.sichtfrei(gefahr.x, gefahr.z, c.x, c.z, gefahr.e ?? 0, eb);
    if (zuSehen && (voll || !niedrigGedeckt(k, c, gefahr) || (!buesche && hinterBusch(k, c, gefahr)))) continue;
    if (!gangFrei(k, z.x, z.z, c.x, c.z, eb, 0)) continue;
    const p = { x: c.x, z: c.z, e: eb, voll: !zuSehen, guck: null, busch: zuSehen && hinterBusch(k, c, gefahr) };
    if (!zuSehen && !voll) { p.guck = guckpunkt(k, p, gefahr, eb); if (!p.guck) continue; }
    if (!graben) return p;   // ohne Graben in der Nähe wie bisher
    if (zuSehen) { weich ??= p; continue; }   // Auto/Baum/Busch: erst nach dem Graben
    return Math.hypot(p.x - z.x, p.z - z.z) <= graben.d + HAUS_VORSPRUNG ? p : graben;   // Haus/Mauer, außer es liegt viel weiter weg als der Graben
  }
  return graben ?? weich;
}
