// Geräuschwelt im Spiel (0.15.0, Vorbild: zombies/client/ton.mjs + radio.mjs): Zombie-Stöhnen/-Schreie/-Sterben je Zombie (räumlich), Hordengeräusch (aus seiner Richtung), Stadt,
// Schritte, Türen und Türschläge, Treffer, Musik je Level, Autoradio (Live-Stream oder Datei) und Eilmeldungen. Die Zuordnung (Dateien, Lautstärken) kommt vom Server
// (Nachricht `tonEinst`, server/radio.mjs); Töne ohne Datei bleiben stumm bzw. nehmen die erzeugten Rückfalltöne aus client/ton.mjs.
// Eigene Lautstärken im Spielmenü: einst.lautMusik, einst.lautRadio, einst.lautAnsagen (0..1, zusätzlich zur Gesamtlautstärke).
// Autoradio und Ansagen sind getrennt abschaltbar (Spielmenü: einst.radioAn/ansagenAn, Verwaltung: radio.autoradioAn/ansagenAn); aus heißt: still, Sender getrennt, nichts wird leiser gestellt.
import { aufDach } from '../gemeinsam/hochdach.mjs';
import { krieg } from './spielart.mjs';
import { Startlied } from './startlied.mjs';
import { Kirchenmusik } from './kirchenmusik.mjs';   // 0.99.140
import * as THREE from 'three';
import { zombieTempoFaktor, zombieRolle, ROLLE, ZA, MERKMAL_KRIECHT } from '../gemeinsam/regeln.mjs';
import { WAFFEN_ID } from '../gemeinsam/waffen.mjs';
import { untergrund } from '../gemeinsam/boden.mjs';
import { nassUntergrund, NASS } from '../gemeinsam/nassboden.mjs';   // 20.12. Schlamm und Wasser
import { schwerpunktRichtung, hordenPegel } from './tonlogik.mjs';

const NAH_TON = { faust: 'Faust', messer: 'Messer', schlaeger: 'Schlaeger' };
const nahVon = waffe => (NAH_TON[WAFFEN_ID[waffe]] ? WAFFEN_ID[waffe] : 'faust');

const STOEHNEN_REICHWEITE = 38, SCHREI_REICHWEITE = 60, TOD_REICHWEITE = 60, TUER_REICHWEITE = 60, SCHRITT_REICHWEITE = 25;
const ANGRIFF_REICHWEITE = 45, ZSCHRITT_REICHWEITE = 22, ZSCHRITT_JE_BILD = 3;   // Kreischen jagender Zombies; Zombie-Schritte (höchstens 3 je Bild, die nächsten zuerst)
const RADIO_REICHWEITE = 35, RADIO_NAHE = 3;
const NAH_STIMME = 6;   // m: so nahe Zombies rufen öfter und haben Vorrang vor fernen (Gregor, 2.12.: die nächsten waren kaum zu hören)
// Pause bis zum nächsten Kreischen eines jagenden/angreifenden Zombies: nah kurz, mit dem Abstand länger (bei 45 m gut doppelt so lang)
import { SAETZE, stimmeDatei, RUFE, RUF, rufDatei } from '../gemeinsam/stimmen.mjs';
import { spracheDatei } from './uebersetzung.mjs';
import { WECHSEL, GP, UA_RUF, uaDatei, gpDatei } from '../gemeinsam/geplauder.mjs';   // 19.12.
import { ausbilderSpricht } from './tonruhe.mjs';
export const angriffPause = d => (d < NAH_STIMME ? rnd(1200, 2200) : rnd(2800, 5500) * (1 + d / 35));
const EIGEN_SCHRITT = 0.22,   // 9.12. Gregor: eigene Schritte hörbar (vorher 0,1)
   NAEHER_AB = 2;   // eigene Tritte (Hörer am eigenen Kopf: halb so stark wie bei Mitspielern angesetzt); m, um die eine neue Zombie-Stimme näher sein muss, um die fernste abzulösen
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- Musik: streamt eine Datei nach der anderen (kein Dekodieren im Speicher), blendet ein ----
class Musik {
  constructor(ton, einst) { this.ton = ton; this.einst = einst; this.liste = []; this.laut = 0.35; this.nr = -1; this.el = null; this.g = null; this.duck = 1; this.gestartet = false; }
  setzen(liste, laut) {
    this.laut = laut;
    const neu = (liste ?? []).join('|') !== this.liste.join('|');
    this.liste = [...(liste ?? [])];
    if (neu) { this.nr = -1; if (this.el) { try { this.el.pause(); } catch { /* egal */ } } this.weiter(); }
    this.pegel();
  }
  anlegen() {
    if (this.el) return true;
    try {
      const ctx = this.ton.listener.context; this.el = new Audio(); this.el.preload = 'auto'; this.el.setAttribute('playsinline', ''); this.el.muted = !!this.ruht;
      this.g = ctx.createGain(); this.g.gain.value = 0; ctx.createMediaElementSource(this.el).connect(this.g); this.g.connect(this.ton.listener.getInput());
      this.el.onended = () => this.weiter(); this.el.onerror = () => { this.fehler = (this.fehler ?? 0) + 1; if (this.fehler < 4) setTimeout(() => this.weiter(), 2000); };
      return true;
    } catch (e) { this.el = null; this.fehler = String(e); return false; }
  }
  weiter() {
    if (this.wartet?.()) { this.offen = true; return; }   // 25.12. erst das Startlied zu Ende (client/startlied.mjs)
    this.offen = false; if (!this.liste.length || !this.anlegen()) return;
    this.nr = (this.nr + 1) % this.liste.length; this.aktuell = this.liste[this.nr];
    this.el.src = `assets/toene/${encodeURIComponent(this.aktuell)}`;
    Promise.resolve(this.el.play()).then(() => { this.gestartet = true; }).catch(() => { this.gestartet = false; });
  }
  ruhe(an) { this.ruht = an; if (this.el) this.el.muted = an; }
  nachholen() { if (!this.ruht && this.liste.length && this.el?.paused && !this.el.ended) Promise.resolve(this.el.play()).then(() => { this.gestartet = true; }).catch(() => {}); }
  pegel() { if (this.g) this.g.gain.setTargetAtTime(this.laut * (this.einst.lautMusik ?? 1) * this.duck, this.ton.listener.context.currentTime, 0.8); }
}

