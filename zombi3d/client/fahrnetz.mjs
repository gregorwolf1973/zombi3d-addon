// Fahrzeuge im Netz (0.16.0): Zustand aller benutzten Fahrzeuge (Interpolation wie bei fremden Spielern), Vorhersage + Abgleich für das Fahrzeug, das man selbst fährt
// (gemeinsam/fahren.mjs, derselbe Schritt wie auf dem Server), Eingaben als Stücke zu 50 ms ('f'), Turmziel des Schützen ('ft'). Ohne DOM (auch in Node-Tests benutzt).
// Hängt an Netz (client/netz.mjs ruft zustand); hält die Hindernisse der Kollision auf dem Stand der Fahrzeuge (Figuren laufen um gefahrene Autos herum, Deckung).
import { WEG } from '../gemeinsam/postenpanzer.mjs';
import { fahrSchritt, turmDrehen, winkelDiff, VMAX_VORGABE, TEMPO_STUFE_MAX } from '../gemeinsam/fahren.mjs';
import { TEIL, anordnen } from '../gemeinsam/schleppen.mjs';
import { turmKreis } from '../gemeinsam/turmlage.mjs';
import { mitMassen, FAHRKLASSE, KLASSEN, TURM, wrackHoehe, WALZBAR, FAHRZEUGE, TURMWURF, turmFliegt } from '../gemeinsam/fahrzeuge.mjs';
import { TURM_TEMPO, ROHR_TEMPO } from '../gemeinsam/kanone.mjs';
import { vonCm, INTERPOLATION_MS } from '../gemeinsam/regeln.mjs';

const FLUSH_D = 0.05, SNAP_ABSTAND = 2.5, SNAP_WINKEL = 0.6, PUFFER_MS = 1500, TURM_SENDEN_MS = 66, EXTRA_MS = 500;
const von16 = s => s / 65536 * 2 * Math.PI;
const mischW = (a, b, f) => a + winkelDiff(a, b) * f;
export const FZ_PLATT = 1, FZ_BLAULICHT = 2, FZ_RADIO = 4, FZ_LICHT = 8, FZ_BRAND = 16, FZ_ZIVIL = 64, FZ_GESPERRT = 128, FZ_RUSS = 32;   // 0.99.20 nicht fahrbar (server/fahrschema.mjs)

export class FahrNetz {
  // autos = Autoliste der Welt (welt/behaelter.json); zeit = Uhr in ms (Tests)
  constructor(netz, kollision, gelaende, autos, zeit = () => performance.now()) {
    this.netz = netz; this.kollision = kollision; this.gelaende = gelaende; this.zeit = zeit;
    this.autos = mitMassen(autos ?? []).map((a, k) => ({ ...a, k, klasse: FAHRKLASSE[a.art] ?? null }));
    this.beiWeg = null;           // 0.69.1: ein Postenpanzer verschwindet wieder (Spielneustart)
    this.werte = { an: Object.fromEntries(KLASSEN.map(k => [k, true])), vmax: { ...VMAX_VORGABE }, schluessel: true, pause: { kanone: 4, mk: 0.3 } };
    this.fz = new Map();          // k → { k, art, puffer, flags, insassen, letzter }
    this.eigen = null;            // { k, sitz, fahrer, schuetze } solange ich in einem Fahrzeug sitze
    this.vor = null; this.pending = []; this.stueck = null; this.n = 0; this.fehler = 0;
    this.turm = null; this.turmT = 0;   // vorhergesagter Turm { turm, rohr } des Schützen
    netz.fahr = this;
    this.mun = null;              // 'fzmun' { k, bereit, gesamt, umlad (s), auf (%, −1 aus) } des eigenen Fahrzeugs (begrenzte Munition)
    this.lade = [];   // 25.12. 'fzlade': Ladestellen der eigenen Seite [{ x, z, name }]
    netz.ereignis.fzlade = m => { if (Array.isArray(m)) this.lade = m.map(([x, z, name]) => ({ x: x / 100, z: z / 100, name: String(name) })); };
    netz.ereignis.fzmun = m => { if (Array.isArray(m)) this.mun = { k: m[0], bereit: m[1], gesamt: m[2], umlad: m[3], auf: m[4], mg: m.length > 5 ? { kasten: m[5], gesamt: m[6], wechsel: m[7] } : null }; };   // 25.12. mg: Bord-MG (gemeinsam/bordmg.mjs)
    netz.ereignis.fzEinst = m => { if (m && typeof m === 'object') Object.assign(this.werte, m); };
  }
  senden(art, daten) { try { this.netz.raum?.send(art, daten); } catch { /* getrennt */ } }
  einsteigen(k) { this.senden('einsteigen', k); }
  aussteigen() { this.senden('aussteigen'); }
  kanone() { this.senden('kanone'); }
  bordmg() { this.senden('bordmg'); }
  schalten(was) { this.senden('fzs', was); }

