// 0.71.0 Gefecht: Deckung suchen. Volle Deckung = von der Gefahr aus nicht zu sehen (Haus, hohe Hecke, Mauer), mit „Guckpunkt“ daneben, von dem aus man schießen kann;
// niedrige Deckung = Auto oder Baumstamm unmittelbar zwischen Platz und Gefahr (geduckt dahinter, zum Schießen aufstehen).
import { gangFrei } from './ki_gang.mjs';

const RINGE = [1.8, 3.5, 5.5, 8, 11, 14, 18, 23], WINKEL = 12, PRUEF_MAX = 48, RADIUS = 0.45, NIEDRIG_VOR = 1.8, ABSTAND_NEBEN = 1.5;
const GUCK = [0.8, 1.5, 2.4];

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
//      0.99.18 buesche: false = Büsche zählen nicht (Bots: Gregor „rennen gegen Büsche“ – ein Busch ist nur Sichtschutz, kein Laufziel) }
// Rückgabe { x, z, e, voll, guck } oder null
export function deckungSuchen(z, gefahr, k, rnd, o = {}) {
  const { min = 8, max = 80, wunsch = 30, radius = 14, voll = false, seite = 0, belegt = [], neben = ABSTAND_NEBEN, buesche = true } = o, eb = z.ebene ?? 0;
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
  let n = 0;
  for (const c of kand) {
    if (n >= PRUEF_MAX) break;
    if (k.blockiert(c.x, c.z, RADIUS, eb) || belegt.some(b => Math.hypot(b.x - c.x, b.z - c.z) < neben)) continue;
    n++;
    const zuSehen = k.sichtfrei(gefahr.x, gefahr.z, c.x, c.z, gefahr.e ?? 0, eb);
    if (zuSehen && (voll || !niedrigGedeckt(k, c, gefahr) || (!buesche && hinterBusch(k, c, gefahr)))) continue;
    if (!gangFrei(k, z.x, z.z, c.x, c.z, eb, 0)) continue;
    const p = { x: c.x, z: c.z, e: eb, voll: !zuSehen, guck: null, busch: zuSehen && hinterBusch(k, c, gefahr) };
    if (!zuSehen && !voll) { p.guck = guckpunkt(k, p, gefahr, eb); if (!p.guck) continue; }
    return p;
  }
  return null;
}
