// Zombies steigen durch die Fenster des Safehouse: offen oder zerbrochen und nicht vernagelt. Je Fenster immer nur einer; er steigt in `klettern` Sekunden von
// draußen nach drinnen (oder umgekehrt), geduckt über die Brüstung. Wird er dabei getroffen oder vernagelt jemand das Fenster, fällt er auf die Seite zurück,
// auf der er sich gerade befindet. Innen.lenken liefert dafür { kletter: Id }, kletterVersuchen beginnt, sobald er nah genug davor steht.
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { barrSeite } from '../gemeinsam/barrikade.mjs';

export const KLETTER_ZOMBIE = 2.2;     // s (Vorgabe, Verwaltung: Barrikaden)
export const KLETTER_NAH = 1.15;       // m vor der Wandebene: ab hier steigt er ein
const KRIECHER_LANGSAM = 1.7;

// Landestelle auf der anderen Seite des Fensters d (frei von Wänden und Möbeln) oder null; s = Seite, auf der der Zombie steht (+1 draußen)
export function landeplatz(kollision, d, s) {
  for (const weg of [0.75, 1.0, 0.6, 1.35]) for (const quer of [0, 0.35, -0.35, 0.7, -0.7]) {
    const x = d.x - s * d.nx * weg - d.nz * quer, z = d.z - s * d.nz * weg + d.nx * quer;
    const ix = d.x - s * d.nx * 0.3, iz = d.z - s * d.nz * 0.3;   // dicht hinter dem Fenster
    if (!kollision.blockiert(x, z, ZOMBIE_RADIUS, 0) && kollision.sichtfrei(ix, iz, x, z, 0)) return { x, z };   // nie hinter einer weiteren Wand
  }
  return null;
}

export function kletterVersuchen(z, id, ctx) {
  const d = ctx.innen?.zugangNach(id);   // 0.99.58 auch zerschossene Fenster gewöhnlicher Häuser
  if (!d || z.kletter || z.liegt || z.taumelT > 0 || (z.ebene ?? 0) !== 0 || !ctx.innen.fensterFrei(d)) return false;
  const dx = z.x - d.x, dz = z.z - d.z;
  if (Math.abs(dx * d.nx + dz * d.nz) > KLETTER_NAH || Math.abs(-dx * d.nz + dz * d.nx) > d.b / 2) return false;
  z.zugang = d.id;
  for (const o of ctx.alle()) if (o !== z && !o.tot && o.kletter?.id === d.id) { z.anim = 0; return false; }   // einer nach dem anderen
  const nach = landeplatz(ctx.kollision, d, barrSeite(d, z.x, z.z)); if (!nach) return false;
  const dauer = (ctx.barr?.klettern ?? KLETTER_ZOMBIE) * (z.kriecht ? KRIECHER_LANGSAM : 1);
  z.kletter = { id: d.id, t: 0, dauer, von: { x: z.x, z: z.z }, mitte: { x: d.x, z: d.z }, nach, d };
  z.blick = Math.atan2(d.x - z.x, d.z - z.z); z.angriffT = 0; z.wirkT = 0;
  return true;
}

export function kletterSchritt(z, ctx, dt) {
  const k = z.kletter; z.zugang = k.id;
  if (k.d.barr > 0) { kletterAbbrechen(z); z.anim = 0; return; }
  k.t += dt;
  const f = Math.min(1, k.t / k.dauer), [a, b, u] = f < 0.5 ? [k.von, k.mitte, f * 2] : [k.mitte, k.nach, f * 2 - 1];
  z.x = a.x + (b.x - a.x) * u; z.z = a.z + (b.z - a.z) * u; z.anim = 1; z.geduckt = true; z.zustand = 'klettern';
  if (f >= 1) { z.kletter = null; nachEinstieg(z, ctx); }
}

// Nach dem Steigen: alter Wege-Zustand von draußen (Klemmen vor der Brüstung setzt Umweg-Zeit, Pfadzwang, Ausweichwinkel, Geradeaus-Gedächtnis) gilt drinnen nicht mehr –
// sonst folgt er noch Sekunden dem Raumgraph-Pfad an der Wand entlang. Ziel bleibt; Blick geradewegs zu Ziel bzw. letzter Stelle, sonst kurz umsehen (sucheT)
function nachEinstieg(z, ctx) {
  z.umwegT = 0; z.umwegN = 0; z.klemmT = 0; z.pfZwang = 0; z.umgehT = 0; z.umgehW = 0; z.gang = null; z.platz = null; z.haengtN = 0; z.kletterWunsch = null; z.geduckt = false;
  const p = z.ziel != null ? ctx.spieler?.get?.(z.ziel) : null, ort = p ?? z.zuletzt ?? z.punkt;
  if (ort) z.blick = Math.atan2(ort.x - z.x, ort.z - z.z); else if (!(z.sucheT > 0)) z.sucheT = 1 + (ctx.rnd?.() ?? 0.5) * 1.5;
}

// Abbruch (Treffer, Tod, Bretter): vor der Mitte zurück an den Ausgangspunkt, danach ist er schon drüben
export function kletterAbbrechen(z) {
  const k = z.kletter; if (!k) return;
  const p = k.t / k.dauer < 0.5 ? k.von : k.nach; z.x = p.x; z.z = p.z; z.kletter = null; z.geduckt = false;
}
