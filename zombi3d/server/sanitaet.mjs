// Sanitätsstelle (gemeinsam/sanitaet.mjs): Platz beim ersten Schritt im Krieg suchen, an die Clients schicken ('san' [x, z in cm, w in mrad] oder []),
// verwundete Bundeswehr-Spieler und -Bots in der Nähe versorgen.
import { SAN, sanPlatz, sanHindernisse, sanLaenge } from '../gemeinsam/sanitaet.mjs';
import { SPIELER_LP } from '../gemeinsam/regeln.mjs';

export class SanitaetSystem {
  constructor(raum) { this.raum = raum; this.platz = undefined; this.zeit = 0; }
  aufbauen() {
    const r = this.raum, w = r.welt, k = w.kollision;
    this.platz = r.einst.spielart === 'gefecht' ? sanPlatz({ strassen: w.strassen, start: w.start[0], frei: (x, z, rad) => !k.blockiert(x, z, rad) && (w.innen?.hausAn(x, z) ?? -1) < 0 && (!k.grenze || k.grenze.innen(x, z)) }) : null;
    k.setzeSan?.(sanHindernisse(this.platz)); r.broadcast?.('san', this.nachricht());
  }
  nachricht() { const p = this.platz; return p ? [Math.round(p.x * 100), Math.round(p.z * 100), Math.round(p.w * 1000)] : []; }
  beitritt(client) { if (this.platz === undefined) this.aufbauen(); client.send('san', this.nachricht()); }
  schritt(dt) {
    this.zeit += dt; if (this.platz === undefined) this.aufbauen();
    const p = this.platz; if (!p) return;
    const halb = sanLaenge() / 2, mx = p.x + Math.sin(p.w) * (halb - 2.75), mz = p.z + Math.cos(p.w) * (halb - 2.75);   // Mitte von Wagen und Bettenreihe
    for (const [id, l] of this.raum.lauf) {
      if (l.unten || (l.seite ?? 'bw') !== 'bw' || l.lp >= SPIELER_LP || Math.hypot(l.x - mx, l.z - mz) > halb + SAN.heilR) continue;
      l.lp = Math.min(SPIELER_LP, l.lp + SAN.heilLp * dt);
      if (!l.bot && this.zeit >= (l.sanAb ?? 0)) { l.sanAb = this.zeit + 90; this.raum.clientSenden?.(id, 'meldung', 'Sanitätsstelle: Du wirst versorgt.'); }
    }
  }
  neuStart() { this.platz = undefined; }
}