// ---- Autoradio: Autos mit Radio (jedes dritte) in Hörweite; Live-Stream (https, direkt vom Sender) oder die Datei „autoradio“; eine räumliche Quelle am nächsten Auto ----
class Radio {
  constructor(ton, einst, autos, hoehe) {
    this.ton = ton; this.einst = einst; this.hoehe = hoehe; this.duck = 1; this.stand = { an: false, url: '', laut: 60, vorlauf: 30 };
    this.autos = (autos ?? []).filter((_, i) => i % 3 === 0);
    this.o = new THREE.Object3D(); this.stumm = true; this.stummBis = 0; this.nahe = null;
  }
  setzen(r, szene) {
    const alt = this.stand; this.stand = { ...r };
    if (!this.szene) { this.szene = szene; szene.add(this.o); }
    if (alt.url !== r.url || alt.an !== r.an) this.trennen();
    this.abgleichen();
  }
  // eingeschaltet: in der Verwaltung und im Spielmenü an, eigener Regler über 0
  get erlaubt() { return this.stand.autoradioAn !== false && this.einst.radioAn !== false && (this.einst.lautRadio ?? 1) > 0; }
  // Verbindung dem Schalterstand anpassen: aus → sofort trennen, (wieder) an → neu verbinden
  abgleichen() {
    if (!this.erlaubt) { if (this.el || this.datei) this.trennen(); return false; }
    if (this.stand.an && this.szene && !this.el && !this.fehler) this.verbinden();
    return true;
  }
  verbinden() {
    try {
      const el = this.el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'none'; el.setAttribute('playsinline', ''); el.muted = !!this.ruht;
      // Meldungen eines inzwischen getrennten Elements zählen nicht; ohne Nutzergeste verweigert (iOS): die nächste Berührung holt es nach (nachholen)
      const fehlschlag = e => { if (this.el === el && e?.name !== 'NotAllowedError') this.fehler = true; };
      this.pa = new THREE.PositionalAudio(this.ton.listener); this.pa.setDistanceModel('linear'); this.pa.setRefDistance(RADIO_NAHE); this.pa.setMaxDistance(RADIO_REICHWEITE); this.pa.setRolloffFactor(1);
      this.pa.setMediaElementSource(this.el); this.paFilter = this.ton.filterBauen(); this.pa.setFilter(this.paFilter); this.pa.setVolume(0); this.o.add(this.pa);
      el.onerror = () => fehlschlag();
      el.onplaying = () => { if (this.el === el && !el.lief) { el.lief = true; this.stummBis = performance.now() + this.stand.vorlauf * 1000; } };   // Vorlauf ab dem ersten Ton
      this.versucht = this.stand.url; el.src = this.stand.url; this.stummBis = Infinity;
      Promise.resolve(el.play()).catch(fehlschlag);
    } catch { this.el = null; this.fehler = true; }
  }
  ruhe(an) { this.ruht = an; if (this.el) this.el.muted = an; }
  nachholen() { if (!this.ruht && this.erlaubt && this.stand.an && !this.fehler && this.el?.paused) Promise.resolve(this.el.play()).catch(() => {}); }
  trennen() {
    if (this.el) { try { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); } catch { /* egal */ } }
    if (this.datei) { try { this.datei.stop(); } catch { /* egal */ } }
    for (const a of [this.pa, this.datei]) if (a) { for (const weg of [() => a.disconnect(), () => a.gain.disconnect(), () => this.o.remove(a)]) { try { weg(); } catch { /* egal */ } } }
    this.el = null; this.pa = null; this.datei = null; this.paFilter = null; this.dateiFilter = null; this.fehler = false;
  }
  // Nächstes Radio-Auto zum Zuhörer (x, z) innerhalb der Hörweite
  naechstes(x, z) {
    let best = null, bd = RADIO_REICHWEITE;
    for (const a of this.extra?.length ? [...this.extra, ...this.autos] : this.autos) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }   // extra: Fahrzeuge mit eingeschaltetem Radio (0.16.0, client/fahrklient.mjs)
    return best && { a: best, d: bd };
  }
  aktualisieren(x, z) {
    const n = this.nahe = this.naechstes(x, z), faktor = (this.einst.lautRadio ?? 1) * this.duck;
    if (!this.abgleichen()) return;
    if (n) {
      this.o.position.set(n.a.x, this.hoehe(n.a.x, n.a.z) + 1, n.a.z); this.o.updateMatrixWorld(true);
      for (const f of [this.paFilter, this.dateiFilter]) if (f) this.ton.filterStellen(f, n.a.x, n.a.z);
    }
    const lautFlag = (this.stand.laut ?? 60) / 100;
    if (this.stand.an) {
      if (this.pa) this.pa.setVolume(n && performance.now() >= this.stummBis ? lautFlag * faktor : 0);
      return;
    }
    // ohne Live-Sender: Datei „autoradio“ als Schleife am nächsten Auto
    if (!this.datei && n) {
      const buf = this.ton.waehle('autoradio');
      if (buf) { this.datei = new THREE.PositionalAudio(this.ton.listener); this.datei.setDistanceModel('linear'); this.datei.setRefDistance(RADIO_NAHE); this.datei.setMaxDistance(RADIO_REICHWEITE); this.datei.setRolloffFactor(1); this.datei.setBuffer(buf); this.datei.setLoop(true); this.dateiFilter = this.ton.filterBauen(); this.datei.setFilter(this.dateiFilter); this.o.add(this.datei); }
    }
    if (this.datei) {
      if (n && !this.datei.isPlaying && this.ton.bereit) this.datei.play();
      this.datei.setVolume(n ? this.ton.faktor('autoradio') * faktor : 0);
    }
  }
}

