// Fahrgeräusche (0.16.0): Motor (24.12. Aufnahmen in drei Stufen – Leerlauf, langsam, schnell –, zwischen denen nach Tempo übergeblendet wird; ohne Dateien erzeugt: zwei Oszillatoren
// hinter einem Tiefpass, Tonhöhe nach Tempo), Kettenrasseln der Panzer (Aufnahme zum Motor, sonst Ton „panzerFahrt“),
// Martinshorn von Polizei, Feuerwehr und Rettungswagen (Ton „martinshorn“, sonst erzeugte Zweitonfolge); schwere Fahrzeuge (Bus, Laster, Feuerwehr, Unimog) brummen tiefer. Motoren: die MOTOREN lautesten Fahrzeuge; Kette, Geäst und Horn je eine Stimme (das lauteste Fahrzeug).
// Richtung (Ton.richtKnoten): fremde Fahrzeuge klingen von ihrem Ort her, das eigene wie bisher ohne Ort.
import { FAHRKLASSE, FAHRZEUGE, KETTE, PANZERKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_BLAULICHT, FZ_ZIVIL, FZ_PLATT } from './fahrnetz.mjs';
import { SPAREN } from './sparen.mjs';

const HOERWEITE = 80, HORN_WEITE = 140;
// 24.12. Gregor: „Der Konvoi macht kein Geräusch, Motor?“ – Der Konvoi fährt im Schritt (1,4 m/s): der Motor war dafür fast stumm, es gab nur EINE Motorstimme (das lauteste Fahrzeug in
// Hörweite) und stehende Lkw ohne Insassen im Netz galten als abgestellt. Jetzt bis zu MOTOREN Stimmen; Diesel (Lkw, Panzer) sind weiter zu hören, laufen im Leerlauf mit voller
// Grundlautstärke und nageln; was die KI fährt (Kolonne, Konvoi, Nachschub), tuckert im Stand weiter (LEERLAUF_S).
export const MOTOREN = SPAREN ? 1 : 3, LEERLAUF_S = 240;
// ton: Aufnahmen (gemeinsam/toene.mjs), probe: ihr Pegel, vL/vS: Tempo (m/s), bei dem „langsam“ bzw. „schnell“ allein klingt; der Rest gehört zum erzeugten Motor
const MOTOR = {
  schwer: { ton: 'motorSchwer', probe: 2.1, vL: 3, vS: 12, weit: 160, grund: 0.7, laut: 0.2, hz: 30, jeV: 2.6, filter: 240, nagel: 0.55, zuend: 26 },
  leicht: { ton: 'motorLeicht', probe: 2.3, vL: 3, vS: 13, weit: 150, grund: 0.7, laut: 0.2, hz: 34, jeV: 2.8, filter: 270, nagel: 0.55, zuend: 28 },
  lkw: { ton: 'motorLkw', probe: 2.1, vL: 4, vS: 15, weit: 130, grund: 0.7, laut: 0.2, hz: 36, jeV: 3.4, filter: 340, nagel: 0.6, zuend: 31 },
  pkw: { ton: 'motorPkw', probe: 1.25, vL: 5, vS: 17, weit: HOERWEITE, grund: 0.45, laut: 0.11, hz: 46, jeV: 4.2, filter: 340, nagel: 0, zuend: 0 },
};
// Klangart: Kettenfahrzeuge schwer oder leicht, große Räder „lkw“ (auch BTR, Boxer, Raketenwerfer: bis 0.99.383 klangen sie wie ein Pkw), Geländewagen, Lieferwagen und Rettungswagen wie Transporter
const GROSS = { lkw: 1, bus: 1, feuerwehr: 1 };
export const motorArt = art => (KETTE[art] ? (PANZERKLASSE[art] === 'spz' ? 'leicht' : 'schwer') : art !== 'bwpkw' && (GROSS[FAHRKLASSE[art]] || PANZERKLASSE[art] || FAHRZEUGE[art]?.ziel) ? 'lkw' : 'pkw');
// Anteile der drei Aufnahmen (Leerlauf, langsam, schnell) bei der Stufe p = 0…2, gleiche Gesamtleistung; und die Stufe zum Tempo v
export const motorAnteile = p => [0, 1, 2].map(i => Math.cos(Math.min(1, Math.abs(p - i)) * Math.PI / 2));
export const motorStufe = (art, v) => { const m = MOTOR[motorArt(art)], a = Math.abs(v); return a <= m.vL ? Math.max(0, (a - 0.2) / (m.vL - 0.2)) : 1 + Math.min(1, (a - m.vL) / (m.vS - m.vL)); };
// Lautstärke 0…1 eines Motors in d Metern bei Tempo v (m/s)
export const motorLaut = (art, d, v) => { const m = MOTOR[motorArt(art)]; return Math.max(0, 1 - d / m.weit) ** 2 * (m.grund + Math.min(1, Math.abs(v) / 12) * (1 - m.grund)); };

