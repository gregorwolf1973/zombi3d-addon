// Quiz beim Durchsuchen: Nach dem Durchsuchen eines frischen Behälters kommt mit der eingestellten Wahrscheinlichkeit (je Level: quizChance) eine Frage
// aus der Fragenliste (server/quizfragen.mjs: Wiki-Seite krisenvorsorge:spielfragen, sonst mitgelieferte Kopie). Richtig = der normale Inhalt und dazu
// Zusatzfunde aus der Belohnungstabelle (Vorbild 2D: Tabelle spind_belohnung hinter Rätseltüren); falsch, weggeklickt oder Zeit um = nur der normale Inhalt.
// Ablauf: BehaelterSystem.durchsucht → stellen(sid, b) (true: der Inhalt wird erst nach der Antwort gewürfelt, der Behälter merkt sich b.quiz = sid) →
// Client 'quizAntwort' { id, index } bzw. 'quizAbbruch' → aufloesen → BehaelterSystem.fuelle(b, sid, zusatz) + 'fund'.
// Server → Client: 'quiz' { id, thema, frage, antworten[3], zeit (s), bonus }, 'quizErgebnis' { id, richtig, index (richtige Antwort), loesung, grund, link }.
// Sucht währenddessen ein anderer denselben Behälter, bekommt er sofort den normalen Inhalt; die Zusatzfunde kommen nach der richtigen Antwort dazu.
import { holeFragen, mischeAntworten, waehleFrage } from './quizfragen.mjs';
import { fund, ziehe } from './fundtabellen.mjs';

// Zusatzfunde (2D-Vorbild spind_belohnung: Pistole, Gewehr ×2, Schrotflinte, Munition, Verband ×2, Spritze – auf die Gegenstände hier abgebildet)
export const QUIZ_BONUS = ['pistole', 'gewehr', 'gewehr', 'schrot', 'mun', 'mun', 'mun', 'mun', 'verband', 'verband', 'medikit'];
export const QUIZ_GEFAHR = 18;   // m: jagt ein Zombie den Spieler in diesem Umkreis, kommt keine Frage (das Fenster hält die Figur an)
const KULANZ = 1.5;              // s Zugabe auf die Antwortzeit (Netzverzug)

export class QuizSystem {
  constructor(raum) {
    this.raum = raum; this.offen = new Map();   // sessionId → { id, richtigIndex, richtig, seite, bid, t }
    this.gestellt = new Set(); this.rnd = Math.random;
    raum.onMessage('quizAntwort', (c, m) => { const o = this.offen.get(c.sessionId); if (o && m?.id === o.id) this.aufloesen(c.sessionId, Number.isInteger(m.index) ? m.index : -1, 'antwort'); });
    raum.onMessage('quizAbbruch', c => this.aufloesen(c.sessionId, -1, 'abbruch'));
  }

  gefahr(sid) {
    const l = this.raum.lauf.get(sid); if (!l) return false;
    for (const z of this.raum.zombies.liste.values()) if (!z.tot && z.ziel === sid && Math.hypot(z.x - l.x, z.z - l.z) < QUIZ_GEFAHR) return true;
    return false;
  }

  // Nach dem Durchsuchen eines noch ungesuchten Behälters: true = Frage gestellt (Inhalt kommt nach der Antwort)
  stellen(sid, b) {
    const e = this.raum.einst, chance = Number(e.quizChance) || 0;
    if (!(chance > 0) || b.art === 'safekiste' || b.quiz || this.offen.has(sid)) return false;
    const lf = this.raum.lauf.get(sid); if (lf?.bot || lf?.afkBot || lf?.sprache === 'en') return false;   // Bots und Vertretungen: keine Fragen; 0.99.39 die Fragen gibt es nur deutsch
    if (this.rnd() * 100 >= chance || this.gefahr(sid)) return false;
    const f = waehleFrage(holeFragen(), this.gestellt, this.rnd); if (!f) return false;
    this.gestellt.add(f.id);
    const { antworten, richtigIndex } = mischeAntworten(f, this.rnd), zeit = Number(e.quizZeit) || 30;
    b.quiz = sid;
    this.offen.set(sid, { id: f.id, richtigIndex, richtig: f.richtig, seite: f.seite, bid: b.id, t: zeit + KULANZ });
    this.raum.clientSenden(sid, 'quiz', { id: f.id, thema: f.thema, frage: f.frage, antworten, zeit, bonus: Math.round(Number(e.quizBonus) || 0) });
    return true;
  }

  zusatz() {
    const n = Math.max(0, Math.round(Number(this.raum.einst.quizBonus) || 0)), aus = [];
    for (let i = 0; i < n; i++) { const f = fund(ziehe(QUIZ_BONUS, this.rnd), this.rnd); if (f) aus.push(f); }
    return aus;
  }

  // index = gewählte Antwort (−1: keine); grund: antwort | abbruch | zeit
  aufloesen(sid, index, grund) {
    const o = this.offen.get(sid); if (!o) return false;
    this.offen.delete(sid);
    const richtig = index === o.richtigIndex, b = this.raum.behaelter.liste.get(o.bid), wiki = String(this.raum.einst.wikiAdresse ?? '');
    this.raum.clientSenden(sid, 'quizErgebnis', { id: o.id, richtig, index: o.richtigIndex, loesung: o.richtig, grund,
      link: wiki && o.seite ? `${wiki.replace(/\/+$/, '')}/doku.php?id=${encodeURIComponent(o.seite)}` : '' });
    if (b) { if (b.quiz === sid) b.quiz = null; this.raum.behaelter.fuelle(b, sid, richtig ? this.zusatz() : []); if (this.raum.lauf.has(sid)) this.raum.behaelter.fundSenden(sid, b); }
    return richtig;
  }

  schritt(dt) {
    for (const [sid, o] of this.offen) {
      if (!this.raum.lauf.has(sid)) { const b = this.raum.behaelter.liste.get(o.bid); if (b?.quiz === sid) b.quiz = null; this.offen.delete(sid); continue; }   // gegangen: der Behälter bleibt ungesucht
      if ((o.t -= dt) <= 0) this.aufloesen(sid, -1, 'zeit');
    }
  }
}