  // Zustand vom Server (jeder Patch)
  zustand(st, takt) {
    const da = new Set(), ich = this.netz.id;
    st.fahrzeuge?.forEach((s, key) => {
      const k = Number(key), a = this.autos[k]; if (!a) return;
      da.add(k);
      let f = this.fz.get(k); if (!f) { f = { k, art: a.art, puffer: [], flags: 0, insassen: [] }; this.fz.set(k, f); }
      const z = { t: takt, x: vonCm(s.x), z: vonCm(s.z), w: von16(s.w), v: s.v / 100, lenk: s.lenk / 100, turm: von16(s.turm), rohr: s.rohr / 100, seq: s.seq, eb: s.eb ?? 0, teile: s.teile ?? 0 };
      f.zug = s.zug ?? 0;
      f.flags = s.flags; f.glas = s.glas ?? 0; f.seiten = s.seiten ?? 0; f.insassen = s.insassen ? s.insassen.split(',') : []; f.letzter = z;
      if (!f.puffer.length || f.puffer[f.puffer.length - 1].t !== takt) f.puffer.push(z);
      while (f.puffer.length > 2 && takt - f.puffer[0].t > PUFFER_MS) f.puffer.shift();
      const h = this.kollision.hind?.liste[k];
      if (h) { h.tw = z.turm; h.rw = z.rohr; h.eb = s.eb ?? 0; h.platt = !!(s.flags & FZ_PLATT); h.weich = (!!WALZBAR[a.art] && !(s.flags & FZ_ZIVIL)) || (h.platt && !!(s.flags & FZ_BRAND) && !!TURMWURF[a.art]); h.h = h.platt ? wrackHoehe(a.art, k, !!(s.flags & FZ_BRAND)) : FAHRZEUGE[a.art].h; if (!(this.eigen?.fahrer && this.eigen.k === k)) this.kollision.hind.versetze(k, z.x, z.z, z.w); this.kollision.setzeTurm(k, h.platt && (s.flags & FZ_BRAND) && turmFliegt(a.art) ? turmKreis(a.art, k, z.x, z.z) : null); }   // 0.96.0 gelandeter Turm = niedriges Hindernis
    });
    for (const k of [...this.fz.keys()]) if (!da.has(k)) {
      this.fz.delete(k); const a = this.autos[k]; if (a?.nr === undefined) continue;
      a.x = a.z = WEG; this.kollision.hind?.versetze(k, WEG, WEG, a.w); this.beiWeg?.(k);
    }
    // 22.12. Schleppzüge: füreinander kein Hindernis
    for (const f of this.fz.values()) { const h = this.kollision.hind?.liste[f.k]; if (h) h.partner = -1; }
    for (const f of this.fz.values()) if (f.zug) { const a = this.kollision.hind?.liste[f.k], b = this.kollision.hind?.liste[f.zug - 1]; if (a) a.partner = f.zug - 1; if (b) b.partner = f.k; }
    // sitze ich in einem?
    let meins = null;
    for (const f of this.fz.values()) { const i = f.insassen.indexOf(ich); if (i >= 0) { meins = { k: f.k, sitz: i, fahrer: i === 0, schuetze: !!TURM[f.art] && (i === 1 || (i === 0 && f.insassen.length === 1)) }; break; } }
    const war = this.eigen; this.eigen = meins;
    if (meins?.fahrer && !(war?.fahrer && war.k === meins.k)) this.fahrerWerden(this.fz.get(meins.k));
    if (!meins?.fahrer) { this.vor = null; this.pending = []; this.stueck = null; }
    if (meins?.schuetze && !this.turm) { const l = this.fz.get(meins.k).letzter; this.turm = { turm: l.turm, rohr: l.rohr }; }
    if (!meins?.schuetze) this.turm = null;
    if (meins?.fahrer) this.abgleichen(this.fz.get(meins.k));
  }
  fahrerWerden(f) {
    const l = f.letzter; this.vor = { art: f.art, k: f.k, x: l.x, z: l.z, w: l.w, v: l.v, lenk: l.lenk, eb: l.eb ?? 0, ...this.haken(f) };
    this.pending = []; this.stueck = null;
    if (l.seq >= this.n) this.n = l.seq;   // Nummern laufen über den Stand des Vorgängers hinaus weiter
  }

