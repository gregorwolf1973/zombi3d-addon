// Station „Panzerabwehr“ bei Brandl (gemeinsam/panzerabwehr.mjs), nur im Raum 'schiessstand': Brandl gibt Panzerfaust 3 bzw. RPG-7 mit abgezählten Raketen aus
// und stellt einen Übungspanzer auf die Bahn (server/schiessstand.mjs standZiel). Treffer zerstören ihn nicht (schiessstand.mjs fängt panzerTreffer ab),
// jeder Einschlag kommt über standMelden hierher. Bestandene Stufen → ausbildung.json Bereich 'pza', Abzeichen ab Stufe 2.
// Client → Server: 'pzaStart' Stufe (an der Tafel), 'pzaLos' (nach der Erklärung bzw. „Nochmal“), 'pzaZu'. Server → Client: 'pza' (pzaAusgabe) oder null, 'pzaEreignis'.
import { pzaNeu, pzaStarten, pzaZiel, pzaSchuss, pzaDurch, pzaAusgabe, pzaFrei, pzaFehlerArt, pzaStufe, PZA_ANZAHL } from '../gemeinsam/panzerabwehr.mjs';
import { abzeichenSetzen } from './lehrsaal.mjs';
import { waffeGeben } from './superuser.mjs';
import { standZiel, standZielWeg } from './schiessstand.mjs';

const ABBRUCH = 90;   // m von Brandls Tafel: weiter weg endet die Übung (der Schützenhügel liegt etwa 30 m davon)

