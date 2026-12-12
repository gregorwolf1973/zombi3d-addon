// P3: Evakuierung als Levelziel (Prinzip aus dem 2D-Vorbild zombies-addon/zombies/server/aufgaben.mjs: erst Aufgaben, dann Funkspruch, der Bus kommt).
// Ablauf (phase): 'aufgaben' (noch nicht genug erledigt) → 'bereit' (Funkruf am Safehouse oder überall mit Funkgerät) → 'warten' (Treffpunkt auf der Karte,
// Angriffswellen) → 'anfahrt' (der Bus fährt heran) → 'einsteigen' (alle Mitspieler an Bord, Bots kommen mit) → 'sieg' (Abschluss, danach neues Spiel).
// Verloren: liegen während der Evakuierung alle am Boden oder fährt der Bus leer ab → 'gescheitert' (Pause, dann neuer Funkruf; wahlweise neues Spiel).
// Client → Server: 'funkruf', 'bus' (ein- bzw. aussteigen). Server → Client: 'evak' (Stand, ausgabe()), 'abschluss' (Ergebnis).
import { hatFunkDing } from '../gemeinsam/sprache_regeln.mjs';
import { evakOrte, wegLaenge, wegOrt, BUS_L, BUS_B } from './evakweg.mjs';
import { aktionStarten, aktionAbbrechen } from './aktionen.mjs';
import { stueck, kreisTrifft } from '../gemeinsam/innenstuecke.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';

export const FUNK_DAUER = 4;       // s Funkspruch
export const FUNK_WEIT = 8;        // m um die Safehouse-Kiste (und überall im Safehouse)
export const BORD_REICH = 3;       // m um den Bus zum Einsteigen
export const BOT_FRIST = 20;       // s nach dem letzten Menschen steigen die übrigen Bots auf jeden Fall zu
export const ABFAHRT_S = 4;        // s zwischen „alle an Bord“ und Abfahrt
const BUS_TEMPO = 9, WEG_TEMPO = 8, SENDEN = 0.5, SENDEN_FAHRT = 0.2, WELLE_ERSTE = 12, WELLE_MAX = 90, WELLE_NEU_S = 10, WEG_S = 14;
const LAEUFT = new Set(['warten', 'anfahrt', 'einsteigen']);

