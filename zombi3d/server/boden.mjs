// Gegenstände am Boden (weggeworfen oder übrig): sichtbar für alle, aufhebbar durch jeden. Verfallen nach BODEN_DAUER (Vorbild: 3 Minuten).
// Nachrichten: 'bd' [id, itemId, n, x cm, z cm, mag?] (neu), 'bd-' id (weg); beim Beitritt 'bdAlle' (Liste). Kein Sichtfilter: wenige, kleine Nachrichten.
import { BODEN_DAUER, BODEN_REICHWEITE } from '../gemeinsam/gegenstaende.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';

export class Boden {
  constructor(senden) { this.liste = new Map(); this.nr = 0; this.senden = senden; }   // senden(art, daten): an alle
  zeile(b) { return [b.id, b.item.id, b.item.n, zuCm(b.x), zuCm(b.z), b.item.mag ?? null, b.e ?? 0]; }   // [id, item, n, x, z, mag|null, ebene]
  legeHin(item, x, z, e = 0) { const b = { id: ++this.nr, item: { ...item }, x, z, e, t: BODEN_DAUER }; this.liste.set(b.id, b); this.senden('bd', this.zeile(b)); return b; }
  alle() { return [...this.liste.values()].map(b => this.zeile(b)); }
  naechster(x, z, r = BODEN_REICHWEITE) {
    let best = null, bd = r;
    for (const b of this.liste.values()) { const d = Math.hypot(b.x - x, b.z - z); if (d <= bd) { bd = d; best = b; } }
    return best;
  }
  entferne(id) { if (this.liste.delete(id)) this.senden('bd-', id); }
  schritt(dt) { for (const b of this.liste.values()) if ((b.t -= dt) <= 0) this.entferne(b.id); }
}