export class PzaSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.u = new Map();
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('pzaStart', (sid, s) => this.start(sid, s));
    an('pzaLos', sid => this.los(sid));
    an('pzaZu', sid => this.zu(sid));
  }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  beste(sid) { return this.datei?.stufe?.(this.name(sid), 'pza') ?? 0; }
  menue(sid) { const l = this.raum.lauf.get(sid), b = this.beste(sid); return { beste: b, stufen: Array.from({ length: PZA_ANZAHL }, (_, i) => ({ stufe: i + 1, frei: pzaFrei(i + 1, b) || !!l?.su, fertig: b > i })) }; }
  // gehört der Zielpanzer f zu einer laufenden Übung? (Treffer zerstören ihn dann nicht)
  istUebungsziel(f) { for (const u of this.u.values()) if (u.ziel?.g === f) return true; return false; }
  // Entfernung in der Treffertafel verbergen (Stufe 2: selbst schätzen)
  verdeckt(sid) { const u = this.u.get(sid); return !!(u && u.phase === 'drill' && pzaStufe(u.stufe)?.verdeckt); }
  start(sid, stufe) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.raum.sl?.nahDran(l, sid)) return;
    const s = Math.round(Number(stufe)); if (!(pzaFrei(s, this.beste(sid)) || l.su)) { this.raum.clientSenden(sid, 'meldung', 'Erst die vorige Stufe der Panzerabwehr bestehen.'); return; }
    const u = pzaNeu(s); if (!u) return;
    if (this.raum.sl?.u.has(sid)) this.raum.sl.zu(sid); this.raum.abc?.zu(sid);   // laufende Lektion oder ABC-Drill endet
    this.zielWeg(this.u.get(sid)); u.bahn = this.raum.sl?.bahnFuer(sid) ?? 1; this.u.set(sid, u); this.senden(sid);
  }
  los(sid) {
    const u = this.u.get(sid), l = this.raum.lauf.get(sid); if (!u || !l || (u.phase !== 'erklaerung' && u.phase !== 'nochmal')) return;
    const S = pzaStufe(u.stufe);
    pzaStarten(u); this.zielWeg(u);
    waffeGeben(l, S.waffe); l.w.munition.rakete = S.schuss - 1; l.w.aenderung = true;   // eine im Rohr, der Rest abgezählt
    if (!this.zielSetzen(sid, u)) { u.phase = 'nochmal'; u.fehler = 'platz'; }
    this.senden(sid);
  }
  zielSetzen(sid, u) {
    const l = this.raum.lauf.get(sid), Z = pzaZiel(u), vorher = this.raum.standZiele.length;
    const nr = u.bahn ?? 1, quer = Z.haltung === 'quer';   // 12.12. mehrere Schützen: jeder sein Panzer, links der Scheibenbahnen 12 m auseinander; querfahrend hintereinander auf derselben Runde
    standZiel(this.raum, l, { art: 't80', abstand: Z.abstand, haltung: Z.haltung, seit: quer ? 0 : (nr - 1) * 12, phase: quer ? (nr - 1) / 3 : 0 });
    if (this.raum.standZiele.length <= vorher) return false;
    const z = this.raum.standZiele.at(-1); z.ruhig = true; if (Z.tempo && z.K) z.K.v = Z.tempo;   // ruhig: schießt nicht zurück
    u.ziel = z; return true;
  }
  zielWeg(u) { if (u?.ziel) { standZielWeg(this.raum, u.ziel); u.ziel = null; } }
  zu(sid) { const u = this.u.get(sid); this.zielWeg(u); if (this.u.delete(sid)) this.raum.clientSenden(sid, 'pza', null); }
  senden(sid) { const u = this.u.get(sid); if (u) this.raum.clientSenden(sid, 'pza', { ...pzaAusgabe(u), bahn: u.bahn }); }
  // Einschlag einer Rakete des Spielers sid (server/schiessstand.mjs standMelden): w = { ok, z (Ziel), laengs, quer, halbTief, rx, rz (rechts der Schusslinie) }
  schuss(sid, w) {
    const u = this.u.get(sid); if (!u || u.phase !== 'drill' || (w.z && w.z !== u.ziel)) return;
    let fahrt = 0; const g = u.ziel?.g, K = u.ziel?.K;
    if (g && K?.v > 0) fahrt = K.v * (Math.sin(g.w) * w.rx + Math.cos(g.w) * w.rz);
    const art = w.ok ? null : pzaFehlerArt({ laengs: w.laengs, quer: w.quer, halbTief: w.halbTief, fahrt });
    const e = pzaSchuss(u, w.ok, art);
    this.raum.clientSenden(sid, 'pzaEreignis', e === 'treffer' ? 'treffer' : 'fehler:' + art);
    if (u.phase === 'bestanden') { this.zielWeg(u); this.bestanden(sid, u); }
    else if (u.phase === 'nochmal') this.zielWeg(u);
    else if (w.ok && pzaStufe(u.stufe).wechsel) { this.zielWeg(u); this.zielSetzen(sid, u); }   // Stufe 2: nach dem Treffer steht er woanders
    this.senden(sid);
  }
  bestanden(sid, u) { this.datei?.eintragen?.(this.name(sid), 'pza', u.stufe, { zeit: 0, fehler: u.schuss - u.treffer }); abzeichenSetzen(this.raum, sid); }
  schritt() {
    for (const [sid, u] of this.u) {
      const l = this.raum.lauf.get(sid);
      if (!l) { this.zielWeg(u); this.u.delete(sid); continue; }
      const t = this.raum.sl?.platz?.tafel;
      if (l.unten || (t && Math.hypot(l.x - t.x, l.z - t.z) > ABBRUCH)) { this.zu(sid); continue; }
      if (u.phase !== 'drill') continue;
      const g = u.ziel?.g, S = pzaStufe(u.stufe);
      if (g && (g.platt || g.x > 1e5)) { this.zielWeg(u); this.zielSetzen(sid, u); this.senden(sid); continue; }   // von jemand anderem zerstört: neuer Panzer
      if (S.durch && g && Math.hypot(g.x - l.x, g.z - l.z) <= S.durch && pzaDurch(u)) { this.zielWeg(u); this.raum.clientSenden(sid, 'pzaEreignis', 'fehler:durch'); this.senden(sid); }
    }
  }
}
