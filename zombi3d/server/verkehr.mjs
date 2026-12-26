// Zivilverkehr (0.32.0; Kern aus dem 2D-Vorbild zombies-addon/zombies/server/verkehr.mjs, ohne Unfälle): Zu Spielbeginn fahren ein paar Zivilautos mit Fahrer auf den
// Straßen beim Startplatz. Es sind gewöhnliche Fahrzeuge des Fahrsystems (die am weitesten entfernt geparkten Zivilautos werden dorthin geholt) – Modelle, Kollision,
// Licht, Überfahren von Zombies und Scheiben (steht das Auto, trommeln Zombies, server/ki_auto.mjs) gelten wie sonst. Gefahren wird auf einer Bahn aus dem Fahrnetz
// (server/strassennetz.mjs) auf der rechten Seite; vor Häusern, Bäumen, Fahrzeugen, Spielern und Menschen wird gehalten. Spieler können sie nicht übernehmen oder
// zerstören, solange der Fahrer darin sitzt. 0.66.0: Die Insassen halten manchmal an und laufen weg, das leere Auto darf jeder fahren. Bricht eine Scheibe und beißt ein Zombie den Fahrer, wird er herausgezogen (server/menschen.mjs) und das Auto bleibt stehen.
import { fahrNetz, naechsterKnoten, route, bahnVon, bahnPunkt, bahnWinkel, versatz, spur } from './strassennetz.mjs';
import { fahrzeugFrei, winkelDiff } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, WEICH, lokalZuWelt, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { KRIM_ARTEN, KRIM_MISCHUNG } from '../gemeinsam/krimautos.mjs';

export const KAMPF_VOR = 230;   // 0.76.0 Krieg: kein Zivilverkehr jenseits der Demarkationslinie und bis so viele m davor (Kampfgebiet); 0.97.0 Gregor: 230 statt 400, die Polizeisperren stehen bei 200 m (server/hinterland.mjs), davor wenden die Zivilautos

export const REISE = 8, KURVE = 3.5, FLUCHT = 11;   // m/s
const BESCHL = 3, BREMS = 6, QUER_TEMPO = 1.2, DREH = 2, WENDE_DREH = 1.1;
export const NACHSCHUB_SUCHE = Object.freeze({ je: 4, takt: 0.3, runde: 60, pause: 20, pauseMax: 160 });   // Stellen je Durchgang, s zwischen zwei Versuchen, Versuche je Runde, s Pause nach einer erfolglosen Runde (verdoppelt sich)
const PRUEF_TAKT = 0.1, VORAUS_SCHRITT = 1.5, ABSTAND = 2, PERSON_RAND = 0.7;
const STEHT_NEU = 4, STEHT_VERSETZEN = 25, VERSETZ_WEIT = 70, PAUSE = [6, 20], SCHRECK = [1, 3];
const START_MIN = 22, START_MAX = 130, FEHL_MAX = 6;
const AUSWEICH_AB = 12, ZURUECK_NACH = 2, ZURUECK_WEG = 8, ZURUECK_TEMPO = 2;   // m, s: Spur wechseln; festgefahren erst ein Stück zurücksetzen
// 0.66.0 verlassene Autos: Zombies näher als ANGST_NAH m → einmal gewürfelt (Einstellung in %), dann ANGST_PAUSE s Ruhe; ohne Grund je Minute ein Zehntel davon.
// Ersatzverkehr kommt nach NACHSCHUB s außer Sicht auf die Straße.
const ANGST_TAKT = 0.5, ANGST_NAH = 8, ANGST_PAUSE = 12, NACHSCHUB = [60, 120], INSASSEN_MAX = 3, FLUCHT_AUS = 9, ERSATZ_FERN = 90;
// 20.12. Umweg über die Wiese: steht ein Auto > UMWEG_AB s an einem festen Hindernis, fährt es in einem glatten Bogen (UMWEG_TEMPO m/s ≈ 12 km/h) seitlich über befahrbaren Boden vorbei und
// kehrt hinter dem Hindernis auf seine Bahn zurück; findet sich kein Weg und ein Spieler ist in der Nähe, steigen nach AUFGEBEN s die Insassen aus (ein Teil bleibt ratlos stehen)
const UMWEG_AB = 9, UMWEG_NEU = 8, UMWEG_TEMPO = 3.5, UMWEG_RAMPEN = [12, 7], UMWEG_ZURUECK = 13, UMWEG_ABBRUCH = 3, AUFGEBEN = 20, AUFGEBEN_NAH = 80, RATLOS = [6, 20];
const UMWEG_L = [3.5, 5, 6.5, 8.5, 11], UMWEG_LANG = [34, 46, 60], UMWEG_BODEN = new Set(['gras', 'schotter', 'asphalt', 'beton']), UMWEG_STEIL = 0.35;
const glatt = u => u * u * (3 - 2 * u);
const EINFAEDELN = 4.5, WENDE_AB = 2.1, SPERR_S = 60;   // rad: so viel Richtungsunterschied heißt umdrehen; s, so lange meidet der Verkehr eine Stelle, an der ein Auto festsaß

