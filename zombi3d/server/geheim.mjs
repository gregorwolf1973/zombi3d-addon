// Geheimnisse im Spiel (P7): Zettel, Andenken, Schlüssel, verschlossene Zimmer, lose Dielen, Nischen hinter Regalen (Orte: gemeinsam/geheimverteilung.mjs,
// Mengen in der Verwaltung). Gefundenes gehört allen. Netz: 'geheim' (ganzer Stand, nur bei Beitritt und Änderung), 'zettel' [Nummer] an den Finder;
// Client → Server: 'geheim' id (E). Bots finden zurückhaltend: nur was lange neben ihnen liegt, wenn kein Mensch dicht dabei ist, höchstens `botAnteil`.
import { geheimVerteilung, GEHEIM_REICH } from '../gemeinsam/geheimverteilung.mjs';
import { ZETTEL } from '../gemeinsam/geschichte.mjs';

export const BOT_FINDEN = { weit: 2.8, dauer: 8, menschNah: 1.8, takt: 1 };
const VORRAT = new Set(['diele', 'regal']);   // geben beim Aufdecken einen Vorrat frei

export class GeheimSystem {
  constructor(raum) {
    this.raum = raum; this.gefunden = new Set(); this.liste = new Map(); this.t = 0; this.botZahl = {}; this.beiFund = null;   // beiFund(sid, eintrag): Haken für Punkte (P3)
    raum.onMessage('geheim', (c, id) => { if (typeof id === 'string') this.nimm(c.sessionId, id); });
    this.aufbauen();
  }
  get innen() { return this.raum.welt.innen; }
  // Verteilung (neu) anlegen: beim Start und wenn die Verwaltung Mengen ändert; Gefundenes bleibt gefunden
  aufbauen() {
    this.aufraeumen();
    for (const e of geheimVerteilung(this.innen, this.raum.einst.geheim)) this.liste.set(e.id, e);
    for (const e of this.liste.values()) {
      if (e.art === 'tuer') { if (!this.gefunden.has(e.id)) this.innen.sperren(e.tuer, true, e.raum); this.vorratAnlegen(e.id + 'v', e.kiste[0], e.kiste[1], e); }
      else if (VORRAT.has(e.art) && this.gefunden.has(e.id)) this.vorratAnlegen(e.id + 'v', e.x, e.z, e);
    }
  }
  aufraeumen() {
    for (const e of this.liste.values()) { if (e.art === 'tuer') this.innen.sperren(e.tuer, false); this.raum.behaelter.liste.delete(e.id + 'v'); }
    if (this.liste.size) this.raum.welt.botWeg?.verwerfen();
    this.liste.clear();
  }
  vorratAnlegen(id, x, z, e) {
    if (!this.raum.behaelter.liste.has(id)) this.raum.behaelter.liste.set(id, { id, art: 'geheimvorrat', x, z, b: 0, ebene: e.ebene, haus: this.innen.haeuser[e.haus].nr, innen: true, inhalt: null, fuellung: 0, t: 0 });
  }
  zahlen() {
    const z = a => { const l = [...this.liste.values()].filter(e => e.art === a); return [l.filter(e => this.gefunden.has(e.id)).length, l.length]; };
    return { zettel: z('zettel'), andenken: z('stueck') };
  }
  stand() {
    return { liste: [...this.liste.values()].map(e => ({ id: e.id, art: e.art, x: e.x, z: e.z, y: e.yw, ebene: e.ebene, da: this.gefunden.has(e.id) ? 1 : 0,
      ...(e.art === 'zettel' ? { nr: e.nr } : {}), ...(e.art === 'regal' ? { w: e.w } : {}), ...(e.art === 'tuer' ? { tuer: e.tuer, raum: e.raum, nx: e.nx, nz: e.nz, kiste: e.kiste, schluessel: this.hatSchluessel(e) ? 1 : 0 } : {}) })), zahlen: this.zahlen() };
  }
  hatSchluessel(tuer) { return [...this.liste.values()].some(e => e.art === 'schluessel' && e.fuer === tuer.id && this.gefunden.has(e.id)); }
  senden() { this.raum.broadcast('geheim', this.stand()); }
  beitritt(client) { client.send('geheim', this.stand()); }
  name(sid) { return this.raum.state?.spieler?.get(sid)?.name ?? 'Jemand'; }
  melde(text) { this.raum.broadcast('meldung', text); }

