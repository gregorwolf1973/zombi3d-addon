// Touch-Steuerung für Tablets (Vorbild: zombies-addon client/stick.mjs + Knöpfe): linker virtueller Stick zum Laufen (weit ausgelenkt = rennen), Wischen auf der
// übrigen Fläche dreht den Blick, Knöpfe für Feuer (gehalten, dabei weiter drehbar), Zielen (umschalten), Nachladen, Waffe wechseln, E (antippen = durchsuchen/
// aufheben/Tür, halten = wiederbeleben), Sprechen, dazu in der Leiste oben rechts Inventar, Lampe, Kamera, Chat, Menü. Alles ohne Pointer Lock.
// Im Fahrzeug (0.16.0, fahrModus): Stick = Gas/Lenkung, Knöpfe Raus (E), Tempo, Licht bzw. Blaulicht/Radio, Bremse (halten), Kanone (Feuer); Wischen dreht Kamera und Turm.
// Die Klasse schreibt nur in die Steuerung (stick, feuer, tasten.KeyE, drehen, zielBeginn/zielEnde) und ruft deren Rückrufe.
import { stickWert, STICK_TOT, STICK_WEG } from './stick.mjs';
import { ausrichtung, lageLaden, lageSpeichern, lageLoeschen, zuAnteil, zuPixel, begrenzen, ZITTER_PX } from './knopflage.mjs';

const $ = id => document.getElementById(id);
const speicherDa = () => { try { return window.localStorage; } catch { return null; } };
// 0.99.78 Gregor: „am Tablet reagiert das Touch teilweise nicht oder verzögert“ – Knöpfe lösen beim Aufsetzen aus (vorher beim Loslassen: rutschte der Finger vom
// Knopf, ging der Tipp verloren), verschoben wird nur noch im Anordnen-Modus (Menü), nicht mehr per langem Drücken.
// Wie lange lagen Berührungen in der Warteschlange, bevor das Spiel sie bekam (ms, Ereigniszeit bis Bearbeitung)? Geht mit der Leistungsmeldung ins Protokoll (spiel.mjs).
export const eingabeLag = { max: 0, summe: 0, n: 0 };
export function lagMessen(e) {
  const d = performance.now() - e.timeStamp; if (!(d >= 0 && d < 10000)) return;
  eingabeLag.max = Math.max(eingabeLag.max, d); eingabeLag.summe += d; eingabeLag.n++;
}
export const STICK_ANTEIL = 0.42;      // linker Bildschirmanteil, in dem ein Finger den Laufstick greift
export const STICK_RENNEN = 0.9;       // ab dieser Auslenkung (0..1) rennt die Figur
export const STICK_SCHLEICHEN = 0.45;  // 0.99.80 darunter schleicht sie
export const BLICK_FAKTOR = 0.014;    // rad je px Wischweg (× Empfindlichkeit aus den Einstellungen); 0.51.6: 0.0055 → 0.007, 0.65.2: → 0.014 („Zielen doppelt so schnell“)
// 0.51.6: Beschleunigung – langsames Wischen bleibt fein (Zielen), schnelles dreht bis zu BESCHL_MAX-fach weiter (umdrehen). v in px/ms
export const BESCHL_AB = 0.6, BESCHL_VOLL = 2.2, BESCHL_MAX = 2.5;
export function beschleunigung(dx, dy, dt) {
  const v = Math.hypot(dx, dy) / Math.max(4, dt), t = (v - BESCHL_AB) / (BESCHL_VOLL - BESCHL_AB);
  return 1 + (BESCHL_MAX - 1) * (t < 0 ? 0 : t > 1 ? 1 : t);
}
// 22.12. Gregor (Tablet): „die Zielsteuerung Touch ist zu schnell bzw. zu direkt“ – beim Zielen (Visier/Zielfernrohr) keine Beschleunigung und etwas feiner
export const ZIEL_FEIN = 0.75;
export function wischFaktorVon(dx, dy, dt, zielt, bremse = 1) { return BLICK_FAKTOR * (zielt ? ZIEL_FEIN : beschleunigung(dx, dy, dt)) * bremse; }
const FEUER_TOTZONE = 4;               // px Fingerweg auf dem Feuerknopf, bevor der Blick mitdreht

