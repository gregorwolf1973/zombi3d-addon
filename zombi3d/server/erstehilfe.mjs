// Station „Erste Hilfe“ am Schießstand (Ausbildung Schritt 2, gemeinsam/erstehilfe.mjs): nur im Raum 'schiessstand'. Der Server führt die Übung,
// der Client zeigt sie (client/erstehilfeui.mjs) und die Puppen (client/uebungspuppe.mjs).
// Client → Server: 'ehMenue' (an der Tafel: Stufenwahl anfordern), 'ehStart' Stufe, 'ehGriff' Id, 'ehMini' { rate, anteil } | { fertig } | { abgebrochen },
// 'ehWeiter' (nächster Fall), 'ehZu' (Fenster zu / Abbruch), 'ehUebergabe' Stelle, 'ehTipp' (Lernmodus), 'ehKoerper' { zone, p } (Körperbild).
// 'ehStart' auch als { n, lernen, fall } (Lernmodus jeder freien Stufe: alle Fälle, Tipps, keine Zeitgrenze, nicht gespeichert; fall = erster Fall),
// 'ehNochmal' (Lernmodus: Fall von vorn), 'ehLernEnde' (Lernmodus beenden). Server → Client: 'ehMenue' { stufen }, 'eh' (uebungAusgabe) oder null.
// Während der Übung kniet die Figur neben der Puppe (Lauf.ehKniet → netzfeld 'helfen'); bestandene Stufen landen in ausbildung.json (server/ausbildung.mjs).
import { abzeichenSetzen } from './lehrsaal.mjs';
import { EH, EH_STUFEN, uebungNeu, griffWaehlen, miniFertig, zeitSchritt, weiter, uebungBeenden, uebungAusgabe, uebergabeWaehlen, tippGeben, koerperUntersuchen, fallWiederholen } from '../gemeinsam/erstehilfe.mjs';

export class ErsteHilfeSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.u = new Map();   // sid → Übung
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('ehMenue', sid => this.menue(sid));
    an('ehStart', (sid, n) => this.start(sid, Math.round(Number(n?.n ?? n)), !!n?.lernen, typeof n?.fall === 'string' ? n.fall.slice(0, 40) : null));
    an('ehNochmal', sid => this.tun(sid, u => fallWiederholen(u)));   // Lernmodus: Fall von vorn
    an('ehLernEnde', sid => this.tun(sid, u => { if (u.lernen) uebungBeenden(u); }));   // Lernmodus: Üben beenden → Nachbesprechung
    an('ehGriff', (sid, id) => this.tun(sid, u => griffWaehlen(u, String(id))));
    an('ehMini', (sid, m) => this.tun(sid, u => miniFertig(u, m && typeof m === 'object' ? m : {})));
    an('ehWeiter', sid => this.tun(sid, u => weiter(u)));
    an('ehZu', sid => this.zu(sid));
    an('ehUebergabe', (sid, i) => this.tun(sid, u => uebergabeWaehlen(u, Math.round(Number(i)))));
    an('ehTipp', sid => this.tun(sid, u => tippGeben(u)));
    an('ehKoerper', (sid, m) => this.tun(sid, u => koerperUntersuchen(u, String(m?.zone ?? ''), Number(m?.p) || 0)));
  }
  get platz() { return this.raum.welt.standEh; }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  nahDran(l) { const t = this.platz?.tafel; return !!t && (Math.hypot(l.x - t.x, l.z - t.z) <= EH.reichweite || this.platz.knien.some(k => Math.hypot(l.x - k.x, l.z - k.z) <= 1.5)); }   // auch kniend an der Puppe (Knopf „Zur Stufenwahl“ nach einer Übung)
  // Stufe frei: die erste immer, sonst nach Bestehen der vorigen; im Testmenü angemeldete (su) dürfen jede
  stufen(sid) {
    const l = this.raum.lauf.get(sid), e = this.datei?.lesen(this.name(sid))?.eh ?? {};
    return EH_STUFEN.map(s => ({ n: s.n, name: s.name, abzeichen: s.abzeichen, kurz: s.kurz, zeit: EH.zeit[s.n], frei: s.n === 1 || !!e[s.n - 1] || !!l?.su, bestanden: e[s.n] ?? null }));
  }
  menue(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null) return;
    if (!this.nahDran(l)) { this.raum.clientSenden(sid, 'meldung', 'Zur Tafel „Erste Hilfe“ gehen.'); return; }
    this.raum.clientSenden(sid, 'ehMenue', { stufen: this.stufen(sid), fehlerMax: EH.fehlerMax, faelle: EH.faelle });
  }
  start(sid, n, lernen = false, fall = null) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.nahDran(l) || this.u.has(sid)) return;
    if (!this.stufen(sid).find(s => s.n === n)?.frei) { this.raum.clientSenden(sid, 'meldung', 'Erst die Stufe davor bestehen.'); return; }
    const u = uebungNeu(n, Math.random, lernen, fall); if (!u) return;
    this.u.set(sid, u); this.hinknien(l, u); this.senden(sid);
  }
  // an die Puppe knien (bei mehreren Verwundeten an die mittlere)
  hinknien(l, u) {
    const k = this.platz?.knien?.[1]; if (!k) return;
    l.x = k.x; l.z = k.z; l.blick = k.blick; l.ebene = 0; l.ehKniet = true;
  }
  tun(sid, f) { const u = this.u.get(sid); if (!u || u.ende) return; f(u); if (u.ende) this.fertig(sid, u); this.senden(sid); }
  fertig(sid, u) { const l = this.raum.lauf.get(sid); if (l) l.ehKniet = false; if (u.ende.bestanden && !u.lernen && this.datei?.eintragen(this.name(sid), 'eh', u.stufe, u.ende)) abzeichenSetzen(this.raum, sid); }   // 3a Abzeichen
  zu(sid) {
    const u = this.u.get(sid); if (!u) return;
    if (!u.ende) { uebungBeenden(u, 'abbruch'); this.fertig(sid, u); }
    const l = this.raum.lauf.get(sid); if (l) l.ehKniet = false;
    this.u.delete(sid); this.raum.clientSenden(sid, 'eh', null);
  }
  senden(sid) { const u = this.u.get(sid); if (u) this.raum.clientSenden(sid, 'eh', { ...uebungAusgabe(u), wiki: String(this.raum.einst.wikiAdresse ?? '').replace(/\/+$/, '') }); }   // wiki: für die Links der Nachbesprechung
  schritt(dt) {
    for (const [sid, u] of this.u) {
      const l = this.raum.lauf.get(sid);
      if (!l) { this.u.delete(sid); continue; }   // gegangen
      if (u.ende) continue;
      if (l.unten) { this.zu(sid); continue; }
      l.ehKniet = true;
      const vorher = u.ende; zeitSchritt(u, dt);
      if (u.ende && !vorher) { this.fertig(sid, u); this.senden(sid); }
    }
  }
}
