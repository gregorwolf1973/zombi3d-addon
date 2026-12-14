// Station „ABC-Abwehr“ (Ausbildung 4a) beim Schießlehrer Brandl, nur im Raum 'schiessstand': der Server führt den Drill (gemeinsam/abc.mjs),
// der Client zeigt Auftrag, Maske, Wolke und spielt Rufe (client/abcui.mjs). Bestandene Stufen → ausbildung.json Bereich 'abc', Abzeichen ab Stufe 2.
// Client → Server: 'abcStart' Stufe (an der Tafel), 'abcLos' (nach der Erklärung bzw. „Nochmal“), 'abcMaske' (Taste E/Knopf), 'abcZu'.
// Server → Client: 'abc' (abcAusgabe) oder null, 'abcRuf' Ereignis ('ruf:gas', 'ruf:entwarnung', 'gut' …).
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { abcNeu, abcStarten, abcSchritt, abcMaske, abcAusgabe, abcFrei, ABC_STUFEN } from '../gemeinsam/abc.mjs';
import { abzeichenSetzen } from './lehrsaal.mjs';

const ABBRUCH = 25;   // m von Brandls Tafel: weiter weg endet der Drill (14.12.: war 70, die Kiste steht 22 m daneben)

export class AbcSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.u = new Map();
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('abcStart', (sid, s) => this.start(sid, s));
    an('abcLos', sid => this.los(sid));
    an('abcMaske', sid => { const u = this.u.get(sid); if (u && abcMaske(u)) this.senden(sid); });
    an('abcZu', sid => this.zu(sid));
  }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  beste(sid) { return this.datei?.stufe?.(this.name(sid), 'abc') ?? 0; }
  // fürs Menü an Brandls Tafel (server/schiesslehrer.mjs menue)
  menue(sid) { const l = this.raum.lauf.get(sid), b = this.beste(sid); return { beste: b, stufen: Array.from({ length: ABC_STUFEN }, (_, i) => ({ stufe: i + 1, frei: abcFrei(i + 1, b) || !!l?.su, fertig: b > i })) }; }
  start(sid, stufe) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.raum.sl?.nahDran(l, sid)) return;
    const s = Math.round(Number(stufe)); if (!(abcFrei(s, this.beste(sid)) || l.su)) { this.raum.clientSenden(sid, 'meldung', 'Erst die vorige ABC-Stufe bestehen.'); return; }
    const u = abcNeu(s); if (!u) return;
    if (this.raum.sl?.u.has(sid)) this.raum.sl.zu(sid);   // eine laufende Lektion endet
    u.aufsetzen = vt(l.vt, 'abc', 'maske') ?? undefined;   // 14.12. Ausbildung ABC: Maske schneller auf
    this.u.set(sid, u); l.maske = false; this.senden(sid);
  }
  los(sid) {
    const u = this.u.get(sid), l = this.raum.lauf.get(sid); if (!u || !l || (u.phase !== 'erklaerung' && u.phase !== 'nochmal')) return;
    u.maske = 0; abcStarten(u, Math.random, l, this.raum.nebelWind?.() ?? null); this.senden(sid);
  }
  zu(sid) { const l = this.raum.lauf.get(sid); if (l) l.maske = false; if (this.u.delete(sid)) this.raum.clientSenden(sid, 'abc', null); }
  senden(sid) { const u = this.u.get(sid); if (u) this.raum.clientSenden(sid, 'abc', abcAusgabe(u)); }
  bestanden(sid, u) {
    const zeit = Math.round(Math.max(0, ...u.zeiten) * 10) / 10;
    this.datei?.eintragen?.(this.name(sid), 'abc', u.stufe, { zeit, fehler: 0 }); abzeichenSetzen(this.raum, sid);
  }
  schritt(dt) {
    for (const [sid, u] of this.u) {
      const l = this.raum.lauf.get(sid);
      if (!l) { this.u.delete(sid); continue; }
      const t = this.raum.sl?.platz?.tafel;
      if (l.unten || (t && Math.hypot(l.x - t.x, l.z - t.z) > ABBRUCH)) { if (!l.unten) this.raum.clientSenden(sid, 'meldung', 'Übung abgebrochen'); this.zu(sid); continue; }   // am Boden oder weggegangen: Drill endet
      const vorher = u.phase, maske = u.maske, e = abcSchritt(u, l, Math.random, dt);
      l.maske = u.maske > 0;   // Figur zeigt die Maske (Flag-Bit 10, server/netzfeld.mjs)
      if (e) this.raum.clientSenden(sid, 'abcRuf', e);
      if (u.phase === 'bestanden' && vorher !== 'bestanden') this.bestanden(sid, u);
      if (u.phase !== vorher || u.maske !== maske || e || (u.wolke && ((u.sendT = (u.sendT ?? 0) - dt) <= 0))) { u.sendT = 0.25; this.senden(sid); }
      else if (u.phase === 'drill' && (u.t | 0) !== ((u.t - dt) | 0)) this.senden(sid);   // Zeitanzeige jede Sekunde
    }
  }
}
