// 0.99.50 (Punkt 6b Stufe 1): Spieler klettern durch zerschossene Erdgeschossfenster (gemeinsam/kletterfenster.mjs). Client → Server 'fklettern' (Fenster-Id);
// der Client hat geprüft, dass die Scheibe kaputt ist (nur er kennt alle zersprungenen Scheiben). Hier: Ort, Ebene, freier Platz drüben; dann die Aktion 'klettern'
// (Dauer wie an der Barrikade, Text „Klettere hinüber …“), am Ende steht man auf der anderen Seite (server/m3.mjs aktionFertig).
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { kletterFenster, naechstesFenster, fensterZiel } from '../gemeinsam/kletterfenster.mjs';
import { KLETTER_DAUER } from '../gemeinsam/barrikade.mjs';
import { aktionStarten } from './aktionen.mjs';

export const KFK_JE = 60, KFK_MAX = 20000;

export class FensterKlettern {
  constructor(raum) {
    this.raum = raum; this.innen = raum.welt.innen; this.liste = kletterFenster(this.innen);
    raum.onMessage('fklettern', (c, id) => { if (!this.starten(c.sessionId, id) && typeof id === 'string') c.send('meldung', 'Hier kommst du nicht durch – drinnen ist kein Platz.'); });
    // 0.99.58 (Stufe 2): Die Clients melden zerschossene Kletterfenster in ihrer Nähe ('kfk', Ids); daraus werden Eingänge für Bots und Zombies (Innen.fensterOeffnen)
    this.nachId = new Map(); for (const l of this.liste.values()) for (const f of l) this.nachId.set(f.id, f);
    this.offen = new Set();
    raum.onMessage('kfk', (c, l) => this.melden(l));
  }
  melden(l) {
    if (!Array.isArray(l)) return 0;
    let n = 0;
    for (const id of l.slice(0, KFK_JE)) {
      const f = typeof id === 'string' ? this.nachId.get(id) : null; if (!f || this.offen.has(id) || this.offen.size >= KFK_MAX) continue;
      this.offen.add(id);
      const frei = this.freiFuer(f);   // nur, wenn man auf beiden Seiten landen kann (sonst stünden Bots und Zombies ewig davor)
      if (!fensterZiel(f, f.x - f.nx, f.z - f.nz, frei) || !fensterZiel(f, f.x + f.nx, f.z + f.nz, frei)) continue;
      if (this.innen.fensterOeffnen(f)) n++;
    }
    return n;
  }
  neuStart() { this.offen.clear(); this.innen?.fensterAlleZu(); }
  fenster(l, id) { const f = naechstesFenster(this.innen, this.liste, l.x, l.z, l.ebene ?? 0); return f && f.id === id ? f : null; }
  // drinnen im selben Haus und auf dem Hausboden (9.12. Gregor: „Boden auf der Unterkante des Fensters, komme nicht mehr raus“ – Landeplatz lag auf der Treppe oder am Rand außerhalb des Grundrisses), draußen in keinem Haus
  freiFuer = f => (x, z, rein) => !this.raum.welt.kollision.blockiert(x, z, 0.4, 0) && this.innen.hausAn(x, z) === (rein ? f.hk : -1) && (!rein || Math.abs(this.innen.boden(x, z, -1e4, 0) - f.yf) < 0.05);
  starten(sid, id) {
    const l = this.raum.lauf.get(sid); if (!l || typeof id !== 'string' || l.unten || l.aufT > 0 || l.aktion || l.fz != null || l.versteckt) return false;
    const f = this.fenster(l, id), nach = f && fensterZiel(f, l.x, l.z, this.freiFuer(f)); if (!nach) return false;
    return aktionStarten(this.raum, sid, 'klettern', KLETTER_DAUER * (1 - vt(this.raum.lauf.get(sid)?.vt, 'hk', 'tuer')), { kf: f.id, nach });
  }
  drueber(sid, id) {
    const l = this.raum.lauf.get(sid), f = l && this.fenster(l, id); if (!f) return false;
    const p = fensterZiel(f, l.x, l.z, this.freiFuer(f)); if (!p) return false;
    l.x = p.x; l.z = p.z; l.queue.length = 0;
    return true;
  }
}
