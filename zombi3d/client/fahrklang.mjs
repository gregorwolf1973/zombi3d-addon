// Fahrgeräusche (0.16.0): Motor (erzeugt: zwei Oszillatoren hinter einem Tiefpass, Tonhöhe nach Tempo), Kettenrasseln der Panzer (Ton „panzerFahrt“, wenn die Datei da ist),
// Martinshorn von Polizei, Feuerwehr und Rettungswagen (Ton „martinshorn“, sonst erzeugte Zweitonfolge); schwere Fahrzeuge (Bus, Laster, Feuerwehr, Unimog) brummen tiefer. Je eine Stimme: das lauteste Fahrzeug in Hörweite zählt.
// Richtung (Ton.richtKnoten): fremde Fahrzeuge klingen von ihrem Ort her, das eigene wie bisher ohne Ort.
import { FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_BLAULICHT, FZ_ZIVIL } from './fahrnetz.mjs';

const HOERWEITE = 80, HORN_WEITE = 140;
const SCHWER = { lkw: 1, laster: 1, bus: 1, feuerwehr: 1 };

export class FahrKlang {
  // hoehe: (x, z) => Geländehöhe
  // 21.12. boden: (x, z, eb) => Untergrund; staemme: () => liegende Stämme (gemeinsam/kollision.mjs) – beides für das Knacken über Geäst und Laub
  constructor(ton, hoehe = () => 0, boden = null, staemme = () => []) { this.boden = boden; this.staemme = staemme; this.geaest = null; this.ton = ton; this.hoehe = hoehe; this.motor = null; this.kette = null; this.horn = null; this.hornEigen = null; this.wAlt = new Map(); this.tNeu = performance.now(); }
  // wie viel Geäst und Laub unter dem Fahrzeug liegt: Waldboden 1, daneben ein liegender Baum 1, sonst 0
  geaestAn(f) {
    if ((f.eb ?? 0) !== 0) return 0; if (this.boden?.(f.x, f.z) === 'wald') return 1;
    for (const s of this.staemme() ?? []) { const t = Math.max(0, Math.min(s.L, (f.x - s.x0) * s.ux + (f.z - s.z0) * s.uz)); if (Math.hypot(f.x - s.x0 - s.ux * t, f.z - s.z0 - s.uz * t) < 3) return 1; }
    return 0;
  }
  richten(k, f) { if (k && f) k.setzen([f.x, this.hoehe(f.x, f.z) + 1.2, f.z], f.eigen ? 0 : 1); }
  get ctx() { return this.ton.listener.context; }
  motorBauen() {
    const c = this.ctx, o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), k = this.ton.richtKnoten();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(k.ein); o1.start(); o2.start();
    return { o1, o2, f, g, k };
  }
  // erzeugtes Martinshorn (a′ – d″ im Wechsel), falls die Datei fehlt
  hornBauen() {
    const c = this.ctx, n = Math.floor(c.sampleRate * 1.4), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / c.sampleRate, fr = t < 0.7 ? 440 : 587, p = 2 * Math.PI * fr * t; d[i] = (Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.25 * Math.sin(3 * p)) * 0.3 * Math.min(1, Math.min(t % 0.7, 0.7 - (t % 0.7)) * 40); }
    const q = c.createBufferSource(), g = c.createGain(), k = this.ton.richtKnoten(); q.buffer = b; q.loop = true; g.gain.value = 0; q.connect(g); g.connect(k.ein); q.start();
    return { g, knoten: k, ort: (p, anteil) => k.setzen(p, anteil), pegel: (v, tc = 0.3) => g.gain.setTargetAtTime(Math.max(0, v), c.currentTime, tc), stopp: () => { try { q.stop(); k.trennen(); } catch { /* egal */ } } };
  }
  // liste: FahrNetz.alle(); hoerer: { x, z }
  aktualisieren(liste, hoerer) {
    if (!this.ton.bereit) return;
    const c = this.ctx, gruppe = this.ton.gruppen.umgebung ?? 1;
    let best = null, bl = 0, panzer = null, pl = 0, horn = 0, hornVon = null, ast = null, al = 0;
    // 0.99.150 Gregor 11.12.: Drehrate je Fahrzeug, damit die Ketten auch beim Drehen auf der Stelle rasseln
    const tj = performance.now(), dtw = Math.max(0.001, (tj - this.tNeu) / 1000); this.tNeu = tj;
    const wNeu = new Map();
    for (const f of liste) {
      const d = Math.hypot(f.x - hoerer.x, f.z - hoerer.z), schluessel = f.k ?? f.id ?? f.art; let dreh = 0;
      if (f.w !== undefined) { const a = this.wAlt.get(schluessel); if (a !== undefined) { let dw = f.w - a; dw -= Math.round(dw / (2 * Math.PI)) * 2 * Math.PI; dreh = Math.min(2, Math.abs(dw) / dtw); } wNeu.set(schluessel, f.w); }
      const tempo = Math.abs(f.v);
      if (f.flags & FZ_BLAULICHT) { const h = Math.max(0, 1 - d / HORN_WEITE) ** 2 * (f.eigen ? 0.55 : 1); if (h > horn) { horn = h; hornVon = f; } }
      if (!f.insassen.length && !(f.flags & FZ_ZIVIL) && tempo < 0.3) continue;
      const laut = Math.max(0, 1 - d / HOERWEITE) ** 2 * (0.45 + Math.min(1, tempo / 12) * 0.55);
      if (laut > bl) { bl = laut; best = f; }
      if (tempo > 0.4 && d < HOERWEITE) { const la = Math.max(0, 1 - d / HOERWEITE) ** 2 * (0.25 + 0.75 * Math.min(1, tempo / 12)) * (FAHRKLASSE[f.art] === 'panzer' ? 1 : 0.6); if (la > al) { const g = la * this.geaestAn(f); if (g > al) { al = g; ast = f; } } }
      if (FAHRKLASSE[f.art] === 'panzer') { const lk = Math.max(0, 1 - d / HOERWEITE) ** 2 * Math.min(1, (tempo + dreh * 1.6) / 3); if (lk > pl) { pl = lk; panzer = f; } }
    }
    this.wAlt = wNeu;
    // 0.95.0 Gregor (Dauerbrummen): Motor, Kette und Horn nur laufen lassen, solange sie hörbar sind – nach 2 s Stille Oszillatoren stoppen und abhängen
    const jetzt = performance.now(), still = (name, hoerbar, abbau) => {
      if (hoerbar) { this[name + 'Stille'] = jetzt; return; }
      if (this[name] && jetzt - (this[name + 'Stille'] ??= jetzt) > 2000) abbau();
    };
    still('motor', !!best, () => { try { this.motor.o1.stop(); this.motor.o2.stop(); this.motor.k.trennen(); } catch { /* egal */ } this.motor = null; });
    still('kette', pl > 0.001, () => { this.kette?.stopp(); this.kette = null; });
    still('geaest', al > 0.001, () => { this.geaest?.stopp(); this.geaest = null; });
    still('horn', horn > 0.001, () => { this.horn?.stopp(); if (this.horn === this.hornEigen) this.hornEigen = null; this.horn = null; });
    if (best && !this.motor) this.motor = this.motorBauen();
    if (this.motor) {
      const m = this.motor, tempo = best ? Math.abs(best.v) : 0, p = best && FAHRKLASSE[best.art] === 'panzer', s = best && SCHWER[FAHRKLASSE[best.art]], fr = (p ? 30 : s ? 36 : 46) + tempo * (p ? 2.6 : s ? 3.4 : 4.2);
      m.o1.frequency.setTargetAtTime(fr, c.currentTime, 0.1); m.o2.frequency.setTargetAtTime(fr * 0.5, c.currentTime, 0.1); m.f.frequency.setTargetAtTime((p ? 240 : 340) + tempo * 28, c.currentTime, 0.1);
      m.g.gain.setTargetAtTime(bl * (p ? 0.2 : 0.11) * gruppe, c.currentTime, 0.15);
      this.richten(m.k, best);
    }
    if (panzer && pl > 0.001 && !this.kette) this.kette = this.ton.schleife('panzerFahrt', { raum: true });
    this.richten(this.kette?.knoten, panzer);
    this.kette?.pegel(pl * this.ton.faktor('panzerFahrt') * 0.9, 0.25);
    if (al > 0.001 && !this.geaest) this.geaest = this.ton.schleife('fahrtGeaest', { raum: true });   // 21.12. Gregor: „das Fahren über Geäst und Laub“ – je schneller, desto lauter und dichter
    if (this.geaest) { this.richten(this.geaest.knoten, ast); this.geaest.pegel(al * this.ton.faktor('fahrtGeaest') * 1.6, 0.2); if (ast) this.geaest.tempo?.(0.85 + 0.35 * Math.min(1, Math.abs(ast.v) / 14)); }
    if (horn > 0 && !this.horn) this.horn = this.ton.schleife('martinshorn', { raum: true }) ?? (this.hornEigen ??= this.hornBauen());
    if (this.horn && this.horn !== this.hornEigen && this.hornEigen) { this.hornEigen.pegel(0); }
    this.richten(this.horn?.knoten, hornVon);
    this.horn?.pegel(horn * (this.horn === this.hornEigen ? 0.35 * gruppe : this.ton.faktor('martinshorn')), 0.2);
    if (horn <= 0 && this.horn && this.horn === this.hornEigen && this.ton.waehle('martinshorn')) this.horn = null;   // Datei inzwischen geladen: beim nächsten Mal die Datei
  }
}
