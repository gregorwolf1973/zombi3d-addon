// Bots und Sprungangriff (P6): Setzt ein Zombie zum Sprung auf einen Bot an, tritt der Bot kurz vor dem Absprung zur Seite (wie ein aufmerksamer Mensch,
// mit etwas Reaktionszeit). Läuft je Tick zwischen Denken und Handeln (server/bots.mjs) und überschreibt solange das Gehziel.
import { SPRUNG_SPERRE, SPRUNG_FLUG, SPRUNG_MAX } from './ki_sprung.mjs';

export const AUSWEICH_VOR = 0.12;   // s: so lange vor dem Festlegen der Landestelle läuft er los (Streuung: Reaktionszeit)
const SEITE = 3, WEIT = SPRUNG_MAX + 2;

export function sprungAusweichen(raum, sid, l, b) {
  const zeit = raum.bots.zeit;
  if (b.sprungWeg) { if (zeit < b.sprungWeg.bis) { b.tun = b.sprungWeg.tun; return true; } b.sprungWeg = null; }
  for (const z of raum.zombies.liste.values()) {
    const s = z.sprung; if (!s || z.tot || s.ziel !== sid || Math.hypot(z.x - l.x, z.z - l.z) > WEIT) continue;
    s.reaktion ??= AUSWEICH_VOR * Math.random();
    if (!s.flug && s.t > SPRUNG_SPERRE + s.reaktion) continue;   // noch nicht: zu früh gelaufen, folgt ihm der Zombie mit dem Blick
    const k = raum.welt.kollision, eb = l.ebene ?? 0, w = Math.atan2(l.x - z.x, l.z - z.z), erst = b.nr % 2 ? 1 : -1;
    for (const dreh of [Math.PI / 2, 2.2, 0.8, 0]) for (const seite of [erst, -erst]) {   // quer zur Sprungbahn, sonst schräg zurück oder nach vorn
      const a = w + dreh * seite, p = { x: l.x + Math.sin(a) * SEITE, z: l.z + Math.cos(a) * SEITE, ebene: eb };
      if (k.blockiert(p.x, p.z, 0.4, eb) || !k.sichtfreiBreit(l.x, l.z, p.x, p.z, 0.3, eb)) continue;
      b.sprungWeg = { bis: zeit + s.t + (s.flug ? 0.1 : SPRUNG_FLUG + 0.1), tun: { key: 'sprung', ziel: p, halt: 0.2, rennen: true } };
      b.tun = b.sprungWeg.tun; return true;
    }
  }
  return false;
}
