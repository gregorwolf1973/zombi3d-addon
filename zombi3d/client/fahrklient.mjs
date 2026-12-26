// Fahren im Client (0.16.0): verbindet Eingabe (client/steuerung.mjs, client/touch.mjs), Netz/Vorhersage (client/fahrnetz.mjs), Darstellung (client/fahrzeugdarstellung.mjs),
// Klang (client/fahrklang.mjs), Kamera, Anzeige und Effekte. Aufgerufen von client/spiel.mjs: taste, kandidat/hinweis (E), fahren (jedes Bild, wenn man drin sitzt), aktualisieren (immer).
import { haubitzenAbschuss, haubitzenSchritt, istHaubitze } from './haubitzenfeuer.mjs';
import { feuerschein } from './feuerschein.mjs';
import { blitzVorrang } from './blitzlicht.mjs';
import { nlFeuerAn } from './nachtshader.mjs';
import { FeuerTon } from './feuerton.mjs';
import * as THREE from 'three';
import { UG } from '../gemeinsam/tiefgarage.mjs';
import { ScheibenBruch } from './scheibenbruch.mjs';
import { FahrzeugDarstellung } from './fahrzeugdarstellung.mjs';
import { FahrKlang } from './fahrklang.mjs';
import { FZ_BLAULICHT, FZ_RADIO, FZ_BRAND, FZ_ZIVIL, FZ_PLATT } from './fahrnetz.mjs';
import { zielWaehlen, ausgerichtet, ERFASSUNG } from './zielerfassung.mjs';
import { FahrLicht } from './fahrlicht.mjs';
import { MkSpuren, MK } from './mkspuren.mjs';
import { gewehrFlammen } from './blitztextur.mjs';
import { lichtAn } from '../gemeinsam/fahrlicht.mjs';
import { krieg } from './spielart.mjs';
import { Rauch } from './rauch.mjs';
import { Grossfeuer } from './grossfeuer.mjs';
import { TurmWurf } from './turmwurf.mjs';
import { FAHRZEUGE, FAHRNAME, FAHRKLASSE, TURM, BLAULICHT, SCHLUESSEL_KLASSE, TURMWURF } from '../gemeinsam/fahrzeuge.mjs';
import { TEMPO_STUFE_MAX, tempoStufeFuer, tempoWunschLesen, tempoStufenKmh, tempoNaechste, tempoText, tempoIstMax, winkelDiff, fahrHoehe, VMAX_VORGABE } from '../gemeinsam/fahren.mjs';
import { muendung, zielWinkel, schussBahn, turmPause, WAFFEN_TURM } from '../gemeinsam/kanone.mjs';
import { BORDMG } from '../gemeinsam/bordmg.mjs';
import { MUNLKW, pfeilZu } from '../gemeinsam/munlkw.mjs';
import { munMax } from '../gemeinsam/fahrzeugmunition.mjs';
import { t as tx } from './uebersetzung.mjs';
import { FAHR_ZOOM, fahrZoomStufe, fahrZoomFov } from '../gemeinsam/waffen.mjs';
import { MK_WEITE, KANONE_WEITE, HAUBITZE_WEITE, FEIND_NAH } from './tonlogik.mjs';
import { SCHEIBEN, scheibenEcken } from '../gemeinsam/scheiben.mjs';
import { lokalZuWelt, zielSeite, turmFliegt } from '../gemeinsam/fahrzeuge.mjs';
import { ART } from './rauchpool.mjs';
import { SPAREN } from './sparen.mjs';
import { SplitterKegel } from './splitterkegel.mjs';
import { FEUER_WEITE } from './innenschnitt.mjs';

const $ = id => document.getElementById(id);
export const EINSTIEG = 1.8;   // m (wie server/fahren.mjs)
const ANGRIFF_ZEIGEN = 1500, KLOPF_WEITE = 60;   // ms Warnung nach dem letzten Schlag gegen die eigene Scheibe; m Hörweite
const ZIEL_WEITE = 400, KAMERA_FOLGT_NACH = 1200;   // m; ms ohne Blickbewegung, dann dreht die Kamera wieder hinter das Fahrzeug (ohne Turm)
const RUHE = { g: 0, l: 0, b: 0, la: 0 };
const ZOOM_KEY = 'zombi3d.fahrzoom';   // 0.99.152 gewählte Zoomstufe im Panzer (Index in FAHR_ZOOM)
const TEMPO_KEY = 'zombi3d.tempo';   // zuletzt gewählte Tempostufe (0.47.1)
const gemerkt = k => { try { return localStorage.getItem(k); } catch { return null; } };
const HILFE_FAHRT = 'W/S Gas und Rückwärts · A/D lenken · Leertaste = Bremse · E = aussteigen<br>T = Tempostufe (30 / 50 / 70 / 100 / max, je nach Fahrzeug) · Umschalt halten = langsam<br>Maus = Kamera und Turm · Linke Maustaste = Turmwaffe (1 = Kanone, 2 = Bord-MG) · L = Licht · Panzer: Rechte Maustaste = Zielen, Y oder Mausrad = Zoom ×1,5 / ×2 / ×3<br>Polizei, Feuerwehr, Rettungswagen: H = Blaulicht und Martinshorn · Autos: R = Radio · V = Kamera · Esc = Menü';

const KNALL_GROSS = { t80: 1.3 };   // 25.12. Gregor: „Mach die Explosion des T80 30 % größer“
// Druckwelle am Boden: Ring, der nach innen und außen weich ausläuft (26.12.; vorher ein harter heller Reif). Beim Addieren zählt die Eckenfarbe als Deckkraft.
export function druckRing(innen = 0.35, teile = 48, ringe = 8) {
  const g = new THREE.RingGeometry(innen, 1, teile, ringe), p = g.attributes.position, f = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (Math.hypot(p.getX(i), p.getY(i)) - innen) / (1 - innen); f.fill(Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 1.6) ** 2, i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g.rotateX(-Math.PI / 2);
}