// 0.61.0 Mischung der fahrenden Autos: vor allem Pkw, jedes achte ein Transporter (große Wagen fallen sonst stark auf).
// 0.62.0: der Opel (verbeulter Foto-Scan, wirkt wie ein Wrack) parkt nur noch; er fährt nur, wenn sonst nichts mehr übrig ist
export const MISCHUNG = ['limousine', 'golf', 'passat', 'octavia', 'limousine', 'golf', 'passat', 'sprinter'];
const UNGERN = new Set(['sprinter', 'opel']);
export function gemischt(alle) {
  const kand = alle.filter(f => f.art !== 'wolgabock');   // Kertsch: das Auto auf Böcken fährt nie
  const mischung = kand.some(f => KRIM_ARTEN.has(f.art)) ? KRIM_MISCHUNG : MISCHUNG;
  const nach = new Map(); for (const f of kand) (nach.get(f.art) ?? nach.set(f.art, []).get(f.art)).push(f);
  const aus = [];
  for (let i = 0; aus.length < kand.length; i++) {
    const art = mischung[i % mischung.length], f = nach.get(art)?.shift() ?? [...nach].find(([a, l]) => l.length && !UNGERN.has(a))?.[1].shift() ?? [...nach.values()].find(l => l.length).shift();
    aus.push(f);
  }
  return aus;
}

