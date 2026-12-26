// Spielzeit des Raums (Tag und Nacht): läuft serverseitig, alle Spieler sehen dieselbe Uhrzeit; wer später beitritt, bekommt den aktuellen Stand.
// Rechnung in gemeinsam/tageszeit.mjs. Einstellungen: einst.zeit (server/einstellungen.mjs, Gruppe „zeit“).
import { stundeNach, dunkel, zeitCfg, nachtSicht, licht, sichtDunkel } from '../gemeinsam/tageszeit.mjs';
import { SCHAUER_JETZT_S, wetterZustand } from '../gemeinsam/wetter.mjs';
import { katalogEintrag } from '../gemeinsam/levelkatalog.mjs';
import { weltSicht, bewoelkungF } from '../gemeinsam/sichtweite.mjs';

export class Tageszeit {
  constructor(einst, jetzt = () => performance.now()) {
    this.einst = einst; this.jetzt = jetzt; this.syncT = 0; this.lage = 'echt'; this.schauerBis = 0;
    this.neuStart();
  }
  get cfg() { if (this._cz !== this.einst.zeit) { this._cz = this.einst.zeit; this._c = zeitCfg(this._cz); this._dT = this._wsT = this._stT = -1e9; } return this._c; }   // gemerkt, solange die Einstellungen dasselbe Objekt sind
  // Level (Raum) beginnt: Spielzeit = Startzeit
  neuStart() {
    this.anker = { h: this.cfg.startStunde, a: this.cfg.startStunde, t: this.jetzt() }; this._dT = this._wsT = this._stT = -1e9;
    this.saat = Math.floor(Math.random() * 1e6); this.lage = 'echt'; this.schauerBis = 0;   // 0.98.0 Gregor: neue Wetter-Saat je Level
  }
  // 0.98.0 Gregor: absolute Spielstunden seit Levelbeginn (Grundlage von Bewölkung und Schauern, gemeinsam/wetter.mjs)
  absStunde(jetzt = this.jetzt()) {
    const c = this.cfg; if (this.einst.zeit?.anhalten) return this.anker.a;
    return this.anker.a + (jetzt - this.anker.t) / 1000 / 60 * 24 / c.tagMinuten;
  }
  wetterLage(l) { this.lage = l; }
  // 26.12. Schneesturm (Wetrowsk): dann hebt keine Drohne ab. Sekundenweise gemerkt
  stuermt() { const t = this.jetzt(); if (!(t - this._stT <= 1000) || t < this._stT) { this._stT = t; this._st = (this.wetter(t).sturm ?? 0) > 0.4; } return this._st; }
  schauerJetzt() { this.schauerBis = this.jetzt() + SCHAUER_JETZT_S * 1000; }
  stunde(jetzt = this.jetzt()) {
    const c = this.cfg;
    if (this.einst.zeit?.anhalten) return this.anker.h;
    return stundeNach((jetzt - this.anker.t) / 1000, { ...c, startStunde: this.anker.h });
  }
  dunkel() {   // gemerkt (viertelsekundenweise): die Zombie-KI fragt es je Zombie und Spieler
    const t = this.jetzt(), c = this.cfg;
    if (t - this._dT > 250 || t < this._dT) { this._dT = t; this._d = dunkel(this.stunde(t), c); }
    return this._d;
  }
  // 0.99.153 Paket K: Wetter des Raums, gerechnet wie im Client (client/wirkungen.mjs wetterSchritt mit client/tageszeit.mjs wetterEingabe) → { b, regen, nebel, schnee?, sturm? }
  wetter(jetzt = this.jetzt()) {
    const c = this.cfg, w = this.einst.wetter ?? {};
    return wetterZustand(this.absStunde(jetzt), { saat: this.saat, trueb: (w.trueb ?? 20) / 100, schauer: w.schauer ?? 'normal', tagMinuten: c.tagMinuten, lage: this.lage, jetztS: this.schauerBis > jetzt ? SCHAUER_JETZT_S - (this.schauerBis - jetzt) / 1000 : undefined, bora: katalogEintrag(this.einst.level)?.wind === 'bora' });
  }
  // Weltsicht in m (gemeinsam/sichtweite.mjs): weiter sieht und schießt niemand – Nacht, Bewölkung, Regen und Morgennebel wie der Fernnebel der Clients. Halbsekundenweise gemerkt.
  weltSicht() {
    const t = this.jetzt();
    if (!(t - this._wsT <= 500) || t < this._wsT) {
      const c = this.cfg, w = this.wetter(t), l = licht(this.stunde(t), c, w.b, this.absStunde(t));   // 0.99.261 Bewölkung: klare Nacht heller, bedeckte dunkler (wie im Client)
      this._wsT = t; this._ws = weltSicht({ nebelF: l.nebelF, fb: bewoelkungF(w.b, l.dunkel), regen: w.regen, nebel: w.nebel });
    }
    return this._ws;
  }
  // 0.99.261 Gregor 14.12. (Wolken nachts wirken auf Bild UND Sicht): Dunkelheit für die Sicht der KI – klar weiter, bedeckt kürzer. Halbsekundenweise gemerkt.
  sichtDunkel() {
    const d = this.dunkel(); if (d === 0) return 0;
    const t = this.jetzt(); if (!(t - this._sdT <= 500) || t < this._sdT) { this._sdT = t; this._sdB = this.wetter(t).b; }
    return sichtDunkel(d, this._sdB);
  }
  // Sichtfaktor der Zombies für diesen Spieler (1 = unverändert); `wirkung` aus: immer 1
  sichtFaktor(lampe) {
    const w = this.einst.zeit; if (!w?.wirkung) return 1;
    const d = this.sichtDunkel(); return d === 0 ? 1 : nachtSicht(d, lampe, w);
  }
  // 0.48.0 Paket E: Tagruhe gilt (Schalter an und voller Tag, nicht Dämmerung oder Nacht)
  ruhe() { return !!this.einst.tagruhe?.an && this.dunkel() === 0; }
  // Faktor für die Häufigkeit der Horden (1 = unverändert; nachts z. B. 1,3)
  hordeFaktor() {
    const w = this.einst.zeit; if (!w?.wirkung) return 1;
    return 1 + this.dunkel() * (w.horde - 1);
  }
  // Nachricht an die Clients: aktuelle Stunde, Spielstunden je echter Sekunde (0 = angehalten), Nachtgrenzen, Nachtdunkelheit (%)
  nachricht() {
    const c = this.cfg, steht = !!this.einst.zeit?.anhalten;
    const w = this.einst.wetter ?? {}, rest = Math.max(0, (this.schauerBis - this.jetzt()) / 1000);
    return {
      h: this.stunde(), r: steht ? 0 : 24 / c.tagMinuten / 60, nb: c.nachtBeginn, ne: c.nachtEnde, nd: c.nachtDunkel,
      wa: this.absStunde(), ws: this.saat, wt: w.trueb ?? 20, wh: w.schauer ?? 'normal', tm: c.tagMinuten, wl: this.lage, sj: rest > 0 ? Math.round(rest * 10) / 10 : 0,   // 0.98.0 Gregor: Wetter
    };
  }
  // Einstellungen geändert: Tempo/Anhalten ohne Sprung übernehmen (neu verankern); neue Startzeit setzt die Uhr dorthin. true = neu senden
  geaendert(vorher = {}) {
    const e = this.einst.zeit ?? {};
    if (JSON.stringify(vorher) === JSON.stringify(e)) return false;
    if (vorher.startStunde !== undefined && vorher.startStunde !== e.startStunde) { this.anker = { h: this.cfg.startStunde, a: this.cfg.startStunde, t: this.jetzt() }; this._dT = this._wsT = this._stT = -1e9; }
    else {   // Stand mit den alten Werten bestimmen, dann mit den neuen weiterlaufen
      const alt = zeitCfg(vorher), altH = vorher.anhalten ? this.anker.h : stundeNach((this.jetzt() - this.anker.t) / 1000, { ...alt, startStunde: this.anker.h });
      const altA = vorher.anhalten ? this.anker.a : this.anker.a + (this.jetzt() - this.anker.t) / 1000 / 60 * 24 / alt.tagMinuten;
      this.anker = { h: altH, a: altA, t: this.jetzt() }; this._dT = this._wsT = this._stT = -1e9;
    }
    return true;
  }
  // Für Tests und das Testmenü: Uhr auf eine Stunde stellen
  stellen(h) { const hh = ((Number(h) % 24) + 24) % 24; this.anker = { h: hh, a: Math.floor(this.absStunde() / 24) * 24 + hh, t: this.jetzt() }; this._dT = this._wsT = this._stT = -1e9; }
}
