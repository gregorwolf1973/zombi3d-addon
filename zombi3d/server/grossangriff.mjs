// 0.89.0 Großangriff (Gregor): Die Seite N greift an 2–3 Stellen der Demarkationslinie zugleich an – je Stelle ein Kampfpanzer und ein Schützenpanzer
// (Kolonne, server/kolonne.mjs) und ein Trupp Infanterie (server/gegner.mjs), die Stellen 70–130 m auseinander, um einen Spieler der Bundeswehr herum.
// Gegenstoß: Hat der Angriff ein Drittel verloren oder läuft er GROSS.nach s, stößt die Bundeswehr gegen die stärkste Stelle vor – Leopard voraus,
// der Marder bleibt zurück und gibt Feuerschutz, zwei Trupps Infanterie greifen an. Läuft für beide Seiten auch ohne Spieler der Gegenseite.
import { SEITE, frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { einfallStrassen, EINFALL } from './einfall.mjs';
import { ENDKAMPF } from './einsatz.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { LINIE } from './linie.mjs';

export const GROSS = { stellen: [2, 3], abstand: [70, 130], tief: 90, trupp: 6, gegenTrupps: 2, gegenTief: 70, nach: 120, verlust: 0.33, ende: 900, panzer: ['t80', 'btr82'], gegen: ['leopard', 'marder'] };
// 0.99.40 Gregor: „Die Gegenangriffe der BW sind zu langsam, außerdem scheinen die oft steckenzubleiben.“ Gemessen: Start 450–500 m vor dem Ziel, im Schnitt 0,8 m/s
// (Halt bei jedem „Kontakt“ tief im eigenen Gebiet, danach Schritttempo hinter der zurückhängenden Infanterie). Jetzt: Anfahrt 150–400 m im Kolonnentempo, die
// Panzergrenadiere fahren im Marder mit und sitzen erst GEGEN.absitzen m vor dem Ziel, beim Halt der Kolonne, bei Feind in Sicht ≤ GEGEN.feind m oder wenn der
// Marder zerstört wird ab (dann mit Sturzschaden); danach folgen sie dem Leopard (server/vorruecken.mjs). Zahlen: Verwaltung → Angriffe (einst.truppen ga*/gs*).
// 13.12. Gregor: „Kann der Feind nicht auch mal bei 501, 603 oder 805 eindringen?“ Einbruch an wechselnden Stellen der ganzen Front (truppen.gaOrt: 'nah' = wie
// bisher um einen Spieler, 'front' = irgendwo entlang der Linie, 'gemischt' = meist irgendwo, nahAnteil davon wie bisher). abstand: m entlang der Linie zum letzten
// Einbruch, r: m Kreis um den Einbruchsraum auf der Karte. Die Auftragsliste zeigt den Einbruch mit Pkt, Pfeil und Fortschritt (eintrag, server/aufgaben.mjs ausgabe).
export const EINBRUCH = { nahAnteil: 0.3, abstand: 300, r: 90 };
// 24.12. Gregor: „25 von 26 – und nun?“ – der letzte Mann steckte irgendwo, der Angriff lief bis GROSS.ende weiter. Sind keine Panzer mehr dabei und höchstens anteil
// (mindestens einer) übrig, gilt er nach s Sekunden als abgewehrt; bei den letzten zeigen zeigt der Zielpunkt der Liste auf den nächsten zum letzten Einbruchsraum
// 24.12. Gregor („ja“): ein abgewehrter Einbruch zählt als erfüllter Auftrag – wenn ein Spieler der Bundeswehr mindestens s Sekunden näher als nah m am Einbruch war
export const ZAEHLT = { nah: 200, s: 20 };
export const VERSPRENGT = { anteil: 0.1, s: 20, zeigen: 3 };
export const RUHE_S = 120;   // 0.99.85 Vorgabe der Ruhephase nach einem Großangriff (truppen.gaRuhe)
export const GEGEN = { start: [150, 400], absitzen: 140, feind: 150, trupp: 6, sturz: [0.15, 0.6] };   // m, m, m, Mann je Trupp, Anteil der Lebenskraft
const zahl = (v, vor) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.max(0, Math.round(+v)) : vor);
const reihe = (paare) => paare.flatMap(([art, n]) => Array.from({ length: n }, () => art));
const teile = (n, je) => { const k = Math.ceil(n / je), aus = []; for (let i = 0; i < k; i++) aus.push(Math.floor(n / k) + (i < n % k ? 1 : 0)); return aus; };   // n Mann auf Trupps ≤ je