export class FahrKlient {
  // k: { netz, fahr (FahrNetz), szene, gelaende, kollision, steuerung, daten, weltobjekte, hud, ton: () => Ton, effekte, sfx, touch, behaelter: () => BehaelterKlient }
  constructor(k) {
    Object.assign(this, k);
    this.dar = new FahrzeugDarstellung(this.szene.scene, this.weltobjekte.fahrzeuge, this.gelaende);
    this.dar.boden = this.daten?.boden ?? null;   // 21.12. Untergrund für das Wanken der Panzer
    this.fahr.beiWeg = k => this.dar.entfernen(k);
    this.mkSpuren = new MkSpuren(this.szene.scene, this.sfx.einschuesse);   // 16.12. Krater der Bordkanonen an Wand, Boden und Fahrzeug
    this.licht = new FahrLicht(this.szene.scene, this.gelaende, this.weltobjekte.fahrzeuge.modelle);
    this.klang = null; this.stufe = TEMPO_STUFE_MAX; this.wunsch = tempoWunschLesen(gemerkt(TEMPO_KEY)); this.kuehl = 0; this.liste = []; this.eig = null; this.zielP = new THREE.Vector3(); this.zaehler = { schuss: 0, einschlag: 0, crash: 0, explosion: 0, scheibe: 0 }; this.flackern = 0; this.festesZiel = null;
    // Explosion: eine Lichtquelle und eine Druckwelle am Boden, von Anfang an in der Szene (kein Shader-Neubau); Feuerball: client/rauch.mjs
    this.exLicht = new THREE.PointLight(0xffb060, 0, FEUER_WEITE, 1.4); this.exWelle = new THREE.Mesh(druckRing(), new THREE.MeshBasicMaterial({ color: 0xffd9a0, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.exWelle.visible = false; this.exT = 0; this.exR = 5; this.exStark = 0; this.szene.scene.add(this.exLicht, this.exWelle);
    this.rauch = new Rauch(this.szene.scene); this.sfx.rauchPool = this.rauch.pool; this.nachExplosion = []; this.splitter = new SplitterKegel(this.szene.scene);   // Paket 4 Airburst
    // 0.85.0 Panzerwracks: Flipbook-Feuer und Rauchsäule (client/grossfeuer.mjs), der Turm fliegt weg (client/turmwurf.mjs); Wannen ohne Turm überfährt ein Panzer
    this.feuer = new Grossfeuer(this.szene.scene, this.gelaende); this.turmwurf = new TurmWurf(this.szene.scene, this.gelaende, this.feuer, () => this.ton()); this.turmwurf.hoerer = () => this.szene.kamera.position; this.rauch.davor = () => this.feuer.wolken();
    this.dar.turmwurf = this.turmwurf; this.dar.kollision = this.kollision;   // E11: Rauch der Kanone, brennende Autos
    // Fahrtrichtungs-Pfeil (E6): liegt vor dem eigenen Fahrzeug am Boden (rückwärts dahinter, orange) – beim Panzer zeigt der Turm oft woandershin. Immer sichtbar (ohne Tiefentest).
    // 26.12. Gregor: „muss viel dezenter werden“ – statt des leuchtend grünen Pfeils ein schmaler, blasser Winkel mit hauchdünnem Schatten
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.55, -0.62, 0, 0.75, -0.62, 0, 0.52, 0, 0, 1.3, 0.62, 0, 0.52, 0.62, 0, 0.75], 3)); pg.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]);
    const pm = f => new THREE.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.pfeilG = new THREE.Group(); this.pfeilRand = new THREE.Mesh(pg, pm(0x0a1a0a)); this.pfeilRand.scale.set(1.05, 1, 1.03); this.pfeilRand.position.z = -0.04; this.pfeilRand.renderOrder = 20; this.pfeilM = new THREE.Mesh(pg, pm(0xd5e2cf)); this.pfeilM.renderOrder = 21;
    this.pfeilG.add(this.pfeilRand, this.pfeilM); this.pfeilG.rotation.order = 'YXZ'; this.pfeilG.visible = false; this.pfeilG.frustumCulled = false; this.szene.scene.add(this.pfeilG);
    this.netz.ereignis.kn = m => this.schussEreignis(m); this.netz.ereignis.luftz = m => this.luftzEreignis(m); this.netz.ereignis.fzc = m => this.crashEreignis(m); this.netz.ereignis.fzt = m => this.scheibenEreignis(m);
    this.netz.ereignis.at = m => { if (!Array.isArray(m)) return; const [k, bits, ms] = m, p = this.dar.tuer(k, bits, ms / 1000, this.hoerer); if (p) this.ton()?.spiele('tuerAuf', [p.x, p.y + 0.8, p.z], 0.7, 1.25); };   // 16.12. Autotür/Kofferraum geht auf (client/autotueren.mjs)
    this.dar.tuerZu = (x, y, z) => this.ton()?.spiele('tuerZu', [x, y, z], 0.8, 1.2);
    this.klopfT = -1e9; this.klopfTon = new Map();   // letzter Schlag gegen die eigene Scheibe; je Fahrzeug letzter Ton
  }
  get drin() { return !!this.fahr.eigen; }
  get rolle() { const e = this.fahr.eigen; return !e ? null : e.fahrer ? 'Fahrer' : e.schuetze ? 'Schütze' : 'Mitfahrer'; }

  // Höchsttempo des Fahrzeugs f in m/s (Verwaltungswert, sonst Vorgabe der Klasse)
  vmax(f) { const kl = FAHRKLASSE[f?.art]; return this.fahr.werte.vmax?.[kl] ?? VMAX_VORGABE[kl] ?? 25; }

  // Taste im Fahrzeug (Steuerung/Touch): true = verbraucht
  taste(code, wiederholt = false) {
    const e = this.fahr.eigen, f = this.eig; if (!e || !f) return false;
    const kl = FAHRKLASSE[f.art];
    if (code === 'horn') code = BLAULICHT[f.art] ? 'KeyH' : TURM[f.art] ? 'KeyL' : 'KeyR';
    if (code === 'KeyT') { if (!wiederholt && e.fahrer) { const vm = this.vmax(f); this.stufe = tempoNaechste(this.stufe, vm); this.wunsch = tempoIstMax(this.stufe, vm) ? 'max' : tempoStufenKmh(vm)[this.stufe]; try { localStorage.setItem(TEMPO_KEY, this.wunsch); } catch { /* privates Fenster */ } this.hud.meldung('Tempostufe: ' + (tempoIstMax(this.stufe, vm) ? `Höchsttempo (${Math.round(vm * 3.6)} km/h)` : tempoText(this.stufe, vm) + ' km/h')); } return true; }
    if (code === 'KeyH') { if (!wiederholt && BLAULICHT[f.art] && e.fahrer) this.fahr.schalten('blaulicht'); return true; }
    if (code === 'KeyR') { if (!wiederholt && !TURM[f.art]) this.fahr.schalten('radio'); return true; }
    if (code === 'KeyL') { if (!wiederholt && e.fahrer) this.fahr.schalten('licht'); return true; }
    if (code === 'KeyG' && TURM[f.art]) { if (!wiederholt) this.erfassungSchalten(); return true; }   // 0.92.0 Zielerfassung
    if (code === 'KeyB' && TURM[f.art]) { if (!wiederholt) this.autofeuerSchalten(); return true; }   // 0.92.0 Autofeuer
    if (TURM[f.art] && (code === 'KeyZ' || code === 'zoomauf' || code === 'zoomab')) { if (!wiederholt) this.fahrZoomSchalten(code === 'zoomauf' ? 1 : code === 'zoomab' ? -1 : 0); return true; }   // 0.99.152 Zoom im Panzer: Y oder Mausrad; 12.12. KeyZ = Taste Y der deutschen Tastatur (vorher KeyY = deutsches Z)
    if ((code === 'Digit1' || code === 'Digit2') && BORDMG[f.art] && e.schuetze) { if (!wiederholt) this.bordMgSchalten(code === 'Digit2'); return true; }   // 25.12. Kanone oder Bord-MG
    void kl;
    return code === 'KeyF' || /^Digit[123]$/.test(code);   // Schlag und Waffenwahl ruhen im Fahrzeug
  }

  // Fahrzeug, in das E jetzt einsteigen würde (zu Fuß, Erdgeschoss): nicht am Heck eines Autos mit Kofferraum (dort durchsucht E)
  kandidat(v) {
    const eb = v.ebene ?? 0; if (this.drin || (eb !== 0 && eb !== UG)) return null;   // 13.12. auch unten in der Tiefgarage (UG), nur Fahrzeuge im selben Geschoss
    const n = this.fahr.naechstes(v.x, v.z, EINSTIEG, eb); if (!n) return null;
    const p = this.fahr.lage(n.k), a = this.fahr.autos[n.k], lang = (v.x - p.x) * Math.sin(p.w) + (v.z - p.z) * Math.cos(p.w);
    if (this.kofferraum(n.k) && lang < -a.kl / 4) return null;
    return n;
  }
  kofferraum(k) {   // per Map (0.51.1: die Suche mit 'a' + k je Behälter erzeugte auf dem Tablet viel Speichermüll)
    const bh = this.behaelter(), l = bh?.liste; if (!l) return null;
    if (this._kfListe !== l || this._kfZahl !== l.length) { this._kfListe = l; this._kfZahl = l.length; this._kf = new Map(); for (const b of l) if (b.id[0] === 'a') this._kf.set(b.id, b); }
    return this._kf.get(this._kfId?.[k] ?? ((this._kfId ??= [])[k] = 'a' + k)) ?? null;
  }
  hinweisText(n) { const kl = n.klasse, s = this.fahr.werte.schluessel && SCHLUESSEL_KLASSE[kl]; return `E: ${FAHRNAME[n.art]} ${TURM[n.art] || kl === 'lkw' || kl === 'bus' ? 'einsteigen' : 'fahren'}${s ? ' (Autoschlüssel nötig)' : ''}`; }

  // Punkt unter dem Fadenkreuz (Kamerastrahl gegen Gelände und Häuser), ab hinter dem eigenen Fahrzeug
  zielPunkt(f) {
    if (this.festesZiel) return this.zielP.set(...this.festesZiel);   // nur Prüfwerkzeug (freie Kamera): fester Zielpunkt
    const cam = this.szene.kamera, o = cam.position, d = cam.getWorldDirection(new THREE.Vector3()), s0 = Math.hypot(o.x - f.x, o.z - f.z) + FAHRZEUGE[f.art].l * 0.6;
    let s = ZIEL_WEITE;
    for (let a = s0; a <= ZIEL_WEITE; a += 2) { if (o.y + d.y * a <= this.gelaende.terrainAn(o.x + d.x * a, o.z + d.z * a)) { s = a - 1; break; } }
    const sx = o.x + d.x * s0, sz = o.z + d.z * s0, t = this.kollision.strahl(sx, sz, o.x + d.x * s, o.z + d.z * s, 0);
    if (t < 1) { const sh = s0 + (s - s0) * t, h = o.y + d.y * sh - this.gelaende.terrainAn(o.x + d.x * sh, o.z + d.z * sh); if (h < 8) s = sh; }
    return this.zielP.set(o.x + d.x * s, o.y + d.y * s, o.z + d.z * s);
  }

  // Jedes Bild, solange ich in einem Fahrzeug sitze: Eingabe → Vorhersage/Netz, Turmziel, Turmwaffe. Liefert die Lage { x, z } des eigenen Fahrzeugs.
  fahren(dt, roh, gesperrt) {
    const e = this.fahr.eigen, st = this.steuerung; if (!e) return null;
    let f = this.fahr.eigenes(); if (!f) return null;
    let ziel = null;
    if (e.schuetze) { const p = this.erfasst(f, roh) ?? this.zielPunkt(f); ziel = zielWinkel(f, fahrHoehe(this.gelaende, f), [p.x, p.y, p.z]); }
    if (e.fahrer) { this.fahr.schritt(dt, gesperrt ? { ...RUHE, st: this.stufe } : { ...st.fahrEingabe(), st: this.stufe }, ziel); f = this.fahr.eigenes() ?? f; }
    if (e.schuetze) {
      this.fahr.turmSchritt(dt, ziel);
      this.kuehl -= roh;
      const T = TURM[f.art];
      const auto = this.erfassung.feuer && this.erfassung.ziel && ausgerichtet(this.fahr.turm ?? f, ziel);   // 0.92.0 Autofeuer: erst wenn das Rohr steht
      const mn = this.fahr.mun?.k === f.k ? this.fahr.mun : null;   // Munition: beim Umladen nicht abdrücken
      this.mgKuehl = Math.max(0, (this.mgKuehl ?? 0) - roh); const M = this.bordMg(f);
      if (M) {   // 25.12. Bord-MG: bei wenigen Bildern je Sekunde mehrere Schüsse je Bild, damit die Schussfolge stimmt; die Kanone lädt derweil nach
        for (let i = 0; i < 3 && (st.feuer || auto) && !gesperrt && this.mgKuehl < roh && !(mn?.mg && mn.mg.kasten <= 0); i++) { this.fahr.bordmg(); this.mgKuehl += M.pause; }
      } else if ((st.feuer || auto) && !gesperrt && this.kuehl <= 0 && !(mn && mn.bereit <= 0 && mn.gesamt > 0)) { this.fahr.kanone(); this.kuehl = turmPause(f.art, this.fahr.werte.pause[T.waffe] ?? 1); }
    }
    // Kamera hinter das Fahrzeug, wenn die Blickrichtung nicht den Turm führt und eine Weile nicht bewegt wurde
    if (!e.schuetze && performance.now() - st.drehT > KAMERA_FOLGT_NACH && Math.abs(f.v) > 0.5) st.yaw += winkelDiff(st.yaw, f.w + Math.PI) * Math.min(1, dt * 2.2);
    return f;
  }
  // 26.12. Boden für die Kamera im Fahrzeug: auf einem Schuttberg steigt sie mit der Wanne (gleich weich wie fahrzeugdarstellung.mjs), sonst steckte sie im Panzer und dann im Berg
  kameraBoden(f, dt) { const t = this.gelaende.terrainAn(f.x, f.z), soll = fahrHoehe(this.gelaende, f) - t; if (this.kamFz !== f.k) { this.kamFz = f.k; this.kamHub = soll; } this.kamHub += (soll - this.kamHub) * Math.min(1, dt * 10); if (Math.abs(this.kamHub) < 1e-3) this.kamHub = 0; return t + this.kamHub; }
  // 25.12. Gregor: Bord-MG neben der Kanone (gemeinsam/bordmg.mjs), solange ich am Turm sitze und es gewählt habe; sonst null
  bordMg(f = this.eig) { return this.mgAn && f && this.fahr.eigen?.schuetze ? BORDMG[f.art] ?? null : null; }
  bordMgSchalten(an = !this.mgAn) { const B = BORDMG[this.eig?.art]; if (!B || !this.fahr.eigen?.schuetze) return; this.mgAn = an; this.hud?.meldung?.(an ? `Bord-MG ${B.name} (2)` : `${WAFFEN_TURM[TURM[this.eig.art].waffe].name} (1)`); this.erfAnzeige(); }
  // 0.92.0 Zielerfassung (G) und Autofeuer (B) im Turm; Zustand bleibt gespeichert (einst.zielErfassung / einst.autoFeuerPanzer)
  get erfassung() { const e = this._erf ??= { an: !!this.einst?.zielErfassung, ziel: null, t: 0 }; e.feuer = !!this.einst?.touchAutoFeuer; return e; }   // Autofeuer: dieselbe Einstellung wie zu Fuß
  erfassungSchalten(an = !this.erfassung.an) { this.erfassung.an = an; if (!an) this.erfassung.ziel = null; this.einstMerken?.({ zielErfassung: an }); this.hud?.meldung?.(`Zielerfassung ${an ? 'an' : 'aus'} (G)`); this.erfAnzeige(); }
  autofeuerSchalten(an = !this.erfassung.feuer) { this.einstMerken?.({ touchAutoFeuer: an }); const c = $('menu-touchauto'); if (c) c.checked = an; this.hud?.meldung?.(`Autofeuer ${an ? 'an' : 'aus'} (B)`); this.erfAnzeige(); }
  // 0.99.152 Gregor 11.12.: Zoom beim Zielen im Panzer ×1,5 / ×2 / ×3 (Y, Mausrad oder Knopf „Zoom“); gemerkt im Browser. richtung 0 = nächste Stufe reihum
  get fahrZoom() { return this._fz ??= fahrZoomStufe(gemerkt(ZOOM_KEY)); }
  fahrZoomSchalten(richtung = 0) {
    const n = FAHR_ZOOM.length, neu = richtung ? Math.min(n - 1, Math.max(0, this.fahrZoom + richtung)) : (this.fahrZoom + 1) % n;
    if (neu !== this.fahrZoom || !richtung) { this._fz = neu; try { localStorage.setItem(ZOOM_KEY, String(neu)); } catch { /* privates Fenster */ } this.fahrZoomSetzen(); this.erfAnzeige(); }
    this.hud?.meldung?.(`Zoom ×${FAHR_ZOOM[this.fahrZoom]} (Y)`.replace('.', ','));
  }
  fahrZoomText() { return String(FAHR_ZOOM[this.fahrZoom]).replace('.', ','); }
  fahrZoomSetzen() { this.steuerung.fahrZielFov = this.eig && TURM[this.eig.art] ? fahrZoomFov(this.fahrZoom) : undefined; }
  erfAnzeige() {
    const el = $('erfassung'); if (!el) return; const E = this.erfassung, turm = this.eig && TURM[this.eig.art] && this.fahr.eigen?.schuetze;
    let zb = el.querySelector('[data-erf="zoom"]'); if (!zb) { zb = Object.assign(document.createElement('button'), { type: 'button', title: 'Zoom beim Zielen im Panzer: ×1,5 / ×2 / ×3 (Y oder Mausrad)' }); zb.dataset.erf = 'zoom'; el.append(zb); }
    zb.textContent = `🔭 Zoom ×${this.fahrZoomText()}`; zb.append(' ', Object.assign(document.createElement('kbd'), { textContent: 'Y' }));
    let tz = $('t-zoom'); if (!tz && $('t-auto')) { tz = Object.assign(document.createElement('button'), { id: 't-zoom', className: 'nur-turm', type: 'button' }); $('t-auto').after(tz); tz.addEventListener('pointerdown', ev => { ev.preventDefault(); if (!document.body.classList.contains('anordnen')) this.fahrZoomSchalten(); }); tz.addEventListener('contextmenu', ev => ev.preventDefault()); } if (tz) tz.textContent = `×${this.fahrZoomText()}`;
    const B = turm ? BORDMG[this.eig.art] : null; let wb = el.querySelector('[data-erf="mg"]'); if (!wb) { wb = Object.assign(document.createElement('button'), { type: 'button', title: 'Bord-MG statt Kanone (2), zurück mit 1' }); wb.dataset.erf = 'mg'; el.append(wb); }
    wb.hidden = !B; if (B) { wb.textContent = `🔫 ${B.name}`; wb.append(' ', Object.assign(document.createElement('kbd'), { textContent: this.mgAn ? '1' : '2' })); wb.classList.toggle('an', !!this.mgAn); }
    let tm = $('t-bordmg'); if (!tm && tz) { tm = Object.assign(document.createElement('button'), { id: 't-bordmg', className: 'nur-turm', type: 'button' }); tz.after(tm); tm.addEventListener('pointerdown', ev => { ev.preventDefault(); if (!document.body.classList.contains('anordnen')) this.bordMgSchalten(); }); tm.addEventListener('contextmenu', ev => ev.preventDefault()); }
    if (tm) { tm.textContent = B?.name ?? 'MG'; tm.classList.toggle('an', !!this.mgAn); tm.style.display = turm && !B ? 'none' : ''; }
    el.hidden = !turm; el.querySelector('[data-erf="ziel"]')?.classList.toggle('an', E.an); el.querySelector('[data-erf="feuer"]')?.classList.toggle('an', E.feuer);
    document.body.classList.toggle('turm', !!turm); $('t-erf')?.classList.toggle('an', E.an); $('t-auto')?.classList.toggle('an', E.feuer);   // Touch-Knöpfe
  }
  // Feinde für die Zielerfassung: Militärfahrzeuge der anderen Seite (keine Wracks; seit 0.96.0 keine Soldaten mehr)
  kandidaten(f) {
    const ich = this.seite?.() ?? 'bw', aus = [];
    for (const g of this.liste ?? []) {
      if (g.eigen || g.k === f.k || g.flags & FZ_PLATT || !(FAHRZEUGE[g.art]?.ziel || g.art === 'leopard' || g.art === 'marder') || zielSeite(g.art) === ich) continue;
      aus.push({ id: 'f' + g.k, x: g.x, z: g.z, fz: true });
    }
    return aus;   // 0.96.0 Gregor: keine einzelnen Soldaten mehr, nur Fahrzeuge (Panzer, Schützenpanzer, Stellungen)
  }
  // Zielpunkt der Erfassung (oder null = Fadenkreuz); sucht alle ERFASSUNG.takt s neu, freie Sicht vom Turm (Häuser, Gelände)
  erfasst(f, dt) {
    const E = this.erfassung; if (!E.an) return null;
    if ((E.t -= dt) <= 0) {
      E.t = ERFASSUNG.takt;
      const y0 = fahrHoehe(this.gelaende, f) + 2.4, frei = k => {
        if (this.kollision.strahl(f.x, f.z, k.x, k.z, 0) < 0.98) return false;
        const yz = this.gelaende.terrainAn(k.x, k.z) + (k.fz ? ERFASSUNG.hoeheFz : ERFASSUNG.hoeheMann);
        for (let t = 0.1; t < 0.95; t += 0.1) if (y0 + (yz - y0) * t < this.gelaende.terrainAn(f.x + (k.x - f.x) * t, f.z + (k.z - f.z) * t)) return false;
        return true;
      };
      const d = this.szene.kamera.getWorldDirection(this.zielV ??= new THREE.Vector3()), ziel = zielWaehlen({ x: f.x, z: f.z, blick: Math.atan2(d.x, d.z) }, this.kandidaten(f), frei, E.ziel?.id);
      E.ziel = ziel;
    } else if (E.ziel) {   // zwischen den Suchen mitführen
      const n = this.kandidaten(f).find(k => k.id === E.ziel.id); if (n) { E.ziel.x = n.x; E.ziel.z = n.z; } else E.ziel = null;
    }
    const z = E.ziel; if (!z) return null;
    return this.zielP.set(z.x, this.gelaende.terrainAn(z.x, z.z) + (z.fz ? ERFASSUNG.hoeheFz : ERFASSUNG.hoeheMann), z.z);
  }
  // Zielmarke (rote Ecken) über dem erfassten Ziel; jedes Bild aus aktualisieren
  erfMarke() {
    const el = $('erfziel'); if (!el) return;
    const E = this._erf, z = this._erfK && E?.an && E.ziel; if (!z) { if (!el.hidden) el.hidden = true; return; }
    const v = (this.markeV ??= new THREE.Vector3()).set(z.x, this.gelaende.terrainAn(z.x, z.z) + (z.fz ? ERFASSUNG.hoeheFz : ERFASSUNG.hoeheMann), z.z).project(this.szene.kamera);
    if (v.z > 1) { el.hidden = true; return; }
    el.hidden = false; el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - v.y) / 2 * innerHeight).toFixed(0)}px) translate(-50%, -50%)`; el.classList.toggle('fz', !!z.fz);
  }
  // Beim Einsteigen: Kamera hinter das Fahrzeug
  eingestiegen(f) { this.steuerung.yaw = f.w + Math.PI; this.steuerung.pitch = 0.28; this.steuerung.drehT = 0; this.stufe = tempoStufeFuer(this.wunsch, this.vmax(f)); this.kuehl = 0; this.mgAn = false; }

  // Jedes Bild: alle Fahrzeuge zeichnen, Klang, Anzeige; v = eigener Ort (Hörer)
  aktualisieren(dt, roh, v) {
    this.hoerer = v;
    const liste = this.liste = this.fahr.alle(), eig = liste.find(f => f.eigen) ?? null, t = performance.now() / 1000;
    if (eig && !this.eig) this.eingestiegen(eig);
    this.eig = eig; this.steuerung.imFahrzeug = !!eig; this.fahrZoomSetzen();
    this.erfMarke();
    const erfK = eig && TURM[eig.art] && this.fahr.eigen?.schuetze ? 1 : 0; if (erfK !== this._erfK) { this._erfK = erfK; this.erfAnzeige(); if (!this._erfKlick) { this._erfKlick = true; $('erfassung')?.addEventListener('click', ev => { const b = ev.target.closest('[data-erf]'); if (!b) return; ev.stopPropagation(); if (b.dataset.erf === 'ziel') this.erfassungSchalten(); else if (b.dataset.erf === 'zoom') this.fahrZoomSchalten(); else if (b.dataset.erf === 'mg') this.bordMgSchalten(); else this.autofeuerSchalten(); }); } }
    for (const f of liste) {   // Autoliste (Radio) und Kofferraum folgen dem Fahrzeug
      const a = this.daten.autos[f.k]; if (a && (a.x !== f.x || a.z !== f.z)) { a.x = f.x; a.z = f.z; a.w = f.w; const b = this.kofferraum(f.k); if (b) { b.x = f.x; b.z = f.z; } }
    }
    this.dar.aktualisieren(dt, liste, t, v, this.szene.kamera.position);
    const leuchten = [];   // Scheinwerfer und Rücklichter (client/fahrlicht.mjs)
    for (const f of liste) { const o = this.dar.objekt(f.k); if (o && this.brennt(f)) leuchten.push({ art: f.art, x: f.x, y: o.y, z: f.z, w: f.w, neigung: o.neigung, schraeg: o.schraeg }); }
    this.licht.aktualisieren(leuchten, this.szene.kamera, this.szene.dunkel);
    const g = this.geraeusche?.(); if (g?.radio) g.radio.extra = liste.filter(f => f.flags & FZ_RADIO);   // eingeschaltetes Autoradio (R) spielt am Fahrzeug
    const ton = this.ton(); if (ton) { this.klang ??= new FahrKlang(ton, (x, z) => this.gelaende.terrainAn(x, z), (x, z) => this.daten.boden?.bei?.(x, z), () => this.kollision?.staemme); this.klang.aktualisieren(this.fremdMotoren?.length ? [...liste, ...this.fremdMotoren] : liste, v); }
    this.brandAktualisieren(roh, liste, v);
    if (this.exT > 0) {
      this.exT -= roh; const q = Math.max(0, this.exT / 0.45);
      this.exWelle.scale.setScalar(this.exR * (0.3 + (1 - q) * 1.6)); this.exWelle.material.opacity = q * q * 0.32; if (!this.exAus) this.exLicht.intensity = this.exStark * q * q;
      if (this.exT <= 0) { this.exWelle.visible = false; if (!this.exAus) this.exLicht.intensity = 0; }
    }
    this.anzeige(eig);
  }
  brennt(f) { return lichtAn(f.flags, f.insassen.length + (f.flags & FZ_ZIVIL ? 1 : 0), f.v, this.szene.dunkel, krieg()); }
  // Fahrtrichtung zeigen: Pfeil am Boden vor (rückwärts: hinter) der Wanne, dem Gelände angepasst, und im Fahr-HUD relativ zur Blickrichtung
  richtungsPfeil(f) {
    const g = this.pfeilG, hr = $('fahr-richtung'); if (!f || (f.flags & 1)) { g.visible = false; return; }   // Bit 0 = Wrack (FZ_PLATT)
    const m = FAHRZEUGE[f.art], rueck = f.v < -0.3, steht = Math.abs(f.v) <= 0.3, s = rueck ? -1 : 1, w = rueck ? f.w + Math.PI : f.w, sx = Math.sin(w), sz = Math.cos(w);
    const gr = Math.max(1, Math.min(1.8, m.b / 2.1)), ab = (m.kl ?? m.l) / 2 + (m.kv ?? 0) * s + 1.4, x = f.x + sx * ab, z = f.z + sz * ab, len = 2.9 * gr;
    const G = this.gelaende, eb = f.eb ?? 0, tg = G.tg?.nah(f.x, f.z, 15), hA = (px, pz) => (tg ? G.hoeheAn(px, pz, eb) : G.terrainAn(px, pz));   // 13.12. Tiefgarage: Rampe und Untergeschoss
    const y0 = hA(x, z), y1 = hA(x + sx * len, z + sz * len);
    g.visible = true; g.position.set(x, y0 + 0.22, z); g.rotation.set(-Math.atan2(y1 - y0, len), w, 0); g.scale.setScalar(gr);
    this.pfeilM.material.color.setHex(rueck ? 0xe8b98a : 0xd5e2cf); this.pfeilM.material.opacity = steht ? 0.2 : 0.34; this.pfeilRand.material.opacity = steht ? 0.05 : 0.1;
    if (hr) {   // oben = Blickrichtung der Kamera
      const d = this.szene.kamera.getWorldDirection(this.pfeilV ??= new THREE.Vector3()), l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l;
      const grad = Math.round(Math.atan2(sx * -fz + sz * fx, sx * fx + sz * fz) * 180 / Math.PI), kl = rueck ? 'rueck' : steht ? 'steht' : '';
      if (hr.dataset.w !== String(grad)) { hr.dataset.w = grad; hr.style.setProperty('--w', grad + 'deg'); } if (hr.className !== kl) hr.className = kl;
    }
  }
  anzeige(f) {
    this.richtungsPfeil(f);
    const h = $('fahrhud'), rz = $('rohrziel'), e = this.fahr.eigen;
    if (!!f !== !!this.hilfeAlt) {   // Tastenhilfe: im Fahrzeug die Fahrtasten
      const hi = $('hilfe'); if (f) { this.hilfeAlt = hi.innerHTML; hi.innerHTML = HILFE_FAHRT; } else { hi.innerHTML = this.hilfeAlt; this.hilfeAlt = null; }
    }
    h.hidden = !f; this.touch?.fahrModus(f && e ? { waffe: e.schuetze ? this.bordMg(f)?.name ?? WAFFEN_TURM[TURM[f.art].waffe].kurz : null, horn: BLAULICHT[f.art] ? 'Blaulicht' : TURM[f.art] ? 'Licht' : 'Radio', stufe: tempoIstMax(this.stufe, this.vmax(f)) ? 'Tempo max' : 'Tempo ' + tempoText(this.stufe, this.vmax(f)) } : null);
    if (!f || !e) { rz.hidden = true; return; }
    const text = (id, t, kl) => { const el = $(id); if (el.textContent !== t) el.textContent = t; if (kl !== undefined && el.className !== kl) el.className = kl; };
    text('fahr-name', FAHRNAME[f.art]); text('fahr-tempo', `${f.v < -0.3 ? 'R ' : ''}${Math.round(Math.abs(f.v) * 3.6)} km/h`);
    text('fahr-stufe', e.fahrer ? (tempoIstMax(this.stufe, this.vmax(f)) ? 'Stufe max' : `Stufe ${tempoText(this.stufe, this.vmax(f))}`) : '');
    const T = TURM[f.art], zusatz = [(f.flags & FZ_BLAULICHT) ? 'Blaulicht' : '', (f.flags & FZ_RADIO) ? 'Radio' : '', this.brennt(f) ? 'Licht' : ''].filter(Boolean).join(' · ');
    const mn = this.fahr.mun?.k === f.k ? this.fahr.mun : null, lad = this.kuehl > 0.05 && T.waffe === 'kanone';
    const mt = mn ? ` (${mn.bereit}/${mn.gesamt})${mn.umlad > 0 ? ` · Umladen ${mn.umlad} s` : ''}${mn.auf >= 0 ? ` · Aufmunitionieren ${mn.auf} %` : ''}${mn.gesamt <= 0 && mn.auf < 0 ? ' · Munition leer' : ''}` : '', wartet = !!mn && (mn.umlad > 0 || mn.gesamt <= 0 || (mn.bereit <= 0 && mn.gesamt > 0));
    const M = this.bordMg(f), mg = mn?.mg;   // 25.12. Bord-MG: eigener Vorrat, der Wechsel des Munitionskastens dauert
    if (M) text('fahr-waffe', `Bord-MG ${M.name} ${mg && mg.kasten <= 0 ? (mg.gesamt > 0 ? `neuer Kasten ${mg.wechsel} s` : 'leer') : 'bereit'}${mg ? ` (${M.kasten ? mg.kasten + '/' : ''}${mg.gesamt})` : ''}${mn?.auf >= 0 ? ` · Aufmunitionieren ${mn.auf} %` : ''}`, mg && mg.kasten <= 0 ? 'laedt' : 'bereit');
    else text('fahr-waffe', e.schuetze ? `${WAFFEN_TURM[T.waffe].name} ${lad ? 'lädt ' + this.kuehl.toFixed(1).replace('.', ',') + ' s' : wartet ? '' : 'bereit'}`.trim() + mt : zusatz, e.schuetze ? (lad || wartet ? 'laedt' : 'bereit') : '');
    this.ladeAnzeige(f, mn);
    text('fahr-platz', this.rolle + (f.insassen.length > 1 ? ` · ${f.insassen.length} an Bord` : ''));
    this.scheibenAnzeige(f);
    // Zielmarke: wohin das Rohr gerade zeigt (der Turm dreht langsamer als die Kamera)
    if (!e.schuetze) { rz.hidden = true; return; }
    const y0 = fahrHoehe(this.gelaende, f), mu = muendung(f, y0), b = schussBahn({ m: mu.m, d: mu.d, reichweite: M?.reichweite ?? WAFFEN_TURM[T.waffe].reichweite, kollision: this.kollision, gelaende: this.gelaende, k: f.k, zaun: 'hart' });
    const p = new THREE.Vector3(...b.punkt).project(this.szene.kamera);
    rz.hidden = p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    if (!rz.hidden) { rz.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`; rz.className = (M ? !(mg && mg.kasten <= 0) : this.kuehl <= 0) ? 'bereit' : ''; }
    this.rohrPunkt = b.punkt;
  }

  // 25.12. Kanonenmunition knapp: Pfeil, Name und Entfernung der nächsten Ladestelle; die Stellen stehen dann auch auf der Karte (marken)
  ladeAnzeige(f, mn) {
    const el = $('fahr-lade'); if (!el) return; const knapp = mn && mn.gesamt <= munMax(f.art) * MUNLKW.knapp && mn.auf < 0;
    const n = knapp ? this.fahr.lade.map(o => ({ o, d: Math.hypot(o.x - f.x, o.z - f.z) })).sort((a, b) => a.d - b.d)[0] : null;
    const s = !knapp ? '' : n ? `${pfeilZu(n.o.x - f.x, n.o.z - f.z, this.steuerung.yaw)} ${tx(n.o.name)} ${Math.round(n.d / 5) * 5} m` : tx('Taste 6: Munitions-Lkw rufen'); if (el.textContent !== s) el.textContent = s; el.hidden = !s;
  }
  marken() { const f = this.fahr.eigen, mn = f && this.fahr.mun?.k === f.k ? this.fahr.mun : null, art = mn && (this.fahr.fz.get(f.k) ?? this.fahr.autos[f.k])?.art; return mn && mn.gesamt <= munMax(art) * 0.5 ? this.fahr.lade.map(o => ({ x: o.x, z: o.z, sym: 'M', such: true })) : []; }

  // Schuss einer Turmwaffe: [k, waffe (0 Kanone, 1 Bordkanone), Mündung x, y, z, Einschlag x, y, z (cm), art]
  // halter (Doorgunner): Object3D der Waffe, an dem das Mündungsfeuer hängt; lauf = Laufrichtung (Vector3)
  schussEreignis([k, waffe, mx, my, mz, ix, iy, iz, art], halter = null, lauf = null) {
    const m = new THREE.Vector3(mx / 100, my / 100, mz / 100), fz = halter ? null : this.dar.objekt(k); if (fz && waffe < 2) { const r = this.rohrspitze(fz, m); if (r) { halter = fz.rohr; lauf = r; } } else if (fz) { if (this.mgSpitze(fz, m)) halter = fz.rohr; else halter = fz.turm; }
    const p = [ix / 100, iy / 100, iz / 100], ton = this.ton(), gross = waffe === 0, mg = waffe >= 2;   // 12.12. 2/3/4 = Koax-MG (MG3/PKT/MG4)
    this.zaehler.schuss++; this.schussArt = (this.fahr.fz.get(k) ?? this.fahr.autos[k])?.art;
    const haub = gross && istHaubitze(this.schussArt);   // 22.12. eigener, viel größerer Abschuss: client/haubitzenfeuer.mjs
    if (haub) haubitzenAbschuss(this, k, m, lauf ?? new THREE.Vector3(...p).sub(m).normalize()); else this.rohrfeuer(m, p, gross, mg, halter, lauf, fz); if (mg) this.sfx.kugelSpur('fz' + k, m, p, 0.06); else this.sfx.leuchtspur(m, p, gross ? 0.07 : 0.045);   // 20.12. MG: nur jede 3.–4. Patrone
    if (!gross && this.fahr.eigen?.k !== k) { const n = (this.spurZahl ??= new Map()); n.set(k, (n.get(k) ?? 0) + 1); if (n.get(k) % 4 === 0) this.sfx.feindSpur(m, p, true); }   // 0.95.0 Gregor: Bordwaffen anderer Fahrzeuge: jede 4. Kugel helle Leuchtspur
    if (!haub) this.effekte.staub.ausstossen(m.x, m.y, m.z, gross ? 26 : mg ? 1 : 6, { streu: gross ? 3 : 1, auf: 1.2, leben: 1.1 });
    // Turmwaffe: im eigenen Fahrzeug ohne Ort, sonst (Mitspieler, Bots) wie ein ferner Schuss – weit zu hören, mit Vorrang
    const eigen = this.fahr.eigen?.k === k, ich = this.netz?.vor, feind = !eigen && zielSeite(this.schussArt) === 'n' ? (ich && Math.hypot(p[0] - ich.x, p[2] - ich.z) < FEIND_NAH.r ? 1 : FEIND_NAH.sonst) : 0;   // 26.12. Bordwaffen der Feinde tragen weiter
    if (!eigen && !gross) this.sfx.nvStern?.(m, 1.3);   // 12.12. Nachtsicht (Kanone: kanonenfeuer → nvGrell)
    if (mg && this.waffen?.()) this.waffen().schussTon(waffe === 2 ? 'mg3' : waffe === 4 ? 'mg5' : 'pkm', m, eigen ? 0.6 : 1, false, false, undefined, feind);
    else { const fa = (this.fahr.fz.get(k) ?? this.fahr.autos[k])?.art, art2 = gross && (fa === 'pzh' || fa === 'haubitze');   // 19.12. Gregor: Haubitzen mit eigenem Abschuss (Bluezone BC0271)
      // 25.12. Gregor („Schussknall richtig dimensionieren“): Haubitze lauter und viel weiter zu hören, Maschinenkanone mit eigenem Knall; 20 mm (Marder) etwas heller als 30 mm
      ton?.spiele(art2 ? 'artillerie' : gross ? 'kanone' : 'bordkanone', m, (art2 ? 3 : gross ? 1.8 : 1.6) * (eigen ? 0.6 : 1), !gross && fa === 'marder' ? 1.14 : 1, { knall: true, eigen, feind, quelle: eigen ? 'ich' : k, weite: art2 ? HAUBITZE_WEITE : gross ? KANONE_WEITE : MK_WEITE }); }
    if (this.fahr.eigen?.k === k) this.steuerung.kick = (this.steuerung.kick ?? 0) + (gross ? 0.05 : mg ? 0.0015 : 0.008);
    const y0 = this.gelaende.terrainAn(m.x, m.z);
    if (gross && !haub) this.rauch.pool.muendung([m.x, m.y, m.z], new THREE.Vector3(...p).sub(m).normalize().toArray(), y0);   // E11: große Rauchwolke (Marder unverändert)
    if (art === 0) return;   // in die Luft
    if (gross) this.rauch.pool.einschlag(p);
    this.zaehler.einschlag++;
    if (mg) {   // 25.12. Gewehrkugeln: Einschlag, Loch, Scheiben und Klang wie bei den Handwaffen (vorher sprühten und leuchteten sie wie kleine Granaten)
      ScheibenBruch.aktiv?.schuss(m.toArray(), p); const W = this.waffen?.();
      if (art >= 1 && art <= 3) W?.einschlag({ art: ['', 'boden', 'wand', 'baum'][art], punkt: p }, new THREE.Vector3(...p).sub(m).normalize().toArray(), !eigen);
      else if (art === 4) { this.effekte.funken.ausstossen(p[0], p[1], p[2], 5, { streu: 1.6, auf: 1.2, leben: 0.25 }); ton?.kugelEinschlag(p, 'blech'); }
      return;
    }
    const r = gross ? 5 : 1.5;
    if (art !== 5) this.effekte.funken.ausstossen(p[0], p[1] + 0.3, p[2], gross ? 70 : 14, { streu: r * 1.8, auf: r * 1.6, leben: 0.6 });   // Figur: keine Funken
    this.effekte.staub.ausstossen(p[0], p[1] + 0.2, p[2], gross ? 90 : 16, { streu: r * 1.1, auf: r * 1.2, leben: 1.3 });
    this.blitzen([p[0], p[1] + 0.5, p[2]], r, gross ? 320 : 30);
    this.spurHinterlassen(m, p, art, gross);   // 13.12. Gregor: „in der Luft schweben Einschusslöcher“ – Loch nur in Boden, Haus, Baum; nie an Figuren (4 = Fahrzeug, 5 = Figur), die sich bewegen oder umfallen
    const d = m.distanceTo(new THREE.Vector3(...p));
    setTimeout(() => ton?.spiele('einschlag', p, gross ? 2.6 : 0.9, gross ? 0.75 : 1.5, gross ? { weite: 1000 } : undefined), Math.min(900, d / 340 * 1000));
  }
  // 16.12. Gregor: „die Schüsse von Puma, Marder etc. müssen sichtbare Spuren hinterlassen“ – bisher lag an Wänden nur ein winziges Bodenloch, meist unsichtbar in der Wand
  spurHinterlassen(m, p, art, gross) {
    const d = new THREE.Vector3(...p).sub(m).normalize().toArray(), S = this.mkSpuren;
    if (art === 2) { S.wand(p, d, 'wand', gross ? MK.gross : undefined); }
    else if (art === 3) { for (let i = 0; i < 3; i++) this.sfx.loch([p[0], p[1] + (Math.random() - 0.5) * 0.3, p[2]], d, false, 'baum'); }
    else if (art === 1) { if (gross) this.sfx.loch(p, [0, -1, 0], true); else S.boden(p); }   // Panzerkanone: Rußfleck und Trümmer kommen aus blitzen()
    else if (art === 4) {   // ein geparktes Auto ist beim ersten Treffer noch eine Instanz: kurz warten, bis der Server es als eigenes Objekt gemeldet hat
      const versuch = () => { let nah = null, best = 25; for (const f of this.liste ?? []) { const q = (f.x - p[0]) ** 2 + (f.z - p[2]) ** 2; if (q < best) { best = q; nah = f; } } return !!nah && S.auto(this.dar.objekt(nah.k), m, p); };
      if (!versuch()) setTimeout(versuch, 400);
    }
  }
  // Luftzündung (Puma, Skyranger): Splitter schlagen in die Wand dahinter ein, der Sprengkörper rußt sie ein; im Boden kleine Löcher
  splitterSpuren(p, d, strahlen) {
    const kol = this.sfx.einschuesse.kollision; if (!kol) return; let n = 0;
    const wandBei = (r, weit) => { const t = kol.strahl(p.x, p.z, p.x + r[0] * weit, p.z + r[2] * weit, 0, null, [p.y, p.y + r[1] * weit]); return t > 0 && t < 1 ? [p.x + r[0] * weit * t, p.y + r[1] * weit * t, p.z + r[2] * weit * t] : null; };
    const q = wandBei([d.x, d.y, d.z], 7); if (q) this.mkSpuren.wand(q, [d.x, d.y, d.z], 'russ');
    for (const r of strahlen) { if (n >= (SPAREN ? 5 : 12)) break; const w = wandBei(r, 12); if (w && w[1] > this.gelaende.terrainAn(w[0], w[2]) + 0.1) { this.sfx.loch(w, r, false, 'wand', 'putz'); n++; } }
  }
  // Zombie an einer Scheibe: [k, seite, bruch (1 = jetzt zerbrochen)] – Ton an der Scheibe, Wackeln, Warnung für die Insassen
  scheibenEreignis([k, seite, bruch]) {
    const f = this.liste.find(g => g.k === k); if (!f) return;
    const e = scheibenEcken(f.art, seite) ?? scheibenEcken(f.art, 0); if (!e) return;
    const m = [0, 1, 2].map(i => e.ecken.reduce((s, p) => s + p[i], 0) / 4), [x, z] = lokalZuWelt(f, m[2], m[0]), y = this.gelaende.terrainAn(x, z) + m[1];
    const eigen = this.fahr.eigen?.k === k, jetzt = performance.now(), v = this.ton()?.hoerer;
    if (eigen) this.klopfT = jetzt;
    this.dar.ruck(k); this.zaehler.scheibe++;
    if (bruch) { this.effekte.staub.ausstossen(x, y, z, 12, { streu: 1.2, auf: 0.6, leben: 0.6 }); this.ton()?.spiele('scheibeBruch', [x, y, z], 1.2, 1, { warnung: true }); return; }
    if (jetzt - (this.klopfTon.get(k) ?? -1e9) < 130 || (v && Math.hypot(x - v[0], z - v[2]) > KLOPF_WEITE)) return;
    this.klopfTon.set(k, jetzt); this.ton()?.spiele('scheibeSchlag', [x, y, z], 1, 0.85 + Math.random() * 0.3);
  }
  // Anzeige für die Insassen: Zustand der Scheiben, Warnung solange getrommelt wird
  scheibenAnzeige(f) {
    const el = $('fahr-glas'); if (!el) return;
    const angriff = performance.now() - this.klopfT < ANGRIFF_ZEIGEN, glas = SCHEIBEN[f.art] ? f.glas ?? 0 : 0, heil = Math.max(1, 100 - glas);
    const t = !SCHEIBEN[f.art] ? '' : angriff ? (glas >= 100 ? '⚠ Scheibe kaputt – Gas oder raus!' : `⚠ Zombies an den Scheiben! ${heil} %`) : glas >= 100 ? 'Scheibe zerbrochen' : glas ? `Scheiben ${heil} %` : '';
    const kl = angriff && t ? 'angriff' : glas >= 100 ? 'kaputt' : '';
    if (el.textContent !== t) el.textContent = t; if (el.className !== kl) el.className = kl;
  }
  // [k, art (0 plattgewalzt, 1 Unfall, 2 gesprengt und brennt, 3 von Artillerie zerstört: riesiger Feuerball), x, z (cm), alter (1/10 s, nur beim Beitritt)]
  crashEreignis([k, art, cx, cz, alter = 0]) {
    const x = cx / 100, z = cz / 100, y = this.gelaende.terrainAn(x, z) + 0.8; this.zaehler.crash++;
    if (art === 2 || art === 3) {
      const a = this.fahr.autos[k]; if (!a) return;
      const f = this.fahr.fz.get(k)?.letzter, m = FAHRZEUGE[a.art], panzer = !!TURMWURF[a.art], G = KNALL_GROSS[a.art] ?? 1;
      if (panzer) this.feuer.wrack(k, x, y - 0.8, z, f?.w ?? a.w, m.kl ?? m.l, m.b, alter / 10); else this.rauch.braende.start(k, x, y - 0.8, z, f?.w ?? a.w, m.l, m.b, alter / 10);
      if (!alter) { this.nachExplosion.push({ t: 0.12, p: [x, y, z], s: G * (art === 3 ? (panzer ? 2.6 : 1.6) : turmFliegt(a.art) ? 1.55 : panzer ? 1.15 : 0.75) }); this.dar.gesprengt(k); }
      if (!alter && turmFliegt(a.art)) this.munitionGehtHoch(x, y, z, G);   // 20.12. Gregor (Video T-80)
      if (!alter && art === 3 && panzer) for (const [t, s] of [[0.5, 1.3], [1.1, 1.0], [1.9, 0.8]]) this.nachExplosion.push({ t, p: [x + (Math.random() - 0.5) * 3, y + 0.5, z + (Math.random() - 0.5) * 3], s });   // Munition geht hoch   // kurz nach dem Granateinschlag fliegt das Fahrzeug in die Luft
      return;
    }
    if (art === 0) this.dar.walzen(k);
    this.ton()?.spiele(...(art ? ['unfall', [x, y, z], 1.1, 1] : ['autoWalzen', [x, y, z], 1.5, 0.92 + Math.random() * 0.16]));   // 26.12. überrollt: eigener Ton (vorher der Unfall mit quietschenden Reifen)
    this.effekte.staub.ausstossen(x, y, z, 30, { streu: 2.5, auf: 1.5, leben: 1 }); this.effekte.funken.ausstossen(x, y, z, 14, { streu: 3, auf: 2, leben: 0.4 });
  }
  // 20.12. Gregor (Video T-80, 0:18–0:30): Munition im Karussell geht hoch – grelle, flache Lohe, dann Feuerbälle, die aufrollen, steigen und außen schwarz werden,
  // Trümmer weit hinauf, Staubring; danach kocht die Munition noch Sekunden lang (Knistern, einzelnes Krachen). Der Turm selbst: client/turmwurf.mjs (Stichflamme, 28 m hoch, beim T-80 40 m)
  munitionGehtHoch(x, y, z, G = 1) {
    const r = (a, b) => a + Math.random() * (b - a);
    this.nachFeuer ??= [];
    for (const [t, s, dy] of [[0.25, 1.5, 0.5], [0.55, 1.25, 2.5], [0.95, 1.1, 4.5], [1.5, 0.95, 6.5], [2.2, 0.8, 8.5]]) this.nachFeuer.push({ t, p: [x + r(-3, 3) * G, y + dy * G, z + r(-3, 3) * G], s: s * G, grund: y - 1 });
    this.effekte.brocken.ausstossen(x, y + 1.2, z, Math.round(70 * G), { streu: 9 * G, auf: 17 * Math.sqrt(G), leben: 4 });
    this.effekte.funken.ausstossen(x, y + 1.2, z, Math.round(50 * G), { streu: 10 * G, auf: 12 * G, leben: 1.6 });
    this.nachKnall ??= [];
    this.nachKnall.push({ t: 0.22, p: [x, y, z], v: 2.2, h: 0.6 });   // Doppelknall
    for (let i = 0; i < 9; i++) this.nachKnall.push({ t: r(1.2, 8), p: [x, y + 1, z], v: r(0.2, 0.55), h: r(1.1, 1.7) });   // Munition kocht
  }
  explodieren(p, s = 0.75) {
    this.zaehler.explosion++; ScheibenBruch.aktiv?.druck(p, s > 1 ? 3 : 2);
    const flip = this.feuer.explosion([p[0], p[1] - 0.8, p[2]], s);   // 0.85.0 Flipbook-Explosion; solange die Bilder fehlen wie bisher
    if (!flip) { this.rauch.pool.explosion(p); this.effekte.funken.ausstossen(p[0], p[1] + 0.4, p[2], 60, { streu: 7, auf: 6, leben: 0.9 }); }
    this.blitzen([p[0], p[1] + 0.4, p[2]], 4 * Math.max(1, s), 420, flip);
    const ton = this.ton(), opt = { knall: true, weite: 500 }; ton?.spiele('einschlag', p, 2.4, 0.75, opt); ton?.spiele('einschlag', p, 1.6, 0.5, { ...opt, quelle: `t${Math.round(p[0])},${Math.round(p[2])}` });   // 0.83.0 ohne Unfallgeräusch, lauter, tiefer Nachhall
  }
  // Lichtblitz (feste Lichtquelle); ab 3 m Radius mit Feuerball, Druckwelle am Boden, Trümmern und Rußfleck
  blitzen(p, r, stark, ohneBall = false) {
    this.exT = 0.45; this.exStark = stark; this.exR = r; this.exAus = false;
    this.exLicht.color.setHex(0xffb060); this.exLicht.position.set(p[0], p[1] + 1.5, p[2]);
    if (r < 3) { this.exWelle.visible = false; return; }
    this.exWelle.position.set(p[0], this.gelaende.terrainAn(p[0], p[2]) + 0.25, p[2]); this.exWelle.visible = true;
    if (ohneBall) this.rauch.flammen.fleck([p[0], this.gelaende.terrainAn(p[0], p[2]), p[2]], r * 0.6, 0.3, this.gelaende); else this.rauch.feuerball(p, r, this.gelaende);
    this.effekte.brocken.ausstossen(p[0], p[1] + 0.2, p[2], 34, { streu: r * 1.4, auf: r * 1.3, leben: 1.2 });
  }
  // 0.58.0 Mündungsfeuer einer Turmwaffe: Feuerzunge längs des Rohrs, Stern, Rauch; Bordkanone wirft Hülsen aus
  // 0.96.0 Airburst: [x, y, z (cm), Richtung ×100]. Paket 4 (Gregor 7.12., Foto KETF): kompakte schwarzbraune Rauchkugel mit kurz glühendem Kern, sehr heller
  // weißgelber Splitterkegel nach vorn (client/splitterkegel.mjs), wo Splitter den Boden treffen, spritzt Staub auf; Funken wie bisher
  luftzEreignis([x, y, z, dx, dy, dz]) {
    const p = new THREE.Vector3(x / 100, y / 100, z / 100), d = new THREE.Vector3(dx / 100, dy / 100, dz / 100).normalize();
    this.sfx.muendungsblitz(p, 2.2, 9); this.zaehler.luftz = (this.zaehler.luftz ?? 0) + 1;
    const pool = this.rauch.pool, boden = this.gelaende.terrainAn(p.x, p.z), j = () => (Math.random() - 0.5); pool.boden = boden;
    for (let i = 0, n = pool.zahl(10); i < n; i++) {   // Rauchkugel: dicht gepackt, ≈ 2,5 m, bleibt einige Sekunden fast stehen
      const v = 0.3 + Math.random() * 0.8;
      pool.neu(ART.RUSS, p.x + j() * 0.5, p.y + j() * 0.5, p.z + j() * 0.5, d.x * v + j() * 0.6, d.y * v + j() * 0.6, d.z * v + j() * 0.6, 0.6, 1.1 + Math.random() * 0.6, 0.75 + Math.random() * 0.2, 2.2 + Math.random() * 1.6, 2.2, 0.06);
    }
    for (let i = 0; i < 3; i++) pool.neu(ART.FEUER, p.x + j() * 0.4, p.y + j() * 0.4, p.z + j() * 0.4, j(), j(), j(), 0.5, 0.9 + Math.random() * 0.3, 1, 0.15 + Math.random() * 0.12, 4);   // glühender Kern
    const strahlen = this.splitter.zerlegen([p.x, p.y, p.z], [d.x, d.y, d.z], SPAREN ? 24 : 44);
    let staub = 0; for (const r of strahlen) {   // Bodentreffer im Kegel: kleine Staubspritzer
      if (r[1] > -0.05 || staub >= (SPAREN ? 6 : 12)) continue; const t = (boden - p.y) / r[1]; if (t <= 0 || t > 30) continue;
      const bx = p.x + r[0] * t, bz = p.z + r[2] * t; staub++; this.sfx.loch([bx, this.gelaende.terrainAn(bx, bz), bz], [0, -1, 0], true);
      pool.neu(ART.STAUB, bx, this.gelaende.terrainAn(bx, bz) + 0.15, bz, r[0] * 2, 0.8 + Math.random(), r[2] * 2, 0.15, 0.6 + Math.random() * 0.5, 0.55, 1.2 + Math.random(), 2, 0.05);
    }
    this.splitterSpuren(p, d, strahlen);
    const f = this.effekte.funken;   // Funkenregen nach vorn
    f.ausstossen(p.x, p.y, p.z, SPAREN ? 8 : 18, { v: [d.x * 12, d.y * 12, d.z * 12], streu: 3.2, auf: 0.8, leben: 0.45 });
  }
  // Gregor 8.12. (Vorlage: Foto eines feuernden Kampfpanzers): Feuerball ≈ 3 m dicht vor der Mündung (innen weißgelb, außen orange, ausgefranst), dazu eine schmale
  // Feuerlanze geradeaus, die 4–5 m über den Ball hinausreicht; ≈ 0,1 s. k: Größenfaktor. Rauch und Staub kommen danach aus rauchpool.muendung().
  // 12.12. Gregor (Fotos Leopard 2 beim Schuss): Feuerball vor der Mündung viel größer – gut 8–10 m, innen weißgelb, außen orange, länger als ein Augenblick;
  // die Druckwelle wirbelt im Umkreis von 5–7 m Staub vom Boden auf (bleibt 2–3 s). Unter Nachtsicht: heller Stern, die Röhre regelt kurz herunter.
  kanonenfeuer(m, d, k = 1) {
    const pool = this.rauch.pool, c = m.clone().addScaledVector(d, 3.6 * k), j = () => Math.random() - 0.5, y0 = this.gelaende.terrainAn(m.x, m.z); pool.boden = y0;
    for (let i = 0, n = pool.zahl(16); i < n; i++) pool.neu(ART.FEUER, c.x + j() * 4.5 * k, c.y + j() * 3.6 * k, c.z + j() * 4.5 * k, d.x * 5 + j() * 5, d.y * 5 + j() * 4, d.z * 5 + j() * 5, 0.8 * k, (2.4 + Math.random() * 1.6) * k, 0.9, 0.16 + Math.random() * 0.12, 3);
    this.sfx.feuerzunge(m, d, 11 * k, 3.6 * k, { dauer: 0.16 }); this.sfx.feuerzunge(m, d, 6 * k, 5.5 * k, { dauer: 0.13 });
    this.sfx.muendungsblitz(c, 5.5 * k, 34 * k);
    this.sfx.muendungsblitz(m.clone().addScaledVector(d, 1.2), 2.4 * k, 0);
    (this.glut ??= []).push(...[[0.06, 5], [0.12, 4.2], [0.2, 3.1], [0.3, 2]].map(([t, g]) => ({ t, g: g * k, st: g * 4 * k, m: c.clone(), d: d.clone() })));   // Nachglühen ≈ 0,3 s
    // Druckwelle: Staubring am Boden unter und vor der Mündung, nach außen bis 5–7 m
    const gx = m.x - d.x * 1.5, gz = m.z - d.z * 1.5, gy = this.gelaende.terrainAn(gx, gz), st = this.effekte.staub, N = this.sparsam ? 14 : 26;
    if (m.y - gy < 6) for (let i = 0; i < N; i++) {
      const w = i / N * Math.PI * 2 + Math.random() * 0.25, v = 4.5 + Math.random() * 4, vor = Math.max(0, Math.cos(w) * d.x + Math.sin(w) * d.z) * 2;   // nach vorn etwas weiter
      pool.neu(ART.STAUB, gx + Math.cos(w) * 1.5, gy + 0.4, gz + Math.sin(w) * 1.5, Math.cos(w) * (v + vor), 0.25 + Math.random() * 0.45, Math.sin(w) * (v + vor), 1.1, 2.6 + Math.random() * 1.6, 0.62, 2.2 + Math.random() * 1.2, 1.5, 0.05);
      if (i % 3 === 0) st.ausstossen(gx + Math.cos(w) * 2, gy + 0.25, gz + Math.sin(w) * 2, 3, { v: [Math.cos(w) * 6, 0.5, Math.sin(w) * 6], streu: 0.6, auf: 0.5, leben: 1.3 });
    }
    this.sfx.nvGrell?.(c, 1);
  }
  // 22.12. Gregor: „Das Mündungsfeuer beim N-Schützenpanzer ist nicht an der richtigen Stelle“ – der Server rechnet mit festen Maßen je Fahrzeug (server/kolonne.mjs hoch/rohr), beim
  // BTR-82 0,7 m hinter der Rohrspitze. Jetzt zählt die Spitze des gezeichneten Rohrs: vorderste Eckpunkte der Netze am Knoten `rohr`, einmal je Fahrzeugart gemessen.
  // Setzt m auf die Spitze und gibt die Rohrrichtung zurück; null = kein Rohr oder unglaubwürdig weit weg (dann bleibt es beim Punkt des Servers)
  // 25.12. Mündung des Bord-MG am gezeichneten Turm (die Meldung des Servers liegt eine Netzlaufzeit zurück): setzt m, wenn das Modell eines hat
  mgSpitze(o, m) {
    const B = BORDMG[o.art]; if (!B || !o.rohr || o.platt || o.brand) return false; const R = o.rohr; R.updateWorldMatrix(true, false);
    const s = R.getWorldScale(new THREE.Vector3()), w = R.localToWorld(new THREE.Vector3(B.seit / s.x, B.hoch / s.y, B.vor / s.z)); if (w.distanceTo(m) > 4.5) return false; m.copy(w); return true;
  }
  rohrspitze(o, m) {
    if (!o.rohr || o.platt || o.brand) return null; const R = o.rohr, M = (this.spitzen ??= new Map()); R.updateWorldMatrix(true, true);
    let s = M.get(o.art);
    if (s === undefined) {
      const inv = R.matrixWorld.clone().invert(), v = new THREE.Vector3(), alle = []; let vorn = -Infinity;
      R.traverse(n => { const a = n.isMesh && n.geometry?.attributes?.position; if (!a) return; const L = inv.clone().multiply(n.matrixWorld); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(L); alle.push(v.clone()); if (v.z > vorn) vorn = v.z; } });
      s = null; if (alle.length) { const b = new THREE.Box3(); for (const q of alle) if (q.z > vorn - 0.03) b.expandByPoint(q); s = b.getCenter(new THREE.Vector3()); s.z = vorn; } M.set(o.art, s);
    }
    if (!s) return null; const w = R.localToWorld(s.clone()); if (w.distanceTo(m) > 4.5) return null;
    m.copy(w); return new THREE.Vector3(0, 0, 1).transformDirection(R.matrixWorld);
  }
  rohrfeuer(m, p, gross, mg = false, halter = null, lauf = null, fz = null) {
    const d = lauf ?? new THREE.Vector3(...p).sub(m).normalize(), sfx = this.sfx; sfx.halter = halter;
    try {
      if (gross) return void this.kanonenfeuer(m, d);
      if (mg) { sfx.muendungsblitz(m, 0.5, 7, false, d, 'mg'); this.effekte.huelsen.ausstossen(m.x - d.x * 0.9, m.y, m.z - d.z * 0.9, 1, { v: [d.z * 1.6, 0, -d.x * 1.6], streu: 0.4, auf: 1, leben: 0.9 }); return; }   // MG3/PKT: dasselbe Feuer wie an der Handwaffe
      // Maschinenkanone (30 mm): gezackte Flamme nach vorn, Feuerblätter quer an der Mündung, kleiner greller Kern, dann ein Rauchballen, der nach vorn wegzieht
      const nacht = sfx.nacht();
      const g30 = ['puma', 'skyranger', 'lynx', 'btr82'].includes(this.schussArt) ? 1.35 : 1;   // 25.12. 30 mm: größere Flamme als 20 mm
      sfx.feuerzunge(m, d, (1.7 + 0.6 * nacht) * g30, (0.62 + 0.2 * nacht) * g30, { bild: gewehrFlammen()[Math.floor(Math.random() * 3)], dauer: 0.08 });
      sfx.feuerzunge(m, d, 0.9, 0.5, { dauer: 0.1 });
      sfx.bluete(m, d, (0.75 + 0.35 * nacht) * g30, 'mg', 0.75 + 0.25 * nacht, 0.07);
      sfx.muendungsblitz(m.clone().addScaledVector(d, 0.12), 0.42 * g30, 10);
    } finally { sfx.halter = null; }
    const pool = this.rauch.pool; pool.boden = this.gelaende.terrainAn(m.x, m.z);
    for (let i = 0, n = pool.zahl(4); i < n; i++) { const v = 1.5 + Math.random() * 4; pool.neu(0, m.x + d.x * 0.4, m.y, m.z + d.z * 0.4, d.x * v + (Math.random() - 0.5) * 0.8, d.y * v + 0.2 + Math.random() * 0.4, d.z * v + (Math.random() - 0.5) * 0.8, 0.12, 0.5 + Math.random() * 0.5, 0.4, 0.8 + Math.random() * 0.8, 2, 0.4); }
    this.effekte.funken.ausstossen(m.x + d.x * 0.4, m.y, m.z + d.z * 0.4, 4, { v: [d.x * 9, d.y * 9, d.z * 9], streu: 1.2, auf: 0.4, leben: 0.12 });
    const T = fz?.turm ? fz.turm.getWorldPosition(new THREE.Vector3()) : m.clone().addScaledVector(d, -2), s = [d.z, -d.x];   // Hülsen fallen rechts am Turm heraus, nicht mitten am Rohr
    this.effekte.huelsen.ausstossen(T.x - s[0] * 0.6, T.y + 0.4, T.z - s[1] * 0.6, 1, { v: [-s[0] * 2.4, 0, -s[1] * 2.4], streu: 0.4, auf: 1.4, leben: 0.9 });
  }
  // E11: Teilchen weiterrechnen, gelöschte Brände beenden, Flackerlicht am nächsten brennenden Wrack (dieselbe Lichtquelle wie der Explosionsblitz)
  brandAktualisieren(dt, liste, v) {
    dt = Math.min(dt, 0.1);
    for (const e of this.nachExplosion) if ((e.t -= dt) <= 0) this.explodieren(e.p, e.s);
    if (this.glut?.length) { for (const e of this.glut) if ((e.t -= dt) <= 0 && !e.fertig) { e.fertig = true; this.sfx.muendungsblitz(e.m, e.g, e.st); this.sfx.feuerzunge(e.m, e.d, e.g * 1.1, e.g * 0.45); } if (this.glut.every(e => e.fertig)) this.glut.length = 0; }   // 12.12. Nachglühen des Kanonenfeuers
    this.nachExplosion = this.nachExplosion.filter(e => e.t > 0);
    haubitzenSchritt(this, dt);
    if (this.nachFeuer?.length) { for (const e of this.nachFeuer) if ((e.t -= dt) <= 0) { this.feuer.explosion(e.p, e.s, e.grund); this.blitzen(e.p, 2.5, 260, true); } this.nachFeuer = this.nachFeuer.filter(e => e.t > 0); }
    if (this.nachKnall?.length) { for (const e of this.nachKnall) if ((e.t -= dt) <= 0) this.ton()?.spiele('einschlag', e.p, e.v, e.h, { knall: true, weite: 400 }); this.nachKnall = this.nachKnall.filter(e => e.t > 0); }
    const braende = this.rauch.braende;
    for (const f of liste) {
      const b = braende.liste.get(f.k); if (!b) continue;
      if (f.flags & FZ_BRAND) { b.gesehen = true; b.x = f.x; b.z = f.z; b.w = f.w; } else if (b.gesehen) braende.stopp(f.k);   // plattgewalzt: aus
    }
    for (const f of liste) { const b = this.feuer.wracks.get(f.k); if (!b) continue; if (f.flags & FZ_BRAND) b.gesehen = true; else if (b.gesehen) this.feuer.stopp(f.k); }
    this.turmwurf.aktualisieren(dt); this.splitter.aktualisieren(dt);
    this.feuer.aktualisieren(dt, this.szene.kamera, v, this.szene.dunkel, this.szene.scene.fog, this.szene); if (this.feuer.zusatz && this.szene.nachbild) this.szene.nachbild.staub = this.feuer.zusatz.staub;
    { const ton = this.ton(); if (ton) (this.feuerTon ??= new FeuerTon(ton)).schritt(dt, v, this.feuer.haeuser); }   // 0.98.3 Knistern an brennenden Häusern
    this.rauch.pool.menge = this.effekte.staub.menge; if (this.feuer) this.feuer.menge = Math.min(1, 0.4 + 0.6 * this.effekte.staub.menge);   // 0.98.1 Rauchsäulen (mehr, dünnere Ballen) folgen der Grafikstufe
    this.rauch.aktualisieren(dt, this.szene.kamera, v, this.szene.dunkel, this.szene);
    { const q = []; this.rauch.scheine(q); this.feuer.scheine(q); nlFeuerAn.y = feuerschein(q, v.x, v.z, this.szene.dunkel, performance.now() / 1000 % 1000); }
    let l = this.rauch.licht(v.x, v.z); const g = this.feuer.licht(v.x, v.z); if (g && (!l || Math.hypot(g.x - v.x, g.z - v.z) < Math.hypot(l.x - v.x, l.z - v.z))) l = g; this.flackern += dt;
    const brand = l ? (this.feuerInnen?.() ?? 1) * l.s * (34 + 9 * Math.sin(this.flackern * 17) + 6 * Math.sin(this.flackern * 29 + 1)) : 0, L = this.exLicht;
    // 26.12.: Blitz und Feuerschein teilen sich dieses eine Licht. Früher nahm es jeder Einschlag für 0,45 s mit, auch weit weg: das Feuer nebenan ging aus und sprang wieder an
    if (this.exT > 0 && !this.exAus) { if (!l || blitzVorrang(this.exStark * (this.exT / 0.45) ** 2, Math.hypot(L.position.x - v.x, L.position.z - v.z), brand, Math.hypot(l.x - v.x, l.z - v.z))) return; this.exAus = true; }
    if (!l) { L.intensity = 0; return; }
    L.color.setHex(0xff7a28); L.position.set(l.x, l.y + 2, l.z); L.intensity = brand;
  }
}
