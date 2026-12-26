// 0.96.0 Gregor: „Bundeswehr-Stützpunkt auf dem Kaufland-Parkplatz zwischen den Planquadraten 0203, 0204, 0303 und 0304: Zelte, Verpflegungsstelle, Nachschub, wenige Wachen;
// abseits drei Panzerhaubitzen 2000, gesichert von einem Skyranger.“ Nur Spielart Krieg, Schalter truppen.stuetzpunkt (Verwaltung).
// (a) Lage: die gemeinsame Ecke der vier Planquadrate (gemeinsam/gitter.mjs), der nächste Parkplatz der Karte (welt.parken) bestimmt die Mitte und die Achse des Lagers.
// (b) Die Haubitzen feuern NUR ALS KULISSE: alle 60–120 s drei Schuss, vorher Rohr heben, nach jedem Schuss ein Stück absenken; keine Einschläge, kein Schaden.
//     0.98.8: die Batterie feuert als Salve – alle Geschütze zugleich (salveSchritt).
// (c) Ausweichen: überfliegt eine feindliche Aufklärungsdrohne (server/aufklaerung.mjs) den Stützpunkt, zurren die Haubitzen Rohr und Turm fest (Rohr waagrecht nach hinten) und
// fahren mit dem Skyranger auf Straßen in den Wald bei Pkt 0504. Zurück nach einer weiteren Drohne über dem Versteck, nach Feindkontakt oder nach WALD_S s.
// Die Fahrzeuge sind gewöhnliche Fahrzeuge des Fahrsystems (f.stuetz statt Fahrphysik, nicht fahrbar); Zelte, Küche, Kisten und Wachen zeichnet client/stuetzpunktklient.mjs.
// Server → Client: 'stz' (Lager, einmal je Aufbau/Beitritt), 'stzs' [Fahrzeug k, Schuss 1–3] (Kulissenschuss).
import { kmInselNah } from '../gemeinsam/kaufmarkt.mjs';   // Grüninseln des Parkplatzes
import { rahmen } from '../gemeinsam/karte.mjs';
import { mitteVon, pktText } from '../gemeinsam/gitter.mjs';
import { NORDOST, SEITE } from '../gemeinsam/front.mjs';
import { rohrWinkelFrei, schwenkFrei } from './rohrfrei.mjs';
import { fahrzeugFrei, turmDrehen } from '../gemeinsam/fahren.mjs';
import { FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { TURM_TEMPO, ROHR_TEMPO } from '../gemeinsam/kanone.mjs';
import { fahrNetz, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { wegeZu } from './kolonne.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';

export const SAFE_R = 18;   // Paket 4: m um die Lagermitte – zweites Safehouse
export const STUETZ = Object.freeze({
  ecke: ['0203', '0204', '0303', '0304'], wald: '0504',   // Planquadrate: gemeinsame Ecke des Lagers, Versteck der Haubitzen
  suche: 70,           // m: so weit darf der Parkplatz von der Ecke entfernt sein (sonst nächste freie Fläche)
  aufklR: 150,         // m: eine feindliche Aufklärungsdrohne so nah am Lager (waagrecht) klärt es auf
  schuesse: 3, rohrStufe: 0.1, senkTempo: 0.075,   // Schuss je Salve; rad (≈ 6°), die das Rohr nach jedem Schuss sinkt; rad/s dabei (≈ 1,3 s, sichtbar)
  // 0.99.261 Gregor 14.12.: „jedes Mal auf unterschiedlichen Höhen beginnen, immer zwischen 25 und 60°“ (0° = Rohr waagrecht) – alle drei Schuss bleiben in dem Bereich,
  // der Beginn liegt also höchstens 60°, mindestens 25° + zwei Stufen; zwei Salven nacheinander beginnen mindestens hoeheAbstand auseinander.
  // „Beim nächsten Mal soll der Turm aller PzH 20° rechts oder links drehen“ – höchstens schwenkMax von der Front weg (sonst in die andere Richtung).
  // „Immer synchron ±0,5 s“: jedes Geschütz feuert seinen Schuss mit eigenem Verzug 0…versatz s.
  rohrMin: 25 * Math.PI / 180, rohrMax: 60 * Math.PI / 180, hoeheAbstand: 5 * Math.PI / 180, schwenk: 20 * Math.PI / 180, schwenkMax: 60 * Math.PI / 180, versatz: 0.5,
  heben: 1.5, nachladen: [2.4, 3.0], senken: 3, warteMax: 10,   // s Halt nach dem Heben, s von Schuss zu Schuss (Senken eingerechnet), s bis nach der Salve wieder gesenkt, s höchstens auf ein Geschütz warten
  erste: [6, 20], pause: [16, 18],   // s bis zur ersten Salve, s Ruhe zwischen zwei Salven; 13.12. Gregor: „alle 30 s schießen“ – Heben, 3 Schuss, Senken dauern etwa 13 s, mit der Ruhe beginnt etwa alle 30 s eine Salve
  sicherung: [3, 2], ringR: 18,   // Paket 4: zwei Sicherungstrupps (3 + 2 Mann) gehen um die Batterie, Ring in m um ihre Mitte
  zurrS: 1.5, tempo: 8, abstand: 4, waldS: 180, sperre: 30,   // s Einrasten, m/s Fahrt, s Abstand der Fahrzeuge in der Kolonne, s im Wald, s Ruhe nach der Rückkehr
  feindR: 130,         // m: feindliche Soldaten, Fahrzeuge oder Spieler so nah am Versteck = Feindkontakt
  turmDreh: TURM_TEMPO, rohrDreh: ROHR_TEMPO,
});
export const PHASEN = ['aus', 'bereit', 'zurren', 'fahrt', 'wald', 'zurueck', 'einrichten'];
export const FIGUREN_WACHE = ['bw_m5', 'bw_f1', 'bw_m6'];
const frontW = () => Math.atan2(NORDOST.x, NORDOST.z);   // Blick und Schussrichtung: zum Gegner
const RICHTUNGEN = [0, 1, -1, 2, -2, 3, -3].map(i => i * STUETZ.schwenk), HOEHE_GRENZE = STUETZ.rohrMax - STUETZ.schuesse * STUETZ.rohrStufe;   // 26.12. mögliche Schussrichtungen (ab Front) und der höchste Winkel, den Häuser davor verlangen dürfen
const winkelFrei = (welt, o, w) => (schwenkFrei(welt, 'pzh', o.x, o.z, o.w, o.w, w) ? rohrWinkelFrei(welt, 'pzh', o.x, o.z, o.w, w) : Infinity);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w)), cm = v => Math.round(v * 100), mrad = w => Math.round(norm(w) * 1000);
const winkelZu = (a, z, d) => { const x = norm(z - a); return Math.abs(x) <= d ? norm(z) : norm(a + Math.sign(x) * d); };
const LKW_ARTEN = ['unimog', 'iveco'];

