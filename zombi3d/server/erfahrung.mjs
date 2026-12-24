// P3: Erfahrung und Zusatzstärken je Spielername, dauerhaft in erfahrung.json im Datenordner (nur Name, Erfahrung, verteilte Punkte; robust wie die Bestenliste).
// Punkte (server/punkte.mjs) werden zu Erfahrung (Faktor in der Verwaltung); je Stufe ein Fähigkeitspunkt, höchstens `max` Punkte. Bots leveln nicht.
// Client → Server: 'efPlus' Fähigkeit, 'efNeu' (alle Punkte neu verteilen). Server → Client (nur an den Spieler): 'ef' (stand()).
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { jsonLesen, jsonSchreiben, nameSauber, nameSchluessel, festhalten, zuSpeichern } from './jsonspeicher.mjs';
import { fortschritt, punkteGesamt, plusBegrenzt, verteilt, darfSteigen } from '../gemeinsam/erfahrung.mjs';

export const SPIELER_MAX = 2000;
const SICHERN = 5;

export class ErfahrungDatei {
  constructor(datei = null, darf = null) {
    this.datei = datei; this.darf = darf; this.liste = new Map(); this.geaendert = false;
    for (const e of jsonLesen(datei)?.liste ?? []) {
      const name = nameSauber(e?.name), xp = Math.floor(Number(e?.xp));
      if (name && Number.isFinite(xp) && xp >= 0) this.liste.set(nameSchluessel(name), { name, xp: Math.min(1e9, xp), s: plusBegrenzt(e.s, 99) });
    }
    this.fest = festhalten(this.liste);
  }
  lesen(name) { return this.liste.get(nameSchluessel(name)) ?? null; }
  holen(name) {
    const n = nameSauber(name), k = nameSchluessel(name); if (!n) return null;
    let e = this.liste.get(k);
    if (!e) {
      if (this.liste.size >= SPIELER_MAX) { const gast = x => (this.darf?.(x[1].name) ? 1 : 0); this.liste.delete([...this.liste].sort((a, b) => gast(a) - gast(b) || a[1].xp - b[1].xp)[0][0]); }   // zuerst Gäste
      this.liste.set(k, e = { name: n, xp: 0, s: plusBegrenzt({}, 0) });
    }
    return e;
  }
  merken() { this.geaendert = true; }
  speichern() { if (!this.geaendert) return; this.geaendert = false; jsonSchreiben(this.datei, { liste: zuSpeichern(this.liste, this.fest, this.darf) }); }
  vergessen(name) { const k = nameSchluessel(name); this.liste.delete(k); this.fest.delete(k); this.geaendert = true; this.speichern(); }   // Konto gelöscht
  leeren() { this.liste.clear(); this.fest.clear(); this.geaendert = true; this.speichern(); }
}

export class ErfahrungSystem {
  constructor(raum, datei = null) {
    this.raum = raum; this.datei = datei ?? new ErfahrungDatei(); this.t = SICHERN; this.dran = new Set();   // dran: wem noch der neue Stand fehlt
    raum.onMessage('efPlus', (c, id) => this.plusSetzen(c.sessionId, String(id)));
    raum.onMessage('efNeu', c => this.neuVerteilen(c.sessionId));
  }
  get einst() { return this.raum.einst.aufleveln ?? { an: false }; }
  get an() { return !!(this.einst.an && this.raum.einst.staerken); }
  mensch(sid) { const l = this.raum.lauf.get(sid), name = this.raum.state.spieler.get(sid)?.name; return l && !l.bot && name ? { l, name } : null; }
  level(e) { return fortschritt(e?.xp ?? 0, this.einst.basis).level; }
  // wirksame Zusatzstufen der Figur sid ({} bei Bots und abgeschaltet)
  plus(sid) {
    const m = this.an && this.mensch(sid), e = m && this.datei.lesen(m.name);
    return e ? plusBegrenzt(e.s, punkteGesamt(this.level(e), this.einst.max)) : {};
  }
  gib(sid, punkte) {
    const m = this.mensch(sid); if (!this.an || !m || m.l.suUnsterblich) return 0;
    const xp = Math.round(punkte * this.einst.faktor / 100 * (1 + vt(m.l.vt, 'ls', 'ep')));   // 14.12. Ausbildung Lehrsaal
    if (!(xp > 0)) return 0;
    const e = this.datei.holen(m.name), vorher = this.level(e);
    e.xp = Math.min(1e9, e.xp + xp); this.datei.merken(); this.dran.add(sid);
    const neu = this.level(e);
    if (neu > vorher && punkteGesamt(neu, this.einst.max) > punkteGesamt(vorher, this.einst.max)) this.raum.clientSenden(sid, 'meldung', `⬆️ Stufe ${neu}! Ein Fähigkeitspunkt ist frei (⭐ oben antippen).`);
    return xp;
  }
  stand(sid) {
    const m = this.mensch(sid), e = m && this.datei.lesen(m.name), f = fortschritt(e?.xp ?? 0, this.einst.basis), plus = this.plus(sid), gesamt = punkteGesamt(f.level, this.einst.max ?? 0);
    return { an: this.an, ...f, frei: Math.max(0, gesamt - verteilt(plus)), gesamt, max: this.einst.max ?? 0, plus };
  }
  senden(sid) { this.raum.clientSenden(sid, 'ef', this.stand(sid)); }
  plusSetzen(sid, id) {
    const m = this.mensch(sid); if (!this.an || !m) return false;
    const e = this.datei.holen(m.name), plus = this.plus(sid), held = this.raum.state.spieler.get(sid)?.figur;
    if (verteilt(plus) >= punkteGesamt(this.level(e), this.einst.max) || !darfSteigen(held, plus, id)) return false;
    e.s = { ...plus, [id]: (plus[id] ?? 0) + 1 };
    this.uebernehmen(sid); return true;
  }
  neuVerteilen(sid) {
    const m = this.mensch(sid); if (!this.an || !m) return false;
    this.datei.holen(m.name).s = plusBegrenzt({}, 0); this.uebernehmen(sid); return true;
  }
  uebernehmen(sid) { this.datei.merken(); this.datei.speichern(); this.raum.staerkenNeu(sid); this.senden(sid); }
  schritt(dt) {
    if ((this.t -= dt) > 0) return; this.t = 1;
    for (const sid of this.dran) this.senden(sid);
    this.dran.clear();
    if ((this.sichernT = (this.sichernT ?? 0) + 1) >= SICHERN) { this.sichernT = 0; this.datei.speichern(); }
  }
  // Einstellungen geändert oder Liste geleert
  alleNeu() { for (const sid of this.raum.lauf.keys()) { this.raum.staerkenNeu(sid); this.senden(sid); } }
}
