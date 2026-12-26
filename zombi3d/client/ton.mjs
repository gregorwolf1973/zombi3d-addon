// Töne: räumlich (THREE.PositionalAudio an der Quelle, HRTF, von hinten leicht dumpf; der Hörer sitzt am Kopf der Figur und dreht sich mit der Kamera), Lautstärke aus den Einstellungen. Der AudioContext startet erst nach der ersten Nutzeraktion (Klick auf „Spielen“).
// Die Klänge werden selbst erzeugt (Rauschen + tiefer Schlag, Klicks): keine fremden Tondateien im Repo. Sie sind nur der Rückfall,
// bis die Dateien der Zuordnung geladen sind.
// 0.15.0: Zuordnung aus der Verwaltung (Nachricht tonEinst, gemeinsam/toene.mjs): Ton-Id → Dateien + Lautstärke; die Dateien werden nacheinander im Hintergrund geladen
// (nie alle vor dem Start) und bei Bedarf einzeln. Ist eine Datei noch nicht da oder fehlt sie, spielt der erzeugte Rückfallton. Räumliche Töne: spiele/spieleId;
// ohne Ort: flach; Schleifen (Horde, Stadt): schleife().
import { krieg } from './spielart.mjs';
import { abschnitte } from '../gemeinsam/stimmen.mjs';
import * as THREE from 'three';
import { traumaStand, traumaKnall, traumaSicht, TRAUMA } from './knalltrauma.mjs';
// 19.12. A1: Tiefpass unter Beschuss: offen bei 0, rund 2 kHz bei vollem Druck (logarithmisch)
export const druckHz = f => TRAUMA.offenHz * Math.pow(2000 / TRAUMA.offenHz, Math.min(1, Math.max(0, f)) * 0.85);
import { ERSATZ } from './ersatztoene.mjs';
import { TON_VORGABE, dateiPfad, istMitgeliefert } from '../gemeinsam/toene.mjs';
import { schallVerzug, fernHz, ECHO } from './tonlogik.mjs';
import { EINZELSCHUSS_ALLE, EINZELSCHUSS_STREUUNG, andereAufnahme, NACHHALL_NACH, HALL_EINSATZ, SCHUSS_AUSKLANG, STIMMEN_MAX, WAFFEN_TOENE, ZOMBIE_TOENE, KNALL_TOENE, EINSATZ_KNALL, EINSATZ_SONST, RANG, tonhoeheZufall, fernDaempfung, schussDaempfung, feindDaempfung, einsatzVersatz, hintenFrequenz, VORN_HZ, schussKuerzung, stimmeZuweisen, SCHRITT_ID, SCHRITT_KLANG, abstandPegel, RAUM_KLANG, ZOMBIE_KLANG, panModell } from './tonlogik.mjs';

// Namen der Spielcode-Aufrufe (spiele('schuss_pistole')) → Ton-Id der Zuordnung
const NAME_ID = { schuss_pistole: 'schussPistole', schuss_gewehr: 'schussGewehr', schuss_schrot: 'schussSchrot', nachladen: 'nachladen', huelse: 'huelse' };
// Priorität beim Vorladen (nacheinander); Musik, Horde, Stadt und Radio laden erst, wenn sie gebraucht werden
const NUR_ZOMBIES = new Set(['entdeckt', 'angriff', 'stoehnen', 'kriecher', 'zombieTod', 'menschGebissen']);   // 0.99.141 im Krieg nicht vorab (kämen sie doch vor, lädt der Ton bei Bedarf)
const EINZELSCHUSS = new Set(EINZELSCHUSS_ALLE);
const VORLADEN = ['schussPistole', 'schussGewehr', 'schussSchrot', 'schussArmbrust', 'nachladen', 'huelse', 'leer', 'treffer', 'hiebFaust', 'hiebMesser', 'hiebSchlaeger', 'trefferFaust', 'trefferMesser', 'trefferSchlaeger', 'tuerAuf', 'tuerZu', 'entdeckt', 'angriff', 'stoehnen', 'kriecher', 'zombieTod', 'menschGebissen', 'hilferuf', 'truheLeer', 'tuerSchlag', 'brettSchlag', 'holzBruch', 'fensterBruch', 'annageln', 'baumGross', 'baumGrossAuf', 'baumMittel', 'baumMittelAuf', 'baumDuenn', 'stammBruch', 'fahrtGeaest', 'kanone', 'artillerie', 'einschlag', 'bordkanone', 'geschossknall', 'querschlaeger', 'einschlagWand', 'einschlagMetall', 'einschlagHolz', 'einschlagBoden', 'unfall', ...Object.values(SCHRITT_ID), 'stimmeSoldat', 'stimmeMensch', 'soldatRuf', 'soldatTreffer', 'soldatTod', 'verletzt', ...EINZELSCHUSS_ALLE, 'hausKnirschen', 'hausEinsturzGross', 'hausEinsturzKlein'];
const GRUPPE = { ...Object.fromEntries(Object.values(SCHRITT_ID).map(id => [id, 'umgebung'])), entdeckt: 'zombies', angriff: 'zombies', stoehnen: 'zombies', kriecher: 'zombies', zombieTod: 'zombies', horde: 'zombies', stadt: 'umgebung', hilferuf: 'umgebung', menschSchrei: 'umgebung', stimmeMensch: 'umgebung', funk: 'umgebung', stimmeSoldat: 'umgebung', soldatRuf: 'umgebung', soldatTreffer: 'umgebung', soldatTod: 'umgebung', verletzt: 'umgebung', truheLeer: 'umgebung', tuerSchlag: 'umgebung', brettSchlag: 'umgebung', holzBruch: 'umgebung', fensterBruch: 'umgebung', annageln: 'umgebung', erdregen: 'umgebung', erdklumpen: 'umgebung', helmTreffer: 'umgebung', motorSchwer: 'umgebung', motorLeicht: 'umgebung', motorLkw: 'umgebung', motorPkw: 'umgebung', rotor: 'umgebung' };   // sonst 'waffen'

