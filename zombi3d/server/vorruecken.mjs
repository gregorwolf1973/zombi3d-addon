// 0.97.0 Infanterie rückt mit Panzern vor (Gregor; nur Krieg/Gefecht; Verwaltung „Infanterie rückt mit Panzern vor“, Testmenü „Vorstoß mit Infanterie“).
// Quellen und Regeln, die das Spiel übernimmt:
//  - Gefecht der verbundenen Waffen: Panzer und Panzergrenadiere kämpfen zusammen; Infanterie schützt den Panzer vor Panzerabwehrtrupps (RPG, Panzerfaust),
//    der Panzer gibt Feuerschutz (https://de.wikipedia.org/wiki/Panzergrenadier, https://en.wikipedia.org/wiki/Combined_arms).
//  - BW: Panzer (Leopard/Marder) fährt vorn, die Infanterie folgt abgesessen dahinter, seit 9.12. als Haufen im Wannenschatten mit zwei Sicherern (haufenPlatz); Sicherheit vor Tempo:
//    der Panzer fährt Schrittgeschwindigkeit (seit 0.99.37 ohne auf die Infanterie zu warten), hält bei Feindkontakt, die Infanterie geht seitlich in Deckung und bekämpft zuerst Panzerabwehrschützen.
//  - N: „Tank Desant“ (Танковый десант): Infanterie sitzt oben auf Wanne/Heck auf, ist dort stark gefährdet (MG, Sprengfeuer, hohe Silhouette), sitzt bei Feindkontakt,
//    Beschuss oder erst in der Schlussphase kurz vor dem Ziel ab und kämpft zu Fuß weiter; Panzer fahren auch ganz ohne Infanterie vor
//    (https://en.wikipedia.org/wiki/Tank_desant; Ukraine 2022–24 laut Berichten oft Panzer allein oder mit wenigen Aufgesessenen – der Anteil „ohne“ ist hier eine Annahme, VOR.ohne).
//  - Wird der Panzer zerstört, springen/fallen die Aufgesessenen ab (Sturzschaden) und kämpfen zu Fuß weiter.
// Technik: Das Fahrzeug fährt als Kolonne mit einem Glied (server/kolonne.mjs, K.tempo bremst/hält); Soldaten sind normale Gefechtssoldaten (server/gegner_ki.mjs).
// Aufgesessene (z.reiter) denken nicht, dieses System setzt Ort/Blick auf dem Fahrzeug; der Client zeichnet sie sitzend ('vs', client/gegnerklient.mjs).
import { SEITE, himmelsName } from '../gemeinsam/front.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { FAHRZEUGE, FAHRNAME, lokalZuWelt, TURM } from '../gemeinsam/fahrzeuge.mjs';
import { sitzplaetze, deckHoehe } from '../gemeinsam/vorruecken.mjs';
import { lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { vor, unterBeschuss, GEH, LAUF } from './gegner_ki.mjs';
import { SPRUNG } from './kolonne.mjs';
import { bahnPunkt, bahnWinkel } from './strassennetz.mjs';

export const VOR = { langsam: 0.7, tempo: 1.4, tempoReiter: 3.5, tempoFern: 2.4, fern: 200, warte: 30, dicht: 15, weiter: 9, ruhe: 10, trupp: 6, reiter: [3, 5], ohne: 0.2, absitzNah: 120, haltNah: 150, alle: 300, start: [150, 450], ende: 900, ziel: 25, sturz: [0.2, 0.7], gefahr: 300, hinter: 3,
  // 0.99.153 Paket G (Gregor): in bebautem Gebiet geht die Infanterie der Bundeswehr 10–20 m VOR dem Panzer (vorn m vor dem Bug), damit Panzerabwehrtrupps ihn nicht überfallen;
  // bebaut = mindestens bebautN Gebäude im Umkreis bebautR m um den Panzer oder um den Punkt bebautVor m voraus auf seiner Route, zurück ins offene Gelände erst unter bebautAus;
  // rand: m neben der Wanne (zwei Reihen an den Straßenrändern); zurueck: hängt mehr als die Hälfte weiter als so viel m hinter ihrem Platz, fährt der Panzer im Schritt
  vorn: [10, 20], vornMax: 6, rand: 1.0, bebautR: 45, bebautN: 6, bebautAus: 3, bebautVor: 25, zurueck: 8 };   // m/s, m, s, Mann, Anteil N-Panzer ohne Infanterie, s, m, s, Sturzschaden (Anteil der Lebenskraft)
const BW_ARTEN = ['leopard', 'marder', 'puma'], N_ARTEN = ['t80'];
const frei = (a, b, rnd) => a + rnd() * (b - a);

// 9.12. Plätze hinter dem Panzer (lang: m nach hinten ab VOR.hinter hinter dem Heck, quer: m nach rechts, seitlich: ±1 sichert nach rechts/links, 0 = im Haufen).
// Der Haufen bleibt im Schatten der Wanne (|quer| ≤ halbe Breite), versetzt nebeneinander und hintereinander; Nr. 3 und 4 gehen abseits und sichern die Flanken.
const HAUFEN = [[0, -0.75], [0, 0.75], null, null, [-1.5, 0], [-1.6, -1.3], [-1.6, 1.3], [-3.1, -0.6], [-3.1, 0.7], [-4.6, 0], [-4.7, -1.3], [-4.7, 1.3]];
export function haufenPlatz(i, breite) {
  if (i === 2 || i === 3) return [1.5, (i === 2 ? 1 : -1) * (breite / 2 + 2.4), i === 2 ? 1 : -1];   // Sicherer an den hinteren Ecken, Blick nach außen
  const h = HAUFEN[i] ?? [-6.2 - 1.5 * Math.floor((i - HAUFEN.length) / 2), ((i % 2) ? 0.7 : -0.7)];
  return [h[0], Math.max(-breite / 2, Math.min(breite / 2, h[1])), 0];
}
// 0.99.153 Paket G: Platz Nr. i von n vor dem Panzer – zwei Reihen an den Straßenrändern, versetzt, gleichmäßig über VOR.vorn m vor dem Bug: [m vor dem Bug, quer (rechts +), Seite ±1]
export function vorausPlatz(i, n, breite) {
  const reihen = Math.max(1, Math.ceil(n / 2)), r = i >> 1, seite = i % 2 ? -1 : 1, [a, b] = VOR.vorn;
  const lang = reihen > 1 ? a + (b - a) * (r + (seite < 0 ? 0.5 : 0)) / (reihen - 0.5) : (a + b) / 2;
  return [Math.min(b, lang), seite * (breite / 2 + VOR.rand), seite];
}
// Zahl der Gebäude (Kollisionsflächen) mit Mitte im Umkreis r um (x, z)
export function gebaeudeNah(kollision, x, z, r) {
  let n = 0; for (const p of kollision.polys ?? []) { if (p.tot || p.x1 < x - r || p.x0 > x + r || p.z1 < z - r || p.z0 > z + r) continue; if (Math.hypot((p.x0 + p.x1) / 2 - x, (p.z0 + p.z1) / 2 - z) <= r) n++; }
  return n;
}
export class VorrueckSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { for (const v of this.liste ?? []) for (const z of v.reiter ?? []) { z.reiter = null; z.deck = 0; } this.liste = []; this.t = null; this.seiteN = 0; this.nr = 0; this.vsAlt = ''; this.vsT = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  // 0.99.40 Werte aus der Verwaltung (Angriffe → Vorrücken mit Infanterie), sonst die Vorgabe
  zahl(k, vor) { const v = this.raum.einst.truppen?.[k]; return Number.isFinite(+v) && v !== null && v !== '' ? Math.max(0, +v) : vor; }
  schritt(dt) {
    const r = this.raum, an = r.einst.truppen?.vorruecken;
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    if (an) {
      const alle = this.zahl('vrAlle', VOR.alle); this.t = Math.min(this.t ?? alle, alle) - dt;
      if (this.t <= 0) {
        const seite = [SEITE.N, SEITE.BW][this.seiteN++ % 2];
        this.t = r.gegner.spieler(seite).size && !this.liste.some(v => v.seite === seite) && this.starten(seite) ? alle * (0.8 + this.rnd() * 0.4) : 20;
      }
    }
    for (const v of [...this.liste]) this.denken(v, dt);
    if ((this.aufraeumT = (this.aufraeumT ?? 1) - dt) <= 0) { this.aufraeumT = 1; this.verwaisteAbsetzen(); }
    this.senden(dt);
  }
  // Soldaten dieses Vorstoßes (lebend, auch Aufgesessene)
  mitglieder(v) { return v.trupps.flatMap(t => [...this.raum.zombies.liste.values()].filter(z => z.trupp === t && !z.tot)); }

  // freier Platz hinter dem Fahrzeug (Abstand m), sonst irgendwo in der Nähe
  platzHinter(g, abstand) {
    const k = this.raum.welt.kollision, ok = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.4) && (this.raum.welt.innen?.hausAn(x, z) ?? -1) < 0;
    for (const dl of [0, 3, 6, -3, 9]) for (const q of [0, 2, -2, 5, -5]) { const [x, z] = lokalZuWelt(g, -(g.l / 2 + abstand + dl), q); if (ok(x, z)) return { x, z }; }
    return null;
  }
  // Vorstoß der Seite `seite` auf `ziel` (Spieler oder Punkt; sonst ein Spieler der anderen Seite). opt: { mit: true/false } erzwingt N mit/ohne Aufgesessene
  starten(seite, ziel = null, opt = {}) {
    const r = this.raum, arten = [...(seite === SEITE.BW ? BW_ARTEN : N_ARTEN)].sort(() => this.rnd() - 0.5);
    let K = null; for (const a of arten) if ((K = r.kolonnen.starten(seite, ziel, VOR.start, [a]))) break;
    if (!K) return null;
    Object.assign(K, { tempo: VOR.tempo, vorruecken: true });
    const v = this.binden(K, seite, { mit: opt.mit }), fz = v.fz;
    r.gegner.funk(seite === SEITE.BW ? `📻 Funk: „Feindmeldung: Panzer ${FAHRNAME[fz.art]} mit abgesessener Infanterie rückt aus ${himmelsName(seite)} vor!“` : `📻 Funk: „Feindmeldung: Panzer ${v.reiter.length ? 'mit aufgesessener Infanterie' : 'ohne Infanterie'} rückt aus ${himmelsName(seite)} vor!“`, seite === SEITE.BW ? SEITE.N : SEITE.BW, fz);
    return v;
  }
  // 0.98.2 Infanterie an eine vorhandene Kolonne (Großangriff, Gegenstoß) binden: BW – `trupps` Trupps im Einzelfile hinter dem Fahrzeug fz (Vorgabe: das erste Glied);
  // N – mit (Vorgabe: je nach VOR.ohne) sitzen 3–5 Mann zusätzlich auf. Die Soldaten entstehen hinter dem Fahrzeug.
  binden(K, seite, opt = {}) {
    const r = this.raum, fz = opt.fz ?? K.glieder[0], v = { nr: ++this.nr, seite, K, fz, t: 0, trupps: [], reiter: [], reihe: false, wartet: false, kontakt: null, ohne: false, gefahr: null };
    const reiterMax = Math.round(this.zahl('vrReiter', VOR.reiter[1])), mit = seite === SEITE.N && reiterMax > 0 && (opt.mit ?? this.rnd() >= this.zahl('vrOhne', VOR.ohne * 100) / 100);
    if (seite === SEITE.BW || mit) {
      for (let i = 0; i < (seite === SEITE.BW ? (opt.trupps ?? 1) : 1); i++) {
        const n = seite === SEITE.BW ? (opt.n ?? Math.round(this.zahl('vrMann', VOR.trupp))) : Math.round(frei(Math.min(VOR.reiter[0], reiterMax), reiterMax + 1, this.rnd) - 0.5), vorher = r.gegner.trupps.length, o = (opt.platz ? this.platzSeite(opt.platz, i) : null) ?? this.platzHinter(fz, 9 + i * 7);   // 0.99.40 platz: seitlich vorn aus dem Marder (zwischen Marder und Leopard)
        const m = o ? r.gegner.trupp(r.gegner.spieler(seite), n, 0, false, false, seite, o) : 0, t = m && r.gegner.trupps.length > vorher ? r.gegner.trupps.at(-1) : null;
        if (!t) continue;
        v.trupps.push(t); t.art = 'angriff'; t.reihe = false;
        if (seite === SEITE.BW) { t.vorrueck = v; t.begleiter = (z, ctx, dt) => this.begleiten(v, z, ctx, dt); v.reihe = true; }
        else this.aufsitzen(v, t);
      }
    }
    v.ohne = !v.trupps.length;
    if (seite === SEITE.N && !opt.zusatz) K.tempo = v.reiter.length ? VOR.tempoReiter : undefined;
    this.liste.push(v);
    return v;
  }
  // Soldaten des Trupps auf die Sitzplätze setzen
  aufsitzen(v, t) {
    const plaetze = sitzplaetze(v.fz.art), soldaten = [...this.raum.zombies.liste.values()].filter(z => z.trupp === t && !z.tot);
    soldaten.slice(0, plaetze.length).forEach((z, i) => {
      const [lang, quer] = plaetze[i]; z.reiter = { fz: v.fz, lang, quer, dw: quer === 0 ? 0 : quer > 0 ? Math.PI / 2 : -Math.PI / 2 }; z.deck = deckHoehe(v.fz.art, i); v.reiter.push(z); this.setzen(z);
    });
    for (const z of soldaten.slice(plaetze.length)) z.reiter = null;
  }
  setzen(z) {
    const R = z.reiter, [x, zz] = lokalZuWelt(R.fz, R.lang, R.quer); z.x = x; z.z = zz; z.blick = R.fz.w + R.dw; z.ebene = 0; z.anim = 0;
    const gel = this.raum.welt?.gelaende; z.sitzKorr = gel ? lageAufGelaende(gel, R.fz.art, R.fz.x, R.fz.z, R.fz.w).y - gel.terrainAn(x, zz) : 0;   // 0.99.150 Deck folgt dem gezeichneten Fahrzeug (gemeinsam/vorruecken.mjs sitzFuss)
  }
  // nächster Feind (Punkt) oder 80 m voraus
  gefahrVon(v) {
    const feinde = this.raum.kolonnen.feinde(v.seite); let best = null, bd = VOR.gefahr;
    for (const t of feinde) { const d = Math.hypot(t.x - v.fz.x, t.z - v.fz.z); if (d < bd) { bd = d; best = t; } }
    return best ? { x: best.x, z: best.z } : { x: v.fz.x + Math.sin(v.fz.w) * 80, z: v.fz.z + Math.cos(v.fz.w) * 80 };
  }
  // 0.99.22 Feind (Spieler/Bot der Gegenseite) höchstens r m vom Fahrzeug und mit freier Sicht?
  feindNah(v, r) {
    const k = this.raum.welt.kollision;
    return this.raum.kolonnen.feinde(v.seite).some(t => Math.hypot(t.x - v.fz.x, t.z - v.fz.z) <= r && (t.fz || k.sichtfrei(v.fz.x, v.fz.z, t.x, t.z, 0, 0)));
  }
  // die Infanterie hinter dem Panzer (aus gegner_ki.mjs denken): Einzelfile; true = er folgt, false = freie Hand (Kontakt/Panzer verloren)
  begleiten(v, z, ctx, dt) {
    let fz = v.fz; const t = z.trupp, S = z.s;
    if (fz.platt || !this.liste.includes(v)) return false;
    const Kf = fz.kolonne?.K, springt = Kf?.sprungBis > Kf?.s;   // 0.99.40 der Panzer springt vor (Gegenstoß): mitgehen statt in Deckung bleiben
    if (v.kontakt !== null && !springt) {   // Feindkontakt: seitlich in Deckung gehen und sichern
      S.flanke ||= (z.id % 2 ? 1 : -1);
      S.absitzen ??= { ...(v.gefahr ?? this.gefahrVon(v)), halt: 14 + ctx.rnd() * 10 };
      z.anim = 0; z.geduckt = true; return true;
    }
    // 9.12. Gregor: „Hinter dem Panzer gehen die Soldaten als Haufen, um die Deckung des Panzers zu nutzen – einige nebeneinander und hintereinander, einige abseits, die rechts/links sichern“
    const alle = v.trupps.flatMap(q => (q.glieder ?? []).filter(m => !m.tot)), ia = alle.indexOf(z); if (ia < 0) return false;
    // 11.12. Gregor: „max. 6 Infanteristen vor dem Panzer, der Rest dahinter. Wenn es zwei Panzer oder Schützenpanzer sind, teilen sie sich auf.“ – Mann ia gehört zum Fahrzeug ia % m
    const kfz = this.kampfFahrzeuge(v), m = kfz.length; fz = kfz[ia % m]; const i = Math.floor(ia / m), n = Math.floor(alle.length / m) + (ia % m < alle.length % m ? 1 : 0), nVorn = Math.min(n, VOR.vornMax);
    const F = FAHRZEUGE[fz.art];
    S.vorn = v.voraus && i < nVorn;
    if (S.vorn) {   // 0.99.153 Paket G: bebautes Gebiet – 10–20 m vor dem Panzer, an beiden Straßenrändern
      const { x: px, z: pz, w, seite } = this.platzVoraus(v, i, nVorn, fz), d = Math.hypot(px - z.x, pz - z.z); S.vorAb = d;
      if (d < 0.8) { z.anim = 0; z.blick = w + seite * 0.5; z.geduckt = Math.abs(fz.v) < 0.3; return true; }   // der Panzer steht: knien und nach vorn außen sichern
      z.geduckt = false;
      if (!vor(z, { x: px, z: pz, e: 0 }, d > 6 ? LAUF : Math.min(LAUF, Math.max(GEH, Math.abs(fz.v) * 1.15 + 0.3 + d * 0.4)), ctx, dt)) z.haengtN = 0;
      return true;
    }
    S.vorAb = undefined;
    const hinten = (F.kv ?? 0) - (F.kl ?? F.l) / 2 - VOR.hinter, [lang, quer, seitlich] = haufenPlatz(v.voraus ? i - nVorn : i, F.b);
    const [px, pz] = lokalZuWelt(fz, hinten + lang, quer), d = Math.hypot(px - z.x, pz - z.z), blick = seitlich ? fz.w + seitlich * Math.PI / 2 : fz.w;
    if (d < 0.6) { z.anim = 0; z.blick = blick; z.geduckt = seitlich !== 0; return true; }
    z.geduckt = false;
    vor(z, { x: px, z: pz, e: 0 }, d > 14 ? LAUF : Math.min(Math.abs(fz.v) > 2 || d > 3 ? LAUF : GEH, Math.max(0.9, Math.abs(fz.v) * 1.1 + 0.4 + d * 0.3)), ctx, dt);
    return true;
  }
  // 0.99.153 Paket G: Platz i von n vor dem Panzer auf dessen Route (K.bahn; ohne Route geradeaus), an den Straßenrand gerückt; ist der Rand verbaut, näher zur Mitte → { x, z, w, seite }
  // Kampffahrzeuge der Kolonne (Turm mit Kanone oder Maschinenkanone, nicht zerstört), auf die sich die Infanterie aufteilt; mindestens das eigene Fahrzeug
  kampfFahrzeuge(v) {
    const K = v.fz.kolonne?.K ?? v.K, l = (K?.glieder ?? []).filter(g => g && !g.platt && !g.wrack && (g === v.fz || TURM[g.art]?.waffe === 'kanone' || TURM[g.art]?.waffe === 'mk'));
    return l.includes(v.fz) ? l : [v.fz, ...l];
  }
  platzVoraus(v, i, n, fz = v.fz) {
    const K = fz.kolonne?.K ?? v.K, F = FAHRZEUGE[fz.art], bug = (F.kv ?? 0) + (F.kl ?? F.l) / 2, [lang, quer, seite] = vorausPlatz(i, n, F.b);
    const k = this.raum.welt.kollision, frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.15) && (this.raum.welt.innen?.hausAn(x, z) ?? -1) < 0;
    const gi = K?.glieder ? Math.max(0, K.glieder.indexOf(fz)) : 0, bahn = K?.bahn, s0 = bahn ? Math.max(0, K.s - gi * (K.abstand ?? 20)) : 0;
    let mx, mz, w;
    if (bahn && Math.hypot(bahnPunkt(bahn, s0)[0] - fz.x, bahnPunkt(bahn, s0)[1] - fz.z) < 6) { const s = Math.min(bahn.lang, s0 + bug + lang); [mx, mz] = bahnPunkt(bahn, s); w = bahnWinkel(bahn, s); }
    else { [mx, mz] = lokalZuWelt(fz, bug + lang, 0); w = fz.w; }
    const rx = Math.cos(w), rz = -Math.sin(w);   // nach rechts (wie lokalZuWelt: quer)
    for (const f of [1, 0.7, 0.4, 0]) { const x = mx + rx * quer * f, z = mz + rz * quer * f; if (frei(x, z) || f === 0) return { x, z, w, seite }; }
  }
  // bebautes Gebiet um den Panzer oder kurz voraus? (sekundenweise, mit Rückkehrschwelle)
  bebautPruefen(v, dt) {
    if ((v.bebautT = (v.bebautT ?? 0) - dt) > 0) return v.voraus;
    v.bebautT = 1;
    const fz = v.fz, k = this.raum.welt.kollision, [ax, az] = lokalZuWelt(fz, VOR.bebautVor, 0);
    const n = Math.max(gebaeudeNah(k, fz.x, fz.z, VOR.bebautR), gebaeudeNah(k, ax, az, VOR.bebautR));
    return (v.voraus = n >= (v.voraus ? VOR.bebautAus : VOR.bebautN));
  }
  denken(v, dt) {
    const r = this.raum, fz = v.fz, K = fz.kolonne?.K ?? v.K, jetzt = r.zombies.zeit; v.t += dt;   // das Fahrzeug kann in eine eigene Kolonne wechseln (Gegenstoß teilt sich)
    const mit = this.mitglieder(v), da = r.kolonnen.liste.includes(K) && !fz.platt && fz.kolonne?.K === K;
    v.reiter = v.reiter.filter(z => z.reiter && !z.tot);
    if (!mit.length && !da) { if (v.reiter.length) this.absitzen(v, fz.platt ? 'zerstoert' : 'ende'); this.liste.splice(this.liste.indexOf(v), 1); return; }
    if (v.t > VOR.ende) { this.absitzen(v, 'ende'); if (!mit.length) this.liste.splice(this.liste.indexOf(v), 1); }
    if (!da) { if (v.reiter.length) this.absitzen(v, fz.platt ? 'zerstoert' : 'ende'); v.reihe = false; K.tempo = undefined; return; }
    // Feindkontakt: ein Soldat sieht/schießt/wird beschossen, der Trupp hat jemanden gesehen oder der Panzer hält (Kolonne: halt/kampf)
    // 0.99.40 Bundeswehr: nur echter Kontakt (Beschuss oder ein Feind in Sicht) – das gemerkte Ziel und „der Trupp hat vor 10 s jemanden gesehen“ ließen den Panzer
    // tief im eigenen Gebiet alle 20–40 s halten (Gregor: „Die Gegenangriffe der BW sind zu langsam, außerdem scheinen die oft steckenzubleiben“)
    const kontakt = K.phase !== 'fahrt' || (v.seite === SEITE.BW ? mit.some(z => z.s.druck > 0 || z.s.sieht) : mit.some(z => z.s.druck > 0 || z.s.sieht || z.ziel) || v.trupps.some(t => t.gesehen && jetzt - t.gesehen.t < VOR.ruhe));
    if (kontakt) { if (v.kontakt === null) v.gefahr = this.gefahrVon(v); v.kontakt = jetzt; v.reihe = false; }
    else if (v.kontakt !== null && jetzt - v.kontakt > VOR.ruhe) { v.kontakt = null; v.gefahr = null; v.reihe = v.seite === SEITE.BW && !!mit.length; }
    if (v.seite === SEITE.BW) {
      const lebend = mit.filter(z => !z.tot), F = FAHRZEUGE[fz.art], hinten = (F.kv ?? 0) - (F.kl ?? F.l) / 2;
      const [hx, hz] = lokalZuWelt(fz, hinten, 0), dmin = Math.min(Infinity, ...lebend.map(z => Math.hypot(z.x - hx, z.z - hz)));
      // 0.99.37 Gregor: „Wartezeit beim BW-Angriff mit Panzer raus, die sollen an keiner Kreuzung warten“ – der Panzer wartet nicht mehr auf die Infanterie (v.wartet entfällt),
      // er fährt gleichmäßig weiter; er hält nur noch bei Feindkontakt. Hängt die Infanterie zurück (dmin > VOR.warte), fährt er im Schritt (VOR.langsam) statt anzuhalten.
      const fern = K.ziel && Math.hypot(K.ziel.x - fz.x, K.ziel.z - fz.z) > VOR.fern;   // weit vom Ziel: zügiger, die Infanterie läuft hinterher
      const voraus = lebend.length ? this.bebautPruefen(v, dt) : (v.voraus = false), vorne = lebend.filter(z => z.s.vorn), zurueck = voraus && vorne.filter(z => !(z.s.vorAb <= VOR.zurueck)).length > vorne.length / 2;   // 0.99.153 Paket G
      K.tempo = K.sprungBis > K.s ? SPRUNG.tempo   // 0.99.40 Gegenstoß: Sprung im Gefecht (server/kolonne.mjs SPRUNG), die Infanterie folgt
        : voraus ? (v.kontakt !== null ? 0 : zurueck ? VOR.langsam : VOR.tempo)   // bebaut: die Infanterie geht voraus – der Panzer fährt Schritt, bis sie vorn ist, und nie schneller als sie geht
        : lebend.length ? (v.kontakt !== null ? 0 : dmin > VOR.warte ? VOR.langsam : fern || (K.vorstoss && dmin < VOR.dicht) ? VOR.tempoFern : VOR.tempo) : undefined;   // ohne Infanterie fährt er normal weiter
      if (K.phase === 'fahrt' && v.kontakt !== null && !(K.sprungBis > K.s)) K.phase = 'halt';   // 0.99.62 jeder Vorstoß (nicht nur der Gegenstoß): halten, feuern, mit genug Infanterie der nächste Sprung   // 0.99.40 Gegenstoß: bei Kontakt halten und feuern, danach der nächste Sprung (kolonne.mjs)
    } else if (v.reiter.length) {
      K.tempo = K.sprungBis > K.s ? SPRUNG.tempo : v.kontakt !== null ? 0 : VOR.tempoReiter;   // 0.99.62 Sprung auch mit Aufgesessenen
      const amZiel = K.bahn && K.s >= K.bahn.lang - VOR.ziel;
      // 0.99.22 Gregor: „Ich habe noch keinen Soldaten von N auf einem Panzer sitzen sehen.“ Sie saßen beim ersten Kontakt irgendwo ab (Panzer hält 250 m weit weg,
      // ein Bot läuft voraus …) – meist außer Sicht der Spieler. Jetzt erst bei Beschuss/Treffer, einem Feind ≤ VOR.absitzNah m in Sicht, wenn der Panzer mit einem
      // Feind ≤ VOR.haltNah m hält, oder am Ziel.
      const reiterKontakt = mit.some(z => z.s.druck > 0) || this.feindNah(v, VOR.absitzNah) || (K.phase !== 'fahrt' && this.feindNah(v, VOR.haltNah));
      if (reiterKontakt || amZiel || v.reiter.some(z => z.lp < z.lpMax)) this.absitzen(v, amZiel && !reiterKontakt ? 'ziel' : 'kontakt');
      else for (const z of v.reiter) this.setzen(z);
    } else if (K.tempo !== undefined) K.tempo = undefined;
  }
  // Aufgesessene springen ab: auf einen freien Platz neben/hinter dem Fahrzeug, Deckung gegen die Gefahr; bei Zerstörung mit Sturzschaden
  absitzen(v, grund) {
    const r = this.raum, k = r.welt.kollision, g = v.fz, gefahr = v.gefahr ?? this.gefahrVon(v), plaetze = [[-(g.l / 2 + 2), 0], [0, g.b / 2 + 2], [0, -(g.b / 2 + 2)], [-(g.l / 2 + 4), 2], [-(g.l / 2 + 4), -2], [g.l / 3, g.b / 2 + 3], [g.l / 3, -(g.b / 2 + 3)]];
    let i = 0;
    for (const z of v.reiter) {
      let ort = null;
      for (let j = 0; j < plaetze.length && !ort; j++) {
        const [lang, quer] = plaetze[(i + j) % plaetze.length], [x, zz] = lokalZuWelt(g, lang + (j > 2 ? 1 : 0), quer);
        if (!k.blockiert(x, zz, ZOMBIE_RADIUS + 0.2) && (r.welt.innen?.hausAn(x, zz) ?? -1) < 0) ort = { x, z: zz };
      }
      i++;
      ort ??= this.freiNeben(g);   // 0.99.20 alle Plätze belegt: weiter weg suchen – nie im Wrack stehen lassen (Gregor: „sitzt dort und lässt sich nicht erschießen“)
      z.reiter = null; z.deck = 0; if (ort) { z.x = ort.x; z.z = ort.z; }
      z.s.absitzen = { x: gefahr.x, z: gefahr.z, halt: 6 + this.rnd() * 6 }; unterBeschuss(z, 1.5);
      if (grund === 'zerstoert') r.zombies.treffer(z, z.lpMax * frei(VOR.sturz[0], VOR.sturz[1], this.rnd), g.x, g.z, null, { rueck: 0, taumel: 0.7 });
    }
    v.reiter = []; (g.kolonne?.K ?? v.K).tempo = undefined;
  }
  // 0.99.40 freier Platz seitlich vorn am Fahrzeug (Trupp i: abwechselnd links/rechts), sonst null
  platzSeite(g, i) {
    const k = this.raum.welt.kollision, ok = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.4) && (this.raum.welt.innen?.hausAn(x, z) ?? -1) < 0, sg = i % 2 ? -1 : 1;
    for (const vorn of [g.l / 2 + 3, g.l / 2 + 6, g.l / 4]) for (const q of [sg * (g.b / 2 + 1.2), -sg * (g.b / 2 + 1.2), 0]) { const [x, z] = lokalZuWelt(g, vorn, q); if (ok(x, z)) return { x, z }; }
    return null;
  }
  // freie Stelle im Ring um das Fahrzeug (2–9 m vom Rumpf), nicht im Haus
  freiNeben(g) {
    const r = this.raum, k = r.welt.kollision, R0 = Math.hypot(g.l ?? 6, g.b ?? 3) / 2;
    for (let d = 2; d <= 9; d += 1.5) for (let a = 0; a < 16; a++) {
      const w = a / 16 * Math.PI * 2 + d, x = g.x + Math.sin(w) * (R0 + d), zz = g.z + Math.cos(w) * (R0 + d);
      if (!k.blockiert(x, zz, ZOMBIE_RADIUS + 0.2) && (r.welt.innen?.hausAn(x, zz) ?? -1) < 0) return { x, z: zz };
    }
    return null;
  }
  // 0.99.20 Aufgesessene ohne gültigen Vorstoß (Fahrzeug weg, Wrack, Liste geleert): absetzen, sonst stünde ihre KI still (gegner_ki soldatDenken: reiter → nichts tun)
  verwaisteAbsetzen() {
    const gueltig = new Set(); for (const v of this.liste) if (!v.fz.platt) for (const z of v.reiter) gueltig.add(z);
    for (const z of this.raum.zombies.liste.values()) {
      if (!z.reiter || gueltig.has(z)) continue;
      const g = z.reiter.fz; z.reiter = null; z.deck = 0;
      if (g && this.raum.welt.kollision.blockiert(z.x, z.z, ZOMBIE_RADIUS)) { const o = this.freiNeben(g); if (o) { z.x = o.x; z.z = o.z; } }
    }
  }
  // Sitzdaten an die Clients: [Zombie-Nr, Fahrzeug-Nr, längs cm, quer cm, Deckhöhe cm, Drehung 1/100 rad]; bei Änderung und alle 2 s
  senden(dt) {
    const l = []; for (const v of this.liste) for (const z of v.reiter) if (z.reiter && !z.tot) l.push([Number(z.id), z.reiter.fz.k, Math.round(z.reiter.lang * 100), Math.round(z.reiter.quer * 100), Math.round(z.deck * 100), Math.round(z.reiter.dw * 100)]);
    const sig = JSON.stringify(l); this.vsT -= dt;
    if (sig !== this.vsAlt || (l.length && this.vsT <= 0)) { this.vsAlt = sig; this.vsT = 2; this.raum.broadcast('vs', l); }
  }
}