  // 22.12. für die Vorhersage: zieht es eine Last, hängt es selbst am Haken, ist es liegengeblieben?
  haken(f) { let schlepp = false; for (const g of this.fz.values()) if (g.zug === f.k + 1) schlepp = true; return { schlepp, gezogen: !!f.zug, liegt: !!((f.letzter?.teile ?? 0) & TEIL.LIEGT) }; }
  // Jeden Frame (Fahrer): Eingabe e = { g, l, b, st, la } sofort anwenden und in Stücken senden; ziel = { turm, rohr } (wenn ich auch den Turm bediene)
  schritt(dt, e, ziel = null) {
    if (!this.vor) return;
    dt = Math.min(dt, 0.1);
    const s = this.stueck;
    if (s && (s.g !== e.g || s.l !== e.l || s.b !== e.b || s.st !== e.st || s.la !== e.la)) this.flush();
    this.stueck ??= { g: e.g, l: e.l, b: e.b, st: e.st ?? TEMPO_STUFE_MAX, la: e.la ? 1 : 0, d: 0 };
    this.stueck.d += dt; this.stueck.ziel = ziel;
    fahrSchritt(this.vor, e, this.kollision, this.werte, this.gelaende, dt);
    this.kollision.hind?.versetze(this.vor.k, this.vor.x, this.vor.z, this.vor.w, this.vor.eb ?? 0);
    if (this.stueck.d >= FLUSH_D) this.flush();
  }
  flush() {
    const s = this.stueck; this.stueck = null;
    if (!s || s.d <= 0 || !this.netz.raum || this.netz.getrennt) return;
    const n = ++this.n, r = v => Math.round(v * 1000) / 1000;
    this.pending.push({ n, g: s.g, l: s.l, b: s.b, st: s.st, la: s.la, d: r(s.d) });
    if (this.pending.length > 80) this.pending.shift();
    const a = [n, r(s.g), r(s.l), s.b ? 1 : 0, r(s.d), s.st, s.la];
    if (s.ziel) a.push(r(s.ziel.turm), r(s.ziel.rohr));
    this.senden('f', a);
  }
  // Serverstand + unbestätigte Eingaben nachrechnen und die Vorhersage dorthin ziehen
  abgleichen(f) {
    const l = f.letzter, v = this.vor; if (!v) return;
    Object.assign(v, this.haken(f));
    this.pending = this.pending.filter(e => e.n > l.seq);
    const z = { art: v.art, k: v.k, x: l.x, z: l.z, w: l.w, v: l.v, lenk: l.lenk, eb: l.eb ?? 0, schlepp: v.schlepp, gezogen: v.gezogen, liegt: v.liegt };
    for (const e of this.pending) fahrSchritt(z, e, this.kollision, this.werte, this.gelaende);
    if (this.stueck) fahrSchritt(z, this.stueck, this.kollision, this.werte, this.gelaende, this.stueck.d);
    const fehler = Math.hypot(z.x - v.x, z.z - v.z), dw = winkelDiff(v.w, z.w); this.fehler = fehler;
    if (fehler > SNAP_ABSTAND || Math.abs(dw) > SNAP_WINKEL) Object.assign(v, z);
    else if (fehler > 0.03 || Math.abs(dw) > 0.005 || Math.abs(z.v - v.v) > 0.05) { v.x += (z.x - v.x) * 0.2; v.z += (z.z - v.z) * 0.2; v.w = mischW(v.w, z.w, 0.2); v.v += (z.v - v.v) * 0.3; v.lenk += (z.lenk - v.lenk) * 0.3; }
    v.eb = z.eb;
  }
  // Schütze: Turm sofort mitdrehen (wie der Server, höchstens TURM_TEMPO) und das Ziel senden (der Fahrer schickt es mit seinen Eingaben)
  turmSchritt(dt, ziel) {
    const t = this.turm; if (!t || !ziel) return;
    t.turm = turmDrehen(t.turm, ziel.turm, dt, TURM_TEMPO); t.rohr = turmDrehen(t.rohr, ziel.rohr, dt, ROHR_TEMPO);
    const l = this.fz.get(this.eigen.k)?.letzter; if (l && Math.abs(winkelDiff(t.turm, l.turm)) > 0.6) t.turm = mischW(t.turm, l.turm, 0.1);   // weit auseinander (Paketverlust): zum Serverwert
    const jetzt = this.zeit();
    if (!this.eigen.fahrer && jetzt - this.turmT >= TURM_SENDEN_MS) { this.turmT = jetzt; this.senden('ft', [Math.round(ziel.turm * 1000) / 1000, Math.round(ziel.rohr * 1000) / 1000]); }
  }

