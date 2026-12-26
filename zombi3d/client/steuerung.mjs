// Tastatur + Maus (Pointer Lock; ohne Lock Ziehen als Ersatz). WASD, Shift = rennen, CapsLock = Dauerrennen, V = Kamera, Esc = Menü,
// linke Maustaste (mit Pointer Lock, gehalten) = Schlag bzw. Feuer, rechte Maustaste gehalten = Zielen, 1/2/3 oder Mausrad = Waffenplatz 1/Waffenplatz 2/Nahkampf (Faust, Messer, Schläger),
// R = Nachladen, F = Schlag, M = Karte, + und − (oder Mausrad über der Karte) = Karten-Zoom, Strg + Mausrad = Kamera-Zoom, E = durchsuchen/aufheben, E halten = Wiederbeleben, I oder Tab = Inventar, L = Taschenlampe, H = Verband benutzen.
// Im Fahrzeug: W/S Gas/Rückwärts, A/D lenken, Leertaste Bremse, T Tempostufe, Umschalt langsam, Maus = Kamera/Turm, linke Maustaste = Turmwaffe, E aussteigen.
// Enter = Chat, T (halten) = Sprechtaste, Q = Befehle an die Bots. Touch (client/touch.mjs): `stick` = Laufeingabe des virtuellen Sticks, `drehen` = Wischen, `touchModus` = kein Pointer Lock.
// Blickwinkel (rad, positiv = nach unten): Third-Person bis −0,9 nach oben (die Kamera bleibt per Bodenklemme über dem Gelände)
import { aktionenVon, tasteGelernt } from './tastenbelegung.mjs';
export const PITCH_DRITTE = [-0.9, 1.35], PITCH_EGO = [-1.45, 1.45];
export const ZIEL_STEIL = 0.6;   // rad: ab hier gilt der Blick als Draufsicht
// Tasten + und − (Haupttastatur nach Zeichen, damit jede Belegung passt, sowie Ziffernblock) → −1 näher, +1 weiter, 0 = keine; Strg bleibt dem Browser-Zoom
export function kartenZoomTaste(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return 0;
  return e.key === '+' || e.code === 'NumpadAdd' ? -1 : e.key === '-' || e.code === 'NumpadSubtract' ? 1 : 0;
}
export class Steuerung {
  constructor(canvas, { beiMenue, beiKamera, beiSchlag = () => {}, beiWaffe = () => {}, beiNachladen = () => {}, beiE = () => {}, beiZweit = () => {}, beiPunkte = () => {}, beiInventar = () => {}, beiLampe, beiNachtsicht = () => {}, beiFernglas = () => {}, beiDrohne = () => {}, beiNachschub = () => {}, beiWerfer = () => {}, beiAutoFeuer = () => {}, beiBotModus = () => {}, beiHeilen = () => {}, beiChat = () => {}, beiSprechen = () => {}, beiFahrTaste = () => false, beiKarte = () => {}, beiKartenZoom = () => {} }) {
    this.canvas = canvas; this.tasten = {}; this.dauerlauf = false; this.feuer = false; this.zielen = false; this.blickFaktor = 1; this.yaw = 0; this.pitch = 0.22; this.abstand = 7; this.aktiv = false; this.mausFaktor = 1; this.mausYInvert = false; this.imFahrzeug = false; this.drehT = 0;
    this.ziehen = false; this.stick = null; this.touchModus = false; this.hilfeBremse = 1; this.beiMenue = beiMenue; this.beiKamera = beiKamera; this.egoModus = false;
    const loesen = this.loesen = () => { for (const k in this.tasten) this.tasten[k] = false; this.ziehen = false; this.feuer = false; if (!this.touchModus) this.zielen = false; beiSprechen(false); };   // Touch: Zielen ist ein Umschalter und bleibt
    addEventListener('keydown', e => {
      tasteGelernt(e);   // 12.12. Buchstabe der eigenen Tastatur für die Anzeige (Y/Z)
      if (!this.aktiv || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (this.befehlTaste?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // Befehlsleiste (client/befehlsleiste.mjs): Q, bei offener Leiste auch Ziffern, Tab, Esc. 26.12. Gregor: „Wenn ich Q4 drücke, werfe ich auch eine Handgranate“ – die Taste gehört dann nur der Leiste (client/granatklient.mjs u. a. hören selbst mit)
      this.tasten[e.code] = true;
      const ak = aktionenVon(e.code);   // 0.99.150: Kurztasten zu Fuß je Spieler umbelegbar (client/tastenbelegung.mjs)
      if (ak.includes('karte') && !e.repeat) { beiKarte(); return; }   // Karte groß/klein (auch im Fahrzeug)
      const zoom = kartenZoomTaste(e); if (zoom) { if (!this.imFahrzeug && this.zielZoom?.(-zoom)) { e.preventDefault(); return; } beiKartenZoom(zoom); e.preventDefault(); return; }   // 12.12. beim Zielen mit Zielfernrohr: + / − = Zoom   // + / −: Karte näher/weiter
      // im Fahrzeug (0.16.0): T = Tempostufe, H = Blaulicht/Martinshorn, R = Radio, L = Licht; Waffentasten ruhen (client/fahrklient.mjs)
      if (this.imFahrzeug && beiFahrTaste(e.code, e.repeat)) { if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); return; }
      if (ak.includes('autofeuer') && !e.repeat) beiAutoFeuer();   // 0.92.0 automatisch feuern ein/aus (auch am PC)
      if (ak.includes('botmodus') && !e.repeat) beiBotModus();    // 0.92.0 Bot-Modus ein/aus
      if (ak.includes('nachladen') && !e.repeat) beiNachladen();
      if (ak.includes('schlag') && !e.repeat) beiSchlag();
      if (ak.includes('aufheben') && !e.repeat) beiE();
      if (ak.includes('punkte') && !e.repeat) beiPunkte();   // P3: Punkte und Fähigkeiten
      if (ak.includes('zweit') && !e.repeat) beiZweit();   // P3: zweite Aktion (an der Barrikade klettern bzw. Tür)
      if (!e.repeat) for (const [id, n] of [['waffe1', 1], ['waffe2', 2], ['nahkampf', 0]]) if (ak.includes(id)) beiWaffe(n);   // 1/2 = Schusswaffen, 3 = Nahkampf (Waffe 0)
      if ((ak.includes('inventar') || e.code === 'Tab') && !e.repeat) beiInventar();
      if (ak.includes('lampe') && !e.repeat) beiLampe();
      if (ak.includes('nachtsicht') && !e.repeat) beiNachtsicht?.();
      if (ak.includes('fernglas') && !e.repeat) beiFernglas?.();
      if (ak.includes('fpv') && !e.repeat && !e.ctrlKey && !e.metaKey) beiDrohne('fpv');
      if (ak.includes('abfang') && !e.repeat && !e.ctrlKey && !e.metaKey) beiDrohne('abfang');   // 0.88.0 Abfangdrohne (Jäger)
      if (ak.includes('beob') && !e.repeat && !e.ctrlKey && !e.metaKey) beiDrohne('beob');     // 0.88.0 Beobachtungsdrohne
      if (ak.includes('nachschub') && !e.repeat) beiNachschub();   // 21.12. Kiste am Fallschirm
      if (ak.includes('granatwerfer') && !e.repeat) beiWerfer();   // 25.12. AK-74 mit GP-30
      if (ak.includes('heilen') && !e.repeat) beiHeilen();   // Schnellheilen: Verband ohne Inventarfenster
      if (ak.includes('sprechen') && !e.repeat) beiSprechen(true);
      if (ak.includes('chat') && !e.repeat) { beiChat(); e.preventDefault(); }
      if (e.code === 'Tab') e.preventDefault();
      if (e.code === 'CapsLock') this.dauerlauf = e.getModifierState('CapsLock');
      if (ak.includes('kamera') && !e.repeat) beiKamera();
      if (ak.includes('ducken') && !e.repeat && !e.ctrlKey && !e.metaKey) this.ducken();   // 24.12. knien / gebückt gehen
      if (e.code === 'Space' && !e.repeat) this.duckModus = false;   // springen: vorher aufstehen
      if (ak.includes('hinlegen') && !e.repeat && !e.ctrlKey && !e.metaKey) this.liegt = !this.liegeModus;   // 0.75.0 Y (deutsche Tastatur): hinlegen / aufstehen
      if (e.code === 'Escape' && !e.repeat && !document.pointerLockElement) beiMenue();   // mit Pointer Lock löst der Browser Esc selbst: siehe pointerlockchange
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault();   // Alt: kein Browsermenü
    });
    addEventListener('keyup', e => { this.tasten[e.code] = false; if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault(); if (aktionenVon(e.code).includes('sprechen')) beiSprechen(false); if (e.code === 'CapsLock') this.dauerlauf = e.getModifierState('CapsLock'); });
    addEventListener('blur', loesen);                                        // Tasten bei Fensterwechsel zurücksetzen
    document.addEventListener('visibilitychange', () => { if (document.hidden) loesen(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.aktiv && !this.touchModus) { loesen(); beiMenue(true); } });
    canvas.addEventListener('click', () => { if (this.aktiv && !this.touchModus && !this.mausFrei?.() && !document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {}); });   // mausFrei: die Neustart-Frage braucht den Zeiger
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' && this.touchModus) return;   // Finger: Stick und Wischen (touch.mjs)
      this.ziehen = true;
    });
    // Maustasten über mousedown/mouseup: Pointer-Ereignisse melden eine zweite gleichzeitig gedrückte Taste nicht (rechts zielen + links feuern)
    canvas.addEventListener('mousedown', e => { if (this.aktiv && document.pointerLockElement === canvas) { if (e.button === 0) this.feuerDruck(); if (e.button === 2) this.zielBeginn(); } });
    addEventListener('mouseup', e => { if (this.touchModus && !document.pointerLockElement) return;   // nachgeahmte Maus-Ereignisse eines Fingertipps beenden kein Halten
      if (e.button === 0) this.feuer = false; if (e.button === 2 && this.zielen) this.zielEnde(); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('pointerup', e => { if (e.pointerType === 'touch' && this.touchModus) return;   // ein gelöster Finger beendet weder Feuer noch Zielen
      this.ziehen = false; });
    addEventListener('mousemove', e => {
      if (!this.aktiv || !(document.pointerLockElement === canvas || this.ziehen)) return;
      this.drehen(e.movementX, e.movementY, 0.0035);
    });
    // Mausrad wechselt die Waffe; Kamera-Zoom (Third-Person) mit Strg + Mausrad oder im Menü (Schieber „Kamera-Abstand“)
    addEventListener('wheel', e => {
      if (!this.aktiv || e.target.closest?.('.vollbild, #chat, #quiz')) return;   // in Menüs und Fenstern rollt das Mausrad den Inhalt
      if (e.ctrlKey) { if (!this.egoModus) this.abstand = Math.min(40, Math.max(2, this.abstand * (1 + Math.sign(e.deltaY) * 0.1))); e.preventDefault(); return; }
      if (this.imFahrzeug && document.pointerLockElement === canvas) { this.radFahr = (this.radFahr ?? 0) + e.deltaY; if (Math.abs(this.radFahr) >= 40) { beiFahrTaste(this.radFahr < 0 ? 'zoomauf' : 'zoomab', false); this.radFahr = 0; } e.preventDefault(); return; }   // 0.99.152 im Panzer zoomt das Rad (Zielen ×1,5 / ×2 / ×3, client/fahrklient.mjs), kein Waffenwechsel
      if (this.drohne) { e.preventDefault(); return; }
      if (document.pointerLockElement === canvas && this.zielZoom && Math.abs(e.deltaY) > 0) { this.radZf = (this.radZf ?? 0) + e.deltaY; if (Math.abs(this.radZf) >= 40) { const r = this.radZf < 0 ? 1 : -1; this.radZf = 0; if (this.zielZoom(r)) { e.preventDefault(); return; } } else if (this.zielZoom(0, true)) { e.preventDefault(); return; } }   // 12.12. Zielfernrohr: Rad vor = stärker, kein Waffenwechsel   // 0.99.20 an der Drohne zoomt das Rad (client/drohneklient.mjs), kein Waffenwechsel
      if (document.pointerLockElement === canvas && Math.abs(e.deltaY) > 0) { this.radSumme = (this.radSumme ?? 0) + e.deltaY; if (Math.abs(this.radSumme) >= 40) { beiWaffe(this.radSumme > 0 ? 'weiter' : 'zurueck'); this.radSumme = 0; } }
      e.preventDefault();
    }, { passive: false });
  }
  // Blick um dx/dy Bildpunkte drehen (Maus oder Wischen); faktor = rad je px vor der Empfindlichkeit. blickFaktor = 1 / Vergrößerung beim Zielen
  // (client/waffenklient.mjs): so wandert das Bild je Fingerweg gleich weit wie ohne Zielen
  drehen(dx, dy, faktor) {
    if (!this.aktiv) return;
    if (dx || dy) this.drehT = performance.now();   // letzte Blickbewegung (die Fahrkamera folgt dem Fahrzeug erst nach einer Pause wieder)
    const s = faktor * this.mausFaktor * this.blickFaktor;
    this.yaw -= dx * s;
    const [lo, hi] = this.egoModus || this.drohne ? PITCH_EGO : PITCH_DRITTE;
    this.pitch = Math.min(hi, Math.max(lo, this.pitch + dy * s * (this.mausYInvert ? -1 : 1)));
  }
  // Sanfter Zug der Zielhilfe (Touch): Blick um dyaw/dpitch (rad) verschieben, Neigung begrenzt
  zugZu(dyaw, dpitch) {
    if (!this.aktiv) return;
    this.yaw += dyaw; const [lo, hi] = this.egoModus || this.drohne ? PITCH_EGO : PITCH_DRITTE;
    this.pitch = Math.min(hi, Math.max(lo, this.pitch + dpitch));
  }
  // Zielen (rechte Maustaste) aus steilem Blick (Draufsicht): Blick waagerecht über die Schulter, beim Loslassen zurück (0.11.4)
  // 25.12. jeder Druck zählt (Einzelfeuer: auch ein Klick, der kürzer ist als ein Bild)
  feuerDruck() { this.feuer = true; this.feuerN = (this.feuerN ?? 0) + 1; this.feuerAb = performance.now(); }
  zielBeginn() { this.zielen = true; if (!this.egoModus && this.pitch > ZIEL_STEIL) { this.pitchVorZiel = this.pitch; this.pitch = 0.12; } }
  zielEnde() { this.zielen = false; if (this.pitchVorZiel != null) { this.pitch = this.pitchVorZiel; this.pitchVorZiel = null; } }
  // Draufsicht: steiler Blick in Third-Person ohne Zielen – dann zielt die Figur auf den Punkt unter dem Fadenkreuz statt mit dem Kamerastrahl
  // innenSteil: im Haus blickt die Kamera steiler (client/kamera.mjs) – dort gilt dasselbe
  get draufsicht() { return !this.egoModus && !this.zielen && (this.pitch > ZIEL_STEIL || !!this.innenSteil); }
  // 0.99.24 Liegen ist eine Einstellung (Y): liegt = eingestellt und nicht gerade beim Rennen aufgestanden; setzen ändert die Einstellung
  get liegt() { return !!this.liegeModus && !this.liegAuf; }
  set liegt(v) { this.liegeModus = !!v; this.liegAuf = false; if (v) this.duckModus = false; }
  // 24.12. Ducken ist wie Liegen eine Einstellung: beim Rennen steht er auf, danach kniet er wieder; aus dem Liegen geht es aufs Knie
  get duckt() { return !!this.duckModus && !this.liegt && !this.duckAuf; }
  ducken(an = !this.duckModus) { this.liegt = false; this.duckModus = !!an; this.duckAuf = false; }
  get rennen() { return this.dauerlauf || !!(this.tasten.ShiftLeft || this.tasten.ShiftRight) || !!this.stick?.rennt; }
  get schleicht() { return !!(this.tasten.AltLeft || this.tasten.AltRight) || !!this.stick?.schleicht; }   // 0.99.80 Alt halten bzw. Stick wenig ausgelenkt
  // Bewegungsrichtung in Weltkoordinaten (x Ost, z Süd) aus Tasten und Blickrichtung (yaw); Länge 0 oder 1
  eingabe() {
    const t = this.tasten;
    let vor = (t.KeyW || t.ArrowUp ? 1 : 0) - (t.KeyS || t.ArrowDown ? 1 : 0), seit = (t.KeyD || t.ArrowRight ? 1 : 0) - (t.KeyA || t.ArrowLeft ? 1 : 0);
    if (!vor && !seit && this.stick) { vor = -this.stick.y; seit = this.stick.x; }   // virtueller Stick: nach oben = vorwärts (Blickrichtung der Kamera)
    this.liegAuf = !!this.liegeModus && this.rennen && !!(vor || seit);   // losrennen = aufstehen; 0.99.24 Gregor: nach dem Rennen legt er sich von selbst wieder hin (Y bleibt eingestellt)
    this.duckAuf = !!this.duckModus && this.rennen && !!(vor || seit);
    const s = this.liegt ? 2 : this.duckt ? 4 : this.rennen && !this.zielen ? 1 : this.schleicht ? 3 : 0;
    const sp = t.Space && !this.liegt ? 1 : 0;   // 20.12. Leertaste: springen, vor Grabenwand und niedrigen Hindernissen sofort hinauf (gemeinsam/bewegung.mjs)
    if (!vor && !seit) return { dx: 0, dz: 0, s, sp };
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let dx = fx * vor + rx * seit, dz = fz * vor + rz * seit; const l = Math.hypot(dx, dz);
    return { dx: dx / l, dz: dz / l, s, sp };
  }
  // 0.72.0 Drohne: vor/seit wie beim Gehen (Stick bzw. WASD), Leertaste steigt, Umschalt schneller
  flugEingabe() {
    const t = this.tasten, klemme = v => Math.max(-1, Math.min(1, v));
    let vor = (t.KeyW || t.ArrowUp ? 1 : 0) - (t.KeyS || t.ArrowDown ? 1 : 0), seit = (t.KeyD || t.ArrowRight ? 1 : 0) - (t.KeyA || t.ArrowLeft ? 1 : 0);
    if (!vor && !seit && this.stick) { vor = klemme(-this.stick.y); seit = klemme(this.stick.x); }
    return { vor, seit, hoch: t.Space ? 1 : 0, schnell: !!(t.ShiftLeft || t.ShiftRight || this.stick?.rennt) };
  }
  // Fahreingabe (0.16.0): Gas g (W/S, Stick hoch/runter), Lenkung l (A/D, Stick links/rechts, positiv = rechts), Bremse b (Leertaste, Touch-Knopf), la = langsam (Umschalt)
  fahrEingabe() {
    const t = this.tasten;
    let g = (t.KeyW || t.ArrowUp ? 1 : 0) - (t.KeyS || t.ArrowDown ? 1 : 0), l = (t.KeyD || t.ArrowRight ? 1 : 0) - (t.KeyA || t.ArrowLeft ? 1 : 0);
    if (!g && !l && this.stick) { g = Math.abs(this.stick.y) > 0.2 ? -this.stick.y : 0; const x = Math.min(1, Math.max(0, Math.abs(this.stick.x) - 0.2) / 0.8); l = Math.sign(this.stick.x) * x ** 1.6; }   // Lenkung (0.47.0): ab der toten Zone bei null, nahe der Mitte sanft
    return { g: Math.round(g * 20) / 20, l: Math.round(l * 20) / 20, b: t.Space || this.bremse ? 1 : 0, la: t.ShiftLeft || t.ShiftRight ? 1 : 0 };
  }
}
