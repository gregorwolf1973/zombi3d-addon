// Drei-Tage-Bogen (0.49.0, Plan vom 2.12.): Das Spiel bekommt einen Ablauf über mehrere Spieltage bis zur Evakuierung. Einstellungen je Level (Verwaltung):
// bogen.an, bogen.tage (2–5, Vorgabe 3), bogen.menschen (Menschen retten je Rettungstag, Vorgabe 10), bogen.benzin (Benzinkanister am letzten Tag, Vorgabe 2).
//   Tag 1           „Sichert das Safehouse“: Vorräte sammeln, Türen und Fenster des Safehouse verbarrikadieren (Ziel: BARRIKADEN_ZIEL Barrikaden).
//   jede Nacht      „Verschanzt euch bis Sonnenaufgang“: zu Nachtbeginn und dann alle WELLE_S zieht eine Horde zum Safehouse. Steht bei Sonnenaufgang noch jemand, ist die Nacht geschafft.
//   Tag 2 … vorletzter  „Rettet N Menschen ins Safehouse“: Menschen schließen sich an, wer ihnen nahe kommt (server/menschen.mjs, m.folgt); an einer Tür des Safehouse
//                   sind sie in Sicherheit. Fehlen Menschen auf der Karte, kommen zu Tagesbeginn welche dazu.
//   letzter Tag     „Bringt Benzin ins Safehouse, dann ruft Hilfe“: Kanister im Safehouse abgeben (wer sie trägt und drinnen steht), danach gibt die Evakuierung den Funkruf frei.
// Tageswechsel = Sonnenaufgang (Ende der Morgendämmerung, gemeinsam/tageszeit.mjs dunkel() wird 0); Nacht = ab der Abenddämmerung (dunkel() > 0,5).
// Anzeige: als erste Zeile der Aufgabenliste (server/aufgaben.mjs ausgabe(), id 'bogen'), dazu Meldungen. Ohne Bogen gilt die Evakuierung wie bisher (Zahl der Aufgaben).
import { imSafehouse } from './ansteckung.mjs';

export const BARRIKADEN_ZIEL = 3;
export const WELLE_S = 180;          // s zwischen zwei Nachtwellen
export const FOLGE_NAH = 4, FOLGE_WEIT = 45, RETTUNG_NAH = 4.5;   // m: anschließen, verlieren, an der Safehouse-Tür in Sicherheit
const TAKT = 0.5;

export class BogenSystem {
  constructor(raum) { this.raum = raum; this.neuStart(); }
  get einst() { return this.raum.einst.bogen ?? { an: false }; }
  get an() { return !!this.einst.an; }
  neuStart() {
    this.tag = 1; this.nacht = false; this.gerettet = 0; this.benzin = 0; this.nachtOk = 0; this.welleT = 0; this.t = 0; this.letzter = '';
    for (const m of this.raum.menschen?.liste.values() ?? []) m.folgt = null;
  }
  get tage() { return Math.max(2, Math.min(5, Math.round(this.einst.tage ?? 3))); }
  get letzterTag() { return this.tag >= this.tage; }
  // Ziel des Abschnitts: { sym, text, f, z, ort? }
  ziel() {
    const e = this.einst, kopf = `Tag ${this.tag}/${this.tage}`;
    if (this.nacht) return { sym: '🌙', text: `${kopf}, Nacht: Verschanzt euch im Safehouse bis Sonnenaufgang`, f: 0, z: 0, ort: this.safeOrt() };
    if (this.tag === 1) return { sym: '🔨', text: `${kopf}: Vorräte sammeln und das Safehouse verbarrikadieren`, f: Math.min(BARRIKADEN_ZIEL, this.barrikaden()), z: BARRIKADEN_ZIEL, ort: this.safeOrt() };
    if (!this.letzterTag) return { sym: '🧑‍🤝‍🧑', text: `${kopf}: Rettet Menschen ins Safehouse (sie folgen euch, wenn ihr nah herangeht)`, f: Math.min(this.gerettet, e.menschen ?? 10), z: e.menschen ?? 10 };
    const z = e.benzin ?? 2;
    return { sym: '⛽', text: this.benzin >= z ? `${kopf}: Ruft im Safehouse Hilfe – der Bus holt euch` : `${kopf}: Bringt Benzinkanister ins Safehouse, dann ruft Hilfe`, f: Math.min(this.benzin, z), z, ort: this.safeOrt() };
  }
  eintrag() {
    if (!this.an) return null;
    const a = this.ziel(); return { id: 'bogen', sym: a.sym, text: a.text, f: a.f, z: a.z, ok: 0, ...(a.ort ? { ort: [Math.round(a.ort.x * 10) / 10, Math.round(a.ort.z * 10) / 10] } : {}) };
  }
  // Darf die Evakuierung zum Funkruf übergehen? Mit Bogen: erst am letzten Tag, wenn das Benzin da ist (danach auch nachts)
  evakFrei() { return !this.an || (this.letzterTag && this.benzin >= (this.einst.benzin ?? 2)); }
  safeOrt() { const k = this.raum.kiste ?? this.raum.welt.start?.[0]; return k ? { x: k.x, z: k.z } : null; }
  barrikaden() { const b = this.raum.barrikaden; return b?.einst?.an ? b.tueren.filter(t => b.wert(t) > 0).length : 0; }
  tuerenSafehouse() { return this._tueren ??= (this.raum.barrikaden?.tueren ?? []).filter(t => (t.ebene ?? 0) === 0); }
  melde(text) { this.raum.broadcast('meldung', text); }
  lebende() { const m = new Map(); for (const [id, l] of this.raum.lauf) if (!l.unten && !l.verwaist) m.set(id, l); return m; }