  inReichweite(l, e, zuschlag = 0.35) {
    if ((l.ebene ?? 0) !== e.ebene || Math.hypot(e.x - l.x, e.z - l.z) > GEHEIM_REICH[e.art] + zuschlag) return false;
    if (e.art === 'tuer') return this.innen.hausAn(l.x, l.z) === e.haus;
    return this.raum.welt.kollision.sichtfrei(l.x, l.z, e.x, e.z, e.ebene, e.ebene);
  }
  // Spieler (oder Bot) nimmt/öffnet das Geheimnis id
  nimm(sid, id) {
    const l = this.raum.lauf.get(sid), e = this.liste.get(id);
    if (!l || !e || l.unten || l.aufT > 0 || l.fz != null || l.versteckt || this.gefunden.has(id) || !this.inReichweite(l, e)) return false;
    if (e.art === 'tuer') {
      if (!this.hatSchluessel(e)) { this.raum.clientSenden(sid, 'meldung', 'Abgeschlossen. Der Schlüssel liegt irgendwo in diesem Haus.'); return false; }
      this.gefunden.add(id); this.innen.sperren(e.tuer, false); this.raum.welt.botWeg?.verwerfen(); this.melde(`${this.name(sid)} schließt eine Tür auf.`);
    } else {
      this.gefunden.add(id);
      const [n, von] = e.art === 'zettel' ? this.zahlen().zettel : this.zahlen().andenken;
      if (e.art === 'zettel') { this.melde(`${this.name(sid)} hat einen Zettel gefunden (${n}/${von}).`); this.raum.clientSenden(sid, 'zettel', e.nr); }
      else if (e.art === 'stueck') this.melde(`${this.name(sid)} hat ein Andenken gefunden (${n}/${von}).`);
      else if (e.art === 'schluessel') this.melde(`${this.name(sid)} hat einen Schlüssel gefunden.`);
      else { this.vorratAnlegen(id + 'v', e.x, e.z, e); this.melde(`${this.name(sid)} hat ein Geheimversteck entdeckt: ${e.art === 'diele' ? 'unter einer losen Diele' : 'hinter einem Regal'}.`); }
    }
    this.beiFund?.(sid, e); this.senden(); return true;
  }

  schritt(dt) {
    if ((this.t -= dt) > 0 || !this.liste.size) return; this.t = BOT_FINDEN.takt;
    const anteil = (this.raum.einst.geheim?.botAnteil ?? 0) / 100; if (!(anteil > 0)) return;
    const menschen = [...this.raum.lauf.values()].filter(l => !l.bot && !l.afkBot);
    for (const [sid, l] of this.raum.lauf) {
      if (!l.bot || l.unten || l.versteckt || l.fz != null) continue;
      for (const e of this.liste.values()) {
        if (this.gefunden.has(e.id) || e.art === 'tuer' || (e.ebene !== (l.ebene ?? 0)) || Math.abs(e.x - l.x) > BOT_FINDEN.weit || Math.abs(e.z - l.z) > BOT_FINDEN.weit) continue;
        const art = e.art, gesamt = [...this.liste.values()].filter(q => q.art === art).length;
        if ((this.botZahl[art] ?? 0) >= Math.floor(gesamt * anteil)) continue;
        if (Math.hypot(e.x - l.x, e.z - l.z) > BOT_FINDEN.weit || !this.raum.welt.kollision.sichtfrei(l.x, l.z, e.x, e.z, e.ebene, e.ebene) || menschen.some(m => (m.ebene ?? 0) === e.ebene && Math.hypot(m.x - e.x, m.z - e.z) < BOT_FINDEN.menschNah)) continue;
        const zeit = (l.geheimT ??= new Map()), t = (zeit.get(e.id) ?? 0) + BOT_FINDEN.takt; zeit.set(e.id, t);
        if (t < BOT_FINDEN.dauer) continue;
        const alt = { x: l.x, z: l.z }; l.x = e.x; l.z = e.z; const ok = this.nimm(sid, e.id); l.x = alt.x; l.z = alt.z;   // er greift danach (Sicht und Nähe sind oben geprüft)
        if (ok) { this.botZahl[art] = (this.botZahl[art] ?? 0) + 1; break; }
      }
    }
  }
}
