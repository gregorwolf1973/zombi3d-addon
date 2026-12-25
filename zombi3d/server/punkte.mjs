// P3: Punkte je Spielername für das laufende Spiel (bleiben bei Verbindungsabbruch und Wiederbeitritt desselben Namens). Quellen: erledigte Zombies,
// Aufgaben (alle, die dabei sind), Wiederbeleben, Barrikadenbretter, Funde aus P7 (Zettel, Andenken, Schlüssel, Verstecke), Evakuierung (wer im Bus sitzt)
// und Überlebenszeit (je volle Minute auf den Beinen). Werte in der Verwaltung. Menschen kommen mit ihrem besten Ergebnis in die Bestenliste
// (server/bestenliste.mjs); Bots nie, auch nicht wer den Testzugang unverwundbar nutzt. Während ein Bot jemanden vertritt (AFK), zählen nur die gemeinsamen
// Belohnungen; während der Wache (offenes Fenster) zählen weder ihre Abschüsse noch die Zeit. Netz: 'punkte' { an, liste: [[Name, Punkte, Zombies, Aufgaben, Belebt, Bretter, Funde, Evakuiert, Sekunden, Bot]] } bei Änderung.
import { nameSchluessel } from './jsonspeicher.mjs';

export const SPALTEN = ['punkte', 'zombies', 'aufgaben', 'belebt', 'bretter', 'funde', 'evak', 'zeit'];
const SENDEN = 1, SICHERN = 5;

export class PunkteSystem {
  constructor(raum, besten = null) {
    this.raum = raum; this.besten = besten; this.liste = new Map(); this.sendT = 0; this.sichernT = SICHERN; this.stand = '';
    this.beiPunkten = null;   // (sid, punkte): Haken für die Erfahrung (Aufleveln)
  }
  get einst() { return this.raum.einst.punkte ?? { an: false }; }
  eintrag(sid) {
    const l = this.raum.lauf.get(sid), name = this.raum.state.spieler.get(sid)?.name; if (!l || !name) return null;
    const k = nameSchluessel(name);
    let e = this.liste.get(k);
    if (!e) this.liste.set(k, e = { name, bot: !!l.bot, punkte: 0, zombies: 0, aufgaben: 0, belebt: 0, bretter: 0, funde: 0, evak: 0, zeit: 0, minute: 0, test: false });
    if (l.suUnsterblich) e.test = true;
    return e;
  }
  // ein Bot heißt jetzt anders (server/bots.mjs eindeutig): sein Stand zieht mit, der Mensch mit dem alten Namen fängt bei sich an
  umbenennen(alt, neu) {
    const k = nameSchluessel(alt), e = this.liste.get(k); if (!e?.bot) return;
    this.liste.delete(k); e.name = neu; this.liste.set(nameSchluessel(neu), e);
  }
  // n Punkte an die Figur sid; feld/menge = was gezählt wird
  gib(sid, n, feld = null, menge = 1) {
    if (!this.einst.an) return 0;
    const e = this.eintrag(sid); if (!e) return 0;
    if (feld) e[feld] += menge;
    const p = Math.max(0, Math.round(n)); e.punkte += p;
    if (p) this.beiPunkten?.(sid, p);
    return p;
  }
  selbst(sid) { const l = this.raum.lauf.get(sid); return !!l && !l.afkBot; }   // spielt gerade selbst (oder ist ein richtiger Bot)
  bw(sid) { const l = sid != null ? this.raum.lauf.get(sid) : null; return !!l && l.seite !== 'n'; }   // Rückblick des Feldzugs (server/feldzug.mjs): Mensch oder Bot auf unserer Seite
  zombie(sid) { if (this.bw(sid)) this.raum.feldzug?.zaehlen('feinde'); if (sid && this.selbst(sid) && !this.raum.lauf.get(sid).wache) this.gib(sid, this.einst.zombie, 'zombies'); }   // Wache (offenes Fenster): keine Abschüsse und keine Überlebenszeit, sonst ließe sich damit sammeln
  aufgabe() { for (const [sid, l] of this.raum.lauf) if (!l.verwaist) this.gib(sid, this.einst.aufgabe, 'aufgaben'); }
  belebt(sid) { if (sid && this.selbst(sid)) this.gib(sid, this.einst.belebt, 'belebt'); }
  brett(sid, anteil = 1) { if (this.selbst(sid)) this.gib(sid, this.einst.brett * anteil, 'bretter'); }
  fund(sid, art) { const e = this.einst; if (this.selbst(sid)) this.gib(sid, art === 'zettel' ? e.zettel : art === 'stueck' ? e.andenken : e.fund, 'funde'); }
  fahrzeug(sid) { if (this.bw(sid)) this.raum.feldzug?.zaehlen('fahrzeuge'); if (sid != null && this.selbst(sid)) this.gib(sid, Number(this.einst.fahrzeug) || 0); }   // 0.99.81 Feindfahrzeug zerstört (server/kriegswaffen.mjs, server/drohne.mjs)
  evakuiert(sids) { for (const sid of sids) this.gib(sid, this.einst.evak, 'evak'); }

  schritt(dt) {
    if (!this.einst.an) { if (this.stand !== 'aus') this.senden(); return; }
    const evak = this.raum.evak?.phase;
    for (const [sid, l] of this.raum.lauf) {
      if (l.unten || l.afkBot || l.wache || l.verwaist || evak === 'sieg') continue;
      const e = this.eintrag(sid); if (!e) continue;
      e.zeit += dt; e.minute += dt;
      if (e.minute >= 60) { e.minute -= 60; this.gib(sid, this.einst.minute); }
    }
    if ((this.sichernT -= dt) <= 0) { this.sichernT = SICHERN; this.sichern(); }
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.senden(); }
  }
  // Ergebnisse der Menschen in die Bestenliste
  sichern() {
    if (!this.einst.an || !this.einst.bestenliste || !this.besten) return;
    this.besten.melden([...this.liste.values()].filter(e => !e.bot && !e.test).map(e => [e.name, e.punkte]));
  }
  zeilen() { return [...this.liste.values()].sort((a, b) => b.punkte - a.punkte).map(e => [e.name, ...SPALTEN.map(s => Math.floor(e[s])), e.bot ? 1 : 0]); }
  ausgabe() { return { an: !!this.einst.an, liste: this.einst.an ? this.zeilen() : [] }; }
  senden() {
    const a = this.ausgabe(), s = a.an ? JSON.stringify(a.liste.map(z => z.slice(0, 8))) : 'aus';   // die laufende Zeit allein löst keine Nachricht aus
    if (s === this.stand) return;
    this.stand = s; this.raum.broadcast('punkte', a);
  }
  beitritt(client) { client.send('punkte', this.ausgabe()); }
  neuStart() { this.sichern(); this.liste.clear(); this.stand = ''; this.sendT = 0; }
}
