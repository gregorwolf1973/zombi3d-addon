// Zombie-System des Raums: Nachschub (außerhalb der Sicht), Horden, Tick (KI → Trennung), Nahkampf-Treffer, Tod/Leichen.
// Rechnet auf einfachen Objekten (x/z in Metern); ins Schema kopiert raum.mjs gerundet (netzfeld.mjs). Vorbild: zombies/server/raum.mjs
// (`zombiesAuffuellen`, `neuerZombie`, `zombieAbstand`) und welle.mjs (Horde, hier stark vereinfacht).
import { schutz } from './artillerieschutz.mjs';
import { leichenBleiben, LEICHEN_DAUER } from './leichen.mjs';
import { UG } from '../gemeinsam/tiefgarage.mjs';
import { MUENDUNGSFEUER } from '../gemeinsam/gegner.mjs';
import { ZOMBIE_SPAWN, ZOMBIE_RADIUS, ROLLE } from '../gemeinsam/regeln.mjs';
import { imKegel } from '../gemeinsam/nahkampf.mjs';
import { UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { WurfSystem } from './wurf.mjs';
import { zombieDenken, neuerZombieZustand, laermHoeren, SPIELER_ABSTAND } from './zombie_ki.mjs';
import { hoer } from './staerken.mjs';
import { Einkreisen } from './ki_einkreisen.mjs';
import { Bedrohung } from './ki_haken.mjs';
import { sprungAbbrechen } from './ki_sprung.mjs';
import { kletterAbbrechen } from './ki_klettern.mjs';
import { verwunden } from './verwundete.mjs';
import { trefferStelle, HUMPELN_KI } from '../gemeinsam/soldatentun.mjs';
import { trefferFolge, WUCHT_TAUMEL } from './ki_treffer.mjs';
import { rolleWaehlen, rolleSetzen, wecken, BRECHER } from './ki_rollen.mjs';
import { Suchsystem } from './ki_suchen.mjs';
import { wegeVon } from './ki_weg.mjs';
import { BOSSE, BOSS_TREFFER_MAX } from '../gemeinsam/boss.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { Verstecke } from './verstecke.mjs';
import { Regie, gruppenLage } from './regie.mjs';
import { istMensch } from '../gemeinsam/menschen.mjs';
import { amPosten } from '../gemeinsam/postenpanzer.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { GEGNER, soldatSeite } from '../gemeinsam/gegner.mjs';
import { soldatDenken, neuerSoldatZustand, unterBeschuss } from './gegner_ki.mjs';

const REGIE_TAKT = 1, WELLE_ZUG_S = 7, WELLE_WEITE = 90, WELLE_JE_SPIELER = 3;   // P6: Takt der Regie; in Wellen ziehen alle 7 s Untätige zum letzten Lärm
const DECKEL_TAKT = 1, HORDE_MIN = 4, HORDE_NEU_S = 20;   // Obergrenze: Prüftakt in s; kleinere (gekappte) Horden kommen nicht; neuer Versuch nach s
const WEG_ABSTAND = 190;      // m: untätige Zombies weit weg von allen Spielern verschwinden (Vorbild 1500 px)
const SPAWN_MIN = 45, SPAWN_MAX = 105, SPAWN_FREI = 95;   // m (Vorbild 380–830 px); ab SPAWN_FREI auch ohne Sichtschutz
const TRENN = 0.7, TRENN_HORDE = 0.55;   // m Mindestabstand (Vorbild 2 bzw. 1,5 Radien)
const TRENN_SCHRITT = 0.3;   // m je Teilschritt beim Auseinanderschieben (dünnste Sperrzone: 6-cm-Geländer + zwei Zombie-Radien = 0,76 m)
const ZELLE = 2;
const NEBEN_RUECK = 0.8;
export const LEICHEN_MAX = 60;   // so viele Leichen liegen höchstens gleichzeitig (die ältesten verschwinden zuerst; Liegezeit lang, Netz/Zeichnen bleiben billig)
const TUER_SPAWN_ABSTAND = 15, INNEN_ANTEIL = 0.1;   // m (Vorbild TUER_SPAWN_ABSTAND 120 px); Anteil der Neuzugänge, die in einem Haus erscheinen      // m Rückstoß beim Treffer

export class ZombieSystem {
  constructor({ welt, einst, rnd = Math.random }) {
    this.welt = welt; this.einst = einst; this.rnd = rnd;
    this.liste = new Map(); this.nr = 0; this.zeit = 0;
    this.nachspawn = 0; this.erste = true; this.nachschubAn = einst.spielart !== 'gefecht';   // aus: im Gefecht und in Tests
    this.hordeT = einst.hordeStartS; this.meldung = null;
    this.laermZuletzt = null; this.gebiet = null;   // letzter Lärm von Spielern/Bots; zuletzt gesehener Ort (Ziele von Horden und Wellen)
    this.wuerfe = new WurfSystem({ welt, rnd });   // Geschosse der werfenden Arten (server/wurf.mjs)
    this.einkreisen = new Einkreisen();            // P6: Angriffsplätze um jedes Ziel
    this.bedrohung = new Bedrohung();              // P6: wer im Visier ist, schlägt Haken
    this.sprungSperre = new Map();                 // P6: Ziel → Zeit, bis zu der kein weiterer Sprung auf es beginnt
    this.suche = new Suchsystem();                 // P6: gründliches Suchen
    this.verstecke = new Verstecke();              // P7: Raum meldet Orte an
    this.gefunden = null;                          // P7: (id, zombie) – ein Zombie hat jemanden in seinem Versteck entdeckt
    this.regie = new Regie(); this.regieWerte = null; this.regieT = 0; this.seitHorde = 0; this.zugT = 0;   // P6: Spielleiter
    this.gruppe = null;                            // (→ Figuren) alle Spieler und Bots, auch Liegende (setzt der Raum); sonst die lebenden
    this.deckelT = 0; this.gedeckelt = false;      // Obergrenze: Takt; hat sie die letzte Horde gekappt?
    this.beute = null;                             // 0.32.0: (→ Map id → Ziel) Menschen der Stadt, die Zombies jagen wie Spieler (setzt der Raum)
    this.schuesse = [];                            // 0.70.0: Schüsse feindlicher Soldaten dieses Takts (server/gegner.mjs senden)
  }
  // P3: neues Spiel
  neuStart() {
    this.liste.clear(); this.nachspawn = 0; this.erste = true; this.hordeT = this.einst.hordeStartS; this.meldung = null; this.besiegt = 0; this.seitHorde = 0; this.regie = new Regie(); this.regieWerte = null; this.laermZuletzt = null; this.gebiet = null; this.deckelT = 0; this.gedeckelt = false;
    this.wuerfe = new WurfSystem({ welt: this.welt, rnd: this.rnd }); this.schuesse.length = 0; this.verlauf = []; this.sprungSperre.clear();
  }
  // Nach einer Änderung der Gegner-Verhalten (P6): was abgeschaltet ist, endet sofort
  kiBereinigen() {
    const ki = this.einst.ki ?? {};
    for (const z of this.liste.values()) { if (!ki.einkreisen) z.platz = null; if (!ki.haken) { z.bedrohtT = 0; z.geduckt = false; } if (!ki.sprung && z.sprung) { z.sprung = null; z.anim = 0; } if (!ki.suchen) z.suche = null; if (!ki.regie) this.regieWerte = null; if (!ki.rollen) { wecken(z, ki); z.schreiT = 0; if (z.rolle) { z.rolle = ROLLE.normal; z.zaeh = 1; z.schadenF = 1; } } }
  }
  // Schuss eines Spielers von q (Lauf) in Richtung w: die Zombies in der Schussrichtung fühlen sich bedroht (P6, server/schiessen.mjs)
  beschuss(q, w, jager = null) {
    q.mfBis = this.zeit + MUENDUNGSFEUER;   // 0.71.0 Mündungsfeuer: nachts verrät sich, wer schießt
    this.soldatenBeschuss(q, w, jager); if (this.einst.ki?.haken) this.bedrohung.schuss(q, w, [...this.liste.values()].filter(z => !z.tot && !z.boss && !z.soldat), this.welt.kollision); }
  // 0.71.0: Soldaten nahe der Schussbahn (±2,5 m, 0.99.20: 150 m statt 90 m) gehen in Deckung
  soldatenBeschuss(q, w, jager) {
    for (const z of this.liste.values()) {
      if (!z.soldat || z.tot || (q.seite ?? 'bw') === z.seite) continue;   // 0.77.0 Schüsse der eigenen Seite bedrohen nicht
      const dx = z.x - q.x, dz = z.z - q.z, d = Math.hypot(dx, dz), ab = Math.atan2(Math.sin(Math.atan2(dx, dz) - w), Math.cos(Math.atan2(dx, dz) - w));
      if (d < 150 && Math.abs(ab) < Math.PI / 2 && Math.abs(Math.sin(ab)) * d < 2.5) { unterBeschuss(z); if (!z.s.sieht) { z.ziel ??= jager; z.zuletzt = { x: q.x, z: q.z, e: q.ebene ?? 0 }; z.verloren = 0; } this.truppWarnen(z, q.x, q.z, q.ebene ?? 0, jager); }
    }
  }
  // 11.12. Wird einer getroffen oder knapp verfehlt, kennt der ganze Trupp sofort die Richtung und nimmt Deckung bzw. erwidert das Feuer
  truppWarnen(z, x, z0, ebene, jager) {
    if (!z.trupp) return;
    if ((z.trupp.warnT ?? -9) > this.zeit - 0.5) return; z.trupp.warnT = this.zeit;
    for (const o of this.liste.values()) {
      if (o === z || o.tot || !o.soldat || o.trupp !== z.trupp) continue;
      unterBeschuss(o, 2); if (!o.s.sieht) { o.ziel ??= jager; o.zuletzt = { x, z: z0, e: ebene }; o.verloren = 0; }
    }
  }
  get lebend() { let n = 0; for (const z of this.liste.values()) if (!z.tot) n++; return n; }
  soll(n) { const e = this.einst; return Math.round(e.zombiesGrund + e.zombiesJeSpieler * n); }
  zahl(spieler) { let n = 0; for (const p of spieler.values()) n += p.bot ? 0.5 : 1; return n; }   // Bots zählen halb (wie im 2D-Vorbild)

  // Arten, die erzeugt werden (Netz-Indizes): je Level in der Verwaltung angehakt (einst.zombieArten), sonst die Comic-Arten; gleich verteilt
  arten() { const a = this.einst.zombieArten; return a?.length ? a : ZOMBIE_SPAWN; }
  zufallsTyp() { const a = this.arten(); return a[Math.floor(this.rnd() * a.length)]; }
  // Nach einer Änderung der Arten: untätige Zombies abgewählter Arten verschwinden (der Nachschub ersetzt sie); wer jagt oder zur Horde gehört, bleibt
  artenBereinigen() {
    const a = new Set(this.arten()); let n = 0;
    for (const z of [...this.liste.values()]) if (!z.tot && !z.ziel && !z.horde && !z.boss && !z.soldat && !a.has(z.typ)) { this.liste.delete(z.id); n++; }
    return n;
  }

  // lage: { drinnen, horde } für die Wahl der Rolle (P6); rolle erzwingt eine
  spawn(x, z, typ = this.zufallsTyp(), ebene = 0, lage = {}, rolle = rolleWaehlen(this.einst, typ, this.rnd, lage)) {
    const id = String(++this.nr);
    const o = { id, x, z, ebene, blick: this.rnd() * Math.PI * 2, lp: this.einst.zombieLp, lpMax: this.einst.zombieLp, tot: false, leicheT: 0, ...neuerZombieZustand(this.rnd, typ) };
    if (rolle) rolleSetzen(o, rolle);
    const art = ZOMBIE_TYPEN[typ]; if (GEGNER[art]) { o.soldat = art; o.seite = soldatSeite(art); o.lp = o.lpMax = this.einst.truppen.lp; o.tempoF = 1; o.s = neuerSoldatZustand(this.rnd); }
    this.liste.set(id, o); return o;
  }

  // Punkt im Ring um einen zufälligen Spieler, frei, nicht in einem Haus, außerhalb der Sicht (Haus dazwischen oder weit weg)
  spawnPunkt(spieler, abstandMin = SPAWN_MIN) {
    const ps = [...spieler.values()]; if (!ps.length) return null;
    const k = this.welt.kollision;
    for (let v = 0; v < 80; v++) {
      const p = ps[Math.floor(this.rnd() * ps.length)], w = this.rnd() * Math.PI * 2, d = abstandMin + this.rnd() * (SPAWN_MAX - abstandMin);
      const x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.3)) continue;
      const inn = this.welt.innen;
      if (inn && (inn.hausAn(x, z) >= 0 || this.tuerNah(x, z, TUER_SPAWN_ABSTAND))) continue;
      if (amPosten(this.welt.grenze, x, z, this.einst.militaer?.ruhe ?? 0, this.postenGefallen)) continue;   // 0.50.0: am Bundeswehrposten ist man ziemlich sicher   // nie im Haus (nur gezielt, siehe innenPunkt) und nicht dicht an Haustüren (Vorbild 120 px = 15 m)
      let ok = true;
      for (const q of ps) {
        const dq = Math.hypot(q.x - x, q.z - z);
        if (dq < abstandMin || (dq < SPAWN_FREI && k.sichtfrei(q.x, q.z, x, z))) { ok = false; break; }   // im Blickfeld eines Spielers
      }
      if (ok) return { x, z };
    }
    return null;
  }

  haustueren() { return this._haustueren ??= [...(this.welt.innen?.tueren.values() ?? [])].filter(t => t.haus); }
  // steht eine Haustür näher als r an (x, z)? (Ortsraster statt aller Türen der Karte)
  tuerNah(x, z, r) { return (this._tuerRaster ??= Raster.vonPunkten(this.haustueren(), t => [t.x, t.z])).bereich(x - r, z - r, x + r, z + r).some(t => Math.hypot(t.x - x, t.z - z) < r); }
  // M4a: gelegentlich erscheint ein Zombie in einem Raum eines Hauses (Plätze aus dem Hausplan): 45–105 m von allen Spielern, nie in deren Sicht
  innenPunkt(spieler) {
    const inn = this.welt.innen; if (!inn) return null;
    const ps = [...spieler.values()], k = this.welt.kollision; if (!ps.length) return null;
    // 0.48.0: nur Plätze im Ring um einen Spieler (Ortsraster) – vorher zufällig über die ganze Karte, auf der großen Karte fand sich so selten einer
    const raster = this._platzRaster ??= Raster.vonPunkten(inn.zombiePlaetze(), q => [q.x, q.z]), p0 = ps[Math.floor(this.rnd() * ps.length)];
    const plaetze = raster.bereich(p0.x - SPAWN_MAX, p0.z - SPAWN_MAX, p0.x + SPAWN_MAX, p0.z + SPAWN_MAX); if (!plaetze.length) return null;
    for (let v = 0; v < 30; v++) {
      const q = plaetze[Math.floor(this.rnd() * plaetze.length)];
      if (k.grenze && !k.grenze.innen(q.x, q.z)) continue;   // Häuser hinter den Rändern (0.39.0): kein Zombie von außerhalb der Fläche
      if (!inn.verschlossen(q.x, q.z, q.ebene ?? 0) && ps.every(p => { const d = Math.hypot(p.x - q.x, p.z - q.z); return d >= SPAWN_MIN && d <= SPAWN_MAX && !k.sichtfrei(p.x, p.z, q.x, q.z, p.ebene ?? 0, q.ebene ?? 0) && !k.sichtfrei(p.x, p.z, q.x, q.z, q.ebene ?? 0); })) return { x: q.x, z: q.z, ebene: q.ebene ?? 0, drinnen: true };
    }
    return null;
  }

  // Obergrenze gleichzeitig lebender Zombies (Verwaltung, je Level; Leichen zählen nicht). Sie gilt für Nachschub, Horden und Wellen
  get deckel() { return this.einst.zombiesMax ?? Infinity; }
  // außer Sicht aller Figuren (Abstand und Sicht wie beim Nachschub)
  unsichtbar(z, figuren) {
    const k = this.welt.kollision, e = z.ebene ?? 0;
    return figuren.every(p => { const d = Math.hypot(p.x - z.x, p.z - z.z); return d >= SPAWN_MIN && (d >= SPAWN_FREI || (!k.sichtfrei(p.x, p.z, z.x, z.z, p.ebene ?? 0, e) && !k.sichtfrei(p.x, p.z, z.x, z.z, e))); });
  }
  // Wer darf unbemerkt verschwinden? Erst Untätige, dann Beschäftigte, Horde, Jäger – je Gruppe die fernsten zuerst. nurUntaetige: nur die erste Gruppe (Platz für eine Horde)
  entbehrlich(spieler, anzahl, nurUntaetige = false) {
    const figuren = [...(this.gruppe?.() ?? spieler.values())], aus = [];
    const rang = z => z.ziel ? 3 : z.horde ? 2 : z.punkt || z.suche ? 1 : 0;
    const kand = [...this.liste.values()].filter(z => !z.tot && !z.boss && !z.soldat && !(nurUntaetige && rang(z))).map(z => ({ z, r: rang(z), d: this.abstand(z, figuren) })).sort((a, b) => a.r - b.r || b.d - a.d);
    for (const { z } of kand) { if (aus.length >= anzahl) break; if (this.unsichtbar(z, figuren)) aus.push(z); }
    return aus;
  }
  // Grenze überschritten (gesenkt, Altbestand): Überzählige verschwinden außer Sicht; wen jemand sehen könnte, der bleibt vorerst
  deckelSchritt(dt, spieler) {
    if ((this.deckelT -= dt) > 0) return; this.deckelT = DECKEL_TAKT;
    const zuviel = this.lebend - this.deckel;
    if (zuviel > 0) for (const z of this.entbehrlich(spieler, zuviel)) this.liste.delete(z.id);
  }

  nachschub(dt, spieler) {
    const n = spieler.size; if (!n || !this.nachschubAn) return;
    const grund = this.soll(this.zahl(spieler)), faktor = this.regieWerte?.spawn ?? 1, soll = Math.round(grund * faktor); let da = 0;   // P6: die Regie hebt oder senkt den Nachschub
    for (const z of this.liste.values()) if (!z.tot && !z.horde && !z.verwandelt && !z.boss) da++;   // verwandelte Menschen kommen zum Nachschub hinzu
    // zu viele (Spielerzahl gesunken): die am weitesten entfernten, nicht jagenden verschwinden
    if (da > Math.max(soll, grund)) {   // (in Ruhephasen verschwindet niemand, es rückt nur weniger nach)
      const ab = [...this.liste.values()].filter(z => !z.tot && !z.horde && !z.ziel && !z.verwandelt && !z.boss && (!this.regieWerte || this.abstand(z, spieler) > SPAWN_MIN)).sort((a, b) => this.abstand(b, spieler) - this.abstand(a, spieler));
      for (const z of ab.slice(0, da - Math.max(soll, grund))) this.liste.delete(z.id);
      return;
    }
    this.nachspawn -= dt;
    const platz = this.deckel - this.lebend;
    if (da >= soll || platz <= 0 || this.nachspawn > 0) return;
    const anzahl = Math.min(platz, this.erste ? Math.max(1, grund - da) : 1);   // beim Start viele auf einmal, danach langsam nachrücken (Vorbild: alle 2,5 s, bei Mangel 1 s)
    const ruhe = this.tageszeit?.ruhe() ?? false;
    for (let i = 0; i < anzahl; i++) {
      if (ruhe) { i += this.doesGruppe(spieler) - 1; continue; }   // Tagruhe: dösende Gruppen in Häusern, draußen nur selten einer
      const p = (this.rnd() < INNEN_ANTEIL && this.innenPunkt(spieler)) || this.spawnPunkt(spieler); if (p) this.spawn(p.x, p.z, undefined, p.ebene ?? 0, { drinnen: !!p.drinnen });
    }
    this.erste = false;
    this.nachspawn = (soll - da > Math.max(4, soll * 0.3) ? 1 : 2.5) / Math.max(0.5, faktor);
  }

  // 0.48.0 Paket E (Tagruhe): eine Gruppe von 2–4 dösenden Zombies in einem Raum außer Sicht; ist der Abstand für draußen um (einst.tagruhe.draussen), stattdessen
  // ein wacher Zombie im Freien. Liefert, wie viele entstanden sind (mindestens 1, damit die Schleife im Nachschub endet)
  doesGruppe(spieler) {
    if (this.zeit >= (this.draussenAb ?? 0)) { const p = this.spawnPunkt(spieler); this.draussenAb = this.zeit + (this.einst.tagruhe?.draussen ?? 120); if (p) this.spawn(p.x, p.z); return 1; }
    const p = this.innenPunkt(spieler); if (!p) return 1;
    const inn = this.welt.innen, k = this.welt.kollision, haus = inn.hausAn(p.x, p.z), soll = 2 + Math.floor(this.rnd() * 3); let n = 0;
    for (let v = 0; v < soll * 5 && n < soll; v++) {
      const w = this.rnd() * Math.PI * 2, d = n ? 0.7 + this.rnd() * 1.3 : 0, x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
      if (n && (inn.hausAn(x, z) !== haus || k.blockiert(x, z, ZOMBIE_RADIUS) || !k.sichtfrei(p.x, p.z, x, z, p.ebene ?? 0))) continue;
      const o = this.spawn(x, z, undefined, p.ebene ?? 0, { drinnen: true }, 0); o.doest = true; o.blick = this.rnd() * Math.PI * 2; n++;
    }
    return Math.max(1, n);
  }
  // Ende der Tagruhe (Dämmerung) oder Schalter aus: alle Dösenden wachen auf und ziehen los
  aufwachen() { for (const z of this.liste.values()) if (z.doest) { z.doest = false; z.reakT = this.rnd() * 3; } }

  abstand(z, spieler) { let d = Infinity; for (const p of spieler.values()) d = Math.min(d, Math.hypot(p.x - z.x, p.z - z.z)); return d; }

  merkeLaerm(x, z, ebene = 0) { this.laermZuletzt = { x, z, e: ebene }; }
  sichtung(x, z, ebene = 0) { const g = this.gebiet ??= {}; g.x = x; g.z = z; g.e = ebene; }
  // Wohin ziehen Horden und Wellen? Zum letzten Lärm, ohne Lärm ins zuletzt bekannte Gebiet, sonst dorthin, wo die Truppe aufgebrochen ist – nie zur echten Position
  hordenZiel() { const p = this.laermZuletzt ?? this.gebiet ?? this.welt.start?.[0] ?? { x: 0, z: 0 }; return { x: p.x, z: p.z, e: p.e ?? 0 }; }

  // Horde: Gruppe hinter einem Spielerring, marschiert gemeinsam zum Hordenziel (Vorbild welle.mjs, vereinfacht)
  // An der Obergrenze weichen ferne Untätige außer Sicht; reicht das nicht, wird die Horde kleiner oder bleibt aus (gedeckelt)
  horde(spieler, anzahl = null, immer = false, groesse = 1) {   // immer: auch wenn Horden abgeschaltet sind (Superuser-Testmenü)
    this.gedeckelt = false;
    const n = spieler.size; if (!n || (!this.einst.hordeJeSpieler && !immer)) return 0;
    const mitte = this.spawnPunkt(spieler, 70); if (!mitte) return 0;
    let soll = anzahl ?? Math.min(40, Math.round(this.einst.hordeJeSpieler * this.zahl(spieler) * groesse)), k = 0;
    const fehlt = soll - (this.deckel - this.lebend), weichen = fehlt > 0 ? this.entbehrlich(spieler, fehlt, true) : [];
    if (fehlt > weichen.length) {
      this.gedeckelt = true;
      const platz = soll - fehlt + weichen.length; if (platz < Math.min(HORDE_MIN, soll)) return 0;
      soll = platz;
    }
    const gruppe = { bis: this.zeit + this.einst.hordeDauerS, ziel: this.hordenZiel(), v: 1, angriff: true };   // gemeinsam: neuer Lärm lenkt alle um; angriff (0.53.0): am Ziel Opfer suchen
    for (let v = 0; v < soll * 6 && k < soll; v++) {
      const w = this.rnd() * Math.PI * 2, d = 1 + this.rnd() * 7, x = mitte.x + Math.sin(w) * d, z = mitte.z + Math.cos(w) * d;
      if (this.welt.kollision.blockiert(x, z, ZOMBIE_RADIUS) || (this.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;   // nie in ein (vielleicht verschlossenes) Zimmer
      this.spawn(x, z, undefined, 0, { horde: true }).horde = gruppe; k++;
    }
    if (k) { for (const z of weichen.slice(0, Math.max(0, this.lebend - this.deckel))) this.liste.delete(z.id); this.meldung = 'Eine Horde nähert sich!'; }   // nur so viele wie nötig
    return k;
  }

  // Horden-Uhr, mit Spielleiter (P6) auch Regie, Wellen und Zeitpunkt der Horden
  hordenSchritt(dt, spieler) {
    if (this.tageszeit?.ruhe()) return;   // Tagruhe: Horden nur nachts (die Uhr steht tagsüber)
    const e = this.einst, nacht = this.tageszeit?.hordeFaktor() ?? 1;   // nachts läuft die Wartezeit schneller (Tag und Nacht)
    if (!e.ki?.regie) {
      this.regieWerte = null;
      if (e.hordeJeSpieler && spieler.size && (this.hordeT -= dt * nacht) <= 0) this.hordeT = this.horde(spieler) || !this.gedeckelt ? e.hordeAbstandS : Math.min(HORDE_NEU_S, e.hordeAbstandS);
      return;
    }
    if (!spieler.size) return;
    this.seitHorde += dt; let neu = false;
    if ((this.regieT -= dt) <= 0 || !this.regieWerte) {   // ohne Werte (neues Spiel, Regie wieder eingeschaltet) sofort neu berechnen
      this.regieT = REGIE_TAKT;
      let jaeger = 0; for (const z of this.liste.values()) if (!z.tot && z.ziel && !istMensch(z.ziel)) jaeger++;
      this.regieWerte = this.regie.schritt(REGIE_TAKT, gruppenLage(this.gruppe?.() ?? spieler.values(), jaeger), { ki: e.ki, dunkel: this.tageszeit?.dunkel() ?? 0 });
      neu = this.regieWerte.neueWelle;
    }
    const w = this.regieWerte;
    if (e.hordeJeSpieler) {
      this.hordeT = Math.max(0, this.hordeT - dt * nacht * w.hordeRate);
      const darf = w.phase === 'aufbau' || w.phase === 'welle' || this.seitHorde > 2.5 * e.hordeAbstandS;   // spätestens dann kommt sie auch bei schwacher Gruppe
      const frueh = neu && this.hordeT < e.hordeAbstandS * 0.5;                                             // eine Welle zieht eine fast fällige Horde vor
      if ((this.hordeT <= 0 && darf) || frueh) {
        if (this.horde(spieler, null, false, w.hordeGroesse) || !this.gedeckelt) { this.hordeT = e.hordeAbstandS; this.seitHorde = 0; }
        else this.hordeT = Math.min(HORDE_NEU_S, e.hordeAbstandS);   // an der Obergrenze: bald noch einmal
      }
    }
    if (w.phase === 'welle' && (neu || (this.zugT -= dt) <= 0)) { this.zugT = WELLE_ZUG_S; this.wellenZug(spieler, Math.max(1, Math.round(WELLE_JE_SPIELER * this.zahl(spieler) * w.hordeGroesse))); }
  }
  // Angriffswelle: die dem Hordenziel nächsten Untätigen machen sich dorthin auf
  wellenZug(spieler, anzahl) {
    if (!spieler.size) return 0;
    const p = this.hordenZiel();
    const frei = [...this.liste.values()].filter(z => !z.tot && !z.ziel && !z.punkt && !z.liegt && !z.horde && !z.soldat).map(z => ({ z, d: Math.hypot(z.x - p.x, z.z - p.z) })).filter(q => q.d < WELLE_WEITE).sort((a, b) => a.d - b.d);
    for (const { z } of frei.slice(0, anzahl)) {
      z.punkt = { x: p.x + (this.rnd() * 2 - 1) * 6, z: p.z + (this.rnd() * 2 - 1) * 6, e: p.e, q: p }; z.punktSuche = true; z.punktEilig = false; z.suche = null; z.laermQ = null;
    }
    return Math.min(anzahl, frei.length);
  }

  // Tick: ctx.spieler = Map id → Lauf der lebenden (nicht am Boden liegenden) Spieler; schaden(id, menge) trifft einen Spieler
  schritt(dt, spieler, schaden) {
    this.zeit += dt;
    const k = this.welt.kollision;
    this.deckelSchritt(dt, spieler);
    const ruhe = this.tageszeit?.ruhe() ?? false; if (this.warRuhe && !ruhe) this.aufwachen(); this.warRuhe = ruhe;
    this.nachschub(dt, spieler);
    this.hordenSchritt(dt, spieler);
    // Wegfeld zu den gerade gejagten Spielern (2-mal je Sekunde reicht; früher, wenn jemand dazukommt)
    const gejagt = new Set(); for (const z of this.liste.values()) if (!z.tot && z.ziel) gejagt.add(z.ziel);
    const ziele = [...gejagt].filter(id => spieler.get(id) && !spieler.get(id).versteckt), neu = ziele.some(id => !this.feldFuer?.has(id));
    this.feldT = (this.feldT ?? 0) - dt;
    if (this.feldT <= 0 || (neu && this.feldT <= 0.3)) { const inn = this.welt.innen; this.welt.wegfeld.bauen(ziele.flatMap(sid => { const p = spieler.get(sid); return ((p.ebene === UG && this.welt.kollision.tg?.feldZiele(p)) || (inn?.feldZiele(p) ?? [p])).map(q => ({ x: q.x, z: q.z, sid })); })); this.feldT = 0.5; this.feldFuer = new Set(ziele); }   // Spieler im Haus: Ziel = Punkt vor der Haustür (Safehouse: vor allen Zugängen); 13.12. unten in der Tiefgarage: vor den Rampen
    const wege = wegeVon(this.welt.wegfeld); wege.neuerTick();
    const insassen = this.fahr?.ausgesetzt();   // Insassen stehender Fahrzeuge: Zombies bemerken sie, Nachschub und Horden zählen sie wie bisher nicht
    const beute = this.beute?.();   // Menschen zu Fuß (0.32.0)
    const ctx = { gelaende: this.welt.gelaende, barr: this.einst.barrikaden, spieler: insassen?.size || beute?.size ? new Map([...spieler, ...(insassen ?? []), ...(beute ?? [])]) : spieler, fahr: this.fahr ?? null, kollision: k, wegfeld: this.welt.wegfeld, wege, sichtung: (x, z, e) => this.sichtung(x, z, e), hordenZiel: () => this.hordenZiel(), einst: this.einst, rnd: this.rnd, zeit: this.zeit, tageszeit: this.tageszeit ?? null, boden: this.welt.boden ?? null, felder: this.welt.tarnfelder ?? this.welt.felder ?? null, weltSicht: this.tageszeit?.weltSicht?.() ?? Infinity, leucht: this.leucht ?? null, schaden, stoss: this.stoss ?? null, innen: this.welt.innen, tueren: this.tueren ?? null, sprungSperre: this.sprungSperre, alle: () => this.liste.values(), suche: this.suche, verstecke: this.verstecke,
      schuesse: this.schuesse, panzer: this.panzerBedrohung?.() ?? [], deckung: { rest: 4 }, granate: this.feindGranate ?? null, rauch: this.feindRauch ?? null, nebel: this.nebel ?? null, rakete: this.feindRakete ?? null, raketeFrei: this.raketeFrei ?? null, werfer: this.feindWerfer ?? null, scharf: this.scharfMeldung ?? null, gefunden: (id, z) => { const p = spieler.get(id); if (p) p.versteckt = null; this.gefunden?.(id, z); }, werfen: (z, ziel, w) => this.wuerfe.abwerfen(z, ziel, w),
      artSchutz: z => (this.raum?.artAlarm?.length ? schutz(this.raum, z.seite, z, z.s) : null) };
    const lebende = [];
    if (this.einst.ki?.einkreisen || this.einst.ki?.haken) {
      const da = [...this.liste.values()].filter(z => !z.tot && !z.boss && !z.soldat);
      if (this.einst.ki.einkreisen) this.einkreisen.schritt(dt, da.filter(z => !this.einst.zombieWerfer?.[z.typ] && z.rolle !== ROLLE.kreischer), spieler, k, this.einst.ki);   // wer Abstand hält, braucht keinen Platz
      if (this.einst.ki.haken) this.bedrohung.schritt(dt, da, spieler, k);
    }
    const bleiben = leichenBleiben(this.einst);
    for (const z of this.liste.values()) {
      if (z.tot) { if (!bleiben && (z.leicheT -= dt) <= 0) this.liste.delete(z.id); continue; }   /* 20.12. Gregor: in Geretsried/Königsdorf bleiben Tote dauerhaft liegen (server/leichen.mjs) */
      if (z.puppe || z.waffeHolen) { lebende.push(z); continue; }   // Tests/Bilder: Zustand wird von außen gesetzt; 0.98.8 befreiter Gefangener holt sich eine Waffe (server/waffeholen.mjs)
      if (z.soldat) { if (z.standDenken) z.standDenken(z, ctx, dt, soldatDenken); else soldatDenken(z, ctx, dt); } else   // 12.12. Gregor: Schützen im Schießstand folgen ihrem Weg (server/schiessstand.mjs)
         zombieDenken(z, ctx, dt); lebende.push(z);
      if (!z.ziel && !z.horde && !z.boss && !z.soldat && spieler.size && (z.weg = (z.weg ?? 0) + dt) > 3) { z.weg = 0; if (this.abstand(z, spieler) > WEG_ABSTAND) this.liste.delete(z.id); }
    }
    this.wuerfe.schritt(dt, spieler, (id, menge) => schaden(id, menge, 'wurf'), lebende);   // Würfe sind keine Bisse (stecken nicht an)
    // laufende Spieler machen Lärm (Vorbild: Rennen 110 px ≈ 14 m, nur mit freier Sicht)
    this.laermT = (this.laermT ?? 0) - dt;
    if (this.laermT <= 0) { this.laermT = 1; for (const p of spieler.values()) if (p.anim === 'rennen') laermHoeren(lebende, p.x, p.z, 14 * hoer(p), this.rnd, k, false, p.ebene ?? 0, this); }
    this.andrangZaehlen(lebende);
    this.trennen(lebende.filter(z => !z.kletter), beute?.size ? new Map([...spieler, ...beute]) : spieler);   // wer gerade durchs Fenster steigt, wird nicht geschoben
  }
  // Safehouse: wie viele Zombies haben welchen Zugang gewählt? Ab `andrang` gilt er als voll (Innen.zugangWahl: die nächsten nehmen einen anderen)
  andrangZaehlen(lebende) {
    const inn = this.welt.innen; if (!inn?.fensterListe.length) return;
    const n = new Map(); for (const z of lebende) if (z.zugang) n.set(z.zugang, (n.get(z.zugang) ?? 0) + 1);
    const max = this.einst.barrikaden?.andrang ?? 5;
    for (const h of this._safe ??= inn.haeuser.filter(q => q.zugaenge)) for (const d of [h.haustuer, ...h.zugaenge]) d.voll = (n.get(d.id) ?? 0) >= max;
  }

  // Zombies drängen einander (und die Spieler) auseinander; Rasterhash 2 m
  trennen(lebende, spieler) {
    const g = new Map(), k = this.welt.kollision;
    for (const z of lebende) { const s = Math.floor(z.x / ZELLE) * 4096 + Math.floor(z.z / ZELLE); (g.get(s) ?? g.set(s, []).get(s)).push(z); }
    // in Teilschritten: Kollision.bewege prüft nur den Endpunkt, ein Stoß von bis zu 1 m (Spieler steht fast im Zombie) spränge sonst durch eine 12-cm-Zimmerwand
    const schieben = (z, dx, dz) => {
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / TRENN_SCHRITT));
      for (let i = 0; i < n; i++) { [z.x, z.z] = k.bewege(z.x, z.z, z.x + dx / n, z.z + dz / n, ZOMBIE_RADIUS, z.ebene ?? 0, UEBER_STAEMME); z.ebene = k.ebeneNach(z.x, z.z, z.ebene ?? 0); }
    };
    for (const z of lebende) {
      const cx = Math.floor(z.x / ZELLE), cz = Math.floor(z.z / ZELLE);
      for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const o of g.get(i * 4096 + j) ?? []) {
        if (Number(o.id) <= Number(z.id)) continue;   // jedes Paar nur einmal
        if ((o.ebene ?? 0) !== (z.ebene ?? 0)) continue;
        const dx = o.x - z.x, dz = o.z - z.z, d = Math.hypot(dx, dz), min = z.horde && o.horde ? TRENN_HORDE : TRENN;
        const weit = z.boss || o.boss ? 1.4 : min;
        if (d >= weit) continue;
        const l = d < 1e-4 ? 1 : d, ux = d < 1e-4 ? 1 : dx / l, uz = d < 1e-4 ? 0 : dz / l, s = (weit - d) / 2;
        if (z.boss !== o.boss && (z.boss || o.boss)) { if (z.boss) schieben(o, ux * s * 2, uz * s * 2); else schieben(z, -ux * s * 2, -uz * s * 2); continue; }   // den Boss schiebt niemand weg
        schieben(z, -ux * s, -uz * s); schieben(o, ux * s, uz * s);
      }
      for (const p of spieler.values()) {   // nicht in den Spieler hineinlaufen (Spieler selbst bleibt unberührt)
        if (p.versteckt || p === z || p.soldat) continue;   // 0.91.1 Soldaten stehen als Ziele mit in der Liste (KI gegen KI): nicht von sich selbst wegschieben (Abstand 0 → 1 m je Takt rückwärts); Soldaten untereinander trennt die Paarschleife oben
        if (z.liegt || (p.ebene ?? 0) !== (z.ebene ?? 0)) continue;   // wer am Boden liegt, bleibt liegen
        const dx = z.x - p.x, dz = z.z - p.z, d = Math.hypot(dx, dz), min = z.boss ? BOSSE[z.boss].abstand : SPIELER_ABSTAND;   // Armlänge: Zombies bleiben vor dem Spieler stehen (Schüsse, Kamera)
        if (d < min) { const l = d > 1e-4 ? d : 1, ux = d > 1e-4 ? dx / l : Math.sin(z.blick + Math.PI), uz = d > 1e-4 ? dz / l : Math.cos(z.blick + Math.PI); schieben(z, ux * (min - d), uz * (min - d)); }
      }
    }
  }

  // Verlauf der Zombie-Positionen (alle 50 ms, 0,8 s lang) für den Verzugsausgleich bei Schüssen: Zustand zur Server-Zeit `takt` (ms), linear zwischen zwei Aufnahmen
  verlaufAufnehmen(takt) {
    const e = { t: takt, p: new Map() }; for (const z of this.liste.values()) if (!z.tot) e.p.set(z.id, [z.x, z.z]);
    (this.verlauf ??= []).push(e); while (this.verlauf.length > 2 && takt - this.verlauf[0].t > 1100) this.verlauf.shift();   // 0.99.13 bis 1,1 s (VERZUG_MAX 1 s)
  }
  positionenAn(takt) {
    const v = this.verlauf; if (!v?.length || takt >= v[v.length - 1].t) return null;   // nichts zurückzurechnen
    let i = 0; while (i < v.length - 2 && v[i + 1].t <= takt) i++;
    const a = v[i], b = v[i + 1], f = Math.min(1, Math.max(0, (takt - a.t) / Math.max(1, b.t - a.t))), aus = new Map();
    for (const [id, pa] of a.p) { const pb = b.p.get(id) ?? pa; aus.set(id, [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f]); }
    return aus;
  }

  // Treffer auf einen Zombie: Schaden, Rückstoß weg von (vx, vz), Benommenheit; tot → Leiche
  // schuss = Kugel aus einer Handwaffe; kopf = mindestens eine davon im Kopf. Mit einst.nurKopf (0.51.2, Gregors Wahl): Kopfschuss tötet sofort, Schüsse in Rumpf/Beine
  // machen nur 1/einst.rumpfTeiler des Schadens (Vorgabe 3; vorher 0.48: nie tödlich – am Tablet brauchte ein Zombie 25 Schuss)
  treffer(z, schaden, vx, vz, jager = null, { rueck = NEBEN_RUECK, taumel = 0.45, bein = 0, schuss = false, kopf = false, von = null } = {}) {
    if (z.tot) return false;
    if (z.doest) { z.doest = false; z.reakT = 0; }   // Tagruhe: ein Treffer weckt
    if (z.boss) schaden = Math.min(schaden * (kopf ? 2 : 1), z.lpMax * BOSS_TREFFER_MAX);   // 0.65.0: Boss: Kopf doppelt, nie mit einem Treffer
    else if (schuss && this.einst.nurKopf && z.soldat) { if (kopf) schaden = Math.max(schaden, z.lp); }   // Soldaten: Kopfschuss tötet, Körpertreffer zählen voll
    else if (schuss && this.einst.nurKopf) schaden = kopf ? Math.max(schaden, z.lp) : schaden / Math.max(1, this.einst.rumpfTeiler ?? 3);
    z.lp = Math.max(0, z.lp - schaden);
    if (z.lp <= 0 && z.soldat && verwunden(z, this.liste.values(), { schuss, kopf, schaden, von: von ?? { x: vx, z: vz }, rnd: this.rnd, kollision: this.welt.kollision })) return false;   // 25.12. Bundeswehr: verwundet statt gefallen (server/verwundete.mjs)
    if (z.lp <= 0) { if (z.rettet) { if (z.rettet.verwundet) z.rettet.verwundet.retter = null; z.rettet = null; } this.besiegt = (this.besiegt ?? 0) + 1; this.beiTod?.(z, jager); z.tot = true; z.anim = 4; z.leicheT = this.einst.leicheS; z.totNr = this.totZaehler = (this.totZaehler ?? 0) + 1; z.ziel = null; z.angriffT = 0; z.wirkT = 0; z.sprung = null; z.suche = null; z.geduckt = false; z.liegt = null; z.aufstehT = 0; if (z.kletter) kletterAbbrechen(z); z.zugang = null; this.leichenBegrenzen(); return true; }
    if (z.boss) { if (jager && (!z.ziel || istMensch(z.ziel))) { z.ziel = jager; z.zuletzt = { x: vx, z: vz, e: z.ebene ?? 0 }; z.punkt = null; z.verloren = 0; z.reakT = 0; z.horde = null; } return false; }   // ein Boss taumelt, fällt und weicht nicht
    if (z.soldat) {   // er zuckt kurz zusammen und weiß, woher es kam
      const dx = z.x - vx, dz = z.z - vz, d = Math.hypot(dx, dz) || 1; [z.x, z.z] = this.welt.kollision.bewege(z.x, z.z, z.x + dx / d * rueck / 4, z.z + dz / d * rueck / 4, ZOMBIE_RADIUS, z.ebene ?? 0, UEBER_STAEMME);
      if (z.verwundet) return false;
      const q = von ?? { x: vx, z: vz }, nr = z.trefferN = (z.trefferN ?? 0) + 1, wuerfel = ((Number(z.id) || 0) * 7 + nr * 13) % 20 / 20, amBein = bein > 0 ? bein >= schaden / 2 : !!von && wuerfel < 0.15;   // 25.12. Trefferstelle fürs Zucken; Beintreffer: er humpelt
      z.stelle = trefferStelle(Math.atan2(q.x - z.x, q.z - z.z), z.blick, amBein, wuerfel); if (amBein) z.humpelt = HUMPELN_KI.zeit[0] + wuerfel * (HUMPELN_KI.zeit[1] - HUMPELN_KI.zeit[0]);
      z.taumelT = Math.min(taumel, 0.25); z.anim = 5; z.s.seite = null; z.geduckt = false; unterBeschuss(z, 3.5); z.s.getroffen = this.zeit;   // 0.99.20 gegner_ki gefecht: in der Deckung getroffen → andere Deckung
      if (jager && !z.s.sieht) { z.ziel = jager; z.zuletzt = { x: vx, z: vz, e: z.ebene ?? 0 }; z.punkt = null; z.verloren = 0; }
      this.truppWarnen(z, vx, vz, z.ebene ?? 0, jager);
      return false;
    }
    if (z.sprung) sprungAbbrechen(z, this.einst.ki);   // Treffer beim Ansatz oder im Flug: der Sprung ist dahin
    if (z.kletter) kletterAbbrechen(z);   // Treffer beim Steigen durchs Fenster: er fällt zurück (bzw. hinein)
    const amBoden = !!z.liegt, dx = z.x - vx, dz = z.z - vz, d = Math.hypot(dx, dz) || 1;
    if (z.schreiT > 0) { z.schreiT = 0; z.schreiPause = 4; }   // der Schrei bleibt ihm im Hals stecken
    if (wecken(z, this.einst.ki, jager)) return false;          // Lauerer: steht getroffen auf
    // Brecher: leichte Treffer merkt er kaum
    if (z.rolle === ROLLE.brecher && this.einst.ki?.rollen && !amBoden && schaden < BRECHER.taumelAb * z.lpMax && taumel < WUCHT_TAUMEL) { trefferFolge(z, this.einst.ki, { schaden, bein }); if (jager && (!z.ziel || istMensch(z.ziel))) { z.ziel = jager; z.zuletzt = { x: vx, z: vz, e: z.ebene ?? 0 }; z.punkt = null; z.verloren = 0; z.reakT = 0; z.horde = null; } return false; }
    if (!amBoden) for (let i = 0; i < 4; i++) { [z.x, z.z] = this.welt.kollision.bewege(z.x, z.z, z.x + dx / d * rueck / 4, z.z + dz / d * rueck / 4, ZOMBIE_RADIUS, z.ebene ?? 0, UEBER_STAEMME); z.ebene = this.welt.kollision.ebeneNach(z.x, z.z, z.ebene ?? 0); }
    // P6: Beine weg oder umgeworfen; sonst taumelt er kurz. Wer schon liegt, bleibt so liegen
    if (amBoden) trefferFolge(z, this.einst.ki, { schaden: 0, bein });
    else if (!trefferFolge(z, this.einst.ki, { schaden, bein, wucht: taumel >= WUCHT_TAUMEL })) { z.taumelT = taumel; z.aufstehT = 0; z.anim = 5; }
    z.angriffT = 0; z.wirkT = 0; z.wurfT = 0;   // Treffer unterbricht auch das Ausholen zum Wurf
    if (jager && (!z.ziel || istMensch(z.ziel))) { z.ziel = jager; z.zuletzt = { x: vx, z: vz, e: z.ebene ?? 0 }; z.punkt = null; z.suche = null; z.verloren = 0; z.reakT = 0; z.horde = null; }   // er weiß, woher der Treffer kam
    return false;
  }

  // Mehr als LEICHEN_MAX Leichen: die mit der kürzesten Restzeit (= die ältesten) verschwinden
  leichenBegrenzen() {
    const bleiben = leichenBleiben(this.einst), max = bleiben ? LEICHEN_DAUER.max : LEICHEN_MAX;   // 20.12. dauerhaft: bis 300, die ältesten nach Todeszeit zuerst
    const tote = [...this.liste.values()].filter(z => z.tot); if (tote.length <= max) return;
    tote.sort(bleiben ? (a, b) => (a.totNr ?? 0) - (b.totNr ?? 0) : (a, b) => a.leicheT - b.leicheT);
    for (const z of tote.slice(0, tote.length - max)) this.liste.delete(z.id);
  }

  // Schlag eines Spielers: alle (höchstens 3) lebenden Zombies im Kegel vor ihm; liefert die Treffer
  schlag(id, lauf, blick, schaden = this.einst.schlagSchaden, reichweite = undefined, laerm = 12) {
    const aus = [];
    const kand = [...this.liste.values()].filter(z => !z.tot && (z.ebene ?? 0) === (lauf.ebene ?? 0) && imKegel(lauf.x, lauf.z, blick, z.x, z.z, reichweite))
      .sort((a, b) => Math.hypot(a.x - lauf.x, a.z - lauf.z) - Math.hypot(b.x - lauf.x, b.z - lauf.z)).slice(0, 3);
    for (const z of kand) { const tot = this.treffer(z, schaden, lauf.x, lauf.z, id); aus.push({ z, tot }); }
    if (aus.length) laermHoeren([...this.liste.values()], lauf.x, lauf.z, laerm, this.rnd, null, false, lauf.ebene ?? 0, this);   // Kampflärm lockt weitere an
    return aus;
  }
}
