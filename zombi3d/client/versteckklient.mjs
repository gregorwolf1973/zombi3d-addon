// Verstecke im Client (P7): nächstes Versteck für den E-Hinweis, Blick durch den Spalt solange man versteckt ist, Handy-Knopf „Raus“.
// Ob man versteckt ist, sagt der Server (flags Bit 4); die Orte kommen aus den Hausplänen (gemeinsam/versteckorte.mjs).
import { versteckListe, naechstesVersteck, VERSTECK_ARTEN } from '../gemeinsam/versteckorte.mjs';

export class VersteckKlient {
  constructor({ netz, innen }) {
    this.netz = netz; this.liste = versteckListe(innen); this.war = false;
    innen?.beiNeu.push(() => { this.liste = versteckListe(innen); });   // 0.37.0: Häuser werden nachgeladen
    this.blick = document.getElementById('versteckblick');
  }
  get drin() { return !!((this.netz.ich?.flags ?? 0) & 16); }
  naechstes(v) { return naechstesVersteck(this.liste, v.x, v.z, v.ebene ?? 0); }
  hinweis(o) { return VERSTECK_ARTEN[o.art].hinweis; }
  betreten(o) { this.netz.senden2('verstecken', o.id); }
  verlassen() { this.netz.senden2('verstecken'); }
  aktualisieren() {
    const d = this.drin; if (d === this.war) return;
    this.war = d; this.blick.hidden = !d;
    const k = document.getElementById('t-e'); if (k) k.textContent = d ? 'Raus' : 'E';
  }
}