export class GrossAngriff {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  // 13.12. Gregor: „Abwechslung! Mal ein NH90, mal ein LKW.“ – im Wechsel; kann der eine nicht (unterwegs, kein Landeplatz, kein Straßenweg), kommt der andere.
  // mittel: 'heli' | 'lkw' (Testmenü) erzwingt einen
  transport(mitte, pkt, immer, mittel = null) {
    const r = this.raum, reihe = mittel === 'lkw' ? [r.lkw] : mittel === 'heli' ? [r.heli] : (this.wechsel = !this.wechsel) ? [r.heli, r.lkw] : [r.lkw, r.heli];
    return reihe.some(T => T?.rufen(mitte, pkt, { immer }));
  }
  neuStart() { this.lauf = null; this.t = null; this.gegenListe = []; this.ruhe = 0; this.letzteQ = null; this.f = -1; }
  // 0.99.85 Paket 4 Ruhephase (Gregor 9.12.): nach jedem Großangriff truppen.gaRuhe s Ruhe für die Bundeswehr – keine neuen Trupps, Kolonnen, Aufklärungsdrohnen
  // und Zufallseinschläge der Seite N (server/gegner.mjs, kolonne.mjs, aufklaerung.mjs, einschlag.mjs fragen ruhtN()), danach Funkspruch und weiter wie eingestellt
  ruhtN() { return this.ruhe > 0 && this.krieg; }
  ruheStarten(abgewehrt) {
    const s = zahl(this.T.gaRuhe, RUHE_S); if (!s) return;
    this.ruhe = s; const min = Math.max(1, Math.round(s / 60));
    this.raum.gegner.funk(abgewehrt ? `📻 Funk: „Großangriff abgewehrt! Der Feind zieht sich zurück. Etwa ${min} min Ruhe – versorgt euch und sammelt Munition.“` : `📻 Funk: „Der Großangriff ist abgeflaut. Etwa ${min} min Ruhe – versorgt euch und sammelt Munition.“`, SEITE.N, null, 'auftrag');
  }
  get T() { return this.raum.einst.truppen ?? {}; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  schritt(dt) {
    const r = this.raum, alle = r.einst.truppen?.grossangriff;
    if (!this.krieg) { this.lauf = null; this.gegenListe.length = 0; return; }
    if (this.gegenListe.length) this.gegenDenken();
    if (this.ruhe > 0 && (this.ruhe -= dt) <= 0) { this.ruhe = 0; r.gegner.funk('📻 Funk: „Aufklärung meldet neue Bewegungen beim Feind. Die Ruhe ist vorbei.“', SEITE.N, null, 'auftrag'); }
    if (this.lauf) { this.verfolgen(dt); return; }
    if (this.ruhe > 0) return;   // 0.99.85 in der Ruhephase zählt die Uhr bis zum nächsten Großangriff nicht
    if (r.einsatz?.endkampf || r.einsatz?.vorbei) { this.t = null; return; }   // 0.99.81 den Endkampf startet server/einsatz.mjs selbst
    if (!(alle > 0) || !r.gegner.spieler(SEITE.N).size) { this.t = null; return; }   // nur wenn jemand für die Bundeswehr spielt
    const LK = r.linie?.an ? r.linie : null, takt = LK ? LK.alleS(alle) : alle;   // 20.12. LVL2 Stufe 5: an der gebauten Linie alle ~10 min, vorher Feuervorbereitung (server/linie.mjs)
    if (LK?.vorb) return;
    if ((this.t = Math.min(this.t ?? takt, takt * 1.2) - dt) <= 0) this.t = (LK ? LK.vorbereiten() : this.starten()) ? takt * (0.8 + this.rnd() * 0.4) : 30;
  }
  // freier Platz (kein Haus, nicht blockiert) nahe der Linie: n m nach Nordosten (relativ zur Linie), t entlang
  platz(n, t, streu = 12) {
    const r = this.raum, f = r.gegner.front, k = r.welt.kollision;
    for (let v = 0; v < 60; v++) {
      const q = t + (this.rnd() - 0.5) * (streu + v), o = frontPunkt(f, linieAn(f, q) + n + (this.rnd() - 0.5) * (8 + v / 2), q);
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, ZOMBIE_RADIUS + 0.3) || (r.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      return o;
    }
    return null;
  }
  // 13.12. Einbruchstelle irgendwo an der Linie: eine Einfallstraße innerhalb der Spielfläche, möglichst EINBRUCH.abstand m entlang der Linie vom letzten Einbruch
  einbruchOrt() {
    const r = this.raum, k = r.welt.kollision, E = einfallStrassen(r.welt, r.gegner.front).filter(e => !k.grenze || k.grenze.innen(e.x, e.z)); if (!E.length) return null;
    const weit = this.letzteQ == null ? E : E.filter(e => Math.abs(e.t - this.letzteQ) >= EINBRUCH.abstand), aus = weit.length ? weit : E, e = aus[Math.floor(this.rnd() * aus.length)];
    return { x: e.x, z: e.z };
  }
  // Angriff auslösen (ziel: Bezugspunkt, sonst ein Spieler der Bundeswehr); liefert die Zahl der Stellen
  // 0.99.81 endkampf (server/einsatz.mjs): immer die größte Zahl Stellen, je Stelle ENDKAMPF.panzer Kampfpanzer und ×ENDKAMPF.mann Infanterie mehr
  // 20.12. gassen (server/linie.mjs): die Stellen sind diese Gassen der gebauten Linie; Panzer nur durch Gassen mit Feldweg
  starten(ziel = null, { endkampf = false, weit = false, mittel = null, gassen = null } = {}) {   // weit: 13.12. Testmenü „Einbruch fern“ – immer an der Front, Transport kommt; mittel: 'heli' | 'lkw'
    const r = this.raum, f = r.gegner.front, bw = [...r.gegner.spieler(SEITE.N).values()], wo = this.T.gaOrt ?? 'gemischt';
    if (!gassen?.length && !ziel && !endkampf && r.linie?.an) gassen = r.linie.gassenWahl();
    const fern = gassen?.length ? true : !ziel && !endkampf && (weit ? 'immer' : wo === 'front' || (wo === 'gemischt' && this.rnd() >= EINBRUCH.nahAnteil));
    const p = ziel ?? (gassen?.length ? gassen[Math.floor(gassen.length / 2)] : null) ?? (fern ? this.einbruchOrt() : null) ?? bw[Math.floor(this.rnd() * bw.length)]; if (!p) return 0;
    const T = this.T, b = Math.max(1, zahl(T.gaStellen, GROSS.stellen[1])), a = endkampf ? b : Math.max(1, b - 1), n = a + Math.floor(this.rnd() * (b - a + 1)), q0 = frontQuer(f, p), stellen = [];
    const panzer = reihe([['t80', zahl(T.gaT80, 1) + (endkampf ? ENDKAMPF.panzer : 0)], ['btr82', zahl(T.gaBtr, 1)]]), mann = Math.round(zahl(T.gaMann, GROSS.trupp) * (endkampf ? ENDKAMPF.mann : 1));
    // Paket 4 (Gregor 7.12.): zuerst die nächsten Einfallstraßen (server/einfall.mjs), die übrigen Stellen wie früher daneben, mindestens GROSS.abstand[0] auseinander
    const GQ = gassen?.length ? new Map(gassen.map(g => [frontQuer(f, g), g])) : null;
    const E = GQ ? [...GQ.keys()].filter(q => GQ.get(q).weg) : einfallStrassen(r.welt, f).map(e => ({ t: e.t, d: Math.abs(e.t - q0) })).filter(o => o.d <= EINFALL.weit).sort((x, y) => x.d - y.d).slice(0, n).map(o => o.t), plan = GQ ? [...GQ.keys()] : [...E];
    if (!GQ) for (let q = q0 - (n - 1) / 2 * 100, v = 0; plan.length < n && v < 12; v++, q += GROSS.abstand[0] + this.rnd() * (GROSS.abstand[1] - GROSS.abstand[0])) if (plan.every(t => Math.abs(t - q) >= GROSS.abstand[0])) plan.push(q);
    plan.sort((x, y) => x - y);
    for (const q1 of plan) {
      let q = q1, auf = GQ?.has(q1) ? { x: GQ.get(q1).x, z: GQ.get(q1).z } : frontPunkt(f, linieAn(f, q), q), K = null; const einfall = E.includes(q1);
      if (panzer.length && GQ && !einfall) K = r.linie.panzerQuer(q, auf, panzer);   // 20.12. Gasse ohne Feldweg: querfeldein hindurch (server/linie.mjs)
      if (panzer.length && (!GQ || einfall)) for (const dq of einfall ? [0] : [0, 35, -35, 70, -70, 105, 140]) {   // keine Anfahrt außer Sicht: die Stelle etwas verschieben (nicht zu nah an die vorige)
        if (!einfall && stellen.length && q + dq < stellen[stellen.length - 1].q + GROSS.abstand[0] * 0.8) continue;
        const p2 = frontPunkt(f, linieAn(f, q + dq), q + dq); K = r.kolonnen.starten(SEITE.N, p2, [150, 800], panzer, true);
        if (K) { q += dq; auf = p2; break; }
        if (GQ) { K = r.linie.panzerQuer(q, auf, panzer); break; }   // 20.12. kein Straßenweg außer Sicht: querfeldein durch die Gasse
      }
      let m = 0; const trupps = [];
      for (const [i, je] of (mann ? teile(mann, 8) : []).entries()) {   // 0.99.40 mehr als 8 Mann: mehrere Trupps nebeneinander
        const o = this.platz(GQ ? LINIE.tief : GROSS.tief, q + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 12), vor = r.gegner.trupps.length; if (!o) continue;
        const k = r.gegner.trupp(r.gegner.spieler(SEITE.N), je, 0, false, false, SEITE.N, o), t = k && r.gegner.trupps.length > vor ? r.gegner.trupps.at(-1) : null;
        if (t) { t.ziel = { x: auf.x, z: auf.z }; trupps.push(t); m += k; }
      }
      if (K && r.einst.truppen?.vorruecken) r.vorruecken?.binden(K, SEITE.N, { zusatz: true });   // 0.98.2 auf dem T-90 sitzt oft Infanterie auf (server/vorruecken.mjs)
      if (K || trupps.length) stellen.push({ q, auf, K, trupp: trupps[0] ?? null, trupps, start: (K?.glieder.length ?? 0) + m, einfall });
    }
    if (!stellen.length) return 0;
    const mitte = { x: stellen.reduce((a, s) => a + s.auf.x, 0) / stellen.length, z: stellen.reduce((a, s) => a + s.auf.z, 0) / stellen.length }, pkt = pktText(mitte.x, mitte.z, rahmen(r.welt.meta));
    this.letzteQ = stellen.reduce((a, s) => a + s.q, 0) / stellen.length; this.f = -1;
    this.lauf = { seit: 0, stellen, gegen: null, endkampf, mitte, pkt };
    if (endkampf) r.gegner.funk(`📻 Funk: „Achtung, letzter Großangriff bei ${pkt}! Feind greift mit allem an ${stellen.length} Stellen der Linie an – haltet durch!“`, SEITE.N, null, 'auftrag');
    else r.gegner.funk(`📻 Funk: „Achtung, Großangriff! Feind bricht bei ${pkt} ein – Panzer und Infanterie an ${stellen.length} Stellen. Werft ihn zurück!“`, SEITE.N, null, 'auftrag');
    this.melden(); if (!endkampf && !ziel) this.transport(mitte, pkt, fern === 'immer', mittel);   // 13.12. NH90 oder Lkw zum Einbruch (server/hubschrauber.mjs, server/lkwtransport.mjs)
    r.gegner.funk(`📻 Funk: „Sturm! Angriff an ${stellen.length} Stellen, Panzer voraus!“`, SEITE.BW, null, 'auftrag');
    return stellen.length;
  }
  // 13.12. Zeile für die Auftragsliste der Bundeswehr (Pfeil, Kreis auf der Karte, Fortschritt = ausgeschaltete Kräfte); null ohne laufenden Großangriff
  eintrag() {
    const L = this.lauf; if (!L || !this.krieg) return null;
    const start = L.stellen.reduce((x, s) => x + s.start, 0);
    return { id: 'einbruch', sym: '⚠️', text: `Feind bricht bei ${L.pkt} ein – werft ihn zurück`, f: Math.max(0, this.f), z: start, ok: 0, ort: [Math.round((L.letzter ?? L.mitte).x * 10) / 10, Math.round((L.letzter ?? L.mitte).z * 10) / 10], r: L.letzter ? 25 : EINBRUCH.r };
  }
  melden() { if (this.raum.aufgaben) this.raum.aufgaben.geaendert = true; }
  // lebende Kräfte einer Stelle: Fahrzeuge und Soldaten
  kraefte(s) {
    const tr = new Set(s.trupps ?? (s.trupp ? [s.trupp] : []));
    return { fz: s.K ? s.K.glieder.filter(x => !x.platt && x.kolonne?.K === s.K) : [], mann: tr.size ? [...this.raum.zombies.liste.values()].filter(z => tr.has(z.trupp) && !z.tot) : [] };
  }
  staerke(s) {
    const g = s.K ? s.K.glieder.filter(x => !x.platt && x.kolonne?.K === s.K).length : 0;
    const tr = new Set(s.trupps ?? (s.trupp ? [s.trupp] : [])); let m = 0; if (tr.size) for (const z of this.raum.zombies.liste.values()) if (tr.has(z.trupp) && !z.tot) m++;
    return g + m;
  }
  verfolgen(dt) {
    const L = this.lauf; L.seit += dt;
    if ([...this.raum.lauf.values()].some(l => !l.bot && !l.unten && (l.seite ?? SEITE.BW) !== SEITE.N && Math.hypot(l.x - L.mitte.x, l.z - L.mitte.z) < ZAEHLT.nah)) L.dabei = (L.dabei ?? 0) + dt;
    const jetzt = L.stellen.reduce((x, s) => x + this.staerke(s), 0), start = L.stellen.reduce((x, s) => x + s.start, 0);
    const T = this.T, nach = zahl(T.gsNach, GROSS.nach), verlust = zahl(T.gsVerlust, GROSS.verlust * 100) / 100;
    if (!L.gegen && T.gsAn !== false && (L.seit > nach || jetzt < start * (1 - verlust))) L.gegen = this.gegenstoss() ?? { fehl: true };
    const f = Math.max(0, start - jetzt); if (f !== this.f) { this.f = f; this.melden(); }
    const wenig = !L.endkampf && jetzt > 0 && jetzt <= Math.max(VERSPRENGT.zeigen, start * VERSPRENGT.anteil) ? L.stellen.map(s => this.kraefte(s)) : [], rest = wenig.flatMap(k => [...k.fz, ...k.mann]);
    const alt = L.letzter; L.letzter = rest.length && rest.length <= VERSPRENGT.zeigen ? rest.reduce((a, b) => (Math.hypot(a.x - L.mitte.x, a.z - L.mitte.z) <= Math.hypot(b.x - L.mitte.x, b.z - L.mitte.z) ? a : b)) : null;
    if (L.letzter !== alt || L.letzter) this.melden();
    L.versprengt = rest.length && !wenig.some(k => k.fz.length) && jetzt <= Math.max(1, Math.floor(start * VERSPRENGT.anteil)) ? (L.versprengt ?? 0) + dt : 0;
    if (L.seit > GROSS.ende || (!jetzt && L.gegen) || L.versprengt >= VERSPRENGT.s) {
      this.lauf = null; this.melden(); const abgewehrt = jetzt <= start * 0.3;
      if (!abgewehrt && !L.endkampf) this.raum.gegner.funk(`📻 Funk: „Der Feind hat sich bei ${L.pkt} festgesetzt. Meidet die Gegend oder räumt sie später.“`, SEITE.N, null, 'auftrag');
      if (!L.endkampf) this.ruheStarten(abgewehrt);
      if (abgewehrt && !L.endkampf && (L.dabei ?? 0) >= ZAEHLT.s) this.raum.aufgaben?.einbruchAbgewehrt(L.pkt);
      this.raum.linie?.rueckzugPlanen(L);   // 20.12. LVL2 Stufe 5: der Gegenstoß hält kurz und geht dann hinter die Linie zurück
    }   // 0.99.85 Ruhephase (nicht nach dem Endkampf: server/einsatz.mjs)
  }
  // Gegenstoß der Bundeswehr gegen die stärkste Stelle (s: Stelle erzwingen)
  gegenstoss(s = null) {
    const r = this.raum, L = this.lauf, T = this.T;
    s ??= L ? L.stellen.reduce((x, y) => (this.staerke(y) > this.staerke(x) ? y : x)) : null; if (!s) return null;
    if (r.linie?.an) s.gegenZiel ??= r.linie.gegenZiel(s.q);   // 20.12. LVL2 Stufe 5: bis ins Niemandsland vor die nächste Feldweg-Gasse
    const zz = s.gegenZiel ?? s.auf;
    const nM = zahl(T.gsMarder, 1), puma = nM > 0 && this.rnd() < 0.4 ? 1 : 0, arten = reihe([['leopard', zahl(T.gsLeopard, 1)], ['marder', nM - puma], ['puma', puma]]), mann = zahl(T.gsMann, GROSS.gegenTrupps * GROSS.trupp);   // Paket 3c: in 40 % der Gegenstöße fährt ein Puma statt eines Marders
    let K = null;
    if (arten.length) for (const dq of [0, 40, -40, 80, -80]) if ((K = r.kolonnen.starten(SEITE.BW, s.gegenZiel && !dq ? zz : frontPunkt(r.gegner.front, linieAn(r.gegner.front, s.q + dq), s.q + dq), GEGEN.start, arten, true))) break;
    const marder = K?.glieder.find(g => g.art === 'marder' || g.art === 'puma') ?? null;
    if (K) { K.feuerschutz = K.glieder.length > 1 && K.glieder.some(g => g.art === 'leopard'); K.vorstoss = true; }   // der Marder (das letzte Fahrzeug) hält und schießt, die Leopard stoßen in Sprüngen vor (kolonne.mjs SPRUNG)
    let m = 0;
    if (marder && mann) { this.gegenListe.push({ K, s, mann, marder, ab: false }); m = mann; }   // 0.99.40 die Panzergrenadiere fahren im Marder mit (gegenDenken)
    else if (K && mann && r.einst.truppen?.vorruecken) {   // ohne Marder: zu Fuß im Einzelfile hinter dem Leopard (server/vorruecken.mjs)
      const je = teile(mann, GEGEN.trupp), v = r.vorruecken.binden(K, SEITE.BW, { trupps: je.length, n: je[0] });
      for (const t of v.trupps) { t.ziel = { x: zz.x, z: zz.z }; t.gegenstoss = true; m += [...r.zombies.liste.values()].filter(z => z.trupp === t && !z.tot).length; }
    } else if (mann)
    for (const [i, je] of teile(mann, GEGEN.trupp).entries()) {
      const o = this.platz(-GROSS.gegenTief, s.q + (i - 0.5) * 40); if (!o) continue;
      const vor = r.gegner.trupps.length, n = r.gegner.trupp(r.gegner.spieler(SEITE.BW), je, 0, false, false, SEITE.BW, o);
      if (n && r.gegner.trupps.length > vor) { Object.assign(r.gegner.trupps[r.gegner.trupps.length - 1], { ziel: { x: zz.x, z: zz.z }, gegenstoss: true }); m += n; }
    }
    if (!K && !m) return null;
    r.gegner.funk(`📻 Funk: „Gegenstoß! Leopard und Marder mit ${m} Mann Infanterie greifen an, Marder gibt Feuerschutz.“`, SEITE.N, null, 'auftrag');
    r.gegner.funk('📻 Funk: „Feindpanzer im Gegenstoß! Panzerabwehr nach vorn!“', SEITE.BW, null, 'auftrag');
    return { K, m, s };
  }
  // 0.99.40 Panzergrenadiere im Marder: absitzen nahe am Ziel, beim Halt der Kolonne, bei Feind in Sicht oder wenn der Marder getroffen/zerstört ist
  gegenDenken() {
    const r = this.raum;
    for (const g of [...this.gegenListe]) {
      const { K, s, marder: M } = g, imZug = r.kolonnen.liste.includes(K) || !!M.kolonne;
      const zerstoert = M.platt, nah = Math.hypot(M.x - s.auf.x, M.z - s.auf.z) < GEGEN.absitzen, halt = K.phase !== 'fahrt' || (K.bahn && K.s >= K.bahn.lang - 25);
      const feind = !zerstoert && r.kolonnen.feinde(SEITE.BW).some(t => Math.hypot(t.x - M.x, t.z - M.z) <= GEGEN.feind && (t.fz || r.welt.kollision.sichtfrei(M.x, M.z, t.x, t.z, 0, 0)));
      if (!(zerstoert || nah || halt || feind || !imZug || (M.lp !== undefined && M.lpMax && M.lp < M.lpMax))) continue;
      this.gegenListe.splice(this.gegenListe.indexOf(g), 1);
      this.absitzen(g, zerstoert);
    }
  }
  absitzen(g, zerstoert) {
    const r = this.raum, { K, s, marder: M, mann } = g, V = r.vorruecken;
    const leo = K.glieder.find(x => x.art === 'leopard' && !x.platt) ?? null, je = teile(mann, GEGEN.trupp);
    let trupps = [];
    if (!zerstoert && leo && r.einst.truppen?.vorruecken) trupps = V.binden(leo.kolonne?.K ?? K, SEITE.BW, { trupps: je.length, n: je[0], fz: leo, platz: M }).trupps;   // im Einzelfile hinter den Leopard
    else for (const [i, n] of je.entries()) {   // Marder zerstört oder kein Leopard: neben dem Marder heraus, dann auf das Ziel
      const o = (zerstoert ? V.freiNeben(M) : V.platzHinter(M, 3 + i * 4)) ?? V.freiNeben(M); if (!o) continue;
      const vor = r.gegner.trupps.length; if (r.gegner.trupp(r.gegner.spieler(SEITE.BW), n, 0, false, false, SEITE.BW, o) && r.gegner.trupps.length > vor) trupps.push(r.gegner.trupps.at(-1));
    }
    const zz = s.gegenZiel ?? s.auf, ziel = { x: zz.x, z: zz.z };
    for (const t of trupps) {
      t.ziel = ziel; t.gegenstoss = true;
      if (zerstoert) for (const z of r.zombies.liste.values()) if (z.trupp === t && !z.tot) r.zombies.treffer(z, z.lpMax * (GEGEN.sturz[0] + this.rnd() * (GEGEN.sturz[1] - GEGEN.sturz[0])), M.x, M.z, null, { rueck: 0, taumel: 0.7 });
    }
    if (trupps.length) r.gegner.funk('📻 Funk: „Panzergrenadiere sitzen ab!“', SEITE.N, null, 'auftrag');
    return trupps;
  }
}