export class FahrKlang {
  // hoehe: (x, z) => Geländehöhe
  // 21.12. boden: (x, z, eb) => Untergrund; staemme: () => liegende Stämme (gemeinsam/kollision.mjs) – beides für das Knacken über Geäst und Laub
  constructor(ton, hoehe = () => 0, boden = null, staemme = () => []) { this.boden = boden; this.staemme = staemme; this.geaest = null; this.ton = ton; this.hoehe = hoehe; this.motoren = new Map(); this.kiT = new Map(); this.kette = null; this.horn = null; this.hornEigen = null; this.wAlt = new Map(); this.tNeu = performance.now(); }
  // wie viel Geäst und Laub unter dem Fahrzeug liegt: Waldboden 1, daneben ein liegender Baum 1, sonst 0
  geaestAn(f) {
    if ((f.eb ?? 0) !== 0) return 0; if (this.boden?.(f.x, f.z) === 'wald') return 1;
    for (const s of this.staemme() ?? []) { const t = Math.max(0, Math.min(s.L, (f.x - s.x0) * s.ux + (f.z - s.z0) * s.uz)); if (Math.hypot(f.x - s.x0 - s.ux * t, f.z - s.z0 - s.uz * t) < 3) return 1; }
    return 0;
  }
  richten(k, f) { if (k && f) k.setzen([f.x, this.hoehe(f.x, f.z) + 1.2, f.z], f.eigen ? 0 : 1); }
  get motor() { return this.motoren.values().next().value ?? null; }   // erste Motorstimme (Prüfungen)
  get ctx() { return this.ton.listener.context; }
  // Dieselnageln: 1 s Schleife mit `zuend` Zündungen, jede ein kurzer Rauschstoß; ungleich laute Zylinder, sonst klingt es wie ein Summton
  nagelPuffer(zuend) {
    const c = this.ctx, k = this.nagelP ??= new Map(); if (k.has(zuend)) return k.get(zuend);
    const n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0), zyl = [1, 0.72, 0.9, 0.62, 0.97, 0.78];
    for (let i = 0; i < zuend; i++) { const a = Math.floor((i + (Math.random() - 0.5) * 0.06) / zuend * n), l = zyl[i % zyl.length]; for (let j = 0; j < n * 0.022; j++) { const q = (a + j + n) % n; d[q] += (Math.random() * 2 - 1) * l * Math.exp(-j / (n * 0.0055)); } }
    k.set(zuend, b); return b;
  }
  // die Aufnahmen eines Motors [leer, langsam, schnell, kette?] oder null (fehlen, laden noch oder „erzeugt“ gewählt)
  proben(art) { const b = this.ton.satz?.(MOTOR[motorArt(art)].ton); return b && b.length >= 3 ? b : null; }
  motorBauen(art, schluessel = 0) {
    const m = MOTOR[motorArt(art)], c = this.ctx, b = this.proben(art);
    if (b) {
      const g = c.createGain(), k = this.ton.richtKnoten(); g.gain.value = 0; g.connect(k.ein);
      // jedes Fahrzeug eine Spur anders gestimmt und an anderer Stelle begonnen – zwei gleiche Panzer nebeneinander klängen sonst wie einer mit Echo
      const eigen = 1 + ((Math.imul((typeof schluessel === 'number' ? schluessel : 7) + 1, 2654435761) >>> 0) / 2 ** 32 - 0.5) * 0.06;
      const stufen = b.slice(0, 3).map(buf => { const q = c.createBufferSource(), s = c.createGain(); q.buffer = buf; q.loop = true; s.gain.value = 0; q.connect(s); s.connect(g); q.start(0, Math.random() * buf.duration); return { q, s }; });
      return { stufen, g, k, m, eigen, p: 0 };
    }
    const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), k = this.ton.richtKnoten();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(k.ein); o1.start(); o2.start();
    let q = null; if (m.zuend) { const bp = c.createBiquadFilter(), gn = c.createGain(); q = c.createBufferSource(); q.buffer = this.nagelPuffer(m.zuend); q.loop = true; bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.6; gn.gain.value = m.nagel; q.connect(bp); bp.connect(gn); gn.connect(g); q.start(0, Math.random()); }
    return { o1, o2, f, g, k, q, m };
  }
  motorWeg(m) { try { if (m.stufen) { for (const s of m.stufen) s.q.stop(); m.k.trennen(); return; } m.o1.stop(); m.o2.stop(); m.q?.stop(); m.k.trennen(); } catch { /* egal */ } }
  // eine Stimme nachführen: Drehzahl und Filter nach Tempo, Pegel 0…1, Ort
  motorSetzen(m, f, laut) {
    if (m.stufen) {
      const c = this.ctx, v = Math.abs(f.v), jetzt = performance.now(), dt = Math.min(0.5, (jetzt - (m.t ?? jetzt)) / 1000); m.t = jetzt;
      if (dt > 0) { m.a = (m.a ?? 0) + ((v - (m.v ?? v)) / dt - (m.a ?? 0)) * Math.min(1, dt * 3); } m.v = v;   // beim Anfahren dreht der Motor hoch, beim Ausrollen fällt er ab
      const p = Math.max(0, Math.min(2, motorStufe(f.art, v) + Math.max(-0.15, Math.min(0.4, (m.a ?? 0) * 0.12)))); m.p += (p - m.p) * Math.min(1, dt * 5);
      motorAnteile(m.p).forEach((w, i) => { m.stufen[i].s.gain.setTargetAtTime(w, c.currentTime, 0.12); m.stufen[i].q.playbackRate.setTargetAtTime(m.eigen * (1 + 0.16 * Math.max(-1, Math.min(1, m.p - i))), c.currentTime, 0.15); });
      m.g.gain.setTargetAtTime(laut * m.m.probe * this.ton.faktor(m.m.ton), c.currentTime, 0.15); this.richten(m.k, f); return;
    }
    const c = this.ctx, v = f ? Math.abs(f.v) : 0, M = m.m, fr = M.hz + v * M.jeV, T = (p, w, tc) => p.setTargetAtTime(w, c.currentTime, tc);
    T(m.o1.frequency, fr, 0.1); T(m.o2.frequency, fr * 0.5, 0.1); T(m.f.frequency, M.filter + v * 28, 0.1); if (m.q) T(m.q.playbackRate, Math.min(2.6, 1 + v * 0.09), 0.2);
    T(m.g.gain, laut * M.laut * (this.ton.gruppen.umgebung ?? 1), 0.15); this.richten(m.k, f);
  }
  // KI am Steuer: ein Fahrzeug, das ohne Insassen fährt; danach läuft der Motor im Stand noch LEERLAUF_S weiter (nicht beim Wrack, nicht wenn ein Spieler ein- und ausgestiegen ist)
  laeuft(f, schluessel, jetzt) {
    if (f.flags & FZ_PLATT) { this.kiT.delete(schluessel); return false; }
    if (f.insassen.length) { this.kiT.delete(schluessel); return true; }
    if (Math.abs(f.v) >= 0.3) { this.kiT.set(schluessel, jetzt); return true; }
    if (f.flags & FZ_ZIVIL) return true;
    const t = this.kiT.get(schluessel); if (t !== undefined && jetzt - t < LEERLAUF_S * 1000) return true; this.kiT.delete(schluessel); return false;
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
    const hoerbar = []; let panzer = null, pl = 0, horn = 0, hornVon = null, ast = null, al = 0;
    // 0.99.150 Gregor 11.12.: Drehrate je Fahrzeug, damit die Ketten auch beim Drehen auf der Stelle rasseln
    const tj = performance.now(), dtw = Math.max(0.001, (tj - this.tNeu) / 1000); this.tNeu = tj;
    const wNeu = new Map();
    for (const f of liste) {
      const d = Math.hypot(f.x - hoerer.x, f.z - hoerer.z), schluessel = f.k ?? f.id ?? f.art; let dreh = 0;
      if (f.w !== undefined) { const a = this.wAlt.get(schluessel); if (a !== undefined) { let dw = f.w - a; dw -= Math.round(dw / (2 * Math.PI)) * 2 * Math.PI; dreh = Math.min(2, Math.abs(dw) / dtw); } wNeu.set(schluessel, f.w); }
      const tempo = Math.abs(f.v);
      if (f.flags & FZ_BLAULICHT) { const h = Math.max(0, 1 - d / HORN_WEITE) ** 2 * (f.eigen ? 0.55 : 1); if (h > horn) { horn = h; hornVon = f; } }
      if (!this.laeuft(f, schluessel, tj)) continue;
      const laut = motorLaut(f.art, d, tempo); if (laut > 0.0005) hoerbar.push({ f, laut, schluessel, hat: this.motoren.has(schluessel) });
      if (tempo > 0.4 && d < HOERWEITE) { const la = Math.max(0, 1 - d / HOERWEITE) ** 2 * (0.25 + 0.75 * Math.min(1, tempo / 12)) * (KETTE[f.art] ? 1 : 0.6); if (la > al) { const g = la * this.geaestAn(f); if (g > al) { al = g; ast = f; } } }
      if (KETTE[f.art]) { const lk = Math.max(0, 1 - d / HOERWEITE) ** 2 * Math.min(1, (tempo + dreh * 1.6) / 3); if (lk > pl) { pl = lk; panzer = f; } }
    }
    this.wAlt = wNeu;
    // 0.95.0 Gregor (Dauerbrummen): Motor, Kette und Horn nur laufen lassen, solange sie hörbar sind – nach 2 s Stille Oszillatoren stoppen und abhängen
    const jetzt = performance.now(), still = (name, hoerbar, abbau) => {
      if (hoerbar) { this[name + 'Stille'] = jetzt; return; }
      if (this[name] && jetzt - (this[name + 'Stille'] ??= jetzt) > 2000) abbau();
    };
    // die lautesten Motoren bekommen eine Stimme; wer schon eine hat, behält sie, bis ein anderer deutlich lauter ist (kein Umspringen in der Kolonne)
    hoerbar.sort((a, b) => b.laut * MOTOR[motorArt(b.f.art)].laut * (b.hat ? 1.3 : 1) - a.laut * MOTOR[motorArt(a.f.art)].laut * (a.hat ? 1.3 : 1)); const dran = new Map(hoerbar.slice(0, MOTOREN).map(h => [h.schluessel, h]));
    for (const [s, h] of dran) { let m = this.motoren.get(s); if (m && (m.art !== motorArt(h.f.art) || !m.stufen === !!this.proben(h.f.art))) { this.motorWeg(m); m = null; } if (!m) { m = this.motorBauen(h.f.art, s); m.art = motorArt(h.f.art); this.motoren.set(s, m); } m.stille = 0; this.motorSetzen(m, h.f, h.laut); }
    for (const [s, m] of this.motoren) if (!dran.has(s)) { m.g.gain.setTargetAtTime(0, c.currentTime, 0.15); if (jetzt - (m.stille ||= jetzt) > 900) { this.motorWeg(m); this.motoren.delete(s); } }
    still('kette', pl > 0.001, () => { this.kette?.stopp(); this.kette = null; });
    still('geaest', al > 0.001, () => { this.geaest?.stopp(); this.geaest = null; });
    still('horn', horn > 0.001, () => { this.horn?.stopp(); if (this.horn === this.hornEigen) this.hornEigen = null; this.horn = null; });
    if (panzer && pl > 0.001) {
      const kb = this.proben(panzer.art)?.[3] ?? null; if (this.kette && this.kette.buf !== kb) { this.kette.stopp(); this.kette = null; }   // ein anderer Panzer ist der lauteste, oder die Aufnahme ist jetzt geladen
      if (!this.kette) { this.kette = kb ? this.ton.schleife('panzerFahrt', { raum: true, buf: kb }) : this.ton.schleife('panzerFahrt', { raum: true }); if (this.kette) { this.kette.buf = kb; this.kette.ton = kb ? MOTOR[motorArt(panzer.art)].ton : 'panzerFahrt'; } }
      if (this.kette?.buf) this.kette.tempo(0.8 + 0.4 * Math.min(1, Math.abs(panzer.v) / 12));
    }
    this.richten(this.kette?.knoten, panzer);
    this.kette?.pegel(pl * this.ton.faktor(this.kette.ton) * 0.9, 0.25);
    if (al > 0.001 && !this.geaest) this.geaest = this.ton.schleife('fahrtGeaest', { raum: true });   // 21.12. Gregor: „das Fahren über Geäst und Laub“ – je schneller, desto lauter und dichter
    if (this.geaest) { this.richten(this.geaest.knoten, ast); this.geaest.pegel(al * this.ton.faktor('fahrtGeaest') * 1.6, 0.2); if (ast) this.geaest.tempo?.(0.85 + 0.35 * Math.min(1, Math.abs(ast.v) / 14)); }
    if (horn > 0 && !this.horn) this.horn = this.ton.schleife('martinshorn', { raum: true }) ?? (this.hornEigen ??= this.hornBauen());
    if (this.horn && this.horn !== this.hornEigen && this.hornEigen) { this.hornEigen.pegel(0); }
    this.richten(this.horn?.knoten, hornVon);
    this.horn?.pegel(horn * (this.horn === this.hornEigen ? 0.35 * gruppe : this.ton.faktor('martinshorn')), 0.2);
    if (horn <= 0 && this.horn && this.horn === this.hornEigen && this.ton.waehle('martinshorn')) this.horn = null;   // Datei inzwischen geladen: beim nächsten Mal die Datei
  }
}