const HILFE_GLEICHZEITIG = 2, HILFE_DAUER_MS = 3000;   // Hilferufe: höchstens so viele zugleich (Ruf ≈ 3 s lang angenommen)
const LAUER_FLUESTERN = ['p2', 'p7', 'p10'];   // 24.12. Sätze aus dem Geplauder, die zu Lauernden passen („Hörst du das auch?“, „Da vorne, war das eine Bewegung?“, „Augen auf an der Kreuzung.“)
export class Geraeusche {
  // k: { ton, einst, szene (THREE.Scene), daten (autos, innen, boden), hoehe: (x, z, ebene) => y }
  constructor(k) {
    Object.assign(this, k);
    this.laut = { zombies: 1, waffen: 1, musik: 0.35, umgebung: 1, stoehnen: true, schritte: true, schritteLaut: 0.6, zombieSchritte: true, stimmenMax: 4 };
    this.stimmen = [];   // laufende Zombie-Stimmen { bis (ms), prio, x, z, ton } – Begrenzung siehe stimmeFrei
    this.musik = new Musik(this.ton, this.einst); this.kirche = new Kirchenmusik(this.ton, this.einst); this.startlied = new Startlied(this.einst); this.musik.wartet = () => this.startlied.laeuft;
    this.radio = new Radio(this.ton, this.einst, this.daten?.autos, this.hoehe);
    this.z = new Map(); this.tuerStand = new Map(); this.schritt = new Map();
    this.letzterSchrei = -1e9; this.letztesStoehnen = -1e9; this.letzterTreffer = -1e9; this.duckBis = 0;
    this.horde = null; this.hordeAus = 0; this.stadt = null; this.ansage = null; this.zaehler = { stoehnen: 0, angriff: 0, zschritt: 0, schrei: 0, tod: 0, tuer: 0, schlag: 0, schritt: 0, eilmeldung: 0, hieb: 0, nahTreffer: 0 };
    this.schlaegt = new Set(); this.letzterNah = new Map(); this.boeden = {};
    this.auge = new THREE.Vector3();
  }
  boden(x, z, ebene) { if (aufDach(ebene)) return 'beton'; const b = untergrund(this.daten?.boden, this.daten?.innen, x, z, ebene ?? 0); this.boeden[b] = (this.boeden[b] ?? 0) + 1; return b; }
  // 20.12. Gregor: Schlamm und Wasser hörbar. { boden, zusatz }: nasser Untergrund oder trockener + leises Schmatzen/Platschen (gemeinsam/nassboden.mjs); gilt für alle Figuren
  nassBoden(x, z, ebene) {
    const b = this.boden(x, z, ebene), innen = !aufDach(ebene) && ((ebene ?? 0) > 0 || (this.daten?.innen?.hausAn(x, z) ?? -1) >= 0);
    if (aufDach(ebene)) return { boden: b };
    return nassUntergrund(this.daten, x, z, b, innen);
  }
  // Tritt samt leiser Zweitschicht (Mischform)
  schrittTon(p, vol, tonhoehe, x, z, ebene, o) {
    const nb = this.nassBoden(x, z, ebene);
    this.ton.spiele('schritt', p, vol, tonhoehe, { ...o, boden: nb.boden });
    if (nb.zusatz) this.ton.spiele('schritt', p, vol * NASS.zusatzLaut, tonhoehe * 0.97, { ...o, boden: nb.zusatz, quelle: o.quelle + 'n' });
  }
  get en() { return /^en/i.test(navigator.language ?? ''); }
  // Seite verdeckt / wieder da (client/tonruhe.mjs); beim Zurückkommen Zombie-Zustände neu aufnehmen, damit nichts als Salve nachgeholt wird
  ruhe(an) { this.startlied.ruhe(an); this.kirche.ruhe(an); this.musik.ruhe(an); this.radio.ruhe(an); if (!an) { this.z.clear(); this.stimmen = []; } }
  nachholen() { this.musik.nachholen(); this.radio.nachholen(); }