// ---------- Geometrie (rein, für Tests) ----------
export function polyFlaeche(p) { let a = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } return Math.abs(a) / 2; }
export function imPoly(p, x, z) {
  let c = false; const n = p.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + n - 1) % n, xi = p[2 * i], zi = p[2 * i + 1], xj = p[2 * j], zj = p[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  return c;
}
function abstandPoly(p, x, z) {
  if (imPoly(p, x, z)) return 0;
  const n = p.length / 2; let b = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], dx = p[2 * j] - ax, dz = p[2 * j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    b = Math.min(b, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return b;
}
// Schwerpunkt (liegt er nicht im Polygon, der nächste Rasterpunkt darin) und Hauptachse (Einheitsvektor der Längsrichtung)
export function polyMitte(p) {
  const n = p.length / 2; let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += p[2 * i]; mz += p[2 * i + 1]; } mx /= n; mz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < n; i++) { const dx = p[2 * i] - mx, dz = p[2 * i + 1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const w = 0.5 * Math.atan2(2 * sxz, sxx - szz), achse = { ux: Math.cos(w), uz: Math.sin(w) };
  if (!imPoly(p, mx, mz)) {
    let b = null; const xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) if (imPoly(p, x, z)) { const d = Math.hypot(x - mx, z - mz); if (!b || d < b.d) b = { x, z, d }; }
    if (b) { mx = b.x; mz = b.z; }
  }
  return { x: mx, z: mz, ...achse };
}