  // Darstellung: alle benutzten Fahrzeuge zur Darstellzeit [{ k, art, x, z, w, v, turm, rohr, flags, insassen, eigen }]; das selbst gefahrene aus der Vorhersage
  alle() {
    const rt = this.zeit() - (this.netz.versatz ?? 0) - INTERPOLATION_MS - (this.netz.verzugExtra ?? 0), aus = [];   // 0.99.13 mitwachsender Vorrat (client/netz.mjs)
    for (const f of this.fz.values()) {
      const b = f.puffer; if (!b.length) continue;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && rt <= b[i + 1].t) { a = b[i]; c = b[i + 1]; break; }
      const q = rt >= c.t ? 1 : rt <= a.t ? 0 : (rt - a.t) / (c.t - a.t), m = (u, w) => u + (w - u) * q;
      // 0.98.2 Zustände verspätet (Hauptthread belastet, z. B. beim Rennen und Nachladen der Kacheln): bis EXTRA_MS mit der letzten Geschwindigkeit weiterfahren statt stehenzubleiben
      let ex = 0, ez = 0; if (rt > c.t && b.length > 1 && Math.abs(c.v) > 0.05) { const p = b[b.length - 2], dt0 = (c.t - p.t) / 1000, ue = Math.min(rt - c.t, EXTRA_MS) / 1000; if (dt0 > 0.005) { ex = (c.x - p.x) / dt0 * ue; ez = (c.z - p.z) / dt0 * ue; if (Math.hypot(ex, ez) > Math.abs(c.v) * ue * 2 + 0.5) ex = ez = 0; } }
      const o = { k: f.k, art: f.art, x: m(a.x, c.x) + ex, z: m(a.z, c.z) + ez, w: mischW(a.w, c.w, q), v: m(a.v, c.v), lenk: m(a.lenk, c.lenk), eb: c.eb ?? 0, turm: mischW(a.turm, c.turm, q), rohr: m(a.rohr, c.rohr), flags: f.flags, glas: f.glas, seiten: f.seiten, insassen: f.insassen, eigen: this.eigen?.k === f.k, teile: c.teile ?? 0, zug: f.zug ?? 0 };
      if (o.eigen && this.vor) { o.x = this.vor.x; o.z = this.vor.z; o.w = this.vor.w; o.v = this.vor.v; o.lenk = this.vor.lenk; o.eb = this.vor.eb ?? 0; }
      if (o.eigen && this.turm) { o.turm = this.turm.turm; o.rohr = this.turm.rohr; }
      aus.push(o);
    }
    // 22.12. die Last starr an den gezeigten Zug legen (sonst klaffte die Stange um die Verzögerung der Interpolation)
    for (const o of aus) if (o.zug) { const z = aus.find(q => q.k === o.zug - 1); if (z) Object.assign(o, anordnen(z, o.art, o.w), { v: z.v }); }
    return aus;
  }
  // Lage des eigenen Fahrzeugs (oder null)
  eigenes() { return this.eigen ? this.alle().find(o => o.eigen) ?? null : null; }
  // Lage eines beliebigen Fahrzeugs: benutzt → aktueller Stand, sonst der Parkplatz
  lage(k) { const f = this.fz.get(k), a = this.autos[k]; if (f?.letzter) return this.eigen?.k === k && this.vor ? this.vor : f.letzter; return a ?? null; }   // geparkt: der Eintrag selbst (hat x, z, w; nur lesen) – 0.51.1 kein neues Objekt je Aufruf
  // Ist der Postenpanzer mit der Netzkennung nr verlassen und damit ein Fahrzeug?
  postenFrei(nr) { for (const k of this.fz.keys()) if (this.autos[k].nr === nr) return true; return false; }
  platt(k) { return !!((this.fz.get(k)?.flags ?? 0) & FZ_PLATT); }
  zivil(k) { return !!((this.fz.get(k)?.flags ?? 0) & FZ_ZIVIL); }   // Zivilauto mit Fahrer (0.32.0)
  // Fahrzeug, in das ich bei (x, z) einsteigen könnte: nächstes fahrbares im Abstand ≤ reich zur Wanne → { k, art, d, klasse }
  naechstes(x, z, reich, eb = 0) {
    let best = null;
    for (const a of this.autos) {
      if ((this.fz.get(a.k)?.letzter?.eb ?? 0) !== eb || !a.klasse || !this.werte.an[a.klasse] || this.platt(a.k) || this.zivil(a.k) || ((this.fz.get(a.k)?.flags ?? 0) & FZ_GESPERRT)) continue;   // 0.99.20 gesperrt: kein „E“ (Gregor: Panzer an den Straßen, E angezeigt, Einsteigen geht nicht)
      const p = this.fz.get(a.k)?.letzter ? this.lage(a.k) : a; if (Math.abs(p.x - x) > 12 || Math.abs(p.z - z) > 12) continue;   // geparkt: die Daten selbst (0.51.1: kein neues Objekt je Auto und Bild)
      const ux = Math.sin(p.w), uz = Math.cos(p.w), dx = x - p.x - ux * a.kv, dz = z - p.z - uz * a.kv;
      const d = Math.hypot(Math.max(Math.abs(dx * ux + dz * uz) - a.kl / 2, 0), Math.max(Math.abs(dx * uz - dz * ux) - a.b / 2, 0));
      if (d <= reich && (!best || d < best.d)) best = { k: a.k, art: a.art, klasse: a.klasse, d, x: p.x, z: p.z };
    }
    return best;
  }
}