export class VerkehrSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.autos = []; this.gesperrt = new Map(); this.nachschub = []; this.zeit = 0; }   // autos: Indizes der Zivilautos dieses Spiels
  get einst() { return this.raum.einst.menschen ?? { autos: 0 }; }
  get netz() { return fahrNetz(this.raum.welt); }
  get heim() { return this.raum.welt.start[0]; }
  zwischen([a, b]) { return a + this.rnd() * (b - a); }

  // neues Spiel (und Raumstart): alte Zivilautos heil auf ihre Parkplätze, dann neu aufstellen
  neuStart() { this.abraeumen(); this.gesperrt.clear(); this.nachschub = []; this.aufstellen(); }
  einstellungenGeaendert() { this.neuStart(); }
  abraeumen() {
    const fahr = this.raum.fahr;
    for (const k of this.autos) {
      const f = fahr.liste[k], a = this.raum.welt.autos[k];
      for (const sid of [...f.insassen]) fahr.aussteigen(sid, true);
      this.fahrerWeg(f); this.heilen(f); this.versetzen(f, a.x, a.z, a.w);
    }
    this.autos = [];
  }
  heilen(f) {
    f.platt = false; f.flags = 0; f.glas = f.seiten = f.angriffBis = 0; f.brandAb = 0;
    const h = this.raum.welt.kollision.hind?.liste[f.k]; if (h) { h.platt = false; h.h = FAHRZEUGE[f.art].h; }
  }
  versetzen(f, x, z, w) {
    const welt = this.raum.welt;
    f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; f.lenk = 0;
    welt.kollision.hind?.versetze(f.k, x, z, w);
    const b = this.raum.behaelter?.liste.get('a' + f.k); if (b) { b.x = x; b.z = z; }
    this.raum.fahr.aktivieren(f);
    const rad = Math.hypot(f.l, f.b) / 2 + 1.5;
    welt.wegfeld?.neuBerechnen?.(f.feld.x, f.feld.z, rad); welt.wegfeld?.neuBerechnen?.(x, z, rad); f.feld = { x, z, w };
  }
  fahrerDazu(f) {
    f.zivil = { id: '~f' + f.k, mensch: true, x: f.x, z: f.z, blick: f.w, ebene: 0, anim: 'stehen', fz: f.k,
      bahn: null, s: 0, quer: 0, soll: 0, frei: Infinity, pruefT: 0, pause: 0, steht: 0, schreck: null, wenden: false };
    const h = this.raum.welt.kollision.hind?.liste[f.k]; if (h) h.weich = false;   // kein Panzer walzt ein besetztes Auto platt
  }
  fahrerWeg(f) {
    if (!f.zivil) return;
    f.zivil = null; f.v = 0; f.lenk = 0;
    const h = this.raum.welt.kollision.hind?.liste[f.k]; if (h) h.weich = !!WEICH[f.art];
  }

  // 0.37.0 (große Karte): Zusätzlich zu den Autos am Startplatz stehen ferne Zivilautos über die Karte verteilt (je eines mit eigenem Anker: fährt im Umkreis seiner
  // Strecke), so viele wie auf der Fläche über die 500-m-Karte hinaus dazukommt, höchstens so viele wie am Startplatz.
  // 0.71.0 Volltreffer: der Wagen ist hin, mit ihm der Fahrer; später kommt neuer Verkehr
  gesprengt(f) { const anker = f.zivil?.anker; if (!f.zivil) return; this.fahrerWeg(f); this.nachschub.push({ ab: this.zeit + this.zwischen(NACHSCHUB), anker }); }
  fernZahl() { const r = rahmen(this.raum.welt.meta), n = this.einst.autos; return Math.min(n, Math.round(n * Math.max(0, r.g * r.g / 250000 - 1))); }
  // 0.76.0 im Kampfgebiet? (nur Spielart Krieg)
  kampf(p) { const r = this.raum; if (r.einst.spielart !== 'gefecht') return false; const f = r.gegner?.front; return !!f && jenseits(f, p) > -KAMPF_VOR; }
  // Knoten im Kampfgebiet dauerhaft meiden (Routen führen nicht hinein)
  sperrzone() {
    for (const [i, bis] of this.gesperrt) if (bis === Infinity) this.gesperrt.delete(i);
    for (const k of this.netz.knoten) if (this.kampf(k)) this.gesperrt.set(k.i, Infinity);
  }
  aufstellen() {
    this.sperrzone();
    const n = this.einst.autos, fahr = this.raum.fahr, s = this.heim; if (!(n > 0) || !this.netz.knoten.length) return;
    const kand = fahr.liste.filter(f => FAHRZEUGE[f.art].zivil && !f.insassen.length && !f.zivil && !f.stuetz)
      .sort((a, b) => Math.hypot(b.x - s.x, b.z - s.z) - Math.hypot(a.x - s.x, a.z - s.z));
    const reihe = gemischt(kand);
    let fehl = 0;   // findet sich am Startplatz kein Platz (z. B. Front direkt davor), nicht alle Fahrzeuge der Karte durchprobieren: je Versuch bis zu 120 Wegsuchen
    for (const f of reihe) {
      if (this.autos.length >= n || fehl >= FEHL_MAX) break;
      if (!this.hinstellen(f, START_MIN, START_MAX)) { fehl++; continue; }
      this.autos.push(f.k);
    }
    let fern = this.fernZahl(); fehl = 0;
    for (const f of reihe) {   // die nächsten Fahrzeuge (nach den Autos am Startplatz) verteilt über die Karte
      if (fern <= 0 || fehl >= FEHL_MAX) break; if (this.autos.includes(f.k)) continue;
      if (this.hinstellen(f, START_MAX + 80, 1200, false, true)) { this.autos.push(f.k); fern--; } else fehl++;
    }
  }
  // f mit Fahrer irgendwo auf eine Straße (min–max m vom Startplatz, frei, nicht bei Spielern); unsichtbar: außer Sicht aller Spieler
  hinstellen(f, min, max, unsichtbar = false, fern = false, anker = null, je = 60) {   // je: höchstens so viele Stellen je Durchgang
    const s = anker ?? this.heim, kol = this.raum.welt.kollision, personen = this.personen();
    const alle = this.netz.knoten.filter(k => { const d = Math.hypot(k.x - s.x, k.z - s.z); return d >= min && d <= max && !this.kampf(k); });
    for (const nurStrasse of [true, false]) {
      const l = alle.filter(k => !nurStrasse || !k.zufahrt);
      for (let v = 0; v < je && l.length; v++) {
        const k = l[Math.floor(this.rnd() * l.length)];
        if (this.autos.some(o => o !== f.k && Math.hypot(this.raum.fahr.liste[o].x - k.x, this.raum.fahr.liste[o].z - k.z) < 20)) continue;
        if (personen.some(p => { const d = Math.hypot(p.x - k.x, p.z - k.z); return d < 12 || (unsichtbar && (d < VERSETZ_WEIT && kol.sichtfrei(p.x, p.z, k.x, k.z))); })) continue;
        const ank = fern ? { x: k.x, z: k.z } : anker, r = route(this.netz, k, { heim: ank ?? s, rnd: this.rnd, meiden: this.gesperrt }); if (!r) continue;
        const bahn = bahnVon(r), w = bahnWinkel(bahn, 0), quer = spur(k.b);
        for (const q of [quer, 0]) {
          const [x, z] = versatz(bahnPunkt(bahn, 0), w, q);
          if (!fahrzeugFrei(kol, f.art, f.k, x, z, w) || !fahrzeugFrei(kol, f.art, f.k, x + Math.sin(w) * 3, z + Math.cos(w) * 3, w)) continue;
          this.fahrerWeg(f); this.heilen(f); this.versetzen(f, x, z, w); this.fahrerDazu(f);
          Object.assign(f.zivil, { bahn, quer: q, soll: q, x, z, anker: ank ?? null });
          return true;
        }
      }
    }
    return false;
  }

  // Wer im Weg sein kann: Spieler zu Fuß und Menschen
  personen() { return [...this.raum.lauf.values()].filter(l => l.fz == null && !l.anBord && !l.versteckt && !(l.ebene > 0)).concat([...(this.raum.menschen?.liste.values() ?? [])]); }

  // fest: das Auto kam nicht weiter – die Stelle davor eine Weile meiden
  neueRoute(f, fest = false) {
    const c = f.zivil, netz = this.netz;
    if (fest) { const k = naechsterKnoten(netz, f.x + Math.sin(f.w) * 6, f.z + Math.cos(f.w) * 6); if (k) this.gesperrt.set(k.i, this.zeit + SPERR_S); }
    for (const [i, bis] of this.gesperrt) if (bis < this.zeit) this.gesperrt.delete(i);
    const k = naechsterKnoten(netz, f.x, f.z); if (!k) return false;
    const frage = { heim: c.anker ?? this.heim, rnd: this.rnd, meiden: this.gesperrt };
    const r = route(netz, k, { ...frage, blick: f.w }) ?? route(netz, k, frage);
    if (!r) return false;
    // die Bahn beginnt dort, wo das Auto steht (so springt nichts); Knoten dicht dabei entfallen, die Spur stellt sich beim Fahren ein
    let i = 0; while (i < r.length - 2 && Math.hypot(r[i][0] - f.x, r[i][1] - f.z) < EINFAEDELN) i++;
    const bahn = bahnVon([[f.x, f.z], ...r.slice(i)]);
    Object.assign(c, { bahn, s: 0, quer: 0, soll: spur(k.b), frei: 0, pruefT: 0, steht: 0, zurueck: 0, zurueckWar: false, wenden: Math.abs(winkelDiff(f.w, bahnWinkel(bahn, 0))) > WENDE_AB });
    return true;
  }
  // Pose auf der Bahn bei s mit Querlage quer
  pose(c, s, quer) { const w = bahnWinkel(c.bahn, s), [x, z] = versatz(bahnPunkt(c.bahn, s), w, quer); return { x, z, w }; }
  personDavor(f, p, personen) {
    const m = FAHRZEUGE[f.art];
    for (const q of personen) {
      if (Math.abs(q.x - p.x) > 8 || Math.abs(q.z - p.z) > 8) continue;
      const [lang, quer] = weltZuLokal(p, q.x, q.z);
      if (lang > -m.l / 4 && lang < m.l / 2 + PERSON_RAND && Math.abs(quer) < m.b / 2 + PERSON_RAND) return true;
    }
    return false;
  }
  // wie weit voraus ist die Bahn frei (m, bis höchstens `weit`)? → { frei, person }
  voraus(f, quer, weit, personen) {
    const c = f.zivil, kol = this.raum.welt.kollision, fest = !fahrzeugFrei(kol, f.art, f.k, f.x, f.z, f.w);   // steckt es schon in etwas, darf es erst einmal heraus
    for (let d = VORAUS_SCHRITT; d <= weit; d += VORAUS_SCHRITT) {
      const s = c.s + d; if (s > c.bahn.lang) break;
      const p = this.pose(c, s, c.quer + Math.max(-d * 0.4, Math.min(d * 0.4, quer - c.quer)));
      if (this.personDavor(f, p, personen)) return { frei: d - VORAUS_SCHRITT, person: true };
      if (!(fest && d <= 3) && !fahrzeugFrei(kol, f.art, f.k, p.x, p.z, p.w)) return { frei: d - VORAUS_SCHRITT, person: false };
    }
    return { frei: weit, person: false };
  }

  // 20.12. Querlage auf dem Umweg bei Bahnlänge s: sanft hinaus, ein Stück daneben, sanft zurück
  umwegQuer(u, s) { const t = s - u.s0, ein = glatt(Math.max(0, Math.min(1, t / u.rampe))), aus = glatt(Math.max(0, Math.min(1, (u.s1 - s) / u.rampe))); return u.q0 + u.seite * u.L * Math.min(ein, aus); }
  // Ist der Umweg befahrbar (Fahrzeugmaß, kein Wald/Holz, nicht zu steil)? Je Probe ein Stück Bogen; früh abbrechen
  umwegFrei(f, u, personen) {
    const c = f.zivil, kol = this.raum.welt.kollision, boden = this.raum.welt.boden, gel = this.raum.welt.gelaende; let vor = null;
    for (let s = u.s0 + 1.5; s <= u.s1; s += 1.5) {
      const p = this.pose(c, s, this.umwegQuer(u, s)), q = this.pose(c, s + 0.6, this.umwegQuer(u, s + 0.6)), w = Math.atan2(q.x - p.x, q.z - p.z);
      if (!fahrzeugFrei(kol, f.art, f.k, p.x, p.z, w) || this.personDavor(f, { x: p.x, z: p.z, w }, personen)) return false;
      if (boden && !UMWEG_BODEN.has(boden.bei(p.x, p.z))) return false;
      if (gel && vor !== null && Math.abs(gel.terrainAn(p.x, p.z) - vor) > UMWEG_STEIL * 1.5) return false;
      vor = gel ? gel.terrainAn(p.x, p.z) : null;
    }
    return true;
  }
  // Wegsuche (selten: einmal je Hänger): kleinster Ausschlag zuerst, Seite zufällig
  umwegSuchen(f, personen) {
    const c = f.zivil, links = this.rnd() < 0.5 ? 1 : -1;
    for (const rampe of UMWEG_RAMPEN) for (const L of UMWEG_L) for (const lang of UMWEG_LANG) for (const seite of [links, -links]) {
      if (rampe < 10 && L > 6.5) continue;   // kurze Rampe nur für kleine Ausschläge (sonst zu schräg)
      const u = { s0: c.s, s1: c.s + lang, L, seite, q0: c.quer, rampe }; if (u.s1 > c.bahn.lang - 1) continue;
      if (this.umwegFrei(f, u, personen)) return u;
    }
    return null;
  }
  // nach dem Zurücksetzen: Lage auf der (unveränderten) Bahn neu bestimmen
  aufBahn(f) {
    const c = f.zivil; let best = Infinity, bs = c.s;
    for (let s = Math.max(0, c.s - UMWEG_ZURUECK - 4); s <= Math.min(c.bahn.lang, c.s + 3); s += 0.5) { const [x, z] = bahnPunkt(c.bahn, s), d = Math.hypot(f.x - x, f.z - z); if (d < best) { best = d; bs = s; } }
    const rest = c.bahn.p.filter((_, i) => c.bahn.s[i] >= bs + 3);
    if (best > 2.5 && rest.length) { c.bahn = bahnVon([[f.x, f.z], ...rest]); c.s = 0; c.quer = 0; return; }   // hinter dem Bahnanfang: neue Bahn ab hier
    const w = bahnWinkel(c.bahn, bs), [x, z] = bahnPunkt(c.bahn, bs); c.s = bs; c.quer = -(f.x - x) * Math.cos(w) + (f.z - z) * Math.sin(w);
  }
  spielerNah(f, r) { for (const l of this.raum.lauf.values()) if (!l.anBord && Math.hypot(l.x - f.x, l.z - f.z) < r) return true; return false; }

  // Lust auszusteigen? Zombies dicht dabei oder (selten) einfach so
  angst(f, c, dt) {
    const p = (this.einst.flucht ?? 0) / 100;
    if (!(p > 0) || c.halt || (c.angstT = (c.angstT ?? 0) + dt) < ANGST_TAKT) return;
    const t = c.angstT; c.angstT = 0;
    if (this.rnd() < p / 10 * t / 60) { c.halt = true; return; }
    if (this.zeit < (c.angstAb ?? 0)) return;
    for (const z of this.raum.zombies.liste.values()) {
      if (z.tot || z.liegt?.art === 'lauern' || (z.ebene ?? 0) !== 0 || Math.hypot(z.x - f.x, z.z - f.z) > ANGST_NAH) continue;
      c.angstAb = this.zeit + ANGST_PAUSE; if (this.rnd() < p) c.halt = true;
      return;
    }
  }
  // Das Auto steht: alle steigen aus und laufen weg, der Wagen bleibt offen für Spieler. Ersatz kommt später
  verlassen(f, ratlos = false) {
    const r = this.raum, m = r.menschen, kol = r.welt.kollision, anker = f.zivil.anker;
    this.fahrerWeg(f); this.nachschub.push({ ab: this.zeit + this.zwischen(NACHSCHUB), anker });
    const tuer = r.fahr.platzNeben(f), n = 1 + Math.floor(this.rnd() * INSASSEN_MAX);
    for (let i = 0; i < n; i++) {
      const weit = (i === 1 ? 1.1 : i === 2 ? -1.1 : 0);
      const [x, z] = kol.bewege(tuer.x, tuer.z, tuer.x + Math.sin(f.w) * weit, tuer.z + Math.cos(f.w) * weit, KOERPER_RADIUS, 0);
      const q = m.neu(x, z); q.fern = false; q.zusatz = true; q.steht = 0;
      q.blick = q.fluchtW = Math.atan2(x - f.x, z - f.z) + (this.rnd() - 0.5) * 0.8;
      q.flucht = FLUCHT_AUS; q.schreck = 0.2 + this.rnd() * 0.5; q.hilfeT = i * 0.8;
      if (ratlos && i > 0 && this.rnd() < 0.6) { q.flucht = 0; q.schreck = 0; q.steht = this.zwischen(RATLOS); q.ratlos = true; q.blick = Math.atan2(f.x - x, f.z - z); }   // 20.12. steht ratlos beim Auto (umsehen), geht dann weg
    }
  }
  // Ersatz für verlassene Autos: ein fern geparkter Wagen bekommt außer Sicht einen Fahrer
  schritt() {
    const n = this.nachschub?.[0]; if (!n || n.ab > (this.zeit = this.raum.zombies.zeit)) return;
    this.nachschub.shift();
    const fahr = this.raum.fahr, kol = this.raum.welt.kollision, leute = this.personen();
    // 0.71.0: Entfernung zuerst – ein Sichtstrahl quer über die Karte, für Hunderte Autos mal Dutzende Leute, hielt den Server sekundenlang an
    const unbemerkt = f => !leute.some(p => { const d = Math.hypot(p.x - f.x, p.z - f.z); return d < ERSATZ_FERN || (d < ERSATZ_FERN * 2 && kol.sichtfrei(p.x, p.z, f.x, f.z)); });
    const kand = gemischt(fahr.liste.filter(f => FAHRZEUGE[f.art].zivil && !f.insassen.length && !f.zivil && !f.stuetz && !f.platt && !this.autos.includes(f.k)));
    // 26.12. HA-Protokoll Wetrowsk: Alle 20 s stand der Server 100–170 ms, weil er bis zu 5 Wagen × 120 Stellen in einem Takt durchsuchte und nie Platz fand (überall Kampfgebiet).
    // Jetzt je Takt nur ein Wagen und wenige Stellen, nach einer erfolglosen Runde eine immer längere Pause (20 s … 160 s).
    const N = NACHSCHUB_SUCHE; n.fehl = (n.fehl ?? 0) + 1;
    for (const f of kand) {   // erst prüfen, wenn der Wagen an die Reihe kommt
      if (!unbemerkt(f)) continue;
      if (this.hinstellen(f, n.anker ? 0 : START_MIN, n.anker ? 200 : START_MAX * 2, true, false, n.anker, N.je)) { this.autos.push(f.k); return; }
      break;
    }
    n.ab = this.zeit + (n.fehl % N.runde ? N.takt : Math.min(N.pauseMax, N.pause * 2 ** (n.fehl / N.runde - 1))); this.nachschub.push(n);
  }

  // ein Takt eines Zivilautos (aus FahrSystem.schritt)
  fahre(f, dt) {
    const c = f.zivil, kol = this.raum.welt.kollision;
    this.zeit = this.raum.zombies.zeit;
    this.angst(f, c, dt);
    if (!c.halt && this.kampf(f)) c.halt = true;   // 0.76.0 ins Kampfgebiet geraten: anhalten, der Fahrer flieht
    if (c.halt && (Math.abs(f.v) < 0.3 || !c.bahn || c.pause > 0 || c.wenden || c.zurueck > 0)) { f.v = 0; f.lenk = 0; this.sitzt(f); return this.verlassen(f, c.aufgegeben); }
    const bedraengt = this.raum.fahr.bedraengt(f);
    if (bedraengt) { c.schreck ??= this.zwischen(SCHRECK); if ((c.schreck -= dt) <= 0) c.pause = 0; } else c.schreck = null;
    if (c.pause > 0) { c.pause -= dt; this.rollen(f, 0, dt); if (c.pause <= 0) this.neueRoute(f); return this.sitzt(f); }
    if (!c.bahn || c.s >= c.bahn.lang - 0.5) {
      this.rollen(f, 0, dt);
      if (c.bahn) { c.bahn = null; c.pause = bedraengt ? 0 : this.zwischen(PAUSE); if (!c.pause) this.neueRoute(f); } else if (!this.neueRoute(f)) c.pause = 3;
      return this.sitzt(f);
    }
    if (c.wenden) {   // Sackgasse: auf der Stelle herumsetzen
      const ziel = bahnWinkel(c.bahn, c.s), d = winkelDiff(f.w, ziel), schritt = Math.max(-WENDE_DREH * dt, Math.min(WENDE_DREH * dt, d));
      const w = norm(f.w + schritt), personen = this.personen();
      f.v = 0; f.lenk = 0;
      if (![w, w + Math.PI].some(r => this.personDavor(f, { x: f.x, z: f.z, w: r }, personen))) { f.w = w; f.lenk = -Math.sign(d); }   // niemanden beiseitedrehen
      if (Math.abs(d) < 0.15) c.wenden = false;
      return this.sitzt(f);
    }
    const personen = this.personen(), flucht = bedraengt && c.schreck <= 0;
    if (c.zurueck > 0) return this.zuruecksetzen(f, dt, personen);
    if (c.umweg) { c.frei = Infinity; c.person = false; }
    else if ((c.pruefT -= dt) <= 0) {
      c.pruefT = PRUEF_TAKT;
      const weit = Math.max(AUSWEICH_AB + 2, f.v * f.v / (2 * 3.5) + 6), k = spur(5);
      let r = this.voraus(f, c.soll, weit, personen);
      if (!r.person && r.frei < AUSWEICH_AB) for (const q of [k, 0, -k, -k - 0.6, k + 0.6]) { if (q === c.soll) continue; const a = this.voraus(f, q, weit, personen); if (a.frei > r.frei + 1) { r = a; c.soll = q; } }
      else if (r.frei >= weit && c.soll !== k && this.voraus(f, k, weit, personen).frei >= weit) c.soll = k;   // zurück auf die rechte Seite
      c.frei = r.frei; c.person = r.person;
    }
    const kurve = Math.abs(winkelDiff(bahnWinkel(c.bahn, c.s), bahnWinkel(c.bahn, c.s + 7)));
    const schief = Math.abs(winkelDiff(f.w, bahnWinkel(c.bahn, c.s)));   // beim Abbiegen und Einfädeln langsam
    let ziel = Math.min(c.umweg ? UMWEG_TEMPO : flucht ? FLUCHT : REISE, kurve > 0.5 || Math.abs(c.soll - c.quer) > 0.5 ? KURVE : Infinity, schief > 0.4 ? KURVE / 2 : Infinity, Math.sqrt(2 * 3.5 * Math.max(0, c.frei - ABSTAND + 1)), Math.sqrt(2 * 3 * Math.max(0, c.bahn.lang - c.s)) + 0.8);
    if (c.frei < ABSTAND || c.halt) ziel = 0;
    this.rollen(f, ziel, dt);
    if (f.v > 0) {
      const seit = Math.max(QUER_TEMPO, f.v * 0.4) * dt, s = c.s + f.v * dt, quer = c.umweg ? this.umwegQuer(c.umweg, s) : c.quer + Math.max(-seit, Math.min(seit, c.soll - c.quer)), p = this.pose(c, s, quer);
      const dreh = Math.max(-DREH * dt, Math.min(DREH * dt, winkelDiff(f.w, p.w))), w = norm(f.w + dreh);
      const teil = Math.min(1, (f.v * dt * 1.5 + 0.05) / (Math.hypot(p.x - f.x, p.z - f.z) || 1));   // knickt die Bahn scharf, zieht das Auto nach (nie ein Sprung)
      p.x = f.x + (p.x - f.x) * teil; p.z = f.z + (p.z - f.z) * teil;
      if (this.personDavor(f, p, personen) || (!fahrzeugFrei(kol, f.art, f.k, p.x, p.z, w) && fahrzeugFrei(kol, f.art, f.k, f.x, f.z, f.w))) { f.v = 0; c.frei = 0; }
      else { c.s = s; c.quer = quer; f.x = p.x; f.z = p.z; f.w = w; f.lenk = Math.max(-1, Math.min(1, -dreh / dt * 0.8)); }
    }
    if (c.umweg && c.s >= c.umweg.s1) { c.umweg = null; c.soll = c.quer; c.steht = c.fest = 0; c.zurueckWar = false; c.umwegFehl = 0; }   // wieder auf der Bahn
    // hängt: neue Route (notfalls wenden); hilft auch das nicht, wird das Auto außer Sicht neu aufgestellt
    if (Math.abs(f.v) < 0.2 && !c.person) {
      if (c.umweg && (c.umwegSteht = (c.umwegSteht ?? 0) + dt) > UMWEG_ABBRUCH) { c.umweg = null; c.umwegFehl = (c.umwegFehl ?? 0) + 1; c.umwegNaechst = this.zeit + UMWEG_NEU; }   // Umweg versperrt: aufgeben
      if (c.umweg) return this.sitzt(f);
      c.steht += dt; c.fest = (c.fest ?? 0) + dt;
      if (c.fest > UMWEG_AB && !flucht && !bedraengt && c.bahn && this.zeit >= (c.umwegNaechst ?? 0)) {   // 20.12. Umweg über die Wiese
        this.aufBahn(f); const u = this.umwegSuchen(f, personen);
        if (u) { c.umweg = u; c.umwegSteht = 0; c.zurueck = 0; return this.sitzt(f); }
        if (!c.umwegZur) { c.umwegZur = true; c.zurueck = UMWEG_ZURUECK; c.zurueckWar = true; return this.sitzt(f); }   // zu nah am Hindernis für einen Bogen: erst zurücksetzen, von dort neu planen
        c.umwegZur = false; c.umwegFehl = (c.umwegFehl ?? 0) + 1; c.umwegNaechst = this.zeit + UMWEG_NEU;
      }
      if (c.fest > AUFGEBEN && c.umwegFehl && !bedraengt && this.spielerNah(f, AUFGEBEN_NAH)) { c.aufgegeben = c.halt = true; return this.sitzt(f); }   // kein Weg: Insassen steigen aus
      if (c.steht > 1) for (const k of this.autos) { const g = this.raum.fahr.liste[k]; if (g !== f && g.zivil?.pause > 0 && Math.hypot(g.x - f.x, g.z - f.z) < AUSWEICH_AB) g.zivil.pause = 0; }   // wer dort parkt, macht Platz
      if (c.fest > STEHT_VERSETZEN && !bedraengt) { if (!this.hinstellen(f, START_MIN, START_MAX, true, false, c.anker)) c.fest = 0; return; }
      // erst zurücksetzen und es auf der anderen Spur versuchen (wer links fährt, zuerst: sonst stehen sich zwei an einer Engstelle gegenüber)
      if (!c.zurueckWar && c.steht > (flucht ? 0.5 : ZURUECK_NACH + (c.quer < 0 ? 0 : 1.5))) { c.zurueck = ZURUECK_WEG; c.zurueckWar = true; }
      else if (c.steht > (flucht ? 2 : STEHT_NEU + 2)) { const fest = c.fest; this.neueRoute(f, true); c.fest = fest; }
    } else if (f.v > 4 && c.frei > 14) { c.steht = c.fest = 0; c.zurueckWar = false; c.umwegFehl = 0; } else if (c.umweg) c.umwegSteht = 0;
    this.sitzt(f);
  }
  // ein Stück gerade rückwärts, dann von dort neu einfädeln (die Vorausschau findet von weiter hinten eher eine freie Spur)
  zuruecksetzen(f, dt, personen) {
    const c = f.zivil, kol = this.raum.welt.kollision;
    f.v = Math.max(-ZURUECK_TEMPO, f.v - BESCHL * dt);
    const x = f.x + Math.sin(f.w) * f.v * dt, z = f.z + Math.cos(f.w) * f.v * dt;
    if (this.personDavor(f, { x, z, w: f.w + Math.PI }, personen) || (!fahrzeugFrei(kol, f.art, f.k, x, z, f.w) && fahrzeugFrei(kol, f.art, f.k, f.x, f.z, f.w))) c.zurueck = 0;
    else { c.zurueck += f.v * dt; f.x = x; f.z = z; f.lenk = 0; }
    if (c.zurueck <= 0 && c.umwegZur) {   // 20.12. zurückgesetzt, um einen Bogen um das Hindernis zu fahren
      c.umwegZur = false; f.v = 0; this.aufBahn(f); const u = this.umwegSuchen(f, personen);
      if (u) { c.umweg = u; c.umwegSteht = 0; return this.sitzt(f); }
      c.umwegFehl = (c.umwegFehl ?? 0) + 1; c.umwegNaechst = this.zeit + UMWEG_NEU;
    }
    if (c.zurueck <= 0) { const { steht, fest } = c; f.v = 0; this.neueRoute(f); Object.assign(c, { steht, fest, zurueckWar: true }); }
    this.sitzt(f);
  }
  rollen(f, ziel, dt) { f.v = ziel > f.v ? Math.min(ziel, f.v + BESCHL * dt) : Math.max(ziel, f.v - BREMS * dt); if (!f.v) f.lenk = 0; }
  sitzt(f) { const c = f.zivil; if (c) { c.x = f.x; c.z = f.z; c.blick = f.w; } }

  // Ein Zombie beißt durch die kaputte Scheibe: der Fahrer wird herausgezogen, liegt neben dem Auto und verwandelt sich
  herausziehen(k) {
    const f = this.raum.fahr.liste[k]; if (!f?.zivil) return false;
    this.fahrerWeg(f);   // der Fahrer war unsichtbar: seine Gestalt wird jetzt gewählt (nie gleich wie ein anderer)
    const p = this.raum.fahr.platzNeben(f), m = this.raum.menschen.neu(p.x, p.z);
    m.blick = f.w; this.raum.menschen.beissen(m);
    return true;
  }
}
const norm = w => { w %= 2 * Math.PI; return w < 0 ? w + 2 * Math.PI : w; };