export class StuetzpunktSystem {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd; this.dt = 0.05; this.stand = 0; this.neuStart0();
  }
  neuStart0() { this.sicherungWeg(); this.lage = null; this.fz = []; this.phase = 'aus'; this.batterie = null; this.aufgebaut = false; this.t = 0; this.sperreBis = 0; this.zeit = 0; this.ausloeser = null; this.route = null; this.gesehen = new Set(); }
  get an() { const e = this.raum.einst; return e.spielart === 'gefecht' && !!e.truppen?.stuetzpunkt; }
  get welt() { return this.raum.welt; }
  zwischen([a, b]) { return a + this.rnd() * (b - a); }
  boden(x, z) { return this.welt.gelaende.terrainAn(x, z); }
  // ---- Paket 4 (Gregor 7.12.: „Dafür wäre es gut ein zweites Safehaus weiter n/o zu haben, z.B. Kaufland“): das Lager am Kaufland ist das zweite Safehouse.
  // Wer für die Bundeswehr fällt, steht am näheren der beiden wieder auf (server/raum.mjs neustart); im Lager steckt sich niemand an (server/ansteckung.mjs).
  get safe() { return this.aufgebaut && this.lage?.mitte ? this.lage.mitte : null; }
  imSafe(p) { const m = this.safe; return !!m && Math.hypot(p.x - m.x, p.z - m.z) < SAFE_R; }
  safePlatz(platz = 0) {
    const m = this.safe; if (!m) return null; const blick = Math.atan2(NORDOST.x, NORDOST.z);
    for (let r = 4; r < SAFE_R; r += 1.3) { const w = platz * 2.39996 + r * 0.9, x = m.x + Math.sin(w) * r, z = m.z + Math.cos(w) * r; if (this.frei(x, z, 0.7) && !this.fz.some(o => { const f = this.raum.fahr?.liste[o.k]; return f && Math.hypot(f.x - x, f.z - z) < 6; })) return { x, z, blick }; }
    return null;
  }
  frei(x, z, r) { const w = this.welt; return !(r >= 1.3 && kmInselNah(x, z, r - 1)) && !w.kollision.blockiert(x, z, r) && !((w.innen?.hausAn(x, z) ?? -1) >= 0); }
  get geschuetze() { return this.fz.filter(m => m.rolle === 'pzh'); }
  get mitfahrt() { return this.fz.find(m => m.rolle === 'mit') ?? null; }
  // ---- Paket 4 (Gregor 7.12.: „Stelle bei den PzH 2000 am Kaufland ein paar Soldaten auf, die sichern. Bewegen sollen sie sich wie die N-Soldaten im eigenen Gebiet.
  // Wenn die PzH verlegen, fahren sie mit einem Unimog mit“): zwei Sonderstreifen (server/streifen.mjs) auf einem Ring um die Geschütze; beim Verlegen sitzen sie auf
  sicherungRing(mitte) {
    const k = this.welt.kollision, innen = this.welt.innen, frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) && (innen?.hausAn(x, z) ?? -1) < 0;
    const weg = []; const n = 10;
    for (let i = 0; i < n; i++) {
      const w = i / n * 2 * Math.PI;
      for (const r of [STUETZ.ringR, STUETZ.ringR - 5, STUETZ.ringR + 6, STUETZ.ringR - 9]) { const x = mitte.x + Math.sin(w) * r, z = mitte.z + Math.cos(w) * r; if (frei(x, z)) { weg.push({ x, z, halt: i % 2 === 0, blick: w }); break; } }
    }
    return weg.length >= 5 ? weg : null;
  }
  sicherungAufstellen(mitte) {
    this.sicherungWeg(); const S = this.raum.streifen; if (!S || !mitte) return;
    const weg = this.sicherungRing(mitte); if (!weg) return;
    this.sicherung = STUETZ.sicherung.map((n, i) => S.sonder(SEITE.BW, weg, n, Math.round(i * weg.length / 2)));
  }
  sicherungWeg() { for (const s of this.sicherung ?? []) this.raum.streifen?.entfernen(s); this.sicherung = []; }
  batterieMitte(liste = this.geschuetze) { const g = liste.map(m => this.fzDe(m)).filter(f => f && !f.platt); return g.length ? { x: g.reduce((a, f) => a + f.x, 0) / g.length, z: g.reduce((a, f) => a + f.z, 0) / g.length } : null; }
  get skyranger() { return this.fz.find(m => m.rolle === 'sky') ?? null; }
  fzDe(m) { return this.raum.fahr.liste[m.k]; }

  // ---------- Lage ----------
  // { ecke, mitte, ux, uz, parkplatz (Mitte liegt auf einem Parkplatz der Karte), poly }
  lageBestimmen() {
    const w = this.welt, R = rahmen(w.meta), e = STUETZ.ecke.map(p => mitteVon(p, R));
    const ecke = { x: e.reduce((s, q) => s + q.x, 0) / e.length, z: e.reduce((s, q) => s + q.z, 0) / e.length };
    let best = null;
    for (const poly of w.parken ?? []) {
      if (poly.length < 6) continue;
      const d = abstandPoly(poly, ecke.x, ecke.z); if (d > STUETZ.suche) continue;
      if (!best || d < best.d - 1 || (Math.abs(d - best.d) <= 1 && polyFlaeche(poly) > polyFlaeche(best.poly))) best = { poly, d };
    }
    if (best) { const m = polyMitte(best.poly); return { ecke, mitte: { x: m.x, z: m.z }, ux: m.ux, uz: m.uz, parkplatz: imPoly(best.poly, m.x, m.z), poly: best.poly }; }
    // kein Parkplatz in der Nähe: nächste freie Fläche um die Ecke
    for (let r = 0; r <= 120; r += 4) for (let a = 0; a < (r ? 12 : 1); a++) {
      const x = ecke.x + Math.sin(a / 12 * Math.PI * 2) * r, z = ecke.z + Math.cos(a / 12 * Math.PI * 2) * r;
      if (this.frei(x, z, 9)) return { ecke, mitte: { x, z }, ux: Math.SQRT1_2, uz: Math.SQRT1_2, parkplatz: false, poly: null };
    }
    return { ecke, mitte: { ...ecke }, ux: Math.SQRT1_2, uz: Math.SQRT1_2, parkplatz: false, poly: null };
  }
  // lokal (u längs, v quer zur Achse) → Welt
  welt2(l, u, v) { return [l.mitte.x + l.ux * u - l.uz * v, l.mitte.z + l.uz * u + l.ux * v]; }

  // Erster freier Platz nahe (x0, z0): Spirale; ok(x, z) prüft zusätzlich (Abstand zu Bestehendem)
  platz(x0, z0, ok, max = 36) {
    for (let r = 0; r <= max; r += 2) for (let a = 0, n = r ? Math.ceil(r * 0.9) : 1; a < n; a++) {
      const x = x0 + Math.sin(a / n * Math.PI * 2) * r, z = z0 + Math.cos(a / n * Math.PI * 2) * r; if (ok(x, z)) return [x, z];
    }
    return null;
  }

  // ---------- Aufbau ----------
  aufbauen() {
    this.abbauen();
    const l = this.lage = this.lageBestimmen(), R = this.raum, fahr = R.fahr;
    const belegt = []; const nah = (x, z, r) => belegt.every(o => Math.hypot(o.x - x, o.z - z) >= o.r + r);
    const setze = (typ, u, v, r, extra = {}) => {
      const [x0, z0] = this.welt2(l, u, v), p = this.platz(x0, z0, (x, z) => nah(x, z, r) && this.frei(x, z, r), 24);
      if (!p) return null;
      const o = { typ, x: p[0], z: p[1], r, w: Math.atan2(l.ux, l.uz), ...extra }; belegt.push(o); return o;
    };
    const lager = { zelte: [], kueche: null, tische: [], kisten: [], wachen: [] };
    // Zelte in einer Reihe (das erste größer: Lagezelt)
    [[-22, -9, 1], [-13, -9, 0], [-4, -9, 0], [5, -9, 0]].forEach(([u, v, gross]) => { const o = setze('zelt', u, v, gross ? 5.2 : 4.2, { gross }); if (o) lager.zelte.push(o); });
    // Verpflegungsstelle: Feldküche und zwei Tische mit Bänken
    lager.kueche = setze('kueche', -17, 8, 2.4);
    for (const [u, v] of [[-9, 8], [-9, 13]]) { const o = setze('tisch', u, v, 2.8); if (o) lager.tische.push(o); }
    // Nachschub: Munitionskisten und Paletten bei den Lkw
    for (const [u, v, t] of [[9, 9, 'mun'], [11.5, 8, 'mun'], [9, 12, 'pal'], [12, 12, 'mun'], [10.5, 5.5, 'mun'], [7, 5.5, 'pal']]) { const o = setze('kiste', u, v, 1.4, { art: t }); if (o) lager.kisten.push(o); }
    // wenige Wachen am Rand, Blick nach außen
    for (const [u, v, i] of [[-30, 0, 0], [16, -13, 1], [18, 14, 2]]) {
      const o = setze('wache', u, v, 1, { figur: FIGUREN_WACHE[i] }); if (o) { o.blick = Math.atan2(o.x - l.mitte.x, o.z - l.mitte.z); lager.wachen.push(o); }
    }
    this.lager = lager;
    // Fahrzeuge: zwei Lkw am Nachschub; abseits drei Haubitzen und ein Skyranger
    const lkw = [];
    for (const [art, u, v] of [['unimog', 4, 12], ['iveco', -5, 15]]) {
      const f = this.lkwWaehlen(art, l.mitte); if (!f) continue;
      const [x0, z0] = this.welt2(l, u, v), p = this.platz(x0, z0, (x, z) => nah(x, z, 5) && fahrzeugFrei(this.welt.kollision, art, f.k, x, z, Math.atan2(l.ux, l.uz), false, 0, true), 26);
      if (!p) continue;
      const alt = this.welt.autos[f.k]; fahr.hinstellen(f, p[0], p[1], Math.atan2(l.ux, l.uz)); f.klasse = null;
      const b = R.behaelter?.liste.get('a' + f.k); if (b) { b.x = f.x; b.z = f.z; }
      const m = { rolle: 'lkw', k: f.k, art, slot: { x: p[0], z: p[1], w: f.w }, alt: alt && { x: alt.x, z: alt.z, w: alt.w }, bahn: null, s: 0 };
      f.stuetz = m; this.fz.push(m); lkw.push(m); belegt.push({ x: p[0], z: p[1], r: 5, fahrzeug: true });
    }
    // Haubitzen und Skyranger: nur Plätze, von denen alle vier zur Straße hinausfahren können (auch wenn die anderen stehen)
    this.sperr = belegt.filter(o => !o.fahrzeug).map(o => ({ x: o.x, z: o.z, r: o.r }));
    const start = this.startKnoten(), hin = this.erreichbar(start), plan = [], pool = art => fahr.liste.filter(g => g.art === art && g.nr !== undefined && !g.auftragPool && !g.schema && !g.platt && !g.stuetz);
    const alleFrei = () => !start || plan.every(q => this.freiWeg(q, start, 2.6, 12, [...this.sperr, ...plan.filter(o => o !== q).map(o => ({ x: o.x, z: o.z, r: 7 }))]));
    for (const [art, n, rolle] of [['pzh', 3, 'pzh'], ['skyranger', 1, 'sky']]) {
      let gebaut = 0;
      for (const f of pool(art)) {
        if (gebaut >= n) break;
        const cx = plan.reduce((a, q) => a + q.x, 0) / (plan.length || 1), cz = plan.reduce((a, q) => a + q.z, 0) / (plan.length || 1), dm = Math.hypot(l.mitte.x - cx, l.mitte.z - cz) || 1;
        // 26.12. freies Schussfeld (server/rohrfrei.mjs): erst Plätze, die in alle Richtungen frei sind, dann solche mit mindestens fünf, zuletzt drei der sieben Richtungen
        const frei7 = (x, z) => RICHTUNGEN.filter(g => winkelFrei(this.welt, { x, z, w: frontW() }, frontW() + g) <= HOEHE_GRENZE).length;
        const [x0, z0] = rolle === 'sky' && plan.length ? [cx + (l.mitte.x - cx) / dm * 14, cz + (l.mitte.z - cz) / dm * 14] : this.welt2(l, 38, (gebaut - 1) * 12);   // der Skyranger sichert die Haubitzen von der Lagerseite   // abseits des Lagers, die Haubitzen nebeneinander
        const passt = genug => this.platz(x0, z0, (x, z) => {
          if (!nah(x, z, 7) || !hin(x, z) || Math.hypot(x - l.mitte.x, z - l.mitte.z) < 24 || plan.some(o => Math.hypot(o.x - x, o.z - z) < 14) || !fahrzeugFrei(this.welt.kollision, art, f.k, x, z, frontW(), false, 0, true)) return false;
          if (genug && frei7(x, z) < genug) return false;
          const q = { x, z }; plan.push(q); const ok = alleFrei(); plan.pop(); return ok;
        }, genug ? 60 : 48);
        const p = rolle === 'pzh' ? passt(7) ?? passt(5) ?? passt(3) ?? passt(0) : passt(0);
        if (!p) break;
        plan.push({ x: p[0], z: p[1], art, rolle, f }); gebaut++; belegt.push({ x: p[0], z: p[1], r: 7, fahrzeug: true });
      }
    }
    for (const q of plan) {
      const f = q.f; if (!fahr.hinstellen(f, q.x, q.z, frontW())) continue;
      f.klasse = null; f.turm = frontW(); f.rohr = 0;
      const m = { rolle: q.rolle, k: f.k, art: q.art, slot: { x: q.x, z: q.z, w: frontW() }, bahn: null, s: 0, i: this.fz.filter(o => o.rolle === q.rolle).length, st: 'ruhe', tz: frontW(), rz: 0, n: 0, halt: 0, tw: this.zwischen(STUETZ.erste), verriegelt: false };
      f.stuetz = m; this.fz.push(m);
    }
    const mit = this.lkwWaehlen('unimog', l.mitte), bm = this.batterieMitte();   // der Unimog der Sicherung steht bei der Batterie und fährt beim Verlegen am Ende der Kolonne mit
    if (mit && bm) {
      const [x0, z0] = [bm.x + (l.mitte.x - bm.x) * 0.35, bm.z + (l.mitte.z - bm.z) * 0.35], p = this.platz(x0, z0, (x, z) => nah(x, z, 5) && hin(x, z) && fahrzeugFrei(this.welt.kollision, 'unimog', mit.k, x, z, frontW(), false, 0, true), 40);
      if (p) {
        const alt = this.welt.autos[mit.k]; fahr.hinstellen(mit, p[0], p[1], frontW()); mit.klasse = null;
        const b = R.behaelter?.liste.get('a' + mit.k); if (b) { b.x = mit.x; b.z = mit.z; }
        const m = { rolle: 'mit', k: mit.k, art: 'unimog', slot: { x: p[0], z: p[1], w: frontW() }, alt: alt && { x: alt.x, z: alt.z, w: alt.w }, bahn: null, s: 0 };
        mit.stuetz = m; this.fz.push(m); belegt.push({ x: p[0], z: p[1], r: 5, fahrzeug: true });
      }
    }
    this.sicherungAufstellen(this.batterieMitte());
    this.aufgebaut = true; this.phase = 'bereit'; this.t = 0; this.stand++;
    this.route = null; this.senden();
    return this.fz.length;
  }
  lkwWaehlen(art, p) {
    const fahr = this.raum.fahr;
    return fahr.liste.filter(g => g.art === art && g.nr === undefined && !g.platt && !g.insassen.length && !g.kolonne && !g.zivil && !g.hinterland && !g.stuetz && g.x < 1e5 && !g.schema)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      ?? fahr.liste.filter(g => g.art === art && g.nr === undefined && !g.platt && !g.insassen.length && !g.kolonne && !g.zivil && !g.hinterland && !g.stuetz && g.x < 1e5)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] ?? null;
  }
  // alles zurück: Pool-Fahrzeuge weg, Lkw an ihren alten Platz, Lager leer
  abbauen() {
    const fahr = this.raum.fahr, pool = [];
    for (const m of this.fz) {
      const f = this.fzDe(m); if (!f) continue; f.stuetz = null;
      if (m.rolle === 'lkw' || m.rolle === 'mit') { if (m.alt) { fahr.hinstellen(f, m.alt.x, m.alt.z, m.alt.w); f.klasse = FAHRKLASSE[f.art] ?? null; f.v = 0; const b = this.raum.behaelter?.liste.get('a' + f.k); if (b) { b.x = f.x; b.z = f.z; } } }
      else pool.push(f);
    }
    if (pool.length) fahr.postenZurueck(g => pool.includes(g));
    const war = this.aufgebaut; this.neuStart0(); this.lager = null;
    if (war) { this.stand++; this.senden(); }
  }
  neuStart() { this.abbauen(); }
  einstellungenGeaendert() { if (this.aufgebaut && !this.an) this.abbauen(); }

  // Straßenknoten (nicht Zufahrt), der dem Lager am nächsten liegt: dort beginnt die Route auf dem Straßennetz
  startKnoten() {
    const l = this.lage, netz = fahrNetz(this.welt);
    return netz.knoten.filter(k => !k.zufahrt && Math.hypot(k.x - l.mitte.x, k.z - l.mitte.z) < 120).sort((a, b) => Math.hypot(a.x - l.mitte.x, a.z - l.mitte.z) - Math.hypot(b.x - l.mitte.x, b.z - l.mitte.z))[0] ?? null;
  }
  // Fläche, die von der Straße (Startknoten) aus frei befahrbar ist (Flutfüllung auf dem 3-m-Raster): (x, z) → ja/nein; ohne Startknoten alles erlaubt
  erreichbar(start, r = 2.6) {
    if (!start) return () => true;
    const kol = this.welt.kollision, h = 3, l = this.lage, x0 = l.mitte.x - 110, z0 = l.mitte.z - 110, n = 74, seen = new Int8Array(n * n), q = [];
    const frei = (i, j) => { const x = x0 + i * h, z = z0 + j * h; return !kol.blockiert(x, z, r) && !((this.welt.innen?.hausAn(x, z) ?? -1) >= 0); };
    let i0 = Math.round((start.x - x0) / h), j0 = Math.round((start.z - z0) / h); if (i0 < 0 || j0 < 0 || i0 >= n || j0 >= n) return () => true;
    seen[j0 * n + i0] = 1; q.push([i0, j0]);
    for (let k = 0; k < q.length; k++) {
      const [i, j] = q[k];
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ii = i + di, jj = j + dj; if ((di || dj) && ii >= 0 && jj >= 0 && ii < n && jj < n && !seen[jj * n + ii] && frei(ii, jj)) { seen[jj * n + ii] = 1; q.push([ii, jj]); } }
    }
    return (x, z) => { const i = Math.round((x - x0) / h), j = Math.round((z - z0) / h); return i >= 0 && j >= 0 && i < n && j < n && seen[j * n + i] === 1; };
  }
  // Weg von Punkt a zu Punkt b um Häuser, Bäume und Fahrzeuge herum (A* auf einem 3-m-Raster, danach Abkürzen): Liste [x, z] oder null
  // (die Straßenknoten der Parkplätze hängen nicht am Netz, darum fahren die Haubitzen vom Standplatz erst frei bis zur Straße)
  freiWeg(a, b, r = 2.8, na = 12, scheiben = this.sperr ?? []) {
    const kol = this.welt.kollision, h = 3, ax = Math.min(a.x, b.x) - 50, az = Math.min(a.z, b.z) - 50, nx = Math.ceil((Math.abs(a.x - b.x) + 100) / h) + 1, nz = Math.ceil((Math.abs(a.z - b.z) + 100) / h) + 1;
    const stand = new Int8Array(nx * nz), pos = (i, j) => [ax + i * h, az + j * h];
    const ok = (i, j) => {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
      const n = j * nx + i; if (stand[n]) return stand[n] === 1;
      const [x, z] = pos(i, j), nah = Math.hypot(x - a.x, z - a.z) < na || Math.hypot(x - b.x, z - b.z) < 6;
      const f = nah || (!kol.blockiert(x, z, r) && !((this.welt.innen?.hausAn(x, z) ?? -1) >= 0) && scheiben.every(q => Math.hypot(q.x - x, q.z - z) >= q.r + r)); stand[n] = f ? 1 : 2; return f;
    };
    const i0 = Math.round((a.x - ax) / h), j0 = Math.round((a.z - az) / h), i1 = Math.round((b.x - ax) / h), j1 = Math.round((b.z - az) / h);
    const g = new Float64Array(nx * nz).fill(Infinity), vor = new Int32Array(nx * nz).fill(-1), zu = new Uint8Array(nx * nz), offen = [[0, j0 * nx + i0]];
    g[j0 * nx + i0] = 0; let ziel = -1;
    while (offen.length) {
      let bi = 0; for (let q = 1; q < offen.length; q++) if (offen[q][0] < offen[bi][0]) bi = q;
      const [, n] = offen.splice(bi, 1)[0]; if (zu[n]) continue; zu[n] = 1;
      const i = n % nx, j = (n - i) / nx; if (i === i1 && j === j1) { ziel = n; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (!ok(ii, jj)) continue;
        const m = jj * nx + ii, c = g[n] + (di && dj ? 1.4142 : 1); if (c < g[m]) { g[m] = c; vor[m] = n; offen.push([c + Math.hypot(ii - i1, jj - j1), m]); }
      }
    }
    if (ziel < 0) return null;
    let pfad = []; for (let n = ziel; n >= 0; n = vor[n]) { const i = n % nx; pfad.push(pos(i, (n - i) / nx)); } pfad.reverse(); pfad[0] = [a.x, a.z]; pfad[pfad.length - 1] = [b.x, b.z];
    const sicht = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let t = 2; t < d; t += 2) { const x = p[0] + (q[0] - p[0]) * t / d, z = p[1] + (q[1] - p[1]) * t / d; if (Math.hypot(x - a.x, z - a.z) < na) continue; if (kol.blockiert(x, z, r * 0.85) || scheiben.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r * 0.85)) return false; } return true; };
    const aus = [pfad[0]]; for (let i = 0; i < pfad.length - 1;) { let j = pfad.length - 1; while (j > i + 1 && !sicht(pfad[i], pfad[j])) j--; aus.push(pfad[j]); i = j; }
    return aus;
  }

  // ---------- Versteck und Route ----------
  // Versteck im Wald des Planquadrats Stuetz.wald: Standplätze der vier Fahrzeuge und die Straßenroute dorthin; null = nichts gefunden
  versteckPlanen() {
    const w = this.welt, kol = w.kollision, netz = fahrNetz(w), R = rahmen(w.meta), mt = mitteVon(STUETZ.wald, R), l = this.lage;
    const start = this.startKnoten();
    if (!start) return null;
    const { dist, vor } = wegeZu(netz, start);
    const baeume = (kol.baeume ?? []).filter(b => Math.abs(b[0] - mt.x) < 110 && Math.abs(b[1] - mt.z) < 110);
    const dicht = (x, z, r) => baeume.reduce((n, b) => n + (Math.hypot(b[0] - x, b[1] - z) < r ? 1 : 0), 0);
    const knoten = netz.knoten.filter(k => Math.abs(k.x - mt.x) < 70 && Math.abs(k.z - mt.z) < 70 && Number.isFinite(dist[k.i]) && !k.zufahrt);
    const bein = (k, x, z, art) => {   // Strecke von Knoten k zum Standplatz frei befahrbar?
      const d = Math.hypot(x - k.x, z - k.z), wi = Math.atan2(x - k.x, z - k.z);
      for (let s = 3; s <= d; s += 3) if (!fahrzeugFrei(kol, art, -1, k.x + Math.sin(wi) * s, k.z + Math.cos(wi) * s, wi)) return false;
      return fahrzeugFrei(kol, art, -1, x, z, wi, false, 0, true);
    };
    let best = null;
    for (let x = mt.x - 50; x <= mt.x + 50; x += 6) for (let z = mt.z - 50; z <= mt.z + 50; z += 6) {
      const n = dicht(x, z, 24); if (n < 5) continue;
      let k = null, dk = Infinity; for (const q of knoten) { const d = Math.hypot(q.x - x, q.z - z); if (d < dk) { dk = d; k = q; } }
      if (!k || dk > 55 || dk < 8) continue;
      const sc = n - dk * 0.12; if (best && best.sc >= sc) continue;
      if (!bein(k, x, z, 'pzh')) continue;
      best = { x, z, k, sc, dk };
    }
    if (!best) {   // Rückfall: der Straßenknoten im Planquadrat, der dem Lager am nächsten ist
      const k = knoten.sort((a, b) => dist[a.i] - dist[b.i])[0]; if (!k) return null; best = { x: k.x, z: k.z, k, sc: 0, dk: 0 };
    }
    // Straße: von start bis best.k
    const pfad = []; for (let i = best.k.i; i >= 0; i = vor[i]) { pfad.push([netz.knoten[i].x, netz.knoten[i].z]); if (i === start.i) break; }
    pfad.reverse();
    // Standplätze: fünf Plätze (Paket 4: dazu der Unimog der Sicherung) um das Versteck, 12 m auseinander, jeder mit freier Strecke vom Knoten
    const plaetze = [], wi0 = Math.atan2(best.x - best.k.x, best.z - best.k.z);
    // 23.12. nicht auf der Anfahrt parken: Der Skyranger stand auf der Straße, und die nächste Haubitze fuhr durch ihn hindurch
    const aufAnfahrt = (x, z) => pfad.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = pfad[i - 1], dx = bx - ax, dz = bz - az, q = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - q * dx, z - az - q * dz) < 4.5; });
    for (const d of [0, 14, 28, 42, 56, 70]) for (const a of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
      if (plaetze.length >= 5) break;
      const dd = Math.max(0, Math.hypot(best.x - best.k.x, best.z - best.k.z) - 6 + d - 14), wi = wi0 + a, x = best.k.x + Math.sin(wi) * dd, z = best.k.z + Math.cos(wi) * dd;
      if (plaetze.some(p => Math.hypot(p.x - x, p.z - z) < 12)) continue;
      if (dd > 0 && !bein(best.k, x, z, 'pzh')) continue;
      if (dd > 0 && aufAnfahrt(x, z)) continue;
      plaetze.push({ x, z, w: dd > 0 ? Math.atan2(x - best.k.x, z - best.k.z) : wi0 });
    }
    while (plaetze.length < 5) plaetze.push({ x: best.k.x + plaetze.length * 0.01, z: best.k.z, w: wi0 });
    return { pfad, plaetze, spot: { x: best.x, z: best.z }, knoten: best.k, start, laenge: dist[best.k.i] };
  }

  // ---------- Takt ----------
  schritt(dt) {
    this.dt = dt; this.zeit += dt;
    const R = this.raum;
    if (!this.an) { if (this.aufgebaut) this.abbauen(); return; }
    if (!this.aufgebaut) { if (R.lauf?.size) this.aufbauen(); return; }
    // zerstörte Fahrzeuge fallen aus der Gruppe
    this.t += dt;
    for (const m of this.geschuetze) { const f = this.fzDe(m); if (!f || f.platt) continue; this.geschuetzSchritt(m, f, dt); }
    if (this.phase === 'bereit') this.salveSchritt(dt);
    const sky = this.skyranger; if (sky) { const f = this.fzDe(sky); if (f && !f.platt) this.vorwaerts(sky, f, dt); }
    const mit = this.mitfahrt; if (mit) { const f = this.fzDe(mit); if (f && !f.platt) this.vorwaerts(mit, f, dt); }
    for (const m of this.geschuetze) { const f = this.fzDe(m); if (f && !f.platt) this.vorwaerts(m, f, dt); }
    const ph = this.phase;
    if (ph === 'bereit') { if (this.zeit >= this.sperreBis && this.drohnen(this.lage.mitte, STUETZ.aufklR).length && this.geschuetze.some(m => !this.fzDe(m)?.platt)) this.zurren(); }
    else if (ph === 'zurren') this.zurrenSchritt();
    else if (ph === 'fahrt') { if (this.fz.filter(m => m.bahn && m.rolle !== 'lkw' && !this.fzDe(m)?.platt).every(m => m.s >= m.bahn.lang - 0.01)) { this.phase = 'wald'; this.t = 0; if (this.mitfahrt && !this.fzDe(this.mitfahrt)?.platt) this.sicherungAufstellen(this.route.spot);   // absitzen und im Wald sichern
 this.gesehen = new Set(this.drohnen(this.route.spot, 1e9).map(d => d.nr)); this.senden(); } }
    else if (ph === 'wald') { const grund = this.rueckGrund(); if (grund) this.zurueck(grund); }
    else if (ph === 'zurueck') { if (this.fz.filter(m => m.bahn && m.rolle !== 'lkw' && !this.fzDe(m)?.platt).every(m => m.s >= m.bahn.lang - 0.01)) this.einrichten(); }
    else if (ph === 'einrichten') { if (this.geschuetze.every(m => { const f = this.fzDe(m); return !f || f.platt || (Math.abs(norm(f.turm - m.tz)) < 0.03 && Math.abs(f.rohr - m.rz) < 0.03); }) || this.t > 8) { this.phase = 'bereit'; this.t = 0; this.sperreBis = this.zeit + STUETZ.sperre; this.batterieRuhe(STUETZ.erste); this.senden(); } }
  }
  // feindliche Aufklärungsdrohnen (Seite N, nicht abgeschossen) im waagrechten Umkreis r um p
  drohnen(p, r) { return (this.raum.aufklaerung?.liste ?? []).filter(d => !d.faellt && d.seite !== SEITE.BW && Math.hypot(d.x - p.x, d.z - p.z) < r); }

  // ---------- Feuer (nur Kulisse) ----------
  geschuetzSchritt(m, f, dt) {
    // Turm und Rohr laufen dem Ziel nach (wie ein bedienter Turm: TURM_TEMPO, ROHR_TEMPO; zwischen den Schüssen einer Salve senkt sich das Rohr langsamer)
    if (m.verriegelt) { f.turm = norm(f.w); f.rohr = 0; }   // 0.98.1 Gregor: Fahrstellung = Rohr nach vorn über dem Bug (vorher nach hinten)
    else { f.turm = norm(turmDrehen(f.turm, m.tz, dt, STUETZ.turmDreh)); f.rohr = turmDrehen(f.rohr, m.rz, dt, m.rTempo ?? STUETZ.rohrDreh); }
  }
  gerichtet(m, f) { return Math.abs(norm(f.turm - m.tz)) < 0.03 && Math.abs(f.rohr - m.rz) < 0.02; }
  batterieRuhe(zeit) { this.batterie = { st: 'ruhe', tw: this.zwischen(zeit), n: 0, halt: 0, t: 0, auf: this.hoehe ?? STUETZ.rohrMax }; for (const m of this.geschuetze) { m.st = 'ruhe'; m.n = 0; m.rTempo = undefined; m.schussIn = null; } }
  // 0.99.261: Schussrichtung der nächsten Salve – erste zur Front, danach je 20° rechts oder links der vorigen (nicht weiter als schwenkMax von der Front)
  naechsteRichtung() {
    const alt = this.richtung, s = alt == null ? 1 : this.rnd() < 0.5 ? -1 : 1, weg = w => Math.abs(norm(w - frontW())), an = w => this.geschuetze.filter(m => !this.fzDe(m)?.platt && this.kannDorthin(m, w)).length;
    let w = alt == null ? frontW() : alt + s * STUETZ.schwenk; if (weg(w) > STUETZ.schwenkMax + 1e-6) w = alt - s * STUETZ.schwenk;
    // 26.12. steht dort einem Geschütz ein Haus im Weg: andere Seite, sonst die Richtung, in die die meisten schießen können
    const alle = this.geschuetze.filter(m => !this.fzDe(m)?.platt).length; let n = an(w);
    if (n < alle) for (const g of [alt == null ? null : alt - s * STUETZ.schwenk, ...RICHTUNGEN.map(g => frontW() + g)]) { if (g == null || weg(g) > STUETZ.schwenkMax + 1e-6 || (alt != null && Math.abs(norm(g - alt)) < 0.1)) continue; const k = an(g); if (k > n) { n = k; w = g; } }
    return n ? (this.richtung = norm(w)) : null;
  }
  // 26.12. kleinster freier Rohrwinkel des Geschützes m in Richtung w (gemerkt, der Platz ändert sich nicht) und ob es dorthin schießen kann
  winkelDort(m, w) { const k = Math.round(norm(w - frontW()) * 100); return (m.feld ??= new Map()).get(k) ?? m.feld.set(k, winkelFrei(this.welt, m.slot, w)).get(k); }
  kannDorthin(m, w) { return this.winkelDort(m, w) <= HOEHE_GRENZE; }
  // 0.99.261: Rohrhöhe des ersten Schusses – zufällig, anders als zuletzt; der dritte Schuss bleibt über rohrMin
  naechsteHoehe(mind = 0) {   // mind: 26.12. so hoch muss auch der letzte Schuss, damit er über die Häuser davor kommt
    const lo = Math.max(STUETZ.rohrMin, mind) + (STUETZ.schuesse - 1) * STUETZ.rohrStufe, hi = STUETZ.rohrMax; let h = lo + this.rnd() * (hi - lo);
    for (let i = 0; i < 8 && this.hoehe != null && Math.abs(h - this.hoehe) < STUETZ.hoeheAbstand; i++) h = lo + this.rnd() * (hi - lo);
    return (this.hoehe = h);
  }
  // 0.98.8 Gregor: „Die drei PzH2000 sollen gleichzeitig schießen. Schuss, Rohr etwas senken, Schuss, Rohr etwas senken, Schuss, Rohr ganz runter.“
  // Die Batterie ist EIN Takt: alle Geschütze heben gemeinsam auf den Schusswinkel, jeder der drei Schüsse fällt bei allen im selben Schritt; danach sinkt jedes Rohr
  // langsam (senkTempo) um rohrStufe, nach dem dritten ganz in die Ruhelage. Hängt ein Geschütz (gerichtet nie erreicht), feuern die anderen nach warteMax s trotzdem.
  salveSchritt(dt) {
    const B = this.batterie ?? (this.batterieRuhe(STUETZ.erste), this.batterie);
    const alleG = this.geschuetze.filter(m => { const f = this.fzDe(m); return f && !f.platt; }), reihe = B.st === 'ruhe' ? alleG : alleG.filter(m => !m.pausiert); if (!alleG.length) return; if (!reihe.length) { this.batterieRuhe(STUETZ.pause); return; }
    for (const m of reihe) if (m.schussIn != null && (m.schussIn -= dt) <= 0) { m.schussIn = null; this.schuss(m, this.fzDe(m), B.n); }   // 0.99.261 eigener Verzug je Geschütz
    B.t += dt; const da = reihe.every(m => m.schussIn == null && this.gerichtet(m, this.fzDe(m))) || B.t > STUETZ.warteMax;
    switch (B.st) {
      case 'ruhe': if ((B.tw -= dt) <= 0) {
        B.st = 'heben'; B.n = 0; B.halt = 0; B.t = 0; const w = this.naechsteRichtung(); if (w === null) { this.batterieRuhe(STUETZ.pause); break; }
        const mit = reihe.filter(m => this.kannDorthin(m, w)); B.auf = this.naechsteHoehe(Math.max(0, ...mit.map(m => this.winkelDort(m, w)))); for (const m of reihe) m.pausiert = !mit.includes(m);   // gemeinsame Schussrichtung und Höhe, je Geschütz nur ein Hauch daneben; wem ein Haus im Weg steht, der setzt aus
        for (const m of mit) { m.st = 'heben'; m.n = 0; m.tz = norm(w + (this.rnd() - 0.5) * 0.04); m.rz = B.auf; m.rTempo = undefined; m.schussIn = null; }
      } break;
      case 'heben': if (da && (B.halt += dt) >= STUETZ.heben) this.salve(reihe); break;
      case 'warten': if ((B.tw -= dt) <= 0 && da) {
        if (B.n < STUETZ.schuesse) this.salve(reihe);
        else { B.st = 'senken'; B.tw = STUETZ.senken; B.t = 0; for (const m of reihe) { m.st = 'senken'; m.rz = 0; m.tz = this.fzDe(m).w; m.rTempo = undefined; } }   // Rohr ganz runter, Turm nach vorn (Ruhelage)
      } break;
      case 'senken': if ((B.tw -= dt) <= 0 && da) this.batterieRuhe(STUETZ.pause); break;
    }
  }
  salve(reihe) {
    const B = this.batterie; B.n++; B.st = 'warten'; B.tw = this.zwischen(STUETZ.nachladen); B.t = 0;
    const verzug = reihe.map(() => this.rnd() * STUETZ.versatz), erst = Math.min(...verzug);   // der früheste schießt sofort, die anderen bis zu versatz s danach
    reihe.forEach((m, i) => { m.schussIn = null; if (verzug[i] - erst <= 1e-9) this.schuss(m, this.fzDe(m), B.n); else m.schussIn = verzug[i] - erst; });
  }
  schuss(m, f, n) {
    m.n = n; m.st = 'warten'; m.rz = Math.max(0, (this.batterie?.auf ?? STUETZ.rohrMax) - n * STUETZ.rohrStufe); m.rTempo = STUETZ.senkTempo;   // nach dem Schuss ein Stück tiefer, langsam
    this.schuesse = (this.schuesse ?? 0) + 1;
    this.raum.broadcast?.('stzs', [f.k, n]);
    this.raum.menschen?.schuss?.(f.x, f.z, 200);   // Zivilisten in der Nähe erschrecken; keine Wirkung auf Ziele
  }

  // ---------- Ausweichen ----------
  zurren() {
    const r = this.versteckPlanen(); if (!r) { this.sperreBis = this.zeit + STUETZ.sperre; return; }
    this.route = r; this.ausloeser = this.drohnen(this.lage.mitte, STUETZ.aufklR).map(d => d.nr);
    this.phase = 'zurren'; this.t = 0; this.zurrT = 0;
    this.batterie = null; for (const m of this.geschuetze) { const f = this.fzDe(m); m.st = 'ruhe'; m.schussIn = null; m.tz = norm(f?.w ?? 0); m.rz = 0; m.rTempo = undefined; }
    this.senden();
  }
  zurrenSchritt() {
    let da = true;
    for (const m of this.geschuetze) { const f = this.fzDe(m); if (!f || f.platt) continue; if (!(Math.abs(norm(f.turm - m.tz)) < 0.03 && Math.abs(f.rohr) < 0.03)) da = false; }
    if (da || this.t > 9) this.zurrT += this.dt; else this.zurrT = 0;
    if (this.zurrT < STUETZ.zurrS) return;
    for (const m of this.geschuetze) m.verriegelt = true;   // Rohr eingerastet (waagrecht nach hinten)
    this.fahrtStarten(false);
  }
  // Bahnen: von jedem Standplatz über die Straße zum Versteck (hin) oder zurück
  fahrtStarten(rueck) {
    const r = this.route, reihe = [this.skyranger, ...this.geschuetze, this.mitfahrt].filter(m => m && !this.fzDe(m)?.platt), liste = [];
    this.sicherungWeg();   // Paket 4: die Sicherung sitzt auf (ohne Unimog bleibt sie weg, bis die Batterie wieder steht)
    const lang = pts => pts.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    for (const m of reihe) {
      m.frei = (r.wege ??= {})[m.k] ??= this.freiWeg(m.slot, r.start) ?? this.freiWeg(m.slot, r.start, 2.0, 18) ?? [[m.slot.x, m.slot.z]];   // vom Standplatz frei bis zur Straße
      const f = this.fzDe(m); liste.push({ m, an: rueck ? Math.hypot(f.x - r.knoten.x, f.z - r.knoten.z) / STUETZ.tempo : lang(m.frei) / STUETZ.tempo });   // wann ist das Fahrzeug an der gemeinsamen Straße?
    }
    // wer früher an der Straße ist, fährt zuerst (und stellt sich hin: am weitesten hinten im Wald); mindestens `abstand` s zwischen zwei Fahrzeugen (kein Überlappen)
    liste.sort((p, q) => p.an - q.an); let letzte = -1e9;
    liste.forEach((e, i) => {
      const m = e.m, f = this.fzDe(m);
      if (!rueck) m.platz = r.plaetze[Math.max(0, r.plaetze.length - 1 - i)];
      const z = m.platz, hin = [...m.frei, ...r.pfad, ...(Math.hypot(z.x - r.knoten.x, z.z - r.knoten.z) > 1 ? [[z.x, z.z]] : [])];
      m.bahn = bahnVon(rueck ? [[f.x, f.z], ...hin.slice(1).reverse(), [m.slot.x, m.slot.z]] : [[f.x, f.z], ...hin.slice(1)]);
      m.s = 0; m.fahrend = true; m.wSoll = undefined; if (rueck) m.verriegelt = true;
      const ziel = Math.max(e.an, letzte + STUETZ.abstand); m.warte = ziel - e.an; letzte = ziel;
    });
    this.phase = rueck ? 'zurueck' : 'fahrt'; this.t = 0; this.senden();
  }
  // Feindkontakt, weitere Drohne über dem Versteck, Zeit
  rueckGrund() {
    const r = this.route, R = this.raum, p = r.spot;
    if (this.t >= STUETZ.waldS) return 'zeit';
    if (this.drohnen(p, STUETZ.aufklR).some(d => !this.gesehen.has(d.nr) && !this.ausloeser.includes(d.nr))) return 'drohne';
    const nah = o => Math.hypot(o.x - p.x, o.z - p.z) < STUETZ.feindR;
    if ((R.gegner?.soldaten?.(SEITE.N) ?? []).some(nah)) return 'feind';
    for (const K of R.kolonnen?.liste ?? []) if (K.seite === SEITE.N && K.glieder.some(g => !g.platt && nah(g))) return 'feind';
    for (const l of R.lauf?.values() ?? []) if (!l.unten && l.seite === SEITE.N && nah(l)) return 'feind';
    return null;
  }
  zurueck(grund) {
    this.rueckGrundLetzt = grund; this.fahrtStarten(true);
  }
  einrichten() {
    for (const m of this.fz) { m.bahn = null; m.fahrend = false; m.wSoll = m.slot.w; }
    for (const m of this.geschuetze) { m.verriegelt = false; m.tz = frontW(); m.rz = 0; }   // Rohr lösen, Turm zum Gegner
    this.sicherungAufstellen(this.batterieMitte());
    this.phase = 'einrichten'; this.t = 0; this.senden();
  }
  // Fahrt entlang der Bahn
  vorwaerts(m, f, dt) {
    if (!m.bahn) return;
    if (m.warte > 0) { m.warte -= dt; m.fahrend = false; return; }
    m.fahrend = m.s < m.bahn.lang; m.s = Math.min(m.bahn.lang, m.s + STUETZ.tempo * dt);
    if (m.s >= m.bahn.lang) m.fahrend = false;
  }
  // Aufruf aus FahrSystem.schritt statt der Fahrphysik
  fahre(f) {
    const m = f.stuetz; if (!m || f.platt) { f.v = 0; return; }
    if (m.bahn) {
      const [x, z] = bahnPunkt(m.bahn, m.s); f.x = x; f.z = z;
      if (m.fahrend || m.s < m.bahn.lang) f.w = winkelZu(f.w, bahnWinkel(m.bahn, m.s), 1.5 * this.dt);
      f.v = m.fahrend ? STUETZ.tempo : 0;
    } else {
      f.v = 0; if (m.wSoll !== undefined) f.w = winkelZu(f.w, m.wSoll, 0.8 * this.dt);
    }
    f.lenk = 0;
    if (m.verriegelt) { f.turm = norm(f.w); f.rohr = 0; }   // 0.98.1 Gregor: Fahrstellung = Rohr nach vorn über dem Bug (vorher nach hinten)
  }

  // ---------- Netz ----------
  nachricht() {
    const l = this.lage, L = this.lager, o = (a, ...ex) => a ? [cm(a.x), cm(a.z), mrad(a.w), ...ex] : null;
    if (!this.aufgebaut || !l || !L) return { n: this.stand, an: 0 };
    return { n: this.stand, an: 1, c: [cm(l.mitte.x), cm(l.mitte.z)], zelte: L.zelte.map(z => o(z, z.gross)), kueche: o(L.kueche), tische: L.tische.map(t => o(t)),
      kisten: L.kisten.map(k => o(k, k.art === 'pal' ? 1 : 0)), wachen: L.wachen.map(w => [cm(w.x), cm(w.z), mrad(w.blick), FIGUREN_WACHE.indexOf(w.figur)]),
      ph: PHASEN.indexOf(this.phase), fz: this.fz.map(m => m.k), mit: this.mitfahrt?.k ?? -1 };
  }
  pktText() { const l = this.lage; return l ? pktText(l.mitte.x, l.mitte.z, rahmen(this.welt.meta)) : ''; }
  senden() { this.raum.broadcast?.('stz', this.nachricht()); }
  beitritt(client) { client.send('stz', this.nachricht()); }
}
