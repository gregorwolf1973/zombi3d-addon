// Gegenstände am Boden (weggeworfen oder übrig): sichtbar für alle, aufhebbar durch jeden. Gregor 8.12.: Fundstücke bleiben liegen (kein Verfall mehr);
// nur Schein und Ring verschwinden nach BODEN_SCHEIN s (Client, Alter wird mitgeschickt). Gegen endloses Anwachsen: ab BODEN_MAX Stück weicht das älteste.
// Nachrichten: 'bd' [id, itemId, n, x cm, z cm, mag?] (neu), 'bd-' id (weg); beim Beitritt 'bdAlle' (Liste). Kein Sichtfilter: wenige, kleine Nachrichten.
import { BODEN_REICHWEITE } from '../gemeinsam/gegenstaende.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';

export const BODEN_MAX = 400;

export class Boden {
  constructor(senden) { this.liste = new Map(); this.nr = 0; this.senden = senden; }   // senden(art, daten): an alle
  zeile(b) { return [b.id, b.item.id, b.item.n, zuCm(b.x), zuCm(b.z), b.item.mag ?? null, b.e ?? 0, Math.round(b.alt)]; }   // [id, item, n, x, z, mag|null, ebene, Alter s]
  legeHin(item, x, z, e = 0) { const b = { id: ++this.nr, item: { ...item }, x, z, e, t: Infinity, alt: 0 }; this.liste.set(b.id, b); this.senden('bd', this.zeile(b)); return b; }
  alle() { return [...this.liste.values()].map(b => this.zeile(b)); }
  naechster(x, z, r = BODEN_REICHWEITE) {
    let best = null, bd = r;
    for (const b of this.liste.values()) { const d = Math.hypot(b.x - x, b.z - z); if (d <= bd) { bd = d; best = b; } }
    return best;
  }
  entferne(id) { if (this.liste.delete(id)) this.senden('bd-', id); }
  schritt(dt) {
    for (const b of this.liste.values()) { b.alt += dt; if ((b.t -= dt) <= 0) this.entferne(b.id); }   // b.t: nur noch, wenn jemand eine Frist setzt
    if (this.liste.size > BODEN_MAX) { let alt = null; for (const b of this.liste.values()) if (!b.fest && (!alt || b.alt > alt.alt)) alt = b; if (alt) this.entferne(alt.id); }
  }
}
