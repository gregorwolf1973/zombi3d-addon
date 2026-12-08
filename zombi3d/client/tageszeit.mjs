// Tag und Nacht im Client: die Spielzeit kommt vom Server (Nachricht `zeit` { h, r, nb, ne, nd }: Stunde, Spielstunden je Sekunde, Nachtgrenzen, Nachtdunkelheit %)
// und läuft hier mit der eigenen Uhr weiter. Jedes Bild (höchstens 10-mal je Sekunde neu gerechnet) setzt Licht, Himmel und Nebel der Szene
// und die Uhr im HUD. Rechnung: gemeinsam/tageszeit.mjs. Für Prüfwerkzeuge: ?zeit=21:45 hält die Uhr fest (festsetzen).
import { licht, uhrText, zeitCfg } from '../gemeinsam/tageszeit.mjs';
import { SCHAUER_JETZT_S } from '../gemeinsam/wetter.mjs';

export class TagNacht {
  constructor(szene, anzeige) {
    this.szene = szene; this.anzeige = anzeige;   // anzeige: Element mit Uhrzeit und Symbol (optional)
    this.h0 = 15; this.t0 = performance.now(); this.r = 0; this.cfg = zeitCfg(); this.fest = null; this.w = { a0: 15, saat: 0, trueb: 0.2, schauer: 'normal', tm: 45, lage: 'echt', sjEnde: 0 };   // 0.98.0 Gregor: Wetter this.letzte = -1; this.l = null;
  }
  // Nachricht des Servers
  vomServer(m) {
    if (!m || !Number.isFinite(m.h)) return;
    this.h0 = m.h; this.t0 = performance.now(); this.r = Number(m.r) || 0; this.cfg = zeitCfg({ nachtBeginn: m.nb, nachtEnde: m.ne, nachtDunkel: m.nd }); this.letzte = -1;
    this.w = { a0: Number.isFinite(m.wa) ? m.wa : m.h, saat: m.ws ?? 0, trueb: (m.wt ?? 20) / 100, schauer: m.wh ?? 'normal', tm: m.tm ?? 45, lage: m.wl ?? 'echt', sjEnde: m.sj > 0 ? performance.now() + m.sj * 1000 : 0 };
  }
  festsetzen(h) { this.fest = h === null ? null : ((Number(h) % 24) + 24) % 24; this.letzte = -1; }
  stunde() { return this.fest ?? (((this.h0 + (performance.now() - this.t0) / 1000 * this.r) % 24) + 24) % 24; }
  // 0.98.0 Gregor: Eingabe für gemeinsam/wetter.mjs wetterZustand (absolute Spielstunden aus dem letzten Serverstand; ?zeit= hält die Uhr fest)
  wetterEingabe() {
    const w = this.w, jetzt = performance.now(), abs = this.fest ?? w.a0 + (jetzt - this.t0) / 1000 * this.r;
    return { abs, o: { saat: w.saat, trueb: w.trueb, schauer: w.schauer, tagMinuten: w.tm, lage: w.lage, jetztS: w.sjEnde > jetzt ? SCHAUER_JETZT_S - (w.sjEnde - jetzt) / 1000 : undefined } };
  }
  // jedes Bild; liefert die Lichtwerte (oder null, wenn nichts neu gerechnet wurde)
  aktualisieren() {
    const jetzt = performance.now();
    if (this.l && jetzt - this.letzte < 100) return null;
    this.letzte = jetzt;
    const h = this.stunde(), l = this.l = licht(h, this.nachtsicht ? { ...this.cfg, nachtDunkel: 0 } : this.cfg);   // Nachtsichtgerät: hellste Nacht, Rest macht der Filter
    this.szene.lichtSetzen(l);
    if (this.anzeige) {
      const t = uhrText(h), tag = l.dunkel < 0.5;
      if (this.anzeige.dataset.t !== t) { this.anzeige.dataset.t = t; this.anzeige.querySelector('b').textContent = t; }
      const sym = tag ? 'sonne' : 'mond';
      if (this.anzeige.dataset.s !== sym) { this.anzeige.dataset.s = sym; this.anzeige.querySelector('i').textContent = tag ? '☀' : '☾'; this.anzeige.title = tag ? 'Spielzeit (Tag)' : 'Spielzeit (Nacht)'; }
    }
    return l;
  }
}
