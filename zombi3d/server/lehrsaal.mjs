// Ausbildung 3a: Lehrsaal am Schießstand (gemeinsam/lehrsaal.mjs) und Abzeichen der Spieler.
// Client → Server: 'lsMenue' (an der Tafel: Prüfungen anfordern), 'lsStart' { id, stufe }, 'lsAntwort' i, 'lsWeiter', 'lsZu'.
// Server → Client: 'lsMenue' { liste, fragen, noetig } bzw. 'ls' (lsAusgabe) oder null.
// Abzeichen: abzeichenSetzen(raum, sid) rechnet aus ausbildung.json (Erste Hilfe, Schießen, Lehrsaal) das Schemafeld abz und die kleinen Vorteile im Lauf
// (ehGold: Verbinden 20 % schneller, server/ausruestung.mjs; Schießen Gold: weniger Schwanken, nur im Client nach abz).
import { LEHRSAAL, lsAngebot, lsPruefungNeu, lsAntworten, lsWeiter, lsAusgabe, abzeichen, abzPacken } from '../gemeinsam/lehrsaal.mjs';
import { holeFragen, mischeAntworten } from './quizfragen.mjs';

// Zahl der offenen (nicht gesperrten) Lehrsaal-Prüfungen – für Gold
const offenZahl = () => lsAngebot(holeFragen()).filter(p => p.frei).length;

export const GAST_ABZEICHEN = 'Als Gast behältst du dein Abzeichen nur bis zum nächsten Neustart des Servers. Mit einem Konto bleibt es.';
export function abzeichenSetzen(raum, sid) {
  const datei = raum.constructor.ausbildung, p = raum.state.spieler.get(sid), l = raum.lauf.get(sid); if (!p || !l) return;
  if (!datei) { p.abz = 0; return; }
  const name = p.name, ls = new Set(datei.lehrsaal(name)), frei = new Set(lsAngebot(holeFragen()).filter(x => x.frei).map(x => x.key));
  const a = abzeichen(datei.stufe(name, 'eh'), datei.stufe(name, 'schiessen'), [...ls].filter(k => frei.has(k)).length, frei.size, datei.stufe(name, 'abc'), datei.stufe(name, 'pza'));
  p.abz = abzPacken(a); l.ehGold = a.eh >= 3;
  // 14.12. Vorteile je Bereich (gemeinsam/vorteile.mjs): Stufen 0–3 (Schießen bis 4), Stationen aus den erledigten Lektionen
  const sl = new Set(datei.lektionen?.(name) ?? []), hat = id => sl.has(id);
  const vorher = l.vt; l.vt = { eh: a.eh, schiessen: a.schiessen, abc: a.abc, pza: a.pza, ls: a.ls, gk: Math.min(3, datei.stufe(name, 'gk')),
    sp: hat('handgranate') ? 3 : hat('hg25') ? 2 : hat('sprengplatz') ? 1 : 0, hk: hat('hk_gut') ? 3 : hat('hk_granate') ? 2 : hat('hk_haus') ? 1 : 0,
    dr: ['drohne_parcours', 'drohne_beob', 'drohne_angriff'].filter(hat).length };
  raum.clientSenden?.(sid, 'vorteile', l.vt);
  // 26.12. Gäste (kein Konto, server/konten.mjs) verlieren die Ausbildung beim Neustart des Servers: beim ersten neuen Abzeichen einmal sagen. Die PC-Fassung kennt keine Konten (darf fehlt) und speichert alle
  if (vorher && !l.gastGesagt && datei.darf && !datei.darf(name) && Object.keys(l.vt).some(k => l.vt[k] > (vorher[k] ?? 0))) { l.gastGesagt = true; raum.clientSenden?.(sid, 'meldung', GAST_ABZEICHEN); }
}

export class LehrsaalSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.p = new Map();   // sid → Prüfung
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('lsMenue', sid => this.menue(sid));
    an('lsStart', (sid, m) => this.start(sid, String(m?.id ?? ''), Math.round(Number(m?.stufe))));
    an('lsAntwort', (sid, i) => this.tun(sid, p => lsAntworten(p, Math.round(Number(i)))));
    an('lsWeiter', sid => this.tun(sid, p => lsWeiter(p)));
    an('lsZu', sid => this.zu(sid));
  }
  get platz() { return this.raum.welt.standLs; }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  nahDran(l) { const t = this.platz?.tafel; return !!t && Math.hypot(l.x - t.x, l.z - t.z) <= LEHRSAAL.reichweite + 3; }   // auch von der hinteren Bank aus
  liste(sid) { const ls = this.datei?.lesen(this.name(sid))?.ls ?? {}; return lsAngebot(holeFragen(), k => ls[k] ?? null); }
  menue(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null) return;
    if (!this.nahDran(l)) { this.raum.clientSenden(sid, 'meldung', 'Zur Tafel „Lehrsaal“ gehen.'); return; }
    this.raum.clientSenden(sid, 'lsMenue', { liste: this.liste(sid), fragen: LEHRSAAL.fragen, noetig: LEHRSAAL.noetig, mindest: LEHRSAAL.mindest, offen: offenZahl() });
  }
  start(sid, id, stufe) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.nahDran(l) || this.p.has(sid)) return;
    const p = lsPruefungNeu(holeFragen(), id, stufe, f => mischeAntworten(f));
    if (!p) { this.raum.clientSenden(sid, 'meldung', 'Für diese Prüfung gibt es noch zu wenige Fragen.'); return; }
    this.p.set(sid, p); this.senden(sid);
  }
  tun(sid, f) {
    const p = this.p.get(sid); if (!p || p.ende) return;
    if (!f(p)) return;
    if (p.ende?.bestanden && this.datei?.eintragen(this.name(sid), 'ls', p.key, p.ende)) abzeichenSetzen(this.raum, sid);
    this.senden(sid);
  }
  zu(sid) { if (!this.p.delete(sid)) return; this.raum.clientSenden(sid, 'ls', null); }
  weg(sid) { this.p.delete(sid); }
  senden(sid) { const p = this.p.get(sid); if (p) this.raum.clientSenden(sid, 'ls', { ...lsAusgabe(p), wiki: String(this.raum.einst.wikiAdresse ?? '').replace(/\/+$/, '') }); }
}