const SCHRITT_ABFALL = { ref: 2.5, rolloff: 1.7 }, OHNE_ABFALL = { ref: 5, rolloff: 0 };   // Panner: Schritte; Waffen (den Abstand rechnet spiele selbst)

// 13.12. Impulsantwort einer Betongarage: Rauschen, früh dichte Reflexionen, Abklingen ~1,8 s (RT60), Höhen klingen schneller ab
const HALL_PEGEL = 0.55;
function hallImpuls(ctx) {
  const sr = ctx.sampleRate, n = Math.floor(sr * 2.2), b = ctx.createBuffer(2, n, sr), vor = Math.floor(sr * 0.012);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let tief = 0;
    for (let i = vor; i < n; i++) { const t = (i - vor) / sr, r = Math.random() * 2 - 1, k = Math.min(1, t / 0.4); tief += (r - tief) * (0.55 - 0.4 * k); d[i] = (r * (1 - k) + tief * k * 1.6) * Math.exp(-t * 3.8) * (t < 0.06 ? 0.6 : 0.35); }
  }
  return b;
}

export class Ton {
  constructor(kamera, lautstaerke = 0.8) {
    this.listener = new THREE.AudioListener(); this.kamera = kamera;   // Ort und Drehung setzt hoererSetzen (nicht an die Kamera gehängt: die sitzt in der Außenansicht Meter hinter der Figur)
    this.gesamt = lautstaerke; this.stumm = false; this.listener.setMasterVolume(lautstaerke); this.puffer = {}; this.blick = [0, -1]; this.slots = []; this.schrittSlots = []; this.stimmen = []; this.hoerer = null; this.ersatz = {}; this.nr = 0; this.schrittNr = 0; this.letzteDauer = 0; this.fehler = null; this.modus = 'lautsprecher'; this.panner = new Set();   // 0.95.0 Lautsprecher (equalpower) oder Kopfhörer (HRTF)
    this.zuordnung = {}; this.versaetze = new WeakMap(); this.dateien = new Map(); this.gruppen = { zombies: 1, waffen: 1, musik: 0.35, umgebung: 1 }; this.geladen = 0;   // Zuordnung: tonEinst; dateien: Name → Puffer | Promise | null (fehlt)
  }
  get bereit() { return !this.stumm && this.listener.context.state === 'running'; }   // stumm (Seite verdeckt): nichts neu starten, nichts staut sich an
  lautstaerke(v) { this.gesamt = Math.max(0, Math.min(1, v)); this.listener.setMasterVolume(this.stumm ? 0 : this.gesamt * (this.traumaLaut ?? 1) * (this.vorrang ?? 1)); }
  // 16.12. Gregor: Mitspieler haben Vorrang – spricht einer, werden alle anderen Töne leiser (Faktor aus gemeinsam/sprachpuffer.mjs Vorrang; die Stimmen laufen nicht über diesen Regler)
  vorrangSetzen(f) { if (f === (this.vorrang ?? 1)) return; this.vorrang = f; this.lautstaerke(this.gesamt); }
  // 0.92.1 Knalltrauma (client/knalltrauma.mjs): alles leiser und dumpf (Tiefpass am Ausgang), darüber ein Piepen direkt zum Lautsprecher; klingt in 30 s ab
  knalltrauma() {
    if (this.traumaErlaubt && !this.traumaErlaubt()) return;   // 0.96.1 nur im eigenen Körper (nicht Drohne, Unsichtbar, tot/Zuschauer)
    const c = this.listener.context; this.traumaT0 = c.currentTime; this.traumaZahl = (this.traumaZahl ?? 0) + 1;
    if (!this.piepGain) {
      try {
        const o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
        o.type = 'sine'; o.frequency.value = TRAUMA.piepHz; o2.type = 'sine'; o2.frequency.value = TRAUMA.piepHz * 1.012; g2.gain.value = 0.35;   // leichte Schwebung: klingt wie Ohrensausen, nicht wie ein Testton
        g.gain.value = 0; o.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination); o.start(); o2.start(); this.piepGain = g; this.piepOsc = [o, o2, g2];
      } catch { /* ohne Piepen */ }
    }
    this.traumaAktualisieren(true);
  }
  // 0.95.0 Gregor: der auslösende Knall kommt zuerst voll laut; Dämpfung, Tiefpass und Piepen setzen erst TRAUMA.verzug s später ein. Das Bild (Tunnelblick) sofort.
  traumaAktualisieren(sofort = false) {
    if (this.traumaT0 == null) return;
    const c = this.listener.context, t = c.currentTime - this.traumaT0, st = traumaStand(t - TRAUMA.verzug), zeit = sofort ? 0.005 : 0.05;
    const frei = !this.traumaErlaubt || this.traumaErlaubt();   // 0.96.1 Drohnensicht o. Ä. mitten im Trauma: Piepen und Tunnelblick pausieren
    this.traumaLaut = st.laut; this.listener.setMasterVolume(this.stumm ? 0 : this.gesamt * st.laut * (this.vorrang ?? 1));
    this.dumpf?.frequency.setTargetAtTime(Math.min(st.hz, druckHz(this.druckF ?? 0)), c.currentTime, zeit);   // 19.12. A1: Beschuss dämpft mit
    this.piepGain?.gain.setTargetAtTime(this.stumm ? 0 : (frei ? st.piep : 0) * Math.min(1, this.gesamt * 1.25), c.currentTime, zeit);
    this.beiTraumaSicht?.(frei ? traumaSicht(t) : traumaSicht(null));
    if (t >= TRAUMA.dauer + TRAUMA.verzug) {   // vorbei: alles wieder normal (traumaStand liefert dann 1 / offen / 0); das Piepen wird abgebaut statt stumm weiterzulaufen
      this.traumaT0 = null; this.beiTraumaSicht?.(traumaSicht(null));
      if (this.piepOsc) { for (const o of this.piepOsc.slice(0, 2)) { try { o.stop(); } catch { /* schon aus */ } } try { this.piepGain.disconnect(); } catch { /* egal */ } this.piepGain = null; this.piepOsc = null; }
    }
  }
  // 19.12. A1: unter Beschuss klingt alles kurz dumpfer (client/beschuss.mjs); während eines Knalltraumas rechnet traumaAktualisieren beides zusammen
  druckSetzen(f) {
    this.druckF = f; if (!this.dumpf || this.traumaT0 != null) return;
    const hz = druckHz(f); if (Math.abs(hz - (this.druckHzAlt ?? TRAUMA.offenHz)) < 40) return;
    this.druckHzAlt = hz; this.dumpf.frequency.setTargetAtTime(hz, this.listener.context.currentTime, 0.06);
  }
  stummSetzen(an) { this.stumm = !!an; this.lautstaerke(this.gesamt); }
  // 0.95.0 Gregor: „Ton: Lautsprecher / Kopfhörer“ – stellt das Panner-Modell aller Quellen um (Ortung über Lautsprecher: equalpower, über Kopfhörer: HRTF)
  modusSetzen(m) {
    this.modus = m === 'kopfhoerer' ? 'kopfhoerer' : 'lautsprecher'; const pm = panModell(this.modus);
    for (const p of this.panner) p.panningModel = pm;
    for (const l of [this.slots, this.schrittSlots]) for (const s of l) s.a.panner.panningModel = pm;
  }
  // nach einer Nutzeraktion aufrufen (Klick/Taste): Kontext starten, Klänge bauen, Dateien nachladen
  async starten(scene) {
    this.hoererSetzen();
    const ctx = this.listener.context;
    try { await ctx.resume(); } catch (e) { this.fehler = String(e); }
    const bauen = d => { const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return b; };
    this.puffer = Object.fromEntries(Object.entries(ERSATZ).map(([id, f]) => [id, bauen(f(ctx.sampleRate))]));
    // sanfter Begrenzer (wie im 2D-Spiel): viele Schüsse übereinander übersteuern nicht
    try { const k = ctx.createDynamicsCompressor(); k.threshold.value = -3; k.knee.value = 8; k.ratio.value = 4; k.attack.value = 0.003; k.release.value = 0.15;   // 0.95.0 weicher: Pegelunterschiede (nah/fern) bleiben hörbar
     if (!this.listener.filter) { this.dumpf = ctx.createBiquadFilter(); this.dumpf.type = 'lowpass'; this.dumpf.frequency.value = TRAUMA.offenHz; this.dumpf.Q.value = -3; this.listener.setFilter(k); k.disconnect(ctx.destination); k.connect(this.dumpf); this.dumpf.connect(ctx.destination); } } catch { /* ohne Begrenzer */ }   // Begrenzer → Tiefpass (Knalltrauma) → Lautsprecher
    // 13.12. Hall (Tiefgarage): Begrenzer → Faltungshall → Hallpegel → Tiefpass; Pegel 0 im Freien, hallSetzen() je Bild
    try { if (this.dumpf && !this.hallG) { const cv = ctx.createConvolver(); cv.buffer = hallImpuls(ctx); this.hallG = ctx.createGain(); this.hallG.gain.value = 0; this.listener.filter?.connect(cv); cv.connect(this.hallG); this.hallG.connect(this.dumpf); } } catch { /* ohne Hall */ }
    for (let i = 0; i < STIMMEN_MAX + 4; i++) { const o = new THREE.Object3D(), a = new THREE.PositionalAudio(this.listener); a.setMaxDistance(200); const filter = this.filterBauen(); a.setFilter(filter); o.add(a); scene.add(o); this.slots.push({ o, a, filter, frei: 0 }); }   // 4 mehr als Stimmen: verdrängte Töne blenden noch aus; den Abfall mit dem Abstand setzt raeumlich je Ton
    for (let i = 0; i < 10; i++) { const o = new THREE.Object3D(), a = new THREE.PositionalAudio(this.listener); a.setMaxDistance(60); const filter = this.filterBauen(); a.setFilter(filter); o.add(a); scene.add(o); this.schrittSlots.push({ o, a, filter }); }   // eigener Pool: viele Schritte verdrängen keine Stimmen
    this.modusSetzen(this.modus);   // 0.95.0
    // 0.99.136 Die alten Dateien assets/toene/schuss_*.mp3 werden nicht mehr vorab über /info geladen: sie spielten nur, bis die Zuordnung (tonEinst) da war, und klangen anders
  }
  // Hallanteil 0..1 (client/tiefgarage.mjs aktualisieren: unter der Erde 1, in Rampen/Treppen nach Tiefe)
  hallSetzen(a) { const g = this.hallG; if (!g || a === this._hall) return; this._hall = a; g.gain.setTargetAtTime(a * HALL_PEGEL, g.context.currentTime, 0.4); }
  // ---- Richtung ----
  filterBauen() { const f = this.listener.context.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = VORN_HZ; f.Q.value = -3; return f; }   // Q in dB: -3 = ohne Überhöhung
  // Grenzfrequenz für eine Quelle bei (x, z): Blickrichtung der Kamera, gemessen von der eigenen Figur (dort sitzt auch der Hörer)
  hintenHz(x, z) {
    const m = this.listener.matrixWorld.elements, h = this.hoerer;
    return hintenFrequenz(this.blick[0], this.blick[1], x - (h ? h[0] : m[12]), z - (h ? h[2] : m[14]));
  }
  filterStellen(filter, x, z, fernHz = null) {
    const hz = Math.min(this.hintenHz(x, z), fernHz ?? Infinity); if (Math.abs(filter.frequency.value - hz) < hz * 0.02) return;
    filter.frequency.setTargetAtTime(hz, this.listener.context.currentTime, 0.08);
  }
  // Hörer an den Kopf der Figur (this.hoerer; ohne Figur an die Kamera), gedreht wie die Kamera
  hoererSetzen() {
    const l = this.listener;
    this.kamera.getWorldQuaternion(l.quaternion);
    if (this.hoerer) l.position.fromArray(this.hoerer); else this.kamera.getWorldPosition(l.position);
    l.updateMatrixWorld(true);
  }
  // jedes Bild: Hörer nachführen, Blickrichtung lesen, laufende räumliche Töne nachstellen (Drehen während eines Schreis)
  richtungAktualisieren() {
    this.hoererSetzen();
    const m = this.listener.matrixWorld.elements;
    let x = -m[8], z = -m[10];
    if (Math.hypot(x, z) < 0.05) { const s = m[9] > 0 ? -1 : 1; x = s * m[4]; z = s * m[6]; }   // Blick senkrecht (Draufsicht): „vorn“ ist der obere Bildrand
    this.blick = [x, z]; this.traumaAktualisieren();
    for (const liste of [this.slots, this.schrittSlots]) for (const s of liste) if (s.a.isPlaying) this.filterStellen(s.filter, s.o.position.x, s.o.position.z, s.fernHz);
  }
  // Ausgang für Dauertöne (Motor, Ketten, Martinshorn, Horde): ohne Ort direkt zum Hörer (wie eine Datei ohne Ort), mit Ort über einen HRTF-Panner mit Tiefpass.
  // Der Panner gibt nur die Richtung vor (rolloff 0), die Lautstärke regelt der Aufrufer. setzen([x, y, z] | null, anteil 0..1 räumlich)
  richtKnoten() {
    const c = this.listener.context, aus = this.listener.getInput(), ein = c.createGain(), direkt = c.createGain(), raum = c.createGain(), filter = this.filterBauen(), panner = c.createPanner();
    panner.panningModel = panModell(this.modus); panner.rolloffFactor = 0; raum.gain.value = 0; this.panner.add(panner);
    ein.connect(direkt); direkt.connect(aus); ein.connect(filter); filter.connect(panner); panner.connect(raum); raum.connect(aus);
    const k = { ein, direkt, raum, filter, panner, anteil: 0, ort: null,
      setzen: (ort, anteil = 1) => {
        const t = c.currentTime, a = ort ? Math.max(0, Math.min(1, anteil)) : 0;
        k.anteil = a; direkt.gain.setTargetAtTime(1 - a, t, 0.1); raum.gain.setTargetAtTime(a, t, 0.1);
        if (!ort) return;
        const [x, y, z] = ort, neu = !k.ort; k.ort = ort;
        if (!panner.positionX) panner.setPosition(x, y, z);
        else for (const [p, w] of [[panner.positionX, x], [panner.positionY, y], [panner.positionZ, z]]) { if (neu) p.setValueAtTime(w, t); else p.setTargetAtTime(w, t, 0.05); }
        this.filterStellen(filter, x, z);
      },
      trennen: () => { this.panner.delete(panner); for (const n of [ein, direkt, raum, filter, panner]) { try { n.disconnect(); } catch { /* egal */ } } },
    };
    return k;
  }
  // ---- Zuordnung und Dateien (0.15.0) ----
  zuordnen(zuordnung, gruppen, ersatz) {
    this.zuordnung = zuordnung ?? {}; this.ersatz = ersatz ?? {}; if (gruppen) Object.assign(this.gruppen, gruppen);
    this.vorladen();
  }
  // Datei laden (einmal; nacheinander aus dem Vorladen oder bei Bedarf); Ergebnis = Puffer oder null
  async laden(datei) {
    const k = this.dateien.get(datei);
    if (k instanceof AudioBuffer || k === null) return k;
    if (k) return k;
    const p = (async () => {
      try {
        const r = await fetch(dateiPfad(datei)); if (!r.ok) return null;
        const t0 = performance.now(), buf = await this.listener.context.decodeAudioData(await r.arrayBuffer()); this.geladen++; globalThis.__geladen?.push('ton:' + datei.slice(0, 24) + ':' + Math.round(performance.now() - t0)); return buf;
      } catch { return null; }
    })();
    this.dateien.set(datei, p);
    const buf = await p; this.dateien.set(datei, buf); return buf;
  }
  async vorladen() {
    if (this.vorlaedt) { this.nochmal = true; return; }
    this.vorlaedt = true;
    try {
      do {
        this.nochmal = false;
        for (const id of VORLADEN) if (!(krieg() && NUR_ZOMBIES.has(id))) for (const d of this.zuordnung[id]?.dateien ?? []) { if (this.dateien.has(d)) continue; await this.laden(d); await new Promise(r => setTimeout(r, 30)); }   // nacheinander, mit Pause für das Spiel
      } while (this.nochmal);
    } finally { this.vorlaedt = false; }
  }
  // Puffer für eine Ton-Id: zufällige geladene Datei der Zuordnung (waehleDatei: mit Dateiname); noch nicht geladen → Laden anstoßen, null
  waehle(id) { return this.waehleDatei(id)?.buf ?? null; }
  // alle Dateien eines Tons in fester Reihenfolge (Motorstufen, client/fahrklang.mjs); null, solange eine fehlt oder lädt
  satz(id) { const l = this.zuordnung?.[id]?.dateien; if (!l?.length) return null; const b = l.map(d => this.festeDatei(d)?.buf ?? null); return b.includes(null) ? null : b; }
  festeDatei(d) { const b = this.dateien.get(d); if (b instanceof AudioBuffer) return { buf: b, name: d }; if (b === undefined) this.laden(d); return null; }
  // fuss (0|1): nur Dateien gerader/ungerader Stelle der Zuordnung (Schritte: links/rechts abwechselnd; die mitgelieferten Dateien stehen als L,R,L,R,L)
  waehleDatei(id, fuss) {
    const z = this.zuordnung[id]; if (!z) return null;
    const da = [];
    for (const [i, d] of z.dateien.entries()) {
      if (fuss !== undefined && z.dateien.length > 1 && i % 2 !== fuss) continue; const b = this.dateien.get(d); if (b instanceof AudioBuffer) da.push({ buf: b, name: d }); else if (b === undefined) this.laden(d); }
    if (!da.length) return null;
    const w = da[andereAufnahme(da.map(x => x.name), this.zuletzt?.get(id))]; (this.zuletzt ??= new Map()).set(id, w.name); return w;
  }
  // Stille am Anfang einer Aufnahme (s), je Puffer einmal ausgemessen (tonlogik.einsatzVersatz); viele Dateien setzen erst nach 0,1–0,6 s ein
  versatz(buf, knall = false) {
    let k = this.versaetze.get(buf); if (!k) this.versaetze.set(buf, k = {});
    const art = knall ? 'knall' : 'sonst';
    return k[art] ??= einsatzVersatz(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), buf.sampleRate, knall ? EINSATZ_KNALL : EINSATZ_SONST);
  }
  // Lautstärkefaktor einer Ton-Id: Lautstärke der Zuordnung (%) × Gruppe der Verwaltung
  // 18.12. Hat die Ton-Id Dateien in der Zuordnung? (fehlende Dateien im Asset-Ordner sind dort schon herausgefiltert)
  hatDateien(id) { return !!this.zuordnung[id]?.dateien?.length; }
  faktor(id) { return (this.zuordnung[id]?.laut ?? 60) / 100 * (this.gruppen[GRUPPE[id] ?? 'waffen'] ?? 1); }

  // Ton an Weltposition p ([x,y,z] oder Vector3) abspielen; vol 0..1, tonhoehe = Wiedergabegeschwindigkeit. name = Ton-Id (oder schuss_*, schritt).
  // o.eigen: Rückmeldung zum eigenen Handeln (ohne Ort, hat Vorrang) · o.schuss: Schuss (langer Nachhall wird gekürzt) · o.knall: Turmwaffe (wie ein Schuss, ungekürzt)
  // o.weite: Hörweite eines fremden Schusses (m) · o.quelle: Schütze · o.boden: Untergrund eines Schritts · o.warnung: Warnlaut (Kreischer, Sprungansatz), nie verworfen
  spiele(name, p, vol = 1, tonhoehe = 1, o = {}) {
    if (o.knall && p && name === 'einschlag' && !o.hall && !o.angekommen) this.beiDetonation?.([p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]], vol);   // 19.12. A1/A4 Beschuss und Kamera-Ruck
    if (o.knall && o.trauma && p && name === 'einschlag') this.beiKnall?.([p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]], o.trauma);   // 0.99.101 wer nah steht, wird umgeworfen
    if (!this.bereit) return false;
    if (o.schuss && !o.eigen && !o.angekommen && p) {   // 14.12. A: Mündungsknall kommt mit Schallgeschwindigkeit (tonlogik.mjs schallVerzug)
      const h = this.hoererOrt(), verz = schallVerzug(Math.hypot((p.x ?? p[0]) - h[0], (p.y ?? p[1]) - h[1], (p.z ?? p[2]) - h[2]));
      if (verz > 0.02) { const q = [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]]; setTimeout(() => this.spiele(name, q, vol, tonhoehe, { ...o, angekommen: true }), verz * 1000); return true; }
    }
    const schutz = !!this.gehoerschutz?.();   // 0.99.92 Kampf-Headset: kein Knalltrauma (0.99.261: sonst klingt alles gleich)
    if (!schutz && o.knall && p && traumaKnall(name, o, Math.hypot((p.x ?? p[0]) - this.listener.position.x, (p.z ?? p[2]) - this.listener.position.z))) this.knalltrauma();
    const schritt = name === 'schritt', id = schritt ? SCHRITT_ID[o.boden] ?? SCHRITT_ID.beton : NAME_ID[name] ?? name;
    if (schritt) tonhoehe = Math.max(0.93, Math.min(1.07, tonhoehe));   // 9.12. Gregor: Schritte kaum verstimmen (±3 % Zufall legen die Aufrufer fest, Zombies etwas tiefer)
    const datei = o.datei ? this.festeDatei(o.datei) : this.waehleDatei(id, schritt ? o.fuss : o.nr);   // o.datei: genau diese Datei (Stimmen: der Satz steht fest)
    const buf = datei?.buf ?? (o.datei ? null : this.puffer[id] ?? this.puffer[o.ersatzId]); if (!buf) return false; if (id === 'funk') this.funkBis = this.listener.context.currentTime + buf.duration;   // 19.12. Geplauder wartet, bis der Funk schweigt   // o.ersatzId: erzeugter Ton, solange die Datei noch lädt (Einzelschüsse)
    let ab = this.versatz(buf, KNALL_TOENE.has(id)) + (o.hallAb ?? 0), stueck = null;   // o.hallAb: Nachhall setzt später ein, der verpasste Anfang fällt weg   // Stille am Anfang überspringen (auch bei den Dateien, die die erzeugten Töne ersetzen)
    if (o.stueck) { const l = (this.stuecke ??= new Map()).get(buf) ?? this.stuecke.set(buf, abschnitte(buf.getChannelData(0), buf.sampleRate)).get(buf); if (l.length) { stueck = l[Math.floor(Math.random() * l.length)]; ab = stueck[0]; } }   // 0.63.0: ein einzelner Ruf aus einer langen Aufnahme
    let v = vol;
    if (datei) {
      v = vol * this.faktor(id);
      if (schritt) { v *= 1.6 * (o.laut ?? 1); if (istMitgeliefert(datei.name)) tonhoehe *= SCHRITT_KLANG[id]; }   // Aufnahmen sind leise
      if (id === 'nachladen') tonhoehe = Math.min(1.8, Math.max(0.6, (buf.duration - ab) / (3.3 / tonhoehe)));   // aufgerufen mit 3,3 s / Dauer des erzeugten Tons: auf die Länge der Datei umrechnen
    } else {
      v = vol * (this.gruppen[GRUPPE[id] ?? 'waffen'] ?? 1) * (this.zuordnung[id]?.laut ?? this.ersatz[id] ?? TON_VORGABE[id]?.laut ?? 100) / 100;
    }
    this.letzterTon = id;
    if (schritt) {
      // 9.12. Gregor: derselbe Tritt einer Figur wird nicht vor seinem Ende neu gestartet (kein Überlappen/„Humpeln“); 0.99.74 höchstens 0,12 s gesperrt (Gras klingt 0,47 s nach – sonst fiel beim Gehen jeder zweite Tritt weg; Rennen tritt alle 0,2 s)
      const t = this.listener.context.currentTime, q = o.quelle, ende = q === undefined ? 0 : (this.schrittEnde ??= new Map()).get(q) ?? 0;
      if (t < ende) return false;
      if (q !== undefined) { this.schrittEnde.set(q, t + Math.min(0.12, Math.max(0, buf.duration - ab) / tonhoehe)); if (this.schrittEnde.size > 200) for (const [k, e] of this.schrittEnde) if (e < t) this.schrittEnde.delete(k); }
      return this.raeumlich(this.schrittSlots[this.schrittNr++ % this.schrittSlots.length], buf, p, Math.max(0, Math.min(2, v)), tonhoehe, SCHRITT_ABFALL, ab);
    }
    const knall = !!o.schuss || !!o.knall || !!o.hall, waffe = WAFFEN_TOENE.has(id) || knall;   // o.hall: Nachhall eines Einzelschusses (klingt ab wie ein Schuss, ungekürzt)
    if (waffe && id !== 'nachladen') tonhoehe *= EINZELSCHUSS.has(id) ? tonhoeheZufall(Math.random(), EINZELSCHUSS_STREUUNG) : tonhoeheZufall();
    // Abstand: Waffen anderer klingen wie im 2D-Spiel ab (der Panner verteilt dann nur noch links/rechts); alles andere dämpft der Panner (Zombierufe steiler)
    const klang = o.klang ?? (ZOMBIE_TOENE.has(id) && !o.warnung ? ZOMBIE_KLANG : RAUM_KLANG);   // o.klang: eigener Abfall { ref, rolloff } (Geplauder: weiter zu hören)
    let hoerbar = v, fern = 0;
    if (!o.eigen) {
      const h = this.hoerer, d = h ? Math.hypot((p.x ?? p[0]) - h[0], (p.z ?? p[2]) - h[2]) : 0; fern = d;
      if (waffe) { v *= o.feind ? feindDaempfung(d, o.feind, o.weite) : knall || o.weite ? schussDaempfung(d, o.weite) : fernDaempfung(d); hoerbar = v; if (v < 0.01) return true; }
      else hoerbar = v * abstandPegel(d, klang);
    }
    v = Math.max(0, Math.min(knall ? 3 : 2, v));   // 0.83.0 Explosionen dürfen lauter sein
    const ctx = this.listener.context, t = ctx.currentTime, kurz = o.schuss ? schussKuerzung((buf.duration - ab) / tonhoehe) : stueck ? { ab: Math.max(0, stueck[1] / tonhoehe - 0.15), ende: stueck[1] / tonhoehe + 0.05 } : null;
    const dauer = kurz ? kurz.ende : (buf.duration - ab) / tonhoehe;
    const quelle = knall ? `${id}:${o.quelle ?? (o.eigen ? 'ich' : `${Math.round((p.x ?? p[0]) / 50)},${Math.round((p.z ?? p[2]) / 50)}`)}` : null;
    if (ctx.state !== 'running') this.stimmen.length = 0;
    const rang = o.warnung ? RANG.warnung : knall ? RANG.schuss : RANG.sonst;
    const r = stimmeZuweisen(this.stimmen, { jetzt: t, zombie: ZOMBIE_TOENE.has(id), v: hoerbar, quelle, eigen: !!o.eigen, rang, prio: !!o.eigen || !!o.warnung || knall || id === 'zombieTod' });   // 19.12. Einzelschüsse überlappen wie alle Schüsse (je Schütze QUELLE_MAX); 18.12. blendete der neue Kopf den vorigen aus – zusammen mit 0,14-s-Köpfen klang das wie Knistern
    for (const q of r.verdraengt) q.stopp();
    if (!r.ok) return false;
    const stimme = { ende: t + dauer, v: hoerbar, zombie: ZOMBIE_TOENE.has(id), eigen: !!o.eigen, rang, quelle, id };
    let gain, src;
    if (o.eigen) {   // eigene Rückmeldung: ohne Ort, direkt am Hörer
      src = ctx.createBufferSource(); gain = ctx.createGain(); src.buffer = buf; src.playbackRate.value = tonhoehe; src.connect(gain); gain.connect(this.listener.getInput());
      gain.gain.setValueAtTime(v, t); src.start(0, ab); src.onended = () => { try { src.disconnect(); gain.disconnect(); } catch { /* egal */ } };
      stimme.stopp = () => { try { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02); src.stop(ctx.currentTime + 0.1); } catch { /* schon zu Ende */ } };
    } else {
      const frei = this.slots.filter(s => !this.stimmen.some(q => q.slot === s));
      const s = frei.reduce((m, q) => (!m || q.frei < m.frei ? q : m), null) ?? this.slots[0];
      s.fernHz = knall ? fernHz(o.echo ? fern * 2 : fern) : null;   // 14.12. C: ferne Schüsse dumpf (Luft schluckt die Höhen), der Nachhall noch dumpfer
      this.raeumlich(s, buf, p, v, tonhoehe, waffe ? OHNE_ABFALL : klang, ab); gain = s.a.gain; src = s.a.source; s.frei = t + dauer; stimme.slot = s;
      stimme.stopp = () => { if (s.a.source !== src) return; try { gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02); src.stop(ctx.currentTime + 0.1); s.frei = ctx.currentTime + 0.1; } catch { /* schon zu Ende */ } };
    }
    if (kurz) { try { const g = gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.setValueAtTime(v, t + kurz.ab); g.linearRampToValueAtTime(0, t + kurz.ende); src.stop(t + kurz.ende + 0.02); } catch { /* egal */ } }
    if (o.hall && (o.hallAb ?? 0) > 0) { try { const g = gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + SCHUSS_AUSKLANG); } catch { /* egal */ } }   // 19.12. Nachhall blendet ein, während der letzte Schuss ausklingt
    this.stimmen.push(stimme); this.letzteStimme = stimme;
    if (o.hallId && !o.echo) this.nachhallPlanen(quelle, o, p, vol);
    if (o.hall && o.hallKey) (this.hallLauf ??= new Map()).set(o.hallKey, stimme);
    if (o.schuss && !o.eigen && !o.echo && fern >= ECHO.ab && t - (this.echoT ?? -9) > ECHO.sperre) {   // 14.12. C: kurzer Nachhall vom Waldrand/den Häusern
      this.echoT = t; const q = [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]], w = ECHO.verzug[0] + Math.random() * (ECHO.verzug[1] - ECHO.verzug[0]);
      setTimeout(() => this.spiele(name, q, vol * ECHO.pegel, tonhoehe * 0.97, { ...o, echo: true, angekommen: true, quelle: (o.quelle ?? '') + ':echo' }), w * 1000);
    }
    this.letzteDauer = dauer;   // für die Stimmenbegrenzung der Geräuschwelt
    this.gespielt = (this.gespielt ?? 0) + 1;
    return true;
  }
  // 18.12. Einzelschüsse: Nachhall nach dem letzten Kopf eines Schützen. Jeder neue Kopf bricht einen laufenden Nachhall desselben Schützen ab und plant ihn neu;
  // kommt bis o.hallNach s (mindestens HALL_EINSATZ) kein weiterer Schuss, spielt der Nachhall (die Datei beginnt NACHHALL_NACH s nach dem Knall, späterer Einsatz überspringt den Anfang und blendet ein).
  nachhallPlanen(key, o, p, vol) {
    const lauf = (this.hallLauf ??= new Map()).get(key); if (lauf) { lauf.stopp?.(); this.hallLauf.delete(key); }
    const plan = (this.hallPlan ??= new Map()); clearTimeout(plan.get(key));
    const nach = Math.max(HALL_EINSATZ, o.hallNach ?? 0), q = p ? [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]] : null;
    plan.set(key, setTimeout(() => { plan.delete(key); this.spiele(o.hallId, q, vol, 1, { hall: true, hallKey: key, hallAb: nach - NACHHALL_NACH, eigen: o.eigen, quelle: o.quelle, weite: o.weite, angekommen: true }); }, nach * 1000));
  }
  // 14.12. B: Geschossknall einer nah vorbeifliegenden Kugel (tonlogik.mjs vorbeiflug: Ort p, Abstand r, Zeit t ab dem Schuss); kommt vor dem Mündungsknall
  hoererOrt() { const h = this.hoerer, l = this.listener.position; return h ?? [l.x, l.y, l.z]; }
  zack(vb) {
    if (!vb || !this.bereit) return;
    const v = 1.4 * Math.max(0.35, 1 - vb.r / 20), q = [vb.p.x, vb.p.y, vb.p.z]; setTimeout(() => this.beiZack?.(vb.r), vb.t * 1000);   // 19.12. A1 Beschuss
    setTimeout(() => this.spiele('geschossknall', q, v, 0.95 + Math.random() * 0.1, { warnung: true }), vb.t * 1000);
  }
  // 19.12. Gregor: Kugeleinschläge mit Aufnahmen je Fläche (Sonniss: Mauer, Blech; Holz: Kenney), harte Flächen heulen manchmal als Querschläger weg.
  // Nur in Hörweite (60 m) und höchstens 8 je 0,25 s (MG-Garben), Laufzeit des Schalls wie beim Knall
  kugelEinschlag(p, stoff, vol = 1, fremd = true) {
    if (!this.bereit || !p) return;
    const q = [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]], h = this.hoererOrt(), d = Math.hypot(q[0] - h[0], q[1] - h[1], q[2] - h[2]);
    if (fremd) this.beiEinschlag?.(d); if (d > 60) return;   // 19.12. A1: Kugel schlägt neben einem ein
    const t = performance.now(); if (t - (this.einschlagFenster ?? 0) > 250) { this.einschlagFenster = t; this.einschlagZahl = 0; }
    if (++this.einschlagZahl > 8) return;
    const id = stoff === 'blech' ? 'einschlagMetall' : stoff === 'holz' ? 'einschlagHolz' : stoff === 'erde' ? 'einschlagBoden' : 'einschlagWand';
    const v = vol * (0.35 + 0.65 * Math.max(0, 1 - d / 60)), hart = stoff === 'blech' || stoff === 'stein' || stoff === 'putz';
    setTimeout(() => {
      this.spiele(id, q, v, 0.9 + Math.random() * 0.2);
      if (hart && Math.random() < (stoff === 'blech' ? 0.25 : 0.15)) setTimeout(() => this.spiele('querschlaeger', q, v * 0.8, 0.85 + Math.random() * 0.3), 30);
    }, schallVerzug(d) * 1000);
  }
  // 0.98.3 Funk ohne Aufnahme: kurzes Rauschen, Piepton, Rauschen (Sprechtaste); ohne Ort, Pegel wie die Funksprüche
  funkPiep() {
    if (!this.bereit) return false;
    const ctx = this.listener.context, sr = ctx.sampleRate, n = Math.round(sr * 0.6), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / sr, rausch = (Math.random() * 2 - 1) * 0.25 * (t < 0.12 || t > 0.45 ? 1 : 0.35), pieps = t > 0.15 && t < 0.35 ? Math.sin(2 * Math.PI * 1000 * t) * 0.4 : 0; d[i] = (rausch + pieps) * Math.min(1, t * 80, (0.6 - t) * 80); }
    const q = this.flach(buf, this.faktor('funk')); this.gespielt = (this.gespielt ?? 0) + 1; this.letzterTon = 'funkPiep'; return !!q;
  }
  // eine laufende Stimme (letzteStimme nach spiele) vorzeitig ausblenden und ihren Platz freigeben
  beenden(stimme) {
    const i = this.stimmen.indexOf(stimme); if (i >= 0) this.stimmen.splice(i, 1);
    stimme?.stopp();
  }
  raeumlich(s, buf, p, v, rate, klang, ab = 0) {
    if (s.a.isPlaying) s.a.stop();
    s.o.position.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); s.o.updateMatrixWorld(true);
    const t = this.listener.context.currentTime, g = s.a.gain.gain;
    s.a.setBuffer(buf); s.a.setRefDistance(klang.ref); s.a.setRolloffFactor(klang.rolloff); s.a.setPlaybackRate(rate); g.cancelScheduledValues(t); g.setValueAtTime(v, t); s.a.offset = ab;
    // Ort und Klangfarbe sofort setzen: sonst begänne der Ton dort, wo der vorige dieses Platzes saß
    const x = s.o.position.x, z = s.o.position.z, f = s.filter.frequency, pa = s.a.panner;
    f.cancelScheduledValues(t); f.setValueAtTime(Math.min(this.hintenHz(x, z), s.fernHz ?? Infinity), t);
    s.a.play();
    if (pa.positionX) for (const [q, w] of [[pa.positionX, x], [pa.positionY, s.o.position.y], [pa.positionZ, z]]) { q.cancelScheduledValues(t); q.setValueAtTime(w, t); }
    else pa.setPosition(x, s.o.position.y, z);
    this.letzteDauer = (buf.duration - ab) / rate;
    return true;
  }
  // Ton ohne Ort (Ansagen): { dauer (s), pegel(v), stopp() } oder null
  flach(buf, vol = 1) {
    if (!buf || !this.bereit) return null;
    const ctx = this.listener.context, q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = buf; g.gain.value = vol;
    q.connect(g); g.connect(this.listener.getInput()); q.start();
    q.onended = () => { try { q.disconnect(); g.disconnect(); } catch { /* egal */ } };
    let jetzt = vol;
    return { dauer: buf.duration, pegel: v => { if (v === jetzt) return; jetzt = v; g.gain.setTargetAtTime(Math.max(0, v), ctx.currentTime, 0.05); }, stopp: () => { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.01); q.stop(ctx.currentTime + 0.05); } catch { /* schon zu Ende */ } } };
  }
  // Endlosschleife: { pegel(v, zeitkonstante), ort([x, y, z], anteil), stopp() }; null, solange die Datei fehlt/noch lädt. raum: true → mit Richtung (ort), sonst ohne Ort (Stadt)
  schleife(id, { raum = false, buf = this.waehle(id) } = {}) {
    if (!buf || !this.bereit) return null;
    const ctx = this.listener.context, q = ctx.createBufferSource(), g = ctx.createGain(), k = raum ? this.richtKnoten() : null; q.buffer = buf; q.loop = true; g.gain.value = 0;
    q.connect(g); g.connect(k?.ein ?? this.listener.getInput()); q.start();
    return { g, knoten: k, ort: (p, anteil) => k?.setzen(p, anteil), pegel: (v, tc = 0.6) => g.gain.setTargetAtTime(Math.max(0, v), ctx.currentTime, tc), tempo: v => q.playbackRate.setTargetAtTime(v, ctx.currentTime, 0.3), stopp: () => { try { q.stop(); q.disconnect(); g.disconnect(); k?.trennen(); } catch { /* schon gestoppt */ } } };
  }
}