// Tablet/Handy? (erster Zeiger grob und Berührung vorhanden – ein Laptop mit Touchscreen und Maus bleibt bei Maus/Tastatur)
export function touchGeraet() {
  try { return (navigator.maxTouchPoints ?? 0) > 0 && !!window.matchMedia?.('(pointer: coarse)').matches; } catch { return false; }
}
// Einstellung 'auto' | 'an' | 'aus' und Adresszusatz ?touch=1/0 → an?
export function touchAn(einstellung, suche = '') {
  const q = new URLSearchParams(suche).get('touch');
  if (q !== null) return q !== '0' && q !== 'aus';
  return einstellung === 'an' || (einstellung !== 'aus' && touchGeraet());
}

export class Touch {
  // rueckrufe: { feuerFrei(): bool (Spiel läuft, kein Fenster offen), inventar, lampe, kamera, menue, nachladen, waffe, e }
  constructor(canvas, steuerung, rueckrufe) {
    this.cv = canvas; this.st = steuerung; this.r = rueckrufe; this.an = false;
    this.stickId = null; this.blickId = null; this.s0 = null; this.b0 = null; this.anordnenAn = false; this.schiebt = null; this.schobT = 0;
    this.lage = lageLaden(speicherDa());
    const zeiger = e => e.pointerType === 'touch' || e.pointerType === 'pen';
    canvas.addEventListener('pointerdown', e => {
      if (!this.an || !zeiger(e)) return;
      lagMessen(e); e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ }
      if (e.isPrimary && (this.stickId !== null || this.blickId !== null)) { this.stickLos(); this.blickId = null; }   // erster Finger einer neuen Berührung: kein anderer liegt mehr – ein verlorenes Loslassen darf Stick/Blick nicht sperren
      if (this.stickId === null && e.clientX < innerWidth * STICK_ANTEIL) { this.stickId = e.pointerId; this.s0 = { x: e.clientX, y: e.clientY }; this.stickSetzen(0, 0); }
      else if (this.blickId === null) { this.blickId = e.pointerId; this.b0 = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }
    });
    canvas.addEventListener('pointermove', e => {
      if (!this.an) return;
      if (e.pointerId === this.stickId) this.stickSetzen(e.clientX - this.s0.x, e.clientY - this.s0.y);
      else if (e.pointerId === this.blickId) { const dx = e.clientX - this.b0.x, dy = e.clientY - this.b0.y; this.st.drehen(dx, dy, this.wischFaktor(dx, dy, e.timeStamp - this.b0.t)); this.b0 = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }
    });
    const ende = e => { if (e.pointerId === this.stickId) this.stickLos(); else if (e.pointerId === this.blickId) this.blickId = null; };
    canvas.addEventListener('pointerup', ende); canvas.addEventListener('pointercancel', ende); canvas.addEventListener('lostpointercapture', ende);
    canvas.addEventListener('touchstart', e => { if (this.an && e.cancelable) e.preventDefault(); }, { passive: false });   // kein Scrollen/Zoomen/Lupe, keine nachgemachten Mausklicks

