// Wache im Client (server/botwache.mjs): meldet dem Server nur „Fenster offen/zu“ (Nachricht 'fenster' 1/0), zeigt oben „Bot sichert“ bzw. die rote Fluchtwarnung
// (über allen Fenstern) und lässt die eigene Figur währenddessen dem Server folgen (netz.gefuehrt). Ein verdeckter Tab gilt als „zu“: dann greift wie sonst die
// Abwesend-Regel. Server → Client: 'wache' 0 aus | 1 sichert | 2 flieht | 3 weggelaufen.
export const WACHE_TEXT = { 1: '🤖 Bot sichert', 2: '⚠ Gefahr – dein Bot läuft weg!', 3: '🤖 Bot sichert (weggelaufen)' };

export class WacheKlient {
  // offen(): ist gerade ein Fenster offen?
  constructor({ netz, offen }) {
    Object.assign(this, { netz, offen }); this.gemeldet = false; this.stand = 0;
    this.el = document.getElementById('wache');
    netz.ereignis.wache = s => { this.stand = Number(s) || 0; this.zeigen(); };
    document.addEventListener('visibilitychange', () => this.aktualisieren());   // verdeckt läuft die Bildschleife nicht
  }
  // jedes Bild (vor allem anderen, damit nach dem Schließen sofort wieder die eigene Eingabe gilt)
  aktualisieren() {
    const an = !document.hidden && !!this.offen();
    if (an !== this.gemeldet) { this.gemeldet = an; this.netz.senden2('fenster', an ? 1 : 0); this.zeigen(); }
    this.netz.fuehren((an && this.stand > 0) || !!this.botModus);   // 0.92.0 Bot-Modus: der Bot führt auch ohne Fenster
  }
  zeigen() {
    const s = this.gemeldet ? this.stand : 0, el = this.el;
    el.hidden = !s; el.classList.toggle('flucht', s === 2);
    if (s && el.textContent !== WACHE_TEXT[s]) el.textContent = WACHE_TEXT[s];
    document.body.classList.toggle('wache', !!s); document.body.classList.toggle('wacheflucht', s === 2);
  }
}