  schritt(dt) {
    if (!this.an) { if (this.war) { this.war = false; this.neuStart(); this.raum.aufgaben.geaendert = true; } return; }
    if (!this.war) { this.war = true; this.raum.aufgaben.geaendert = true; }
    if ((this.t -= dt) > 0) return; const dtT = TAKT - this.t; this.t = TAKT;
    const d = this.raum.zeit.dunkel();
    if (!this.nacht && d > 0.5) this.nachtBeginn();
    else if (this.nacht && d === 0) this.sonnenaufgang();
    if (this.nacht) this.nachtSchritt(dtT);
    else if (this.tag > 1 && !this.letzterTag) this.rettenSchritt();
    else if (this.letzterTag) this.benzinSchritt();
    const s = JSON.stringify(this.ziel()); if (s !== this.letzter) { this.letzter = s; this.raum.aufgaben.geaendert = true; }
  }

  nachtBeginn() {
    this.nacht = true; this.welleT = 0;
    for (const m of this.raum.menschen?.liste.values() ?? []) m.folgt = null;
    this.melde(`🌙 Die Nacht beginnt (Tag ${this.tag}). Verschanzt euch im Safehouse – sie kommen!`);
  }
  nachtSchritt(dt) {
    if ((this.welleT -= dt) > 0) return; this.welleT = WELLE_S;
    const zs = this.raum.zombies, sp = this.lebende(), k = this.safeOrt(); if (!sp.size || !k) return;
    zs.merkeLaerm(k.x, k.z, 0);   // die Horde zieht zum Safehouse (Hordenziel = letzter Lärm)
    const n = Math.max(6, Math.round((this.raum.einst.hordeJeSpieler || 6) * zs.zahl(sp)));
    zs.horde(sp, n, true);
  }
  sonnenaufgang() {
    this.nacht = false; const geschafft = this.lebende().size > 0;
    if (geschafft) this.nachtOk++;
    this.tag = Math.min(this.tage, this.tag + 1);   // der letzte Tag bleibt, bis der Bus kommt
    this.melde(geschafft ? `🌅 Nacht überstanden! Tag ${this.tag} von ${this.tage} beginnt.` : `🌅 Der Morgen graut – Tag ${this.tag} von ${this.tage}.`);
    if (!this.letzterTag) { this.gerettet = 0; this.menschenAuffuellen(); this.melde('🧑‍🤝‍🧑 Überlebende rufen um Hilfe: Bringt sie ins Safehouse!'); }
    else this.melde('⛽ Letzter Tag: Bringt Benzin ins Safehouse und ruft dann den Bus.');
  }
  // Für den Rettungstag genug Menschen auf der Karte (verteilt, wie beim Spielstart die fernen)
  menschenAuffuellen() {
    const ms = this.raum.menschen; if (!ms) return;
    const da = [...ms.liste.values()].filter(m => !m.gebissen).length, soll = (this.einst.menschen ?? 10) + 2;
    if (da < soll) ms.aufstellenFern(soll - da);
  }
  // Menschen schließen sich an, folgen und sind an der Safehouse-Tür gerettet
  rettenSchritt() {
    const ms = this.raum.menschen; if (!ms) return;
    const k = this.raum.welt.kollision, tueren = this.tuerenSafehouse();
    const spieler = [...this.raum.lauf].filter(([, l]) => !l.unten && l.fz == null && !l.versteckt && !l.suUnsichtbar && !(l.ebene > 0));
    for (const m of [...ms.liste.values()]) {
      if (m.gebissen) { m.folgt = null; continue; }
      const f = m.folgt && this.raum.lauf.get(m.folgt);
      if (f && (f.unten || Math.hypot(f.x - m.x, f.z - m.z) > FOLGE_WEIT)) m.folgt = null;
      if (!m.folgt) for (const [id, l] of spieler) {
        if (Math.hypot(l.x - m.x, l.z - m.z) > FOLGE_NAH || !k.sichtfrei(m.x, m.z, l.x, l.z, 0)) continue;
        m.folgt = id; m.ziel = null; this.raum.clientSenden(id, 'meldung', '🧑 Ein Mensch folgt dir – bring ihn zum Safehouse!'); break;
      }
      if (m.folgt && (tueren.some(t => Math.hypot(t.x - m.x, t.z - m.z) < RETTUNG_NAH) || imSafehouse(this.raum, m))) {
        const wer = m.folgt; ms.liste.delete(m.kennung); this.gerettet++;
        this.raum.punkte?.gerettet?.(wer);
        this.melde(`🏠 Ein Mensch ist im Safehouse in Sicherheit (${Math.min(this.gerettet, this.einst.menschen ?? 10)}/${this.einst.menschen ?? 10}).`);
        if (this.gerettet === (this.einst.menschen ?? 10)) this.melde('✅ Genug gerettet! Haltet durch bis morgen.');
      }
    }
  }
  // Benzin: wer im Safehouse steht, gibt seine Kanister ab
  benzinSchritt() {
    const z = this.einst.benzin ?? 2; if (this.benzin >= z) return;
    for (const l of this.raum.lauf.values()) {
      if (l.unten || !imSafehouse(this.raum, l)) continue;
      const n = Math.min(l.inv.zaehle('benzin'), z - this.benzin); if (n <= 0) continue;
      l.inv.entferne('benzin', n); this.benzin += n;
      this.melde(this.benzin >= z ? '⛽ Genug Benzin! Jetzt im Safehouse Hilfe rufen.' : `⛽ Benzin abgegeben (${this.benzin}/${z}).`);
    }
  }
}