    // Knöpfe: tippen = Aktion beim Aufsetzen (ohne Verzögerung), halten = solange der Finger liegt; nicht im Anordnen-Modus.
    // beimLoslassen (Inventar: öffnet ein Fenster, in das sonst das Loslassen tippen würde): erst beim Loslassen, der Finger bleibt dem Knopf (Pointer Capture)
    const tipp = (id, f, beimLoslassen = false) => {
      const b = $(id); let pid = null;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); lagMessen(e); if (this.anordnenAn || this.schiebt) return;
        if (!beimLoslassen) { f(); return; }
        pid = e.pointerId; try { b.setPointerCapture(pid); } catch { /* egal */ }
      });
      b.addEventListener('pointerup', e => { if (e.pointerId !== pid) return; pid = null; if (!this.anordnenAn && !this.schiebt) f(); });
      b.addEventListener('pointercancel', () => { pid = null; }); b.addEventListener('contextmenu', e => e.preventDefault());
    };
    const halten = (id, an, aus, ziehen) => {
      const b = $(id); let pid = null, p0 = null, s0 = null, dreht = false;
      b.addEventListener('pointerdown', e => { e.preventDefault(); lagMessen(e); if (pid !== null && e.isPrimary) { pid = null; b.classList.remove('an'); aus(); }   // verlorenes Loslassen: der Knopf darf nicht gesperrt bleiben
        if (pid !== null || this.anordnenAn) return; pid = e.pointerId; p0 = s0 = { x: e.clientX, y: e.clientY, t: e.timeStamp }; dreht = false; try { b.setPointerCapture(pid); } catch { /* egal */ } b.classList.add('an'); an(); });
      b.addEventListener('pointermove', e => {
        if (e.pointerId !== pid || !ziehen) return;
        if (!dreht) { if (Math.hypot(e.clientX - s0.x, e.clientY - s0.y) < FEUER_TOTZONE) return; dreht = true; }   // Daumen rollt beim Drücken ein paar Pixel: erst dann dreht der Blick
        const dx = e.clientX - p0.x, dy = e.clientY - p0.y; this.st.drehen(dx, dy, this.wischFaktor(dx, dy, e.timeStamp - p0.t)); p0 = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      });
      const los = e => { if (e.pointerId !== pid) return; pid = null; b.classList.remove('an'); aus(); };
      b.addEventListener('pointerup', los); b.addEventListener('pointercancel', los); b.addEventListener('lostpointercapture', los); b.addEventListener('contextmenu', e => e.preventDefault());
      return () => { if (pid !== null) { pid = null; b.classList.remove('an'); aus(); } };
    };
    this.feuerLos = halten('t-feuer', () => { this.st.feuerDruck(); }, () => { this.st.feuer = false; }, true);   // Feuer halten und dabei mit demselben Finger weiterzielen (Empfindlichkeit wie beim Wischen)
    this.feuer2Los = halten('t-feuer2', () => { this.st.feuerDruck(); }, () => { this.st.feuer = false; }, false);   // zweiter Feuerknopf links über dem Laufstick
    this.eLos = halten('t-e', () => { this.st.tasten.KeyE = true; this.r.e(); }, () => { this.st.tasten.KeyE = false; }, false);
    tipp('t-zielen', () => { if (this.st.zielen) this.st.zielEnde(); else this.st.zielBeginn(); this.zielKnopf(); });
    tipp('t-nachladen', () => this.r.nachladen()); tipp('t-verband', () => this.r.verband?.()); tipp('t-waffe', () => this.r.waffe('weiter')); tipp('t-werfer', () => this.r.werfer?.());
    // Fahr-Belegung (0.16.0, body.faehrt): Stick = Gas/Lenkung (client/steuerung.mjs fahrEingabe), Tempostufe, Licht/Blaulicht/Radio, Bremse (halten); E = aussteigen, Feuer = Turmwaffe
    tipp('t-tempo', () => this.r.fahrTaste?.('KeyT')); tipp('t-horn', () => this.r.fahrTaste?.('horn'));
    this.bremseLos = halten('t-bremse', () => { this.st.bremse = true; }, () => { this.st.bremse = false; }, false);
    tipp('t-klettern', () => this.r.zweit?.());   // P3: Klettern bzw. Tür an der Barrikade
    tipp('t-inventar', () => this.r.inventar(), true); tipp('t-lampe', () => this.r.lampe()); tipp('t-nacht', () => this.r.nachtsicht?.()); tipp('t-fernglas', () => this.r.fernglas?.()); tipp('t-liegen', () => { this.st.liegt = !this.st.liegeModus; document.getElementById('t-liegen')?.classList.toggle('an', this.st.liegt); }); tipp('t-ducken', () => { this.st.ducken(); for (const [id, an] of [['t-ducken', this.st.duckModus], ['t-liegen', this.st.liegeModus]]) document.getElementById(id)?.classList.toggle('an', !!an); }); tipp('t-drohne', () => this.r.drohne?.('fpv')); tipp('t-abfang', () => this.r.drohne?.('abfang')); tipp('t-beob', () => this.r.drohne?.('beob')); tipp('t-kamera', () => this.r.kamera()); tipp('t-menue', () => this.r.menue()); tipp('t-erf', () => this.r.erfassung?.()); tipp('t-auto', () => this.r.autoFeuer?.());
    $('plaetze').addEventListener('pointerdown', e => { const n = e.target.closest?.('[data-n]')?.dataset.n; if (this.an && n !== undefined) { e.preventDefault(); this.r.waffe(Number(n)); } });   // Waffenplatz antippen
    this.anordnenEinrichten();
    addEventListener('resize', () => this.lageAnwenden());
    addEventListener('blur', () => this.loesen()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.loesen(); });
  }
  zielKnopf() { $('t-zielen').classList.toggle('an', !!this.st.zielen); }
  // Fingerweg seit dem Aufsetzen → Laufeingabe (Bildschirm: x rechts, y unten) und Bild des Sticks
  stickSetzen(dx, dy) {
    const w = stickWert(dx, dy), l = Math.hypot(w.vx, w.vy);
    this.st.stick = w.laeuft ? { x: w.vx, y: w.vy, rennt: l >= STICK_RENNEN, schleicht: l < STICK_SCHLEICHEN } : null;
    const el = $('t-stick'); el.style.transform = `translate(${this.s0.x}px, ${this.s0.y}px)`; el.firstElementChild.style.transform = `translate(${w.kx}px, ${w.ky}px)`;
    el.classList.toggle('rennt', l >= STICK_RENNEN); el.classList.toggle('schleicht', w.laeuft && l < STICK_SCHLEICHEN);
  }
  wischFaktor(dx, dy, dt) { return wischFaktorVon(dx, dy, dt, !!this.st.zielen, this.st.hilfeBremse ?? 1); }
  stickLos() { this.stickId = null; this.st.stick = null; const el = $('t-stick'); el.style.transform = ''; el.firstElementChild.style.transform = ''; el.classList.remove('rennt', 'schleicht'); }
  loesen() { this.stickLos(); this.blickId = null; this.feuerLos(); this.feuer2Los(); this.eLos(); this.bremseLos(); }
  // Fahr-Belegung ein/aus: m = null (zu Fuß) oder { waffe: Name der Turmwaffe | null, horn: Beschriftung des dritten Knopfs, stufe: Text der Tempostufe }
  fahrModus(m) {
    const an = !!m, b = document.body; if (an !== b.classList.contains('faehrt')) { b.classList.toggle('faehrt', an); if (!an) { this.bremseLos(); this.feuerLos(); this.feuer2Los(); } }
    b.classList.toggle('ohnewaffe', an && !m.waffe);
    const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    text('t-e', an ? 'Raus' : 'E'); text('t-feuer', an && m.waffe ? m.waffe : 'Feuer');
    if (an) { text('t-horn', m.horn); text('t-tempo', m.stufe); }
  }
  // ein-/ausschalten (Einstellung): Knöpfe zeigen, Anordnung per body.touch, der Mikrofonknopf wandert zu den Aktionsknöpfen
  setzen(an) {
    this.an = !!an; this.st.touchModus = this.an;
    document.body.classList.toggle('touch', this.an); $('touch').hidden = !this.an;
    const k = $('sprachknopf'); (this.an ? $('t-sprechplatz') : $('leiste')).insertBefore(k, this.an ? null : $('t-menue'));
    if (!this.an) { this.loesen(); this.anordnen(false); } else if (document.pointerLockElement) document.exitPointerLock?.();
    this.zielKnopf(); this.lageAnwenden();
  }
  // zweiter Feuerknopf links (Einstellung)
  feuerLinks(an) { document.body.classList.toggle('feuer2', !!an); if (!an) this.feuer2Los(); }

  // ---- Knöpfe verschieben ----
  knoepfe() { return [...document.querySelectorAll('#touch button, #leiste button')].filter(b => b.id && b.id !== 't-fertig'); }
  get ausr() { return ausrichtung(innerWidth, innerHeight); }
  // gespeicherte Lage (Versatz als Anteil des Bildschirms, je hoch/quer) auf alle Knöpfe legen; Versatz per CSS translate, die Grundlage bleibt das Stylesheet
  lageAnwenden() {
    const l = this.lage[this.ausr];
    for (const b of this.knoepfe()) {
      const a = l[b.id], v = a ? zuPixel(a, innerWidth, innerHeight) : { x: 0, y: 0 };
      this.versatzSetzen(b, v);
    }
  }
  versatzSetzen(b, v) {
    const alt = b._versatz ?? { x: 0, y: 0 }, r = b.getBoundingClientRect();
    if (r.width > 0) v = begrenzen({ left: r.left - alt.x, top: r.top - alt.y, right: r.right - alt.x, bottom: r.bottom - alt.y }, v, innerWidth, innerHeight);
    b._versatz = v; b.style.translate = v.x || v.y ? `${v.x}px ${v.y}px` : '';
  }
  lageZuruecksetzen() { this.lage = lageLoeschen(speicherDa()); this.lageAnwenden(); }
  // Anordnen-Modus (Menü „Knöpfe anordnen“): alle Knöpfe sofort ziehbar, ohne zu feuern/auszulösen; „Fertig“ beendet ihn
  anordnen(an) {
    this.anordnenAn = !!an; document.body.classList.toggle('anordnen', this.anordnenAn); $('t-fertig').hidden = !this.anordnenAn;
    if (!an && this.schiebt) this.schiebenEnde(this.schiebt.b);   // ein hängengebliebenes Verschieben sperrt sonst alle Tipp-Knöpfe
    if (an) this.loesen();
  }
  anordnenEinrichten() {
    $('t-fertig').addEventListener('pointerdown', e => { e.preventDefault(); this.anordnen(false); });
    for (const b of this.knoepfe()) {
      let timer = null, start = null;
      const abbruch = () => { clearTimeout(timer); timer = null; };
      // Klick-Ereignis nach dem Verschieben (z. B. Chat-Knopf) schlucken
      b.addEventListener('click', e => { if (this.anordnenAn || this.schiebt || performance.now() - this.schobT < 300) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
      b.addEventListener('pointerdown', e => {
        if (!this.an || this.schiebt) return;
        abbruch();   // zweiter Finger auf demselben Knopf: sonst läuft der erste Zeitgeber weiter, „schiebt“ bleibt hängen und alle Tipp-Knöpfe (Lampe …) sind tot
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
        if (this.anordnenAn) { e.stopImmediatePropagation(); e.preventDefault(); this.schiebenStart(b, start); }   // 0.99.78 nur noch im Anordnen-Modus (vorher auch langes Drücken)
      }, true);
      b.addEventListener('pointermove', e => {
        if (timer && start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > ZITTER_PX) abbruch();
        if (this.schiebt?.b === b && e.pointerId === this.schiebt.id) {
          const s = this.schiebt; this.versatzSetzen(b, { x: s.v0.x + e.clientX - s.x, y: s.v0.y + e.clientY - s.y });
        }
      });
      const ende = e => {
        if (e.pointerId !== start?.id) return; abbruch();
        if (this.schiebt?.b === b) this.schiebenEnde(b);
      };
      b.addEventListener('pointerup', ende); b.addEventListener('pointercancel', ende);
      b.addEventListener('pointerleave', e => { if (e.pointerId === start?.id) abbruch(); });   // Maus/Stift vom Knopf gezogen: das Loslassen kommt hier nicht mehr an
    }
  }
  schiebenStart(b, p) {
    this.loesen(); this.schiebt = { b, id: p.id, x: p.x, y: p.y, v0: { ...(b._versatz ?? { x: 0, y: 0 }) } };
    b.classList.add('schiebt'); try { b.setPointerCapture(p.id); } catch { /* egal */ }
    try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(25); } catch { /* egal */ }
  }
  schiebenEnde(b) {
    this.schiebt = null; this.schobT = performance.now(); b.classList.remove('schiebt'); b.classList.remove('an');
    const a = zuAnteil(b._versatz ?? { x: 0, y: 0 }, innerWidth, innerHeight), l = this.lage[this.ausr];
    if (Math.abs(a[0]) < 1e-4 && Math.abs(a[1]) < 1e-4) delete l[b.id]; else l[b.id] = a;
    lageSpeichern(speicherDa(), this.lage);
  }
  // Größe (Faktor 0,7–1,6) und Deckkraft (0,2–1) der Knöpfe
  aussehen(groesse, deckkraft) { const s = document.documentElement.style; s.setProperty('--tg', String(groesse)); s.setProperty('--td', String(deckkraft)); }
}
export { STICK_TOT, STICK_WEG };