export class EvakSystem {
  constructor(raum) {
    this.raum = raum; this.rnd = Math.random; this.beiEnde = null;   // beiEnde(sieg, anBord): Haken für Punkte
    this.neuStart();
    raum.onMessage('funkruf', c => this.funkruf(c.sessionId));
    raum.onMessage('bus', c => this.bus(c.sessionId));
  }
  get einst() { return this.raum.einst.evak ?? { an: false }; }
  get laeuft() { return LAEUFT.has(this.phase); }
  noetig() { const e = this.raum.einst; return e.aufgabenAnzahl > 0 && !this.raum.bogen?.an ? this.einst.aufgaben : 0; }   // mit Drei-Tage-Bogen gibt der Bogen den Funkruf frei   // ohne Aufgaben gibt es nichts zu erledigen
  neuStart() {
    if (this.raum.welt.kollision.sperre) this.sperreSetzen(null);
    this.phase = this.raum.einst.evak?.an ? 'aufgaben' : 'aus'; this.erledigt = 0; this.rest = 0; this.ort = null; this.fahrt = null; this.sendT = 0; this.stand = ''; this.ergebnis = null;
    for (const l of this.raum.lauf?.values() ?? []) l.anBord = false;
  }
  einstellungenGeaendert() {
    if (!this.einst.an) { this.neuStart(); this.senden(true); } else if (this.phase === 'aus') { this.phase = 'aufgaben'; this.senden(true); }
  }
  aufgabe() { if (this.phase !== 'aus') this.erledigt++; }
  melde(text) { this.raum.broadcast('meldung', text); }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? 'Spieler'; }
  menschen() { return [...this.raum.lauf].filter(([, l]) => !l.bot && !l.verwaist); }

  // ---------- Funkruf ----------
  amFunk(l) {
    if (hatFunkDing(l.inv)) return true;   // 0.99.92 auch das Kampf-Headset
    const k = this.raum.kiste, innen = this.raum.welt.innen, h = innen?.haeuser.find(q => q.plan.lager);
    return (l.ebene ?? 0) === 0 && (Math.hypot(l.x - k.x, l.z - k.z) <= FUNK_WEIT || (!!h && innen.haeuser[innen.hausAn(l.x, l.z)] === h));
  }
  funkruf(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.aufT > 0 || l.aktion || l.fz != null || this.phase !== 'bereit') return false;
    if (!this.amFunk(l)) { this.raum.clientSenden(sid, 'meldung', 'Zum Funken ins Safehouse gehen oder ein Funkgerät mitnehmen'); return false; }
    return aktionStarten(this.raum, sid, 'funk', FUNK_DAUER);
  }
  // Funkspruch abgesetzt: Treffpunkt wählen, Wartezeit beginnt
  starten(sid) {
    if (this.phase !== 'bereit') return false;
    const orte = evakOrte(this.raum.welt, this.raum.kiste); if (!orte.length) return false;
    const gut = orte.filter(o => o.stoert === orte[0].stoert && o.klein === orte[0].klein);
    this.ort = gut[Math.floor(this.rnd() * gut.length)];
    this.laenge = wegLaenge(this.ort.anfahrt); this.rest = Math.max(1, this.einst.wartezeit);
    this.fahrtDauer = Math.min(this.rest * 0.7, this.laenge / BUS_TEMPO * 1.4 + 2);   // erst Warten, dann Anfahrt
    this.phase = 'warten'; this.welleT = Math.min(WELLE_ERSTE, this.rest / 2); this.fahrt = null;
    this.melde(`📻 ${this.name(sid)} hat Hilfe gerufen: Der Bus kommt in ${zeit(this.rest)} zum Treffpunkt (Karte).`);
    this.senden(true); return true;
  }

  // ---------- Bus ----------
  // gesperrte Fläche des stehenden Busses (Kollision, auch für die Vorhersage der Clients); wer darin steht, wird zur Seite geschoben
  sperreSetzen(b) {
    const welt = this.raum.welt, k = welt.kollision, alt = k.sperre;
    k.sperre = null;
    if (b) {
      const s = stueck(b.x, b.z, Math.sin(b.w), Math.cos(b.w), BUS_L / 2, BUS_B / 2);
      this.raeumen(s, b);
      k.sperre = s;
    }
    const q = k.sperre ?? alt; if (q) welt.wegfeld?.neuBerechnen?.(q.cx, q.cz, BUS_L / 2 + 2);
  }
  // Figuren aus der Bahn: quer zum Bus hinausschieben; Zombies werden überfahren
  raeumen(s, b) {
    const k = this.raum.welt.kollision, qx = Math.cos(b.w), qz = -Math.sin(b.w);
    const raus = (o, r) => {
      if ((o.ebene ?? 0) !== 0 || !kreisTrifft(s, o.x, o.z, r)) return;
      const seite = (o.x - b.x) * qx + (o.z - b.z) * qz >= 0 ? 1 : -1;
      for (const sg of [seite, -seite]) for (let d = BUS_B / 2 + r + 0.2; d < BUS_B / 2 + 4; d += 0.4) {
        const quer = (o.x - b.x) * qx + (o.z - b.z) * qz, x = o.x + qx * (sg * d - quer), z = o.z + qz * (sg * d - quer);
        if (!k.blockiert(x, z, r) && !kreisTrifft(s, x, z, r)) { o.x = x; o.z = z; return; }
      }
    };
    for (const l of this.raum.lauf.values()) if (!l.anBord && l.fz == null) raus(l, 0.4);
    for (const m of this.raum.menschen?.liste.values() ?? []) raus(m, 0.35);
    const zs = this.raum.zombies;
    for (const z of [...zs.liste.values()]) if (!z.tot && (z.ebene ?? 0) === 0 && kreisTrifft(s, z.x, z.z, ZOMBIE_RADIUS)) zs.treffer(z, z.lp + 1, b.x, b.z, null);
  }
  abstandBus(l) {
    const b = this.fahrt; if (!b) return Infinity;
    const dx = l.x - b.x, dz = l.z - b.z, u = Math.sin(b.w), v = Math.cos(b.w);
    return Math.hypot(Math.max(Math.abs(dx * u + dz * v) - BUS_L / 2, 0), Math.max(Math.abs(dx * v - dz * u) - BUS_B / 2, 0));
  }
  bus(sid) {
    const l = this.raum.lauf.get(sid); if (!l) return false;
    if (l.anBord) return this.aussteigen(sid);
    if (this.phase !== 'einsteigen' || l.unten || l.aufT > 0 || l.fz != null || (l.ebene ?? 0) !== 0 || this.abstandBus(l) > BORD_REICH + 0.3) return false;
    this.anBord(sid, l); return true;
  }
  anBord(sid, l) {
    aktionAbbrechen(this.raum, sid); this.raum.verstecke.verlassen(sid); this.raum.fahr.aussteigen(sid, true);
    l.anBord = true; l.zielt = 0; l.helfenT = 0; l.anim = 'stehen'; l.queue.length = 0; l.lampe = false;
    if (this.fahrt && this.abstandBus(l) > BORD_REICH) { l.x = this.fahrt.x; l.z = this.fahrt.z; }
    this.sendT = 0;
  }
  aussteigen(sid) {
    const l = this.raum.lauf.get(sid); if (!l?.anBord || this.phase !== 'einsteigen') return false;
    l.anBord = false; l.ebene = 0; this.raeumen(this.raum.welt.kollision.sperre ?? stueck(l.x, l.z, 0, 1, 0, 0), this.fahrt);
    l.queue.length = 0; this.sendT = 0; return true;
  }

  // ---------- Wellen ----------
  welle(dt) {
    const e = this.einst; if (!(e.welle > 0) || !(e.staerke > 0)) return;
    if ((this.welleT -= dt) > 0) return; this.welleT = e.welle;
    const zs = this.raum.zombies, lebende = new Map([...this.raum.lauf].filter(([, l]) => !l.unten && !l.anBord && l.fz == null));
    if (!lebende.size || zs.lebend >= WELLE_MAX) return;
    const n = Math.min(WELLE_MAX - zs.lebend, Math.max(1, Math.round((4 + 4 * zs.zahl(lebende)) * e.staerke / 100)));
    zs.regie.wechsel('welle');
    const bus = this.fahrt ?? this.ort; if (bus && Number.isFinite(bus.x)) zs.merkeLaerm(bus.x, bus.z);   // Funk und Bus sind laut: die Welle zieht zum Treffpunkt
    if (!zs.horde(lebende, n, true) && zs.gedeckelt) this.welleT = Math.min(e.welle, WELLE_NEU_S);   // Obergrenze erreicht: bald noch einmal
    zs.wellenZug(lebende, n);
  }

  // ---------- Tick ----------
  schritt(dt) {
    if (this.phase === 'aus') return;
    if (this.phase === 'aufgaben' && this.erledigt >= this.noetig() && this.raum.lauf.size && (this.raum.bogen?.evakFrei() ?? true)) {
      this.phase = 'bereit'; if (this.noetig() && !this.raum.bogen?.an) this.melde('📻 Genug erledigt! Jetzt im Safehouse (oder mit Funkgerät) Hilfe rufen.'); this.sendT = 0;
    }
    if (this.laeuft) this.laufend(dt);
    else if (this.phase === 'sieg' || this.phase === 'gescheitert') this.ende(dt);
    if ((this.sendT -= dt) <= 0) { this.sendT = this.fahrt && !this.fahrt.steht ? SENDEN_FAHRT : SENDEN; this.senden(); }
  }
  laufend(dt) {
    const raum = this.raum;
    if (!this.menschen().length) { this.abbrechen(); return; }   // niemand mehr da: später neu rufen
    const alle = [...raum.lauf.values()].filter(l => !l.verwaist);
    if (alle.length && alle.every(l => l.unten)) { this.scheitern('Alle liegen am Boden – der Bus kehrt um.'); return; }
    this.welle(dt);
    this.rest -= dt;
    if (this.phase === 'warten') {
      if (this.rest <= this.fahrtDauer) { this.phase = 'anfahrt'; this.fahrt = { ...wegOrt(this.ort.anfahrt, 0), s: 0, steht: false }; this.melde('🚌 Der Bus ist unterwegs!'); this.sendT = 0; }
    } else if (this.phase === 'anfahrt') {
      const u = Math.max(0, Math.min(1, 1 - this.rest / this.fahrtDauer)), s = this.laenge * Math.sin(u * Math.PI / 2);   // bremst zum Halt hin ab
      this.fahren(this.ort.anfahrt, s);
      if (this.rest <= 0) {
        this.phase = 'einsteigen'; this.rest = this.einst.einsteigezeit; this.abfahrtT = ABFAHRT_S; this.fristT = BOT_FRIST;
        Object.assign(this.fahrt, { x: this.ort.x, z: this.ort.z, w: this.ort.w, steht: true }); this.sperreSetzen(this.fahrt);
        this.melde('🚌 Der Bus ist da – alle einsteigen!'); this.sendT = 0;
      }
    } else this.einsteigen(dt);
  }
  fahren(weg, s) {
    const o = wegOrt(weg, s); Object.assign(this.fahrt, o, { s });
    const b = this.fahrt; this.raeumen(stueck(b.x, b.z, Math.sin(b.w), Math.cos(b.w), BUS_L / 2, BUS_B / 2), b);
  }
  einsteigen(dt) {
    const raum = this.raum, menschen = this.menschen(), drin = menschen.filter(([, l]) => l.anBord), bots = [...raum.lauf].filter(([, l]) => l.bot);
    if (drin.length === menschen.length) {
      this.fristT -= dt;
      if (this.fristT <= 0) for (const [sid, l] of bots) if (!l.anBord) { if (l.unten) Object.assign(l, { unten: false, hilfe: 0, lp: 30 }); this.anBord(sid, l); }   // Bots kommen immer mit
      if (bots.every(([, l]) => l.anBord)) { if ((this.abfahrtT -= dt) <= 0) this.sieg(); return; }
    } else { this.fristT = BOT_FRIST; this.abfahrtT = ABFAHRT_S; }
    if (this.rest <= 0) { if (drin.length) this.sieg(); else this.scheitern('Niemand ist eingestiegen – der Bus fährt weiter.'); }
  }

  abfahren() { if (this.fahrt) { this.sperreSetzen(null); this.fahrt.steht = false; this.fahrt.s = 0; this.fahrt.weg = [[this.fahrt.x, this.fahrt.z], ...this.ort.weiter.slice(1)]; this.wegT = 0; } }
  sieg() {
    const bord = [...this.raum.lauf].filter(([, l]) => l.anBord), zurueck = this.menschen().filter(([, l]) => !l.anBord).map(([s]) => this.name(s));
    this.phase = 'sieg'; this.rest = this.einst.neuNach; this.abfahren(); this.sendT = 0;
    this.ergebnis = { sieg: true, gerettet: bord.map(([s]) => this.name(s)), zurueck, neuIn: this.rest };
    this.melde('🚌 Gerettet! Der Bus fährt ab.');
    this.beiEnde?.(true, bord.map(([s]) => s));
    this.raum.broadcast('abschluss', this.abschluss());
  }
  scheitern(grund) {
    const neu = this.einst.niederlageNeu;
    for (const l of this.raum.lauf.values()) l.anBord = false;
    this.phase = 'gescheitert'; this.rest = neu ? this.einst.neuNach : this.einst.pause; this.abfahren(); this.sendT = 0;
    this.melde(`Evakuierung gescheitert: ${grund}${neu ? '' : ` Neuer Funkruf in ${zeit(this.rest)} möglich.`}`);
    this.beiEnde?.(false, []);
    if (neu) { this.ergebnis = { sieg: false, grund, gerettet: [], zurueck: [], neuIn: this.rest }; this.raum.broadcast('abschluss', this.abschluss()); }
  }
  abbrechen() { for (const l of this.raum.lauf.values()) l.anBord = false; this.sperreSetzen(null); this.phase = 'bereit'; this.fahrt = null; this.ort = null; this.sendT = 0; }
  abschluss() { return { ...this.ergebnis, neuIn: Math.max(0, Math.ceil(this.rest)), punkte: this.raum.punkte?.zeilen() ?? [] }; }
  // nach Sieg oder Niederlage: der Bus fährt weg, danach neues Spiel bzw. neuer Funkruf
  ende(dt) {
    const f = this.fahrt;
    if (f?.weg) {
      this.wegT += dt; const s = Math.min(wegLaenge(f.weg), WEG_TEMPO * this.wegT * Math.min(1, this.wegT / 3));
      this.fahren(f.weg, s);
      for (const l of this.raum.lauf.values()) if (l.anBord) { l.x = f.x; l.z = f.z; }
      if (this.wegT > WEG_S && this.phase === 'gescheitert') this.fahrt = null;
    }
    if ((this.rest -= dt) > 0) return;
    if (this.phase === 'sieg' || this.ergebnis) this.raum.neuesSpiel();
    else { this.phase = 'bereit'; this.fahrt = null; this.ort = null; this.melde('📻 Das Funkgerät rauscht wieder – ihr könnt neu rufen.'); this.sendT = 0; }
  }

  // ---------- Netz ----------
  ausgabe() {
    const f = this.fahrt;
    return { phase: this.phase, erledigt: Math.min(this.erledigt, this.noetig()), noetig: this.noetig(), rest: Math.max(0, Math.ceil(this.rest)),
      treff: this.ort ? [r1(this.ort.x), r1(this.ort.z)] : null, bus: f ? [r2(f.x), r2(f.z), Math.round(f.w * 1000) / 1000, f.steht ? 1 : 0] : null,
      drin: [...this.raum.lauf.values()].filter(l => l.anBord).length, alle: [...this.raum.lauf.values()].filter(l => !l.verwaist).length };
  }
  senden(sofort = false) {
    const a = this.ausgabe(), s = JSON.stringify(a);
    if (!sofort && s === this.stand) return;
    this.stand = s; this.raum.broadcast('evak', a);
  }
  beitritt(client) { client.send('evak', this.ausgabe()); if (this.ergebnis && (this.phase === 'sieg' || this.phase === 'gescheitert')) client.send('abschluss', this.abschluss()); }
  aufraeumen() { this.sperreSetzen(null); }   // die Welt gehört allen Räumen

  // ---------- Bots ----------
  // Bus steht: Bots laufen hin und steigen ein, sobald ein Mensch drin oder in der Nähe ist. true = das bestimmt den Denkschritt
  botSchritt(sid, l, b) {
    if (this.phase !== 'einsteigen') return false;
    const menschen = this.menschen(), los = menschen.some(([, m]) => m.anBord || this.abstandBus(m) < 20) || this.rest < 30;
    if (!los || this.raum.bots.liegender(sid, l)) return false;
    const f = this.fahrt;
    if ((l.ebene ?? 0) === 0 && this.abstandBus(l) <= BORD_REICH - 0.5) { this.anBord(sid, l); return true; }
    const seite = (l.x - f.x) * Math.cos(f.w) - (l.z - f.z) * Math.sin(f.w) >= 0 ? 1 : -1, q = BUS_B / 2 + 1.2, laengs = ((l.bot?.nr ?? 0) % 5 - 2) * 2;
    b.tun = { key: 'bus', ziel: { x: f.x + Math.cos(f.w) * seite * q + Math.sin(f.w) * laengs, z: f.z - Math.sin(f.w) * seite * q + Math.cos(f.w) * laengs, ebene: 0 }, halt: 0.8, rennen: true };
    return true;
  }
}
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
export const zeit = s => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')} min`; };