  // Nachricht tonEinst vom Server (beim Beitritt und nach jeder Änderung in der Verwaltung)
  einstellung(m) {
    if (!m) return;
    this.laut = { ...this.laut, ...m.laut }; this.letzte = m;
    this.ton.zuordnen(m.zuordnung, { zombies: this.laut.zombies, waffen: this.laut.waffen, musik: this.laut.musik, umgebung: this.laut.umgebung }, m.ersatz);
    this.musik.setzen(m.musik, this.laut.musik);
    this.radio.setzen(m.radio ?? {}, this.szene);
    this.ansageAbgleichen();
    if (!this.laut.stoehnen) this.z.clear();
  }
  // Eilmeldung (Sprachdatei, überall gleich laut): Sender und Musik werden solange leiser; englische Spieler hören die Variante _en, wenn es sie gibt
  get ansagenErlaubt() { return this.letzte?.radio?.ansagenAn !== false && this.einst.ansagenAn !== false && (this.einst.lautAnsagen ?? 1) > 0; }
  ansagePegel(laut) { return Math.max(0, Math.min(1.5, laut * (this.einst.lautAnsagen ?? 1))); }
  async eilmeldung(m) {
    if (!m?.datei || !this.ansagenErlaubt) return;
    const en = m.datei.replace(/(\.\w+)$/, '_en$1'), datei = this.en && (this.letzte?.zuordnung?.durchsage?.dateien ?? []).includes(en) ? en : m.datei;
    const buf = await this.ton.laden(datei) ?? await this.ton.laden(m.datei);
    if (!buf || !this.ton.bereit || !this.ansagenErlaubt) return;   // während des Ladens abgeschaltet: still bleiben
    this.ansageStoppen();
    const laut = m.laut ?? 1, ton = this.ton.flach(buf, this.ansagePegel(laut)); if (!ton) return;
    this.ansage = { ton, laut };
    this.zaehler.eilmeldung++; this.letzteEilmeldung = datei;
    this.duckBis = performance.now() + ton.dauer * 1000 + 400;
  }
  ansageStoppen() { this.ansage?.ton.stopp(); this.ansage = null; this.duckBis = 0; }
  // laufende Ansage: Schalter und Regler wirken sofort
  ansageAbgleichen() {
    if (!this.ansage) return;
    if (!this.ansagenErlaubt) this.ansageStoppen();
    else if (performance.now() >= this.duckBis) this.ansage = null;
    else this.ansage.ton.pegel(this.ansagePegel(this.ansage.laut));
  }
  tuerZustand(id, zustand) {
    const alt = this.tuerStand.get(id); this.tuerStand.set(id, zustand);
    if (alt === undefined || alt === zustand) return;
    const t = this.daten?.innen?.tueren?.get(id); if (!t) return;
    const p = [t.x, this.hoehe(t.x, t.z, t.ebene ?? 0) + 1, t.z], d = this.abstand(t.x, t.z);
    if (d > TUER_REICHWEITE) return;
    this.zaehler.tuer++;
    if (zustand === 2) { this.bruch(p, !!t.fenster); return; }   // zerbrochen: Splittern, das man sicher hört
    this.ton.spiele(zustand === 1 ? 'tuerAuf' : 'tuerZu', p, 1, 1);
  }
  // Zombie hämmert gegen eine Tür, die Bretter einer Barrikade oder ein Fenster (Server: höchstens 1 je Sekunde und Tür); art: 'brett' | 'fenster' | sonst Tür.
  // Wie Warnlaute: nie von anderen Stimmen verdrängt (Gregor, 2.12.: Türen und Barrikaden muss man gut hören)
  tuerSchlag([cx, cz], art) {
    const x = cx / 100, z = cz / 100, p = [x, this.hoehe(x, z, 0) + 1, z]; this.zaehler.schlag++;
    const id = art === 'brett' ? 'brettSchlag' : art === 'fenster' ? 'scheibeSchlag' : 'tuerSchlag';
    this.ton.spiele(id, p, 1.3, 0.85 + Math.random() * 0.25, { warnung: true });
    if (id === 'tuerSchlag') setTimeout(() => this.ton.spiele('tuerSchlag', p, 1, 0.75 + Math.random() * 0.2, { warnung: true }), 140 + Math.random() * 120);   // zweiter, dumpferer Schlag: Hämmern statt Klopfen
  }
  // Hilferuf eines fliehenden Menschen (Nachricht 'hr', x/z in cm; Server: je Mensch alle 4–6 s, Umkreis 70 m): räumlich, höchstens zwei zugleich
  // 0.51.9: Ruf mit fester Aufnahme (gemeinsam/stimmen.mjs) und Text über dem Kopf (this.blase, client/sprechblase.mjs)
  sag([satz, stimme, cx, cz, eb = 0, tief = 0]) {   // eb, tief (23.12.): Geschoss; kauert am Boden (Bewohner im Haus)
    const t = SAETZE[satz]; if (!t) return;
    const x = cx / 100, z = cz / 100, y = this.hoehe(x, z, eb) - (tief ? 1 : 0);
    this.ton.spiele(t.art === 'soldat' ? 'stimmeSoldat' : 'stimmeMensch', [x, y + 1.6, z], 1.2, 1, { warnung: true, datei: spracheDatei(stimmeDatei(satz, stimme)) });
    this.blase?.zeige(t.text, [x, y + 2.35, z]);
  }
  // 0.99.42 Gefechtsruf ('ruf' [Nr., x cm, z cm, Verzug ms], gemeinsam/stimmen.mjs RUFE): „Handgranate!“ bzw. „Deckung!“ mit Text über dem Kopf
  ruf([nr, cx, cz, verzug = 0, fremd = 0]) {   // fremd 1: ruft die Gegenseite (Server rechnet je Empfänger) – sie spricht die nicht gewählte Sprache
    const r = RUFE[nr]; if (!r) return;
    const x = cx / 100, z = cz / 100, h = this.ton.hoerer; if (h && Math.hypot(x - h[0], z - h[2]) > RUF.weite) return;
    const los = () => { const y = this.hoehe(x, z, 0); this.ton.spiele('soldatRuf', [x, y + 1.6, z], 1.3, 0.97 + Math.random() * 0.06, { warnung: true, datei: spracheDatei(rufDatei(nr), !!fremd) }); this.blase?.zeige(r.text, [x, y + 2.35, z]); };
    if (verzug > 0) setTimeout(los, verzug); else los();
  }
  // 19.12. Geplauder ('gp' [Wechsel, Zeile, x cm, z cm], server/geplauder.mjs): nur zu hören, ohne Sprechblase. Spricht gerade ein Ausbilder oder der Funk,
  // fällt der ganze Wechsel weg (keine Antwort ohne Frage); die übrigen Zeilen werden mit der ersten vorgeladen.
  geplauder([nr, zeile, cx, cz]) {
    const w = WECHSEL[nr]; if (!w || typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.ton.listener?.context;
    if (zeile === 0) this.gpStumm = (ausbilderSpricht() || (ctx && ctx.currentTime < (this.ton.funkBis ?? 0))) ? nr : null;
    if (this.gpStumm === nr) return;
    if (zeile === 0) for (let i = 1; i < w[2].length; i++) this.ton.festeDatei(spracheDatei(gpDatei(nr, i)));
    const x = cx / 100, z = cz / 100, y = this.hoehe(x, z, 0);
    this.zaehler.geplauder = (this.zaehler.geplauder ?? 0) + 1;
    this.ton.spiele('stimmeSoldat', [x, y + 1.6, z], GP.laut[w[1]] ?? 0.7, 1, { datei: spracheDatei(gpDatei(nr, zeile)), klang: { ref: GP.fern[w[1]] ?? 9, rolloff: 1 } });
  }
  // 24.12. „Slawa Ukrajini!“ ('ua' [Art, Fassung, x cm, z cm], server/geplauder.mjs uaRuf) – in beiden Spielsprachen gleich
  uaRuf([art, nr, cx, cz]) {
    if (typeof document !== 'undefined' && document.hidden) return; const x = cx / 100, z = cz / 100; this.zaehler.uaRuf = (this.zaehler.uaRuf ?? 0) + 1;
    this.ton.spiele('stimmeSoldat', [x, this.hoehe(x, z, 0) + 1.6, z], UA_RUF.laut, 0.97 + Math.random() * 0.06, { datei: uaDatei(art, nr), klang: { ref: UA_RUF.fern, rolloff: 1 } });
  }
  // 24.12. Ein Lauernder verrät sich ('lz' [Art, x cm, z cm], server/auflauern.mjs): 0 es raschelt, 1 eine Waffe klickt, 2 zwei flüstern (die Gegenseite spricht die nicht gewählte Sprache)
  lauerzeichen([art, cx, cz]) {
    const x = cx / 100, z = cz / 100, p = [x, this.hoehe(x, z, 0) + (art === 0 ? 0.4 : 1.2), z], zufall = (a, b) => a + Math.random() * (b - a); this.zaehler.lauerzeichen = (this.zaehler.lauerzeichen ?? 0) + 1;
    if (art === 2) { const l = LAUER_FLUESTERN[Math.floor(Math.random() * LAUER_FLUESTERN.length)], nr = WECHSEL.findIndex(w => w[0] === l); this.ton.spiele('stimmeSoldat', p, 0.9, 1, { datei: spracheDatei(gpDatei(nr, 0), true) }); return; }
    if (art === 1) { this.ton.spiele('leer', p, 1.1, zufall(0.8, 0.9)); setTimeout(() => this.ton.spiele('leer', p, 0.8, zufall(0.65, 0.75)), 180); return; }
    for (const [ms, laut] of [[0, 1.3], [zufall(230, 330), 1], [zufall(620, 780), 0.8]]) setTimeout(() => this.ton.spiele('schrittWald', p, laut, zufall(1, 1.25)), ms);
  }
  hilferuf([cx, cz]) {
    const jetzt = performance.now(); this.hilfeEnde = (this.hilfeEnde ?? []).filter(t => t > jetzt);
    if (this.hilfeEnde.length >= HILFE_GLEICHZEITIG) return;
    const x = cx / 100, z = cz / 100, p = [x, this.hoehe(x, z, 0) + 1.6, z]; this.hilfeEnde.push(jetzt + HILFE_DAUER_MS);
    this.ton.spiele('hilferuf', p, 1.1, 0.95 + Math.random() * 0.1, { warnung: true });
  }
  // 0.63.0 Schrei einer losrennenden Frau (Nachricht 'schrei', x/z in cm): ein einzelner Ruf aus der Aufnahme
  schrei([cx, cz]) {
    const jetzt = performance.now(); if (jetzt < (this.schreiEnde ?? 0)) return;
    const x = cx / 100, z = cz / 100, p = [x, this.hoehe(x, z, 0) + 1.6, z];
    if (this.ton.spiele('menschSchrei', p, 1, 0.95 + Math.random() * 0.12, { warnung: true, stueck: true })) this.schreiEnde = jetzt + 1500;
  }
  // Tür, Fenster oder Barrikade bricht: mehrere schwere Holz- bzw. Glasschläge kurz nacheinander
  bruch(p, fenster) {
    if (this.abstand(p[0], p[2]) > TUER_REICHWEITE) return; this.zaehler.bruch = (this.zaehler.bruch ?? 0) + 1;
    const id = fenster ? 'fensterBruch' : 'holzBruch';
    [0, 90, 200, 330].forEach((ms, i) => setTimeout(() => this.ton.spiele(i % 2 && !fenster ? 'brettSchlag' : id, p, 1.5 - i * 0.2, 0.7 + Math.random() * 0.25, { warnung: true }), ms));
  }
  // Barrikade geändert (Stand vom Server): gewachsen = angenagelt (drei Hammerschläge), auf 0 = durchbrochen
  barrikade(t, alt, neu) {
    const p = [t.x, this.hoehe(t.x, t.z, 0) + 1, t.z];
    if (neu > alt) { if (this.abstand(t.x, t.z) > TUER_REICHWEITE) return; this.zaehler.annageln = (this.zaehler.annageln ?? 0) + 1; [0, 260, 520].forEach(ms => setTimeout(() => this.ton.spiele('annageln', p, 1.1, 1.15 + Math.random() * 0.2, { warnung: true }), ms)); }
    else if (alt > 0 && !(neu > 0)) this.bruch(p, false);
  }
  getroffen() {   // der eigene Spieler wurde getroffen
    const jetzt = performance.now(); if (jetzt - this.letzterTreffer < 3500) return;
    this.letzterTreffer = jetzt; this.ton.spiele('menschGebissen', this.hoerer ?? [0, 0, 0], 0.8, 1, { eigen: true });
  }
  // Nahkampf: Ausholen (art = faust | messer | schlaeger); p = null: eigene Figur
  hieb(art, p) {
    this.zaehler.hieb++; this.letzterHieb = art;
    this.ton.spiele('hieb' + NAH_TON[art], p ?? this.hoerer ?? [0, 0, 0], 0.8, 1, { eigen: !p });
  }
  // Nahkampftreffer am Ort (x, y, z): art = Waffe des eigenen Hiebs oder null → die des nächsten schlagenden Mitspielers
  nahTreffer(x, y, z, art, fremde = []) {
    let wer = 'ich', d0 = 4;
    if (!art) for (const f of fremde) { const d = Math.hypot(f.x - x, f.z - z); if (f.anim === 'schlagen' && d < d0) { d0 = d; wer = f.id; art = nahVon(f.waffe); } }
    if (!art) return;
    const jetzt = performance.now(); if (jetzt - (this.letzterNah.get(wer) ?? -1e9) < 80) return;   // ein Hieb, mehrere Zombies: ein Ton
    this.letzterNah.set(wer, jetzt); this.zaehler.nahTreffer++;
    this.ton.spiele('treffer' + NAH_TON[art], [x, y, z], 1, 1, { eigen: wer === 'ich' });
  }
  // Hiebe der Mitspieler hören (Wechsel der Animation auf „schlagen“)
  fremdHiebe(fremde) {
    const neu = new Set();
    for (const f of fremde) {
      if (f.anim !== 'schlagen') continue;
      neu.add(f.id);
      if (!this.schlaegt.has(f.id) && this.abstand(f.x, f.z) < 40) this.hieb(nahVon(f.waffe), [f.x, this.hoehe(f.x, f.z, f.ebene ?? 0) + 1.2, f.z]);
    }
    this.schlaegt = neu;
  }
  abstand(x, z) { return this.hoerer ? Math.hypot(x - this.hoerer[0], z - this.hoerer[2]) : 1e9; }

  // jedes Bild: v = eigener Zustand ({x, z, ebene, anim}), zombies = Liste der Darstellung, fremde = andere Spieler, dt in s
  aktualisieren(dt, v, zombies, fremde) {
    const jetzt = performance.now(), y = this.hoehe(v.x, v.z, v.ebene);
    this.hoerer = this.ton.hoerer = [v.x, y + 1.6, v.z];
    this.ton.richtungAktualisieren();
    this.fremdHiebe(fremde ?? []);
    this.ansageAbgleichen();
    // Leiser stellen während einer Eilmeldung
    const duck = jetzt < this.duckBis ? 0.25 : 1;
    const haus = aufDach(v.ebene) ? -1 : this.daten?.innen?.hausAn(v.x, v.z) ?? -1, inKirche = haus >= 0 && this.daten.innen.haeuser[haus].plan.halle === true && !this.daten.innen.haeuser[haus].plan.hangar;
    this.radio.duck = this.stille ? 0 : duck; this.musik.duck = inKirche || this.stille ? 0 : duck;   // 0.99.140 in der Kirche schweigt die Levelmusik; stille: Ausbildung (Erste Hilfe) läuft
    this.startlied.aktualisieren(dt, this.stille ? 0 : duck, this.ton.vorrang ?? 1); if (this.musik.offen && !this.startlied.laeuft) this.musik.weiter();
    this.musik.pegel();
    if (!this.startlied.laeuft) this.kirche.aktualisieren(dt, inKirche);
    this.radio.aktualisieren(v.x, v.z);
    this.zombieTon(dt, v, y, zombies ?? [], jetzt);
    if (this.laut.schritte) this.schritte(v, y, fremde ?? [], jetzt);
    // Stadt-Grundgeräusch: leise Schleife, sobald die Datei da ist
    // 0.96.0 Gregor „was rauscht da immer?“: im Krieg kein Verkehrsrauschen der fernen Stadt (Kriegsgebiet, Straßen gesperrt)
    if (!krieg()) { if (!this.stadt && this.ton.bereit) this.stadt = this.ton.schleife('stadt'); this.stadt?.pegel(this.ton.faktor('stadt') * 0.8, 1.5); }
    else if (this.stadt) { this.stadt.stopp(); this.stadt = null; }
  }
  // Stimmenbegrenzung: höchstens `stimmenMax` Zombie-Stimmen gleichzeitig; Kreischen/Sterben (prio 2) darf alle Plätze belegen, ruhiges Stöhnen (prio 1) nur die Hälfte
  // Ist das Limit erreicht, weicht die fernste Stimme gleichen oder niedrigeren Vorrangs einer deutlich näheren (Abstand d in m).
  // Rückgabe: true = Platz frei, eine Stimme = diese ablösen, false = die neue bleibt still
  stimmeFrei(prio, jetzt, d = Infinity) {
    this.stimmen = this.stimmen.filter(s => s.bis > jetzt);
    const max = Math.max(1, this.laut.stimmenMax ?? 4);
    if (prio >= 3) return true;   // P6: Warnlaute (Sprungansatz, Schrei des Kreischers) immer
    if (this.stimmen.length < (prio >= 2 ? max : Math.max(1, Math.floor(max / 2)))) return true;
    let fern = null, fd = d + NAEHER_AB;
    for (const s of this.stimmen) { if (s.prio > prio) continue; const a = this.abstand(s.x, s.z); if (a > fd) { fern = s; fd = a; } }
    return fern ?? false;
  }
  stimmeSpielen(id, p, vol, rate, prio, jetzt) {
    const platz = this.stimmeFrei(prio, jetzt, this.abstand(p[0], p[2]));
    if (!platz) return false;
    if (!this.ton.spiele(id, p, vol, rate, prio >= 3 ? { warnung: true } : undefined)) return false;   // Warnlaute fallen auch bei vollem Stimmenlimit nie weg
    const ton = this.ton.letzteStimme;
    if (platz !== true) { this.stimmen.splice(this.stimmen.indexOf(platz), 1); this.ton.beenden(platz.ton); }
    this.stimmen.push({ bis: jetzt + Math.max(600, (this.ton.letzteDauer || 2) * 1000 * 0.85), prio, x: p[0], z: p[2], ton }); return true;
  }
  zombieTon(dt, v, y, liste, jetzt) {
    const da = new Set(), bewegte = []; const angreifer = [], ruhige = [], tritte = [];
    for (const zo of liste) {
      da.add(zo.id);
      let st = this.z.get(zo.id);
      const d = Math.hypot(zo.x - v.x, zo.z - v.z);
      if (!st) { st = { anim: zo.anim, naechst: jetzt + rnd(2, 10) * 1000, ruhe: -1e9, angriffNaechst: jetzt + rnd(0, 1500), x: zo.x, z: zo.z, acc: 0 }; this.z.set(zo.id, st); }
      const tot = zo.anim === 4, p = [zo.x, this.hoehe(zo.x, zo.z, zo.ebene ?? 0) + 1.3, zo.z];
      const rolle = zombieRolle(zo.merkmal), leise = rolle === ROLLE.schleicher && zo.anim !== ZA.angreifen && zo.anim !== ZA.sprung && !tot;
      if (zo.anim !== st.anim) {
        // P6: hörbare Ankündigungen: Sprungansatz (kurzes Fauchen), Kreischer (langer Schrei), Lauerer steht auf
        if (zo.anim === ZA.ansatz && d < 30) { if (this.stimmeSpielen('angriff', p, 1.1, 1.35, 3, jetzt)) this.zaehler.angriff++; st.angriffNaechst = jetzt + 2500; }
        else if (zo.anim === ZA.schrei && d < 70) { if (this.stimmeSpielen('entdeckt', p, 1.4, 1.18, 3, jetzt)) this.zaehler.schrei++; st.angriffNaechst = jetzt + 3500; }
        else if (zo.anim === ZA.aufstehen && rolle === ROLLE.lauerer && d < SCHREI_REICHWEITE) { if (this.stimmeSpielen('entdeckt', p, 1, 0.85, 2, jetzt)) this.zaehler.schrei++; }
        else if (tot && st.anim !== 4 && d < TOD_REICHWEITE) { if (this.stimmeSpielen('zombieTod', p, 1, 1, 2, jetzt)) this.zaehler.tod++; }
        else if ((zo.anim === 2 || zo.anim === 3) && st.anim < 2 && !leise && d < SCHREI_REICHWEITE && jetzt - st.ruhe > 10000 && jetzt - this.letzterSchrei > 700) {   // hat dich entdeckt
          if (this.stimmeSpielen('entdeckt', p, 1, 0.92 + Math.random() * 0.16, 2, jetzt)) { st.ruhe = jetzt; this.letzterSchrei = jetzt; st.angriffNaechst = jetzt + rnd(2500, 4500); this.zaehler.schrei++; }
        }
        st.anim = zo.anim;
      }
      const bew = Math.hypot(zo.x - st.x, zo.z - st.z); st.x = zo.x; st.z = zo.z;
      if (tot || leise || zo.anim === ZA.liegen || zo.anim === ZA.aufstehen) continue;   // Schleicher, Liegende: still
      if ((zo.anim === 1 || zo.anim === 2) && d < 35) bewegte.push(zo);
      // jagende/angreifende Zombies: immer wieder lautes Kreischen (die nächsten zuerst, begrenzt durch stimmenMax)
      if ((zo.anim === 2 || zo.anim === 3) && d < ANGRIFF_REICHWEITE && jetzt >= st.angriffNaechst) angreifer.push({ zo, st, d, p });
      else if (this.laut.stoehnen && d < STOEHNEN_REICHWEITE && jetzt >= st.naechst && zo.anim !== 2 && zo.anim !== 3) ruhige.push({ zo, st, d, p });
      else if (d >= STOEHNEN_REICHWEITE && jetzt >= st.naechst) st.naechst = jetzt + 2000;
      // Schritte beim Gehen/Rennen: Takt nach Strecke (Rennen längere Schritte, aber häufiger je Sekunde)
      if (this.laut.schritte && this.laut.zombieSchritte && (zo.anim === 1 || zo.anim === 2) && d < ZSCHRITT_REICHWEITE && bew < 3) {
        st.sm = st.sm === undefined ? bew : st.sm * 0.65 + bew * 0.35; st.acc += st.sm; const laenge = zo.anim === 2 ? 1.6 : 0.9;   // 9.12.: geglättete Strecke, Netzruckler lassen den Takt nicht stolpern
        if (st.acc >= laenge) { st.acc -= laenge; st.fuss = (st.fuss ?? 0) ^ 1; tritte.push({ zo, st, d, schnell: zo.anim === 2 }); }
      } else { st.acc = 0; st.sm = undefined; }
    }
    angreifer.sort((a, b) => a.d - b.d);
    for (const { zo, st, d, p } of angreifer) {
      if (this.stimmeSpielen('angriff', p, 1, (0.85 + ((parseInt(zo.id, 10) || 0) % 7) * 0.04 + Math.random() * 0.06) * (zombieRolle(zo.merkmal) === ROLLE.brecher ? 0.72 : 1), 2, jetzt)) { st.angriffNaechst = jetzt + angriffPause(d); this.zaehler.angriff++; }
      else st.angriffNaechst = jetzt + 400;   // alle Stimmen belegt: bald wieder versuchen
    }
    ruhige.sort((a, b) => a.d - b.d);
    for (const { zo, st, d, p } of ruhige) {
      if (jetzt - this.letztesStoehnen <= 450) { break; }   // nie alle auf einmal
      const nah = d < NAH_STIMME;   // wartet dicht neben dir (Kreis um das Ziel): lauter, öfter und mit Vorrang wie ein Angreifer
      const kriecher = zombieTempoFaktor(zo.typ) < 1 || !!(zo.merkmal & MERKMAL_KRIECHT);
      if (this.stimmeSpielen(kriecher && this.ton.zuordnung.kriecher ? 'kriecher' : 'stoehnen', p, nah ? 1 : 0.7, (0.9 + Math.random() * 0.2) * (zombieRolle(zo.merkmal) === ROLLE.brecher ? 0.72 : 1), nah ? 2 : 1, jetzt)) { st.naechst = jetzt + (nah ? rnd(2, 4.5) : rnd(5, 14)) * 1000; this.letztesStoehnen = jetzt; this.zaehler.stoehnen++; }
      else st.naechst = jetzt + 800;
    }
    tritte.sort((a, b) => a.d - b.d);
    const sf = (this.laut.schritteLaut ?? 0.6) / 0.6;
    for (const { zo, st, d, schnell } of tritte.slice(0, ZSCHRITT_JE_BILD)) {
      const kriecher = zombieTempoFaktor(zo.typ) < 1, ort = [zo.x, this.hoehe(zo.x, zo.z, zo.ebene ?? 0) + 0.1, zo.z];
      this.zaehler.zschritt++; this.schrittTon(ort, (schnell ? 0.62 : 0.4) * (kriecher ? 0.5 : 1) * sf * Math.max(0.35, 1 - d / 40), 0.97 + (Math.random() - 0.5) * 0.04 + (schnell ? 0.02 : 0), zo.x, zo.z, zo.ebene, { fuss: st.fuss ?? 0, quelle: 'z' + zo.id });
    }
    for (const id of this.z.keys()) if (!da.has(id)) this.z.delete(id);
    // Hordengeräusch: viele bewegte Zombies in der Nähe → Schleife; Pegel nach Zahl und Abstand der nächsten, leiser als die Rufe naher Zombies
    const ziel = hordenPegel(bewegte.map(zo => Math.hypot(zo.x - v.x, zo.z - v.z)));
    this.hordeZiel = ziel;
    if (ziel > 0 && !this.horde && this.ton.bereit) this.horde = this.ton.schleife('horde', { raum: true });
    if (this.horde) {
      // aus der Richtung, in der die meisten sind; rundum verteilt → ohne Ort
      const s = ziel > 0 && schwerpunktRichtung(v.x, v.z, bewegte);
      if (s) this.horde.ort([s.x, y + 1.3, s.z], s.anteil);
      this.horde.pegel(ziel * this.ton.faktor('horde'), 0.8);
      if (ziel === 0) { this.hordeAus += dt; if (this.hordeAus > 6) { this.horde.stopp(); this.horde = null; this.hordeAus = 0; } } else this.hordeAus = 0;
    }
  }
  // Schritte: alle gut 0,8 m (Gehen) bzw. 1,15 m (Rennen) ein Tritt – eigene Figur leiser, Mitspieler räumlich
  schritte(v, y, fremde, jetzt) {
    const eigen = this.schritt.get('ich') ?? (this.schritt.set('ich', { x: v.x, z: v.z, acc: 0, id: 'ich' }), this.schritt.get('ich'));
    const sf = (this.laut.schritteLaut ?? 0.6) / 0.6;
    this.schrittEinen(eigen, v.x, v.z, v.anim, [v.x, y, v.z], EIGEN_SCHRITT * sf, v.ebene);   // eigene Schritte (9.12.: hörbarer, 0,22)
    const da = new Set(['ich']);
    for (const f of fremde) {
      da.add(f.id);
      let st = this.schritt.get(f.id); if (!st) { st = { x: f.x, z: f.z, acc: 0, id: f.id }; this.schritt.set(f.id, st); }
      if (this.abstand(f.x, f.z) < SCHRITT_REICHWEITE) this.schrittEinen(st, f.x, f.z, f.anim, [f.x, this.hoehe(f.x, f.z, f.ebene ?? 0), f.z], 0.42 * sf, f.ebene);
      else { st.x = f.x; st.z = f.z; }
    }
    for (const id of this.schritt.keys()) if (!da.has(id)) this.schritt.delete(id);
    void jetzt;
  }
  schrittEinen(st, x, z, anim, p, vol, ebene = 0) {
    const d = Math.hypot(x - st.x, z - st.z); st.x = x; st.z = z;
    const ph = this.phase?.(st.id) ?? null, pAlt = st.pAlt; st.pAlt = ph;
    if (d > 3 || (anim !== 'gehen' && anim !== 'rennen')) { if (d > 3 || anim === 'stehen') { st.acc = 0; st.sm = undefined; } return; }
    // 0.99.74 Gregor („zu schnelle Folge“): Tritt, wenn der Lauf-Clip der Figur eine halbe Runde weiter ist (Fußaufsatz bei Phase 0 und 0,5) – im Takt der sichtbaren Beine.
    // Ohne Clip (Figur nicht animiert, z. B. Ich-Sicht) oder stehende Phase: wie bisher nach Metern
    if (ph !== null && pAlt !== null && pAlt !== undefined && ph !== pAlt) {
      let dp = ph - pAlt; if (dp > 0.5) dp -= 1; else if (dp < -0.5) dp += 1;   // rückwärts gehen: Phase läuft rückwärts
      const a = (pAlt + 1) * 2, b = (pAlt + dp + 1) * 2;   // in halben Runden, +1 gegen negative Werte
      st.acc = 0; st.sm = undefined;
      if (Math.floor(Math.max(a, b)) !== Math.floor(Math.min(a, b))) this.tritt(st, x, z, anim, p, vol, ebene);
      return;
    }

    st.sm = st.sm === undefined ? d : st.sm * 0.65 + d * 0.35; st.acc += st.sm;   // 9.12. Gregor: geglättete Geschwindigkeit, Netzruckler (Sprünge/Pausen) bringen den Takt nicht durcheinander
    const laenge = anim === 'rennen' ? 2.3 : 1.1;   // Rennen 6,5 m/s → knapp 3 Tritte je Sekunde; Gehen 1,8 m/s → alle 0,6 s wie die Gehanimation (0.99.74)
    if (st.acc >= laenge) { st.acc -= laenge; this.tritt(st, x, z, anim, p, vol, ebene); }
  }
  tritt(st, x, z, anim, p, vol, ebene) {
    { this.zaehler.schritt++; st.fuss = (st.fuss ?? 0) ^ 1; this.schrittTon(p, vol * (anim === 'rennen' ? 1.5 : 1) * (0.95 + Math.random() * 0.1), 1 + (st.fuss ? 0.015 : -0.015) + (Math.random() - 0.5) * 0.03, x, z, ebene, { fuss: st.fuss, quelle: 'f' + (st.id ?? '') }); }
  }
}
