// Begehbare Häuser zur Laufzeit (M4a): Kollision (Wände, Möbel, geschlossene Haustüren), Strahl (Schuss/Sicht/Kamera), Bodenhöhe im Haus, Türzustände,
// Räume und Wegführung für Zombies (Türen als Wegpunkte). Server UND Client (Vorhersage) laden dieselbe Datei client/welt/innen.json.
// Haustür-Zustand: offen (Bool) + kaputt; Netz-Code z: 0 zu, 1 offen, 2 kaputt (offen).
// Safehouse (plan.zugaenge): Seitentüren und Fenster, Zustand und Netz wie die Haustür. Fenster (fenster: true) sperren Körper immer (Brüstung) – hinein kommt man
// nur kletternd; Blick und Schüsse gehen hindurch, sobald sie offen, zerbrochen oder mit Brettern vernagelt sind.
import { Zellgang, streckeKasten } from './gitterstrahl.mjs';
import { imPolygon, randAbstand } from './kollision.mjs';
import { GESCHOSS_H, RAUM_HOEHE } from './innenplan.mjs';
import { wandStuecke, sturzStuecke, moebelStueck, tuerStueck, kreisTrifft, strahlTrifft, stueck } from './innenstuecke.mjs';
import { MOEBEL } from './moebelkatalog.mjs';
import { hashText } from './zufall.mjs';
import { imHof } from './grosshalle.mjs';
import { zellSchluessel as zs } from './raster.mjs';
import { dachFeld } from './dachschnitt.mjs';
import { einrichten } from './bewohner.mjs';
import { aufPodest } from './wohnblock.mjs';
import { stueckeKappen } from './einsturzkappen.mjs';

let strahlNr = 0;   // laufende Nummer je Strahl (gemeinsam/gitterstrahl.mjs)
const ZELLE = 32, LEER = Object.freeze([]);
const GITTER_ST = 0.125, GITTER_R = 0.36, ZOMBIE_R_PFAD = 0.345, PFAD_VORAUS = 2.5;   // Wegraster im Haus: Zellgröße und Körperradius (Zombie 0,35 m + 1 cm), Vorausschau (m)
export const TUER_HP = 100, TUER_SCHADEN = 4;   // Vorbild raum.mjs: TUER_HP 100, TUER_SCHADEN 4 hp/s je hämmerndem Zombie
export const TUER_LAERM = 220 / 8, TUER_BRUCH_LAERM = 300 / 8;   // m (Vorbild 220 px je Sekunde Hämmern, 300 px beim Zerbrechen)
export const FASSADE_H = 2.75;   // m über dem Boden des Geschosses: Oberkante der Außenwand im aufgeschnittenen Haus (client/innenschnitt.mjs schnittSetzen)
const SICHT_LUFT = 0.05;   // m: so knapp über einer Wandkante zählt sie für die Kamera noch als verdeckend
export const TUER_RAMPE = 1.3;   // m vor der Haustür, auf denen das Gelände zur Schwelle hin angeglichen wird
// Zombies am Safehouse: so nah (m) muss er an einem Zugang sein, damit er selbst wählt (sonst führt das Wegfeld), so weit (m) darf der gewählte Zugang weg sein
const WAHL_NAH = 9, WAHL_WEIT = 14;
export const FENSTER_HUB = 0.75, FENSTER_HUB_TIEFE = 0.45;   // m: so weit hebt sich eine Figur beim Steigen durch ein Fenster (Darstellung), im Abstand bis … von der Wandebene

// Zusätzlich durchsuchbare Möbel (Katalogfeld such): zur Laufzeit aus der Möbelliste eines Geschosses, Id h<nr>x<i> (Obergeschoss h<nr>ox<i>, i = Platz in
// der Möbelliste). Umgekipptes (u) und die Möbel im Kirchenschiff (halle === true) bleiben Deko.
export function suchMoebel(plan, ebene = 0) {
  if (plan.halle === true) return [];
  return ((ebene ? plan.og?.moebel : plan.moebel) ?? []).flatMap((m, mi) => {
    const art = MOEBEL[m.art]?.such; return art && !m.u ? [{ id: `h${plan.nr}${ebene ? 'o' : ''}x${mi}`, art, x: m.x, z: m.z, b: m.w, mi }] : [];
  });
}

const offenAmAnfang = (plan, t) => plan.zustand !== 'verbarrikadiert' && (hashText(t.id) % 100) < (t.whg ? 30 : 12);
export const WHG_HP = 60;   // 25.12. Wohnungstüren der Hochhäuser (t.whg = Nummer der Wohnung, gemeinsam/wohnblock.mjs): bedienbar wie Haustüren, auch im Obergeschoss (t.ebene); in Wegen gelten sie als offen – Bots und Soldaten öffnen sie (server/tueren.mjs)
export const KF_UMWEG = 8, TUER_UMWEG = 4, KF_WAND = 0.15;   // 0.99.58 m Umweg fürs Klettern bzw. eine geschlossene Haustür; m von der Fassade zur Wandmitte

// liegt der Punkt (x, z) des Wandstücks s in einem Loch des Obergeschosses (Strahlen ohne Höhe: Splitter, Sicht auf Brusthöhe)?
const imLoch = (s, x, z) => { const u = (x - s.cx) * s.ux + (z - s.cz) * s.uz; for (const f of s.fe) if (f[4] && u > f[0] && u < f[1]) return true; return false; };
export class Innen {
  constructor(daten) {
    this.haeuser = []; this.nachNr = new Map(); this.tueren = new Map(); this.gitter = new Map(); this.tuerenIgnorieren = false; this.version = daten.version;
    this.barrikaden = new Set();   // P3: verbarrikadierte Zugänge (setzeBarrikade)
    this.fensterListe = [];        // Fenster, durch die man klettern kann (Safehouse)
    this.beiNeu = [];              // 0.37.0: Rückrufe (neue Häuser) – der Client lädt die Pläne je Weltkachel nach (ergaenze)
    for (const plan of daten.haeuser) this.hinzu(plan);
  }
  // Häuser nachladen (Client: Pläne einer Weltkachel). Schon bekannte Häuser bleiben (ihr Zustand: Türen, Löcher). Rückgabe: die neuen Häuser
  ergaenze(daten) {
    const neu = [];
    for (const plan of daten.haeuser) if (!this.nachNr.has(plan.nr)) neu.push(this.hinzu(plan));
    if (neu.length) { this._plaetze = null; for (const f of this.beiNeu) f(neu); }
    return neu;
  }
  // Dasselbe in Häppchen (Generator, yield alle `je` Häuser): das Bauen von 60 Häusern einer Kachel soll nicht ein Bild lang dauern; die Rückrufe kommen einmal am Ende
  *ergaenzeSchritte(daten, je = 6) {
    let neu = [], gesamt = 0;
    const melden = () => { if (neu.length) { this._plaetze = null; const l = neu; neu = []; for (const f of this.beiNeu) f(l); } };   // die Rückrufe je Häppchen (sie hängen nur an, was neu ist)
    for (const plan of daten.haeuser) { if (this.nachNr.has(plan.nr)) continue; neu.push(this.hinzu(plan)); gesamt++; if (neu.length >= je) { melden(); yield; } }
    melden(); return gesamt;
  }
  hinzu(plan) {
    {
      // Obergeschoss (M4b): eigene Stücke (Ebene 1); Treppe: Rechteck mit Fortschritt p = 0 (unten) … 1 (oben)
      const wand1 = plan.og ? plan.og.waende.flatMap(wandStuecke) : [], moebel1 = plan.og ? plan.og.moebel.map(moebelStueck).filter(Boolean) : [];
      // loecher: Wandlöcher der Kanone (E6, gemeinsam/wandloch.mjs), eing: Eingänge von draußen (Haustür + Löcher in Außenwänden), moebelTot: zerstörte Möbel (Index in plan.moebel)
      const haus = { plan, nr: plan.nr, k: this.haeuser.length, wand: [], moebel: [], wand1, moebel1, sturz: [], sturz1: plan.og ? plan.og.waende.flatMap(sturzStuecke) : [], bbox: plan.bbox, ring: plan.ring, haustuer: null, tuerStk: null, nav: null, treppe: plan.treppe ?? null, loecher: [], eing: [], moebelTot: null };
      this.stueckeBauen(haus);
      const k = this.haeuser.length; this.haeuser.push(haus); this.nachNr.set(plan.nr, k);
      for (const t of plan.og?.tueren ?? []) { const z = { ...t, haus: false, hk: k, ebene: 1, r1: t.r1 + 100, r2: t.r2 + 100, offen: true, kaputt: false, hp: 0 }; if (t.whg) this.whgTuer(haus, z); this.tueren.set(t.id, z); }
      for (const t of plan.tueren) {
        const z = { ...t, hk: k, offen: false, kaputt: false, hp: TUER_HP, stk: tuerStueck(t) }; if (t.haus) z.stk.aus = true;
        if (t.haus) { haus.haustuer = z; haus.tuerStk = z.stk; haus.eing = [z]; z.offen = offenAmAnfang(plan, t); }   // ein paar Haustüren stehen offen
        if (t.whg) this.whgTuer(haus, z);
        this.tueren.set(t.id, z);
      }
      for (const t of plan.zugaenge ?? []) {   // Safehouse: Seitentüren und Fenster, anfangs zu
        const z = { ...t, hk: k, haus: true, zugang: true, fenster: t.art === 'fenster', r1: -1, r2: 0, offen: false, kaputt: false, hp: TUER_HP, stk: tuerStueck(t) }; z.stk.aus = true;
        (haus.zugaenge ??= []).push(z); haus.eing.push(z); this.tueren.set(t.id, z); if (z.fenster) this.fensterListe.push(z);
      }
      const [x0, z0, x1, z1] = plan.bbox;
      for (let cx = Math.floor((x0 - 3) / ZELLE); cx <= Math.floor((x1 + 3) / ZELLE); cx++) for (let cz = Math.floor((z0 - 3) / ZELLE); cz <= Math.floor((z1 + 3) / ZELLE); cz++) {
        const s = zs(cx, cz); if (!this.gitter.has(s)) this.gitter.set(s, []); this.gitter.get(s).push(k);
      }
      if (this.sperrMerk?.size) for (const t of plan.tueren) if (this.sperrMerk.has(t.id)) this.sperren(t.id, true, this.sperrMerk.get(t.id));   // Geheimnisse (Client): abgeschlossene Zimmertüren gelten beim Laden
      if (this.vorgemerkt?.size) for (const t of [...plan.tueren, ...(plan.og?.tueren ?? [])]) if (this.vorgemerkt.has(t.id)) { this.setzeTuer(t.id, this.vorgemerkt.get(t.id)); this.vorgemerkt.delete(t.id); }
      if (this.bewohnerMerk?.has(plan.nr)) einrichten(this, haus, this.bewohnerMerk.get(plan.nr));   // 23.12. Bewohner (Client: Haus kommt später)
      if (plan.rohbau) this.rohbauOffen(haus);   // 13.12. Rohbau der Baustelle (gemeinsam/baustelle.mjs): keine Türblätter, alle Durchgänge offen
      return haus;
    }
  }
  whgTuer(h, z) { z.offen = offenAmAnfang(h.plan, z); z.kaputt = false; z.hp = WHG_HP; z.stk = tuerStueck(z); ((h.whg ??= [[], []])[z.ebene ?? 0]).push(z); }
  whgZu(d) { return !d.offen && !d.kaputt && !this.tuerenIgnorieren; }
  rohbauOffen(h) { for (const [, t] of this.tueren) if (t.hk === h.k) { t.offen = true; t.kaputt = true; t.hp = 0; } }
  // Wand- und Möbelstücke des Erdgeschosses aus dem Plan (neu nach einem Wandloch: Öffnungen der Wände und zerstörte Möbel); Möbelstücke tragen mi = Index in plan.moebel
  stueckeBauen(h) {
    h.wand = h.plan.waende.flatMap(wandStuecke); h.sturz = h.plan.waende.flatMap(sturzStuecke); h.moebel = [];
    h.plan.moebel.forEach((m, mi) => { if (h.moebelTot?.has(mi)) return; const s = moebelStueck(m); if (s) { s.mi = mi; h.moebel.push(s); } });
    if (h.einsturz) { h.wand = stueckeKappen(h.wand, h.einsturz, true); h.sturz = stueckeKappen(h.sturz, h.einsturz); h.moebel = stueckeKappen(h.moebel, h.einsturz); }   // 25.12. eingestürzte Abschnitte (gemeinsam/einsturz.mjs)
    if (h.bewohner?.koerper && !h.bewohner.platz.ebene) h.moebel.push(h.bewohner.koerper);   // 23.12. Bewohner neben dem Bett
    h.gitter = null; h.nav = null; h.passMerk = null; h.stand = (h.stand ?? 0) + 1;   // stand: neue Wegraster der Bots (server/botweg.mjs)
  }
  moebelOben(h) { h.moebel1 = h.plan.og.moebel.filter((_, mi) => !h.moebelTot1?.has(mi)).map(moebelStueck).filter(Boolean); if (h.einsturz) h.moebel1 = stueckeKappen(h.moebel1, h.einsturz); if (h.bewohner?.koerper && h.bewohner.platz.ebene) h.moebel1.push(h.bewohner.koerper); }
  // Wände und Möbel des Obergeschosses neu (Breschen, Einsturz)
  obenBauen(h) { if (!h.plan.og) return; h.wand1 = stueckeKappen(h.plan.og.waende.flatMap(wandStuecke), h.einsturz); h.sturz1 = stueckeKappen(h.plan.og.waende.flatMap(sturzStuecke), h.einsturz); this.moebelOben(h); h.stand = (h.stand ?? 0) + 1; }
  // 23.12. Bewohner (gemeinsam/bewohner.mjs): Map Haus-Nr. → Platz-Nr., null = keine. Rückgabe: wurden Möbel verschoben? Häuser, die der Client noch nicht kennt, werden beim Laden eingerichtet
  bewohnerSetzen(liste) {
    this.bewohnerMerk = liste?.size ? new Map(liste) : null; let gerueckt = false;
    for (const h of this.haeuser) if (h.bewohner || this.bewohnerMerk?.has(h.nr)) gerueckt = einrichten(this, h, this.bewohnerMerk?.get(h.nr) ?? null) || gerueckt;
    return gerueckt;
  }
  get ringIndizes() { return this.haeuser.map(h => h.nr); }   // Index in haeuser_grund.json = Haus-Nummer

  // ---- Türen
  tuerenZurueck() {   // P3: neues Spiel
    for (const h of this.haeuser) {
      const t = h.haustuer; if (t) { t.offen = offenAmAnfang(h.plan, t); t.kaputt = false; t.hp = TUER_HP; }
      for (const z of h.zugaenge ?? []) { z.offen = false; z.kaputt = false; z.hp = TUER_HP; }
      if (h.whg) for (const l of h.whg) for (const z of l) { z.offen = offenAmAnfang(h.plan, z); z.kaputt = false; z.hp = WHG_HP; }
      if (h.zugaenge) h.gitter = null;
      if (h.plan.rohbau) this.rohbauOffen(h);
    }
  }
  tuerZustand(id) { const t = this.tueren.get(id); return t ? (t.kaputt ? 2 : t.offen ? 1 : 0) : 0; }
  setzeTuer(id, z) {
    const t = this.tueren.get(id); if (!t) { (this.vorgemerkt ??= new Map()).set(id, z); return; }   // Haus (noch) nicht geladen: Zustand merken, er gilt beim Laden
    t.kaputt = z === 2; t.offen = z >= 1; if (z === 2) t.hp = 0; else if (z === 0 && t.hp <= 0) t.hp = t.whg ? WHG_HP : TUER_HP;
    const h = this.haeuser[t.hk]; if (h.zugaenge) h.gitter = null;   // Safehouse: Wegraster neu (mehrere Türen)
  }
  // Kann man durch diesen Eingang nicht hindurchgehen? (Fenster nie, Türen geschlossen oder verbarrikadiert; Wandlöcher immer frei)
  zugangZu(d) { return d.fenster || d.barr > 0 || (!d.offen && !d.kaputt); }
  // Kann man durch dieses Fenster klettern? (offen oder zerbrochen und nicht vernagelt)
  fensterFrei(d) { return !!d.fenster && (d.offen || d.kaputt) && !(d.barr > 0); }
  // Höhe, um die eine Figur bei (x, z) angehoben gezeichnet wird: sie steigt gerade durch ein Fenster
  fensterHub(x, z) {
    for (const d of this.fensterListe) {
      const dx = x - d.x, dz = z - d.z; if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue;
      const tief = Math.abs(dx * d.nx + dz * d.nz), quer = Math.abs(-dx * d.nz + dz * d.nx);
      if (tief < FENSTER_HUB_TIEFE && quer < d.b / 2) return FENSTER_HUB * Math.cos(tief / FENSTER_HUB_TIEFE * Math.PI / 2);
    }
    return 0;
  }
  // Zimmertür abschließen bzw. aufschließen (P7, server/geheim.mjs; Client für die Vorhersage). raum = Nummer des Zimmers dahinter (OG ab 100)
  sperren(id, an, raum = null) {
    const t = this.tueren.get(id); if (!t || t.haus || !!t.gesperrt === !!an) return false;
    t.gesperrt = !!an; if (raum !== null) t.sperrRaum = raum;
    const h = this.haeuser[t.hk], liste = [...this.tueren.values()].filter(q => q.hk === t.hk && q.gesperrt);
    h.sperr = liste.length ? [0, 1].map(eb => liste.filter(q => (q.ebene ?? 0) === eb).map(q => stueck(q.x, q.z, -q.nz, q.nx, q.b / 2 + 0.03, 0.07))) : null;
    h.gitter = null; h.nav = null; h.passMerk = null; return true;
  }
  // Haustür versperrt? Geschlossen oder verbarrikadiert (Bewegung, Wege)
  zu(h) { return !this.tuerenIgnorieren && h.haustuer && (h.haustuer.barr > 0 || (!h.haustuer.offen && !h.haustuer.kaputt)); }
  // Türblatt zu (Schüsse, Sicht): durch die Lücken einer Barrikade sieht und schießt man hindurch
  blattZu(h) { return !this.tuerenIgnorieren && h.haustuer && !h.haustuer.offen && !h.haustuer.kaputt; }
  // P3: Bretter vor dem Zugang id (Haustür, Seitentür oder Fenster; wert 0–100, 0 = keine)
  setzeBarrikade(id, wert) {
    const t = this.tueren.get(id); if (!t || !t.haus) return false;
    const w = Math.max(0, Math.min(100, Number(wert) || 0)), war = t.barr > 0, h = this.haeuser[t.hk];
    t.barr = w; if (w > 0) this.barrikaden.add(t); else this.barrikaden.delete(t);
    if (war !== w > 0) h.gitter = null;   // Wegraster der Zombies neu
    return true;
  }
  // Strecke durch eine verbarrikadierte Tür oder durch ein Fenster? (kein Körper passt geradewegs hindurch, kein Biss reicht hindurch)
  barrikadeZwischen(x0, z0, x1, z1, eb = 0) {
    if (eb !== 0) return false;
    for (const t of this.fensterListe) if (strahlTrifft(t.stk, x0, z0, x1, z1) !== null) return true;
    if (!this.barrikaden.size || this.tuerenIgnorieren) return false;
    for (const t of this.barrikaden) if (strahlTrifft(t.stk, x0, z0, x1, z1) !== null) return true;
    return false;
  }

  // ---- Lage
  // 24.12. Geschoss (0/1) an der Stelle (x, y, z) in oder an einem Haus (Einschlag von Kanonen und Raketen); draußen 0
  ebeneBei(x, y, z, r = 0.9) { for (const h of this.nahe(x, z, r)) if (h.plan.og) { const e = (y - h.plan.yf) / (h.plan.ebH ?? GESCHOSS_H); if (e >= 1 && (e < 2.2 || (e < 3.3 && this.hochImHaus(h, x, z) !== null))) return 1; } return 0; }
  // 25.12. Treppenhaus der Hochhäuser: Höhe (m über dem Boden des Obergeschosses) auf der zweiten Treppe und dem Podest darüber, sonst null
  hochImHaus(h, x, z) { const T = h.plan.og?.treppe2; if (!T || (h.einsturz && !imPolygon(h.ring, x, z))) return null; if (aufPodest(T.podest, x, z)) return GESCHOSS_H; const p = this.fortschritt(T, x, z); return p === null ? null : Math.max(0, Math.min(1, p)) * GESCHOSS_H; }
  nahe(x, z, r = 0.5) {   // Häuser, deren Hüllrechteck (x, z) mit Abstand r enthält (ohne Zwischenfelder: heißer Pfad)
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return LEER;
    let aus = LEER;
    for (let i = 0; i < l.length; i++) { const h = this.haeuser[l[i]]; if (x >= h.bbox[0] - r && x <= h.bbox[2] + r && z >= h.bbox[1] - r && z <= h.bbox[3] + r) { if (aus === LEER) aus = []; aus.push(h); } }
    return aus;
  }
  hausAn(x, z) {   // Index des Hauses, in dessen Umriss (x,z) liegt, sonst −1
    const l = this.nahe(x, z, 0); for (let i = 0; i < l.length; i++) if (imPolygon(l[i].ring, x, z)) return l[i].k;
    return -1;
  }
  // Höhe des Bodens: im Haus der Hausboden, vor der Haustür eine Rampe vom Gelände zur Schwelle, sonst das Gelände (t)
  boden(x, z, t, eb = 0) {
    const l = this.nahe(x, z, TUER_RAMPE);
    for (let i = 0; i < l.length; i++) {
      const h = l[i];
      if (imPolygon(h.ring, x, z)) {
        const T = h.treppe;
        const eh = h.plan.ebH ?? GESCHOSS_H;   // 0.99.47 Großhalle: Galerie auf 4,5 m (gemeinsam/grosshalle.mjs)
        if (eb === 1 && h.plan.block) { const hoch = this.hochImHaus(h, x, z); if (hoch !== null) return h.plan.yf + eh + hoch; }
        if (T) { const p = this.fortschritt(T, x, z); if (p !== null) return h.plan.yf + Math.max(0, Math.min(1, p)) * eh; }
        return h.plan.yf + eb * eh;
      }
      for (let j = 0; j < h.eing.length; j++) {   // Haustür, Seitentüren und Wandlöcher: Rampe
        const d = h.eing[j]; if (d.fenster) continue;
        const dx = x - d.x, dz = z - d.z, aussen = dx * d.nx + dz * d.nz, quer = Math.abs(-dx * d.nz + dz * d.nx);
        if (aussen > 0 && aussen < TUER_RAMPE && quer < (d.loch ? d.b / 2 + 0.2 : 0.75)) { const f = 1 - aussen / TUER_RAMPE; return t + (h.plan.yf - t) * f; }
      }
    }
    return t;
  }

  naechsteTuer(x, z, r = 2.4, eb = 0) {   // nächste Haustür (oder Seitentür, Fenster – nur von innen; im Hochhaus auch Wohnungstüren, dort in beiden Geschossen) in Reichweite r (m)
    let best = null, bd = r;
    for (const h of this.nahe(x, z, r)) if (h.whg?.[eb]) for (const d of h.whg[eb]) { const e = Math.hypot(d.x - x, d.z - z); if (e < bd) { bd = e; best = d; } }
    if (eb) return best;
    for (const h of this.nahe(x, z, r)) for (const d of h.zugaenge ? [h.haustuer, ...h.zugaenge] : [h.haustuer]) {
      if (!d || (d.fenster && (x - d.x) * d.nx + (z - d.z) * d.nz > 0)) continue;
      const e = Math.hypot(d.x - x, d.z - z); if (e < bd) { bd = e; best = d; }
    }
    return best;
  }

  // Fortschritt p auf der Treppe T (0 unten … 1 oben), null außerhalb des Rechtecks (Breite B, Länge L, 0,05 m Spielraum)
  fortschritt(T, x, z) {
    const dx = x - T.x, dz = z - T.z, l = dx * T.ux + dz * T.uz, q = Math.abs(dx * T.uz - dz * T.ux);
    return q <= T.B / 2 + 0.05 && l >= -T.L / 2 - 0.05 && l <= T.L / 2 + 0.05 ? (l + T.L / 2) / T.L : null;
  }
  // Ebene nach einem Schritt: auf der Treppe wechselt sie ab p ≥ 0,7 nach oben, ab p ≤ 0,3 nach unten; außerhalb eines Hauses gilt Ebene 0
  ebeneNach(x, z, eb) {
    const k = this.hausAn(x, z); if (k < 0) return 0;
    const T = this.haeuser[k].treppe; if (!T) return 0;
    const p = this.fortschritt(T, x, z); if (p === null) return eb;
    return eb === 0 && p >= 0.7 ? 1 : eb === 1 && p <= 0.3 ? 0 : eb;
  }
  // Oberkante eines begehbaren Hauses bei (x, z) (Dachfirst grob): für Schüsse; null, wenn dort kein begehbares Haus steht
  haushoehe(x, z) {
    for (const h of this.nahe(x, z, 0.6)) if (imPolygon(h.ring, x, z) || randAbstand(h.ring, x, z) < 0.6) { const t = this.oberkante?.(h.nr); return Number.isFinite(t) ? t : h.plan.yf + (h.plan.hoeheEtagen ?? h.plan.etagen ?? 1) * GESCHOSS_H + 3.5; }   // 0.84.1 echte Firsthöhe (LoD2), sonst geschätzt
    return null;
  }
  // Decke/Boden zwischen EG und OG: erster Anteil t (0..1) der Strecke p0 → p1 (x, y, z), die die Geschossebene innerhalb eines Hauses mit OG außerhalb der Treppenöffnung kreuzt, sonst null
  deckeTreffer(p0, p1) {
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2, rad = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / 2 + 2; let best = null;
    const gesehen = new Set();
    for (const [cx, cz] of [[p0[0], p0[2]], [mx, mz], [p1[0], p1[2]]]) {
      const l = this.gitter.get(zs(Math.floor(cx / ZELLE), Math.floor(cz / ZELLE))); if (!l) continue;
      for (const k of l) {
        if (gesehen.has(k)) continue; gesehen.add(k);
        const h = this.haeuser[k]; if (!h.plan.og) continue;
        const yp = h.plan.yf + (h.plan.ebH ?? GESCHOSS_H) - 0.1;
        if ((p0[1] - yp) * (p1[1] - yp) >= 0) continue;
        const t = (yp - p0[1]) / (p1[1] - p0[1]), x = p0[0] + (p1[0] - p0[0]) * t, z = p0[2] + (p1[2] - p0[2]) * t;
        if (!imPolygon(h.ring, x, z)) continue;
        const T = h.treppe; if (T && this.fortschritt(T, x, z) !== null) continue;   // durch die Treppenöffnung fliegt die Kugel
        if (imHof(h.plan, x, z)) continue;   // 0.99.47 Großhalle: durch den Lichthof
        if (best === null || t < best) best = t;
      }
    }
    void rad; return best;
  }

  // ---- Kollision
  // hopt.steig (Drübersteigen, gemeinsam/bewegung.mjs): 2 = niedrige Möbel (s.steig) sperren nicht; 1 = nur die, auf denen der Kreis am Start (steigX, steigZ) schon steht
  blockiert(x, z, r, eb = 0, hopt = null) {
    const st = hopt?.steig;
    for (const h of this.nahe(x, z, r + 0.1)) {
      const ws = eb === 1 ? h.wand1 : h.wand, ms = eb === 1 ? h.moebel1 : h.moebel;
      for (const s of ws) if (kreisTrifft(s, x, z, r)) return true;
      for (const s of ms) if (kreisTrifft(s, x, z, r) && !(st && s.steig !== undefined && (st === 2 || kreisTrifft(s, hopt.steigX, hopt.steigZ, r)))) return true;
      if (h.sperr) for (const s of h.sperr[eb]) if (kreisTrifft(s, x, z, r)) return true;
      if (eb === 0 && h.tuerStk && this.zu(h) && kreisTrifft(h.tuerStk, x, z, r)) return true;
      if (h.whg?.[eb] && !this.whgFrei) for (const d of h.whg[eb]) if (this.whgZu(d) && kreisTrifft(d.stk, x, z, r)) return true;
      if (eb === 0 && h.zugaenge) for (const d of h.zugaenge) if ((d.fenster || (!this.tuerenIgnorieren && this.zugangZu(d))) && kreisTrifft(d.stk, x, z, r)) return true;
    }
    return false;
  }
  // Steht der Kreis (x, z, r) auf einem niedrigen Möbelstück (er steigt gerade darüber)?
  steigAuf(x, z, r, eb = 0) {
    for (const h of this.nahe(x, z, r + 0.1)) for (const s of (eb === 1 ? h.moebel1 : h.moebel)) if (s.steig !== undefined && kreisTrifft(s, x, z, r)) return true;
    return false;
  }
  // Darstellung: Höhe (m), um die eine Figur bei (x, z) auf Möbeln angehoben steht; steigt über 0,25 m am Rand sanft an (nur Optik, Schuss und Sicht unverändert)
  moebelHub(x, z, eb = 0) {
    let best = 0;
    for (const h of this.nahe(x, z, 0.5)) for (const s of (eb === 1 ? h.moebel1 : h.moebel)) {
      if (s.steig === undefined) continue;
      const dx = x - s.cx, dz = z - s.cz, lu = dx * s.ux + dz * s.uz, lv = -dx * s.uz + dz * s.ux, innen = Math.min(s.hl - Math.abs(lu), s.ht - Math.abs(lv));
      const f = Math.max(0, Math.min(1, (innen + 0.25) / 0.5)); if (f * s.steig > best) best = f * s.steig;
    }
    return best;
  }
  // Filter für strahl() aus Sicht der Verfolgerkamera im Haus k: die Sichtlinie läuft waagerecht von (x0, z0) nach (x1, z1) und dabei von der Höhe h0 auf h1
  // (m über dem Boden des Geschosses). Wände des eigenen Hauses zählen nur, wenn sie die Linie wirklich verdecken (darüber hinweg und durch offene Türen
  // unter dem Sturz sieht die Kamera hindurch); alles andere bleibt wie bisher in voller Höhe ein Hindernis.
  sichtVerdeckt(k, h0, h1) {
    return (h, s, t) => {
      if (h.k !== k) return !s.sturz;
      if (s.gel) return false;
      const hoch = h0 + (h1 - h0) * t;
      return hoch < (s.oben ?? (s.aus ? FASSADE_H : RAUM_HOEHE)) + SICHT_LUFT && hoch > (s.unten ?? -Infinity);
    };
  }
  // Strecke gegen Wände und geschlossene Haustüren (Möbel zählen nicht): kleinster Anteil t, sonst 1.
  // zaehlt(haus, stück, t) (nur Kamera, sichtVerdeckt): welche Treffer gelten; dann werden auch die Stürze über den Öffnungen geprüft
  strahl(x0, z0, x1, z1, eb = 0, zaehlt = null) {
    let best = 1; const dx = x1 - x0, dz = z1 - z0, nr = ++strahlNr, gang = new Zellgang(x0, z0, x1, z1, ZELLE);
    do {
      const l = this.gitter.get(zs(gang.cx, gang.cz)); if (!l) continue;
      for (const k of l) {
        const h = this.haeuser[k]; if (h.strahlNr === nr) continue; h.strahlNr = nr;
        if (!streckeKasten(x0, z0, dx, dz, h.bbox[0] - 1, h.bbox[1] - 1, h.bbox[2] + 1, h.bbox[3] + 1, best)) continue;
        const pruefe = s => { const t = strahlTrifft(s, x0, z0, x1, z1); if (t !== null && t < best && (!zaehlt || zaehlt(h, s, t)) && !(s.fe && imLoch(s, x0 + dx * t, z0 + dz * t))) best = t; };
        for (const s of (eb === 1 ? h.wand1 : h.wand)) pruefe(s);
        if (zaehlt) for (const s of (eb === 1 ? h.sturz1 : h.sturz)) pruefe(s);
        if (h.sperr) for (const s of h.sperr[eb === 1 ? 1 : 0]) pruefe(s);
        if (eb === 0 && h.tuerStk && this.blattZu(h)) pruefe(h.tuerStk);
        if (h.whg?.[eb]) for (const d of h.whg[eb]) if (this.whgZu(d)) pruefe(d.stk);
        if (eb === 0 && h.zugaenge && !this.tuerenIgnorieren) for (const d of h.zugaenge) if (!d.offen && !d.kaputt) pruefe(d.stk);
      }
    } while (gang.weiter(best));
    return best;
  }

  // 0.75.0 Strahl mit Höhe: von (x0, y0, z0) nach (x1, y1, z1) (Weltkoordinaten). Wände beider Geschosse zählen nach der Höhe am Treffer; durch Fenster
  // (Öffnungen 'fenster' zwischen Brüstung und Sturz) und Wandlöcher (unter dem Sturz) geht der Strahl hindurch. Für Schüsse und Sicht aus Häusern heraus und hinein.
  // 24.12. ganz (Kanonen, Raketen): Fenster zählen als Wand – die Granate detoniert an der Fassade; durch Löcher im Obergeschoss fliegt sie hindurch
  strahlHoch(x0, z0, x1, z1, y0, y1, ganz = false) {
    let best = 1; const dx = x1 - x0, dz = z1 - z0, nr = ++strahlNr, gang = new Zellgang(x0, z0, x1, z1, ZELLE), RAND = 0.06;
    do {
        const l = this.gitter.get(zs(gang.cx, gang.cz)); if (!l) continue;
        for (const k of l) {
          if (this.haeuser[k].strahlNr === nr) continue; this.haeuser[k].strahlNr = nr;
          if (!streckeKasten(x0, z0, dx, dz, this.haeuser[k].bbox[0] - 1, this.haeuser[k].bbox[1] - 1, this.haeuser[k].bbox[2] + 1, this.haeuser[k].bbox[3] + 1, best)) continue;
          const h = this.haeuser[k], og = !!h.plan.og, yf = h.plan.yf, first = this.oberkante?.(h.nr), dach = Math.max(Number.isFinite(first) ? first : yf + (h.plan.hoeheEtagen ?? h.plan.etagen ?? 1) * GESCHOSS_H + 3.5, h.plan.raumH ? yf + h.plan.raumH : -1e9);   // 0.99.48: innen höher als außen
          const niedrig = dachFeld(h.plan);
          const pruefe = (s, eb, sturz = false) => {
            if (s.gel) return;
            const t = strahlTrifft(s, x0, z0, x1, z1); if (t === null || t >= best) return;
            const eh = h.plan.ebH ?? GESCHOSS_H, rel = y0 + (y1 - y0) * t - yf - eb * eh;
            if (rel + yf + eb * eh > dach) return;
            if (niedrig && rel + yf + eb * eh > niedrig(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return;   // 23.12. über dem niedrigen Dach eines Anbaus: dort ist die Wand nicht zu sehen
            if (!sturz && s.oben !== undefined && rel > s.oben) return;   // 0.99.47 über Geländer und niedrige Wände hinweg   // 1.0 über den First hinweg (vorher waren die Wände nach oben unbegrenzt)
            if (eb === 0 && og && rel >= eh) return;   // darüber: Sache der Obergeschosswände
            if (eb === 1 && rel < 0) return;
            if (sturz) { if (rel < s.unten) return; best = t; return; }
            if (s.fe) {
              const hx = x0 + (x1 - x0) * t, hz = z0 + (z1 - z0) * t, u = (hx - s.cx) * s.ux + (hz - s.cz) * s.uz;
              for (const f of s.fe) if ((!ganz || f[4]) && u > f[0] + RAND && u < f[1] - RAND && rel > f[2] + RAND && rel < f[3] - RAND) return;   // durchs Fenster
            }
            best = t;
          };
          for (const s of h.wand) pruefe(s, 0); for (const s of h.sturz) pruefe(s, 0, true);
          if (og) { for (const s of h.wand1) pruefe(s, 1); for (const s of h.sturz1) pruefe(s, 1, true); }
          if (h.tuerStk && this.blattZu(h)) pruefe(h.tuerStk, 0);
          if (h.whg) for (let e = 0; e < 2; e++) for (const d of h.whg[e]) if (this.whgZu(d)) pruefe(d.stk, e);
          if (h.zugaenge && !this.tuerenIgnorieren) for (const d of h.zugaenge) if (!d.offen && !d.kaputt) pruefe(d.stk, 0);
        }
    } while (gang.weiter(best));
    return best;
  }

  // ---- Räume und Wege
  raumAn(k, x, z, eb = 0) {   // Raumnummer im Haus k (EG 0…, OG 100…; −1 = nicht im Haus)
    const pl = this.haeuser[k].plan, raeume = eb === 1 && pl.og ? pl.og.raeume : pl.raeume, off = eb === 1 && pl.og ? 100 : 0; let best = -1, bd = 1e9;
    const T = this.haeuser[k].treppe; if (T && this.fortschritt(T, x, z) !== null) return eb === 1 ? 100 : T.raum;   // auf der Treppe: der Raum der Treppe (EG) bzw. der Treppenabsatz (OG)
    for (let i = 0; i < raeume.length; i++) { const r = raeume[i]; for (const pg of r.polys) if (imPolygon(pg, x, z)) return i + off; const d = Math.hypot(r.x - x, r.z - z); if (d < bd) { bd = d; best = i + off; } }
    return imPolygon(this.haeuser[k].ring, x, z) ? best : -1;
  }
  nachbar(k) {   // Räume als Graph: Raum → [{ tuer, nach }]; Raum −1 = draußen (über die Haustür), OG-Räume ab 100, die Treppe verbindet ihren EG-Raum mit OG-Raum 100
    const h = this.haeuser[k]; if (h.nav) return h.nav;
    const nav = new Map(); const add = (a, t, b) => { if (!nav.has(a)) nav.set(a, []); nav.get(a).push({ tuer: t, nach: b }); };
    for (const l of h.loecher) if (l.r1 !== l.r2) { add(l.r1, l, l.r2); add(l.r2, l, l.r1); }   // Wandlöcher zuerst: bei gleich langen Wegen gewinnt das Loch
    for (const t of h.plan.tueren) { const z = this.tueren.get(t.id); add(t.r1, z, t.r2); add(t.r2, z, t.r1); }
    for (const t of h.plan.og?.tueren ?? []) { const z = this.tueren.get(t.id); add(z.r1, z, z.r2); add(z.r2, z, z.r1); }
    if (h.treppe) { const T = { ...h.treppe, treppe: true }; add(h.treppe.raum, T, 100); add(100, T, h.treppe.raum); }
    for (const d of h.eing) if (d.kfenster && d.r2 >= 0) { add(-1, d, d.r2); add(d.r2, d, -1); }   // 0.99.58 zerschossene Fenster (fensterOeffnen)
    return (h.nav = nav);
  }
  route(k, von, nach, alle = false) {   // Türen/Treppe von Raum `von` nach Raum `nach` (kürzeste Folge) oder null; alle: auch Türen, durch die ein Zombie nicht passt
    const nav = this.nachbar(k), vor = new Map([[von, null]]), reihe = [von], h = this.haeuser[k], offen = !h.zugaenge && h.eing.length > 1 && this.zu(h);   // geschlossene Haustür meiden, wenn es ein Loch nach draußen gibt
    for (let i = 0; i < reihe.length; i++) {
      const a = reihe[i]; if (a === nach) break;
      for (const e of nav.get(a) ?? []) if (!vor.has(e.nach) && !e.tuer.gesperrt && !(offen && e.tuer === h.haustuer) && (alle || this.tuerPassierbar(e.tuer))) { vor.set(e.nach, { a, e }); reihe.push(e.nach); }
    }
    if (!vor.has(nach)) return null;
    const weg = []; for (let c = nach; vor.get(c); c = vor.get(c).a) weg.unshift({ ...vor.get(c).e, von: vor.get(c).a });
    return weg;
  }
  // Raum des Zombies mit Gedächtnis: nahe einer Tür zwischen dem alten und dem neuen Raum (die Raumflächen stoßen an den Wänden nicht genau aneinander) bleibt der alte Raum
  // gültig – sonst wechselte der Weg in der Türöffnung ständig die Richtung (Zombie dreht sich vor der Tür im Kreis)
  raumStabil(k, x, z, eb, wer) {
    const a = this.raumAn(k, x, z, eb); if (!wer) return a;
    const m = wer.raumMerk;
    if (m && m.k === k && m.eb === eb && m.r !== a) for (const t of this.tueren.values()) if (t.hk === k && (t.ebene ?? 0) === eb && ((t.r1 === m.r && t.r2 === a) || (t.r2 === m.r && t.r1 === a)) && Math.hypot(t.x - x, t.z - z) < 0.75) return m.r;
    wer.raumMerk = { k, eb, r: a }; return a;
  }
  // Wohin muss ein Zombie bei (zx,zz) auf Ebene ze gehen, um zu (px,pz) auf Ebene pe zu kommen, wenn Wände/Türen/Decken dazwischen liegen? → { x, z, tuer, kletter }
  // (tuer = geschlossener Eingang, an den er schlägt; kletter = freies Fenster, durch das er steigt) oder null (direkt/Feld). wer (der Zombie): Safehouse – merkt den gewählten Zugang
  lenken(zx, zz, px, pz, ze = 0, pe = 0, wer = null) {
    const hz = this.hausAn(zx, zz), hp = this.hausAn(px, pz);
    if (hz < 0 && hp < 0) return null;
    if (hz >= 0 && hz === hp) {
      const a = this.raumStabil(hz, zx, zz, ze, wer), b = this.raumAn(hz, px, pz, pe);
      if (a === b) return this.pfadZu(hz, ze, zx, zz, { x: px, z: pz, tuer: null });   // gleicher Raum, aber Möbel im Weg
      const r = this.route(hz, a, b); return r?.length ? this.pfadZu(hz, ze, zx, zz, this.anlauf(r[0], zx, zz, ze)) : null;
    }
    if (hz >= 0) {   // drinnen, Ziel draußen: zur Haustür (Raum −1 = draußen)
      if (this.haeuser[hz].zugaenge && ze === 0) { const d = this.zugangWahl(this.haeuser[hz], zx, zz, px, pz, wer, false); return this.pfadZu(hz, 0, zx, zz, this.anlauf({ tuer: d, von: 0 }, zx, zz, 0)); }
      const r = this.route(hz, this.raumAn(hz, zx, zz, ze), -1); return r?.length ? this.pfadZu(hz, ze, zx, zz, this.anlauf(r[0], zx, zz, ze)) : null;
    }
    const h = this.haeuser[hp];
    if (h.zugaenge) { const d = this.zugangWahl(h, zx, zz, px, pz, wer, true); return d ? this.anlauf({ tuer: d, von: -1 }, zx, zz, 0) : null; }
    const d = this.eingang(h, px, pz, zx, zz); if (!d) return null;   // draußen, Ziel in einem Haus: zur Haustür (oder zum Wandloch), hindurch
    const nah = Math.hypot(zx - d.x, zz - d.z);
    if (nah > WAHL_NAH) return null;   // weit weg: der Weg draußen führt (Ziel dort = Punkt vor der Haustür, siehe feldZiel)
    // Anlauf nur bei freier Linie: von hinten oder um die Hausecke liefe er sonst gegen die Wand
    if (nah > 1.2 && ((zx - d.x) * d.nx + (zz - d.z) * d.nz < -0.2 || this.strahl(zx, zz, d.x + d.nx * 0.5, d.z + d.nz * 0.5) < 0.98)) return null;
    return this.anlauf({ tuer: d, von: -1 }, zx, zz, 0);
  }
  // Safehouse mit mehreren Zugängen: über welchen von (zx,zz) nach (px,pz)? Kurzer Weg; Hindernisse (zu, vernagelt, Fenster) zählen als Umweg, volle Zugänge
  // (d.voll, gesetzt vom Server: Andrang) werden gemieden; wer schon gewählt hat, bleibt eher dabei. aussen: der Zombie steht draußen – nur Zugänge in der Nähe,
  // zu denen er geradeaus kommt, sonst null (dann führt das Wegfeld zum nächsten)
  zugangWahl(h, zx, zz, px, pz, wer = null, aussen = false) {
    const alle = [h.haustuer, ...h.zugaenge];
    if (aussen && !alle.some(d => Math.hypot(zx - d.x, zz - d.z) <= WAHL_NAH)) return null;
    const wahl = alle.map(d => {
      const nah = Math.hypot(zx - d.x, zz - d.z), weg = Math.hypot(px - d.x, pz - d.z);
      const hindernis = d.barr > 0 ? 5 + d.barr / 20 : d.offen || d.kaputt ? (d.fenster ? 2 : 0) : 4 + d.hp / 25;
      const andrang = d.voll && wer?.zugangAlt !== d.id ? 25 : 0, treue = wer?.zugangAlt === d.id ? 3 : 0;
      return { d, nah, w: (aussen ? 2 * nah + 0.5 * weg : nah + weg) + hindernis + andrang - treue };   // draußen zählt vor allem der nahe Zugang
    }).sort((a, b) => a.w - b.w);
    // der günstigste, den er erreicht (die Sichtprüfung nur so weit wie nötig)
    const erreichbar = ({ d, nah }) => !aussen || (nah <= WAHL_WEIT && (zx - d.x) * d.nx + (zz - d.z) * d.nz >= -0.2 && (nah <= 2 || this.strahl(zx, zz, d.x + d.nx * 0.9, d.z + d.nz * 0.9) >= 1));
    const best = wahl.find(erreichbar)?.d ?? null;
    if (best && wer) wer.zugang = best.id;
    return best;
  }
  // Eingang (Haustür oder Wandloch in einer Außenwand) für den Weg von (zx,zz) draußen zu (px,pz) im Haus: kürzester Luftweg; eine geschlossene Haustür nur, wenn es kein Loch gibt
  // 0.99.58 zerschossene Kletterfenster (fensterOeffnen) zählen KF_UMWEG m mehr (Klettern dauert); eine geschlossene Haustür meidet der Weg nur zugunsten eines Lochs,
  // gegenüber Fenstern zählt sie TUER_UMWEG m mehr (öffnen bzw. einschlagen). ohne: Ids, die dieser Gänger gerade nicht nehmen kann (Bot fand keinen Landeplatz)
  eingang(h, px, pz, zx = px, zz = pz, ohne = null) {
    if (h.zugaenge) return h.haustuer;   // Safehouse: Wege (Bots, Wegfeld) über die Haustür; Zombies wählen selbst (zugangWahl)
    let best = null, bd = Infinity; const zu = this.zu(h), loch = zu && h.eing.some(q => q !== h.haustuer && !q.kfenster && !ohne?.has(q.id));
    for (const d of h.eing) {
      if ((zu && d === h.haustuer && loch) || ohne?.has(d.id)) continue;
      const e = Math.hypot(d.x - zx, d.z - zz) + Math.hypot(d.x - px, d.z - pz) + (d.kfenster ? KF_UMWEG : 0) + (zu && d === h.haustuer ? (d.barr > 0 ? 2 * TUER_UMWEG : TUER_UMWEG) : 0);
      if (e < bd) { bd = e; best = d; }
    }
    return best;
  }
  // 0.99.58 (Punkt 6b Stufe 2): zerschossenes Erdgeschossfenster f (gemeinsam/kletterfenster.mjs, Fassade bei f.x/f.z, f.nx/f.nz nach innen) wird ein Eingang wie
  // ein Safehouse-Fenster: fenster + offen → Innen.anlauf liefert `kletter`, Zombies steigen hindurch (server/ki_klettern.mjs), Bots klettern wie Spieler
  // (server/botweg.mjs). Lage auf der Wandmitte, Normale nach draußen (wie die Haustür), r1 = −1 (draußen), r2 = Raum dahinter.
  fensterOeffnen(f) {
    const h = this.haeuser[f.hk], id = 'K' + f.id; if (!h || (this.kfenster ??= new Map()).has(id)) return null;
    const r2 = this.raumAn(f.hk, f.x + f.nx * 0.9, f.z + f.nz * 0.9, 0);
    const d = { id, kf: f.id, hk: f.hk, x: f.x + f.nx * KF_WAND, z: f.z + f.nz * KF_WAND, nx: -f.nx, nz: -f.nz, b: f.b, r1: -1, r2, ebene: 0, haus: false, fenster: true, kfenster: true, offen: true, kaputt: true };
    this.kfenster.set(id, d); h.eing.push(d); h.nav = null; return d;
  }
  fensterAlleZu() {
    for (const d of this.kfenster?.values() ?? []) { const h = this.haeuser[d.hk]; h.eing = h.eing.filter(q => q !== d); h.nav = null; }
    this.kfenster?.clear();
  }
  // Tür, Safehouse-Zugang oder zerschossenes Fenster nach Id
  zugangNach(id) { return this.tueren.get(id) ?? this.kfenster?.get(id); }
  // ---- Wegsuche im Haus (je Haus und Geschoss ein 0,25-m-Raster mit Zombie-Körperradius; Breitensuche vom Ziel, Felder je Zielzelle kurz gemerkt)
  // 0.64.0: Statt jede Zelle einzeln gegen alle Stücke zu prüfen (bis 570 ms je Haus, ruckelte), markiert jedes Stück nur die Zellen in seinem Rechteck;
  // das Ergebnis ist dasselbe wie imPolygon(h.ring) && !blockiert(x, z, GITTER_R, eb) je Zelle.
  gitterBauen(h, eb) {
    const ST = GITTER_ST, R = GITTER_R, x0 = h.bbox[0] - 0.5, z0 = h.bbox[1] - 0.5, nx = Math.ceil((h.bbox[2] - h.bbox[0] + 1) / ST) + 1, nz = Math.ceil((h.bbox[3] - h.bbox[1] + 1) / ST) + 1, blk = new Uint8Array(nx * nz).fill(1);
    const ring = h.ring, schnitte = [];
    for (let j = 0; j < nz; j++) {   // Inneres zeilenweise: zwischen je zwei Randschnitten
      const z = z0 + j * ST; schnitte.length = 0;
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) { const a = ring[i], b = ring[k]; if ((a[1] > z) !== (b[1] > z)) schnitte.push((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]); }
      schnitte.sort((p, q) => p - q);
      for (let i = 0, n = 0; i < nx; i++) { const x = x0 + i * ST; while (n < schnitte.length && schnitte[n] <= x) n++; if ((schnitte.length - n) & 1) blk[i * nz + j] = 0; }
    }
    const rand = R + 0.1, x1 = x0 + (nx - 1) * ST, z1 = z0 + (nz - 1) * ST, nachbarn = new Set();
    for (let cx = Math.floor((x0 - rand) / ZELLE); cx <= Math.floor((x1 + rand) / ZELLE); cx++) for (let cz = Math.floor((z0 - rand) / ZELLE); cz <= Math.floor((z1 + rand) / ZELLE); cz++) for (const k of this.gitter.get(zs(cx, cz)) ?? LEER) nachbarn.add(k);
    for (const k of nachbarn) {
      const n = this.haeuser[k], bb = n.bbox; if (bb[0] - rand > x1 || bb[2] + rand < x0 || bb[1] - rand > z1 || bb[3] + rand < z0) continue;
      const sperre = s => {
        const ex = Math.abs(s.ux) * s.hl + Math.abs(s.uz) * s.ht + R, ez = Math.abs(s.uz) * s.hl + Math.abs(s.ux) * s.ht + R;
        const i0 = Math.max(0, Math.ceil((Math.max(s.cx - ex, bb[0] - rand) - x0) / ST)), i1 = Math.min(nx - 1, Math.floor((Math.min(s.cx + ex, bb[2] + rand) - x0) / ST));
        const j0 = Math.max(0, Math.ceil((Math.max(s.cz - ez, bb[1] - rand) - z0) / ST)), j1 = Math.min(nz - 1, Math.floor((Math.min(s.cz + ez, bb[3] + rand) - z0) / ST));
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!blk[i * nz + j] && kreisTrifft(s, x0 + i * ST, z0 + j * ST, R)) blk[i * nz + j] = 1;
      };
      for (const s of (eb === 1 ? n.wand1 : n.wand)) sperre(s);
      for (const s of (eb === 1 ? n.moebel1 : n.moebel)) sperre(s);
      if (n.sperr) for (const s of n.sperr[eb]) sperre(s);
      if (eb === 0 && n.tuerStk && this.zu(n)) sperre(n.tuerStk);
      if (eb === 0 && n.zugaenge) for (const d of n.zugaenge) if (d.fenster || (!this.tuerenIgnorieren && this.zugangZu(d))) sperre(d.stk);
    }
    return { ST, x0, z0, nx, nz, blk, felder: new Map() };
  }
  // Entfernungsfeld (Schritte) vom Zielzell-Schlüssel aus: Breitensuche über freie Zellen, kurz gemerkt
  // 24.12. bis: nur so weit suchen, bis diese Zelle erreicht ist (alles Nähere steht dann fest); fragt später jemand weiter weg, geht es dort weiter. In Hallen (400.000 Zellen) hielt das
  // vollständige Feld den Server je neuem Ziel bis 40 ms an, bei mehreren Soldaten zusammen 0,1–0,2 s. bis = −1: das ganze Feld.
  feldZu(G, key, bis = -1) {
    const { nx, nz, blk } = G; let F = G.felder.get(key);
    if (!F) {
      F = { feld: new Int16Array(nx * nz).fill(-1), q: new Int32Array(nx * nz), kopf: 0, ende: 1 }; F.feld[key] = 0; F.q[0] = key;
      if (G.felder.size > 10) G.felder.delete(G.felder.keys().next().value); G.felder.set(key, F);
    }
    const { feld, q } = F; if (!q || (bis >= 0 && feld[bis] >= 0)) return feld;
    let { kopf, ende } = F;
    while (kopf < ende) {
      if (bis >= 0 && feld[bis] >= 0) break;
      const c = q[kopf++], i = (c / nz) | 0, j = c - i * nz;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || blk[u * nz + v] || feld[u * nz + v] >= 0) continue;
        if (a && b && (blk[i * nz + v] || blk[u * nz + j])) continue;   // nicht um Ecken schneiden
        feld[u * nz + v] = feld[c] + 1; q[ende++] = u * nz + v;
      }
    }
    F.kopf = kopf; F.ende = ende; if (kopf >= ende) F.q = null; return feld;
  }
  // 23.12. Schritte von Zelle a nach b, höchstens max (sonst −1): dieselbe Breitensuche wie feldZu, aber nur im Umkreis – das ganze Haus abzusuchen kostete je Tür 1–2 ms, beim Betreten eines Hauses alle auf einmal
  schritteNah(G, a, b, max) {
    const { nx, nz, blk } = G, da = new Map([[a, 0]]); let rand = [a];
    for (let n = 0; n <= max; n++) {
      if (da.has(b)) return da.get(b); const naechste = [];
      for (const c of rand) { const i = (c / nz) | 0, j = c - i * nz;
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
          if (!p && !q) continue; const u = i + p, v = j + q, k = u * nz + v; if (u < 0 || v < 0 || u >= nx || v >= nz || blk[k] || da.has(k)) continue;
          if (p && q && (blk[i * nz + v] || blk[u * nz + j])) continue;
          da.set(k, n + 1); naechste.push(k);
        } }
      rand = naechste;
    }
    return -1;
  }
  // Kommt ein Zombie durch diese Tür? Prüft im Wegraster (Körperradius), ob die beiden Seiten der Tür dicht beieinander verbunden sind. Sperrt ein Möbel oder ein Wandstück
  // die Tür so, dass nur ein langer Umweg bleibt, führt der Raumgraph nicht darüber (sonst liefe der Zombie vor der Tür im Kreis). Je Tür gemerkt (stueckeBauen leert es).
  tuerPassierbar(t) {
    if (!t || t.loch || t.treppe || t.haus || t.zugang || t.fenster || t.hk === undefined) return true;
    const h = this.haeuser[t.hk], m = (h.passMerk ??= new Map()); if (m.has(t.id)) return m.get(t.id);
    const eb = t.ebene ?? 0, G = (h.gitter ??= [null, null])[eb] ??= this.gitterBauen(h, eb), { ST, nx, nz, blk } = G;
    const zelle = (x, z) => [Math.max(0, Math.min(nx - 1, Math.round((x - G.x0) / ST))), Math.max(0, Math.min(nz - 1, Math.round((z - G.z0) / ST)))];
    const frei = (x, z) => { const [i, j] = zelle(x, z); for (let r = 0; r < 5; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const u = i + a, v = j + b; if (Math.max(Math.abs(a), Math.abs(b)) === r && u >= 0 && v >= 0 && u < nx && v < nz && !blk[u * nz + v]) return [u, v]; } return null; };
    const A = frei(t.x + t.nx * 0.8, t.z + t.nz * 0.8), B = frei(t.x - t.nx * 0.8, t.z - t.nz * 0.8);
    let ok = true;
    if (A && B) { const w = this.schritteNah(G, B[0] * nz + B[1], A[0] * nz + A[1], Math.floor(3.2 / ST)); ok = w >= 0 && w * ST <= 3.2; }   // Luftlinie 1,6 m: bis 3,2 m Weg ist es „durch die Tür“
    m.set(t.id, ok); return ok;
  }
  // Nächster Wegpunkt (PFAD_VORAUS m voraus) von (x0,z0) zum Ziel (gx,gz) auf Geschoss eb im Haus k; null, wenn kein Weg
  pfad(k, eb, x0, z0, gx, gz) {
    const h = this.haeuser[k], G = (h.gitter ??= [null, null])[eb] ??= this.gitterBauen(h, eb), { ST, nx, nz, blk } = G;
    const zelle = (x, z) => [Math.max(0, Math.min(nx - 1, Math.round((x - G.x0) / ST))), Math.max(0, Math.min(nz - 1, Math.round((z - G.z0) / ST)))];
    const frei = (i, j) => { if (!blk[i * nz + j]) return [i, j]; for (let r = 1; r < 24; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const u = i + a, v = j + b; if (Math.max(Math.abs(a), Math.abs(b)) === r && u >= 0 && v >= 0 && u < nx && v < nz && !blk[u * nz + v]) return [u, v]; } return null; };
    const gzl = frei(...zelle(gx, gz)); if (!gzl) return null;
    const st = frei(...zelle(x0, z0)); if (!st) return null;
    const f = this.feldZu(G, gzl[0] * nz + gzl[1], st[0] * nz + st[1]); if (f[st[0] * nz + st[1]] < 0) return null;
    let [i, j] = st;
    // Weg bergab bis PFAD_VORAUS m voraus, dann der fernste Punkt, zu dem der Körper geradewegs kommt (kurze, glatte Wege statt Zickzack um jede Zelle)
    const zellen = [];
    for (let n = 0; n < Math.round(PFAD_VORAUS / ST); n++) {
      let best = null, bw = f[i * nz + j];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const w = f[u * nz + v]; if (w >= 0 && w < bw) { if (a && b && (blk[i * nz + v] || blk[u * nz + j])) continue; bw = w; best = [u, v]; } }
      if (!best) break; [i, j] = best; zellen.push(best);
    }
    const gerade = (x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(d / 0.12)); for (let q = 1; q <= m; q++) if (this.blockiert(x0 + (x1 - x0) * q / m, z0 + (z1 - z0) * q / m, ZOMBIE_R_PFAD, eb)) return false; return true; };
    for (let n = zellen.length - 1; n >= 1; n -= 2) { const [u, v] = zellen[n]; if (gerade(G.x0 + u * ST, G.z0 + v * ST)) return { x: G.x0 + u * ST, z: G.z0 + v * ST }; }
    if (zellen.length) [i, j] = zellen[Math.min(zellen.length - 1, Math.round(0.5 / ST) - 1)];
    return { x: G.x0 + i * ST, z: G.z0 + j * ST };
  }
  // Zielvorgabe t ({ x, z, tuer }) über das Raster ansteuern; Hämmern an der Haustür (t.tuer) bleibt unverändert (Seitentüren und Fenster: erst hinlaufen)
  pfadZu(k, eb, zx, zz, t) {
    if (t.tuer && !(this.tueren.get(t.tuer)?.zugang && Math.hypot(zx - t.x, zz - t.z) > 1.2)) return t;
    if (t.kletter && Math.hypot(zx - t.x, zz - t.z) < 1.2) return t;
    const w = this.pfad(k, eb, zx, zz, t.x, t.z); return w ? { x: w.x, z: w.z, tuer: null } : t;
  }

  // Auf welcher Seite der Zimmertür d (+1: in Richtung der Normalen) liegt der Raum `von`? 0, wenn unbekannt (draußen, Treppe, Wandloch). Je Tür und Raum gemerkt.
  seiteVon(d, von) {
    if (typeof von !== 'number' || d.treppe) return 0;
    if (d.r1 === -1 || (d.loch && d.aus)) return von < 0 ? 1 : -1;   // Haustür, Zugänge, Löcher in Außenwänden: die Normale zeigt nach draußen
    if (d.hk === undefined || von < 0) return 0;
    const m = (d.seiten ??= new Map()); if (m.has(von)) return m.get(von);
    const eb = d.ebene ?? 0; let r = 0;
    if (this.raumAn(d.hk, d.x + d.nx * 0.5, d.z + d.nz * 0.5, eb) === von) r = 1; else if (this.raumAn(d.hk, d.x - d.nx * 0.5, d.z - d.nz * 0.5, eb) === von) r = -1;
    m.set(von, r); return r;
  }
  // Anlauf auf eine Tür: erst auf die Seite des Zombies vor die Tür (Ausrichtung), dann hindurch; geschlossene Haustür → schlagen. Treppe: erst vor die Treppe, dann hinauf/hinunter.
  anlauf(e, zx, zz, ze = 0) {
    const d = e.tuer;
    if (d.treppe) {   // Treppe T: Achse u zeigt nach oben; p = 0 unten … 1 oben
      const dx = zx - d.x, dz = zz - d.z, l = dx * d.ux + dz * d.uz, q = Math.abs(dx * d.uz - dz * d.ux), rauf = ze === 0;
      const pt = (len) => ({ x: d.x + d.ux * len, z: d.z + d.uz * len, tuer: null });
      // Auf der Treppe: zum anderen Ende. Davor in der Spur (q ≤ 0,3 m, bis 1,5 m vor dem Ende): hinein. Sonst (auch seitlich neben der Treppe) erst vor das Ende, an dem man
      // hinein kommt – oben im Obergeschoss ohne Geländer, unten im Erdgeschoss –, sonst lief der Zombie an die Seite oder ans Geländer des anderen Endes (0.35.2)
      const drin = this.fortschritt(d, zx, zz) !== null;
      if (rauf) return drin || (l < -d.L / 2 - 0.1 && l >= -d.L / 2 - 1.5 && q <= 0.3) ? pt(d.L / 2 - 0.2) : pt(-d.L / 2 - 0.8);   // hinauf: unten hinein, dann an das obere Ende (p ≈ 0,94 → Ebene wechselt bei 0,7)
      return drin || (l > d.L / 2 + 0.1 && l <= d.L / 2 + 1.5 && q <= 0.3) ? pt(-d.L / 2 + 0.55) : pt(d.L / 2 + 0.7);   // hinunter: oben hinein, dann nach unten (0,55 m vor dem Geländer: dort ist das Raster frei)
    }
    const dx = zx - d.x, dz = zz - d.z, sv = this.seiteVon(d, e.von), s = sv || (dx * d.nx + dz * d.nz >= 0 ? 1 : -1);
    const along = (dx * d.nx + dz * d.nz) * s, quer = Math.abs(-dx * d.nz + dz * d.nx);
    const zu = d.haus && ((!d.offen && !d.kaputt) || d.barr > 0);
    if (zu && along < 2.6 && (!d.zugang || quer < d.b / 2 + 0.9)) return { x: d.x + s * d.nx * 0.5, z: d.z + s * d.nz * 0.5, tuer: d.id };
    if (zu && d.zugang) return { x: d.x + s * d.nx * 1.0, z: d.z + s * d.nz * 1.0, tuer: null };   // Seitentür/Fenster: erst davor stellen
    if (d.fenster) {   // freies Fenster: davor stellen, dann hindurchsteigen (server/ki_klettern.mjs)
      if (quer > d.b / 2 - 0.25 && along > 0.75) return { x: d.x + s * d.nx * 1.0, z: d.z + s * d.nz * 1.0, tuer: null };
      return { x: d.x + s * d.nx * 0.55, z: d.z + s * d.nz * 0.55, tuer: null, kletter: d.id };
    }
    if (along > 0.35 && quer > 0.3) return { x: d.x + s * d.nx * 1.0, z: d.z + s * d.nz * 1.0, tuer: null };
    if (sv && along < -0.35) return { x: d.x - s * d.nx * 1.8, z: d.z - s * d.nz * 1.8, tuer: null };   // schon durch: weiter hinein
    return { x: d.x - s * d.nx * 1.3, z: d.z - s * d.nz * 1.3, tuer: null };
  }
  // Ziel des Wegfelds für einen Spieler im Haus: der Punkt vor der Haustür (draußen), sonst der Spieler selbst
  feldZiel(p) {
    const k = this.hausAn(p.x, p.z); if (k < 0) return p;
    const d = this.eingang(this.haeuser[k], p.x, p.z); return d ? { x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4 } : p;
  }
  // wie feldZiel, aber alle Ziele für die Zombies: beim Safehouse die Punkte vor allen Zugängen (jeder Zombie läuft zum nächsten)
  feldZiele(p) {
    const k = this.hausAn(p.x, p.z), h = k < 0 ? null : this.haeuser[k];
    return h?.zugaenge ? [h.haustuer, ...h.zugaenge].map(d => ({ x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4 })) : [this.feldZiel(p)];
  }

  // ---- Behälter der Möbel (Ids fest aus dem Plan)
  behaelter(haeuser = this.haeuser) {
    return haeuser.flatMap(h => [0, 1].flatMap(ebene => [...(ebene ? h.plan.og?.behaelter ?? [] : h.plan.behaelter), ...suchMoebel(h.plan, ebene)]
      .map(b => ({ id: b.id, art: b.art, x: b.x, z: b.z, b: b.b, haus: h.nr, innen: true, ebene }))));
  }
  moebelListe(haeuser = this.haeuser) { return haeuser.flatMap(h => [...h.plan.moebel.map(m => ({ ...m, haus: h.k })).filter((_, mi) => !h.moebelTot?.has(mi)), ...(h.plan.og?.moebel ?? []).filter((_, mi) => !h.moebelTot1?.has(mi)).map(m => ({ ...m, haus: h.k, y: (m.y ?? 0) + (h.plan.ebH ?? GESCHOSS_H) }))]); }   // haeuser: nur diese (Nachladen)
  zombiePlaetze() { return (this._plaetze ??= this.haeuser.flatMap(h => [...h.plan.zombiePlaetze.map(p => ({ x: p[0], z: p[1], haus: h.nr, ebene: 0 })), ...(h.plan.og?.zombiePlaetze ?? []).map(p => ({ x: p[0], z: p[1], haus: h.nr, ebene: 1 }))])); }   // je Welt einmal (die Pläne ändern sich nicht)
  // liegt (x, z) in einem abgeschlossenen Zimmer? (dort erscheinen keine Zombies)
  verschlossen(x, z, eb = 0) { const k = this.hausAn(x, z), h = this.haeuser[k]; if (k < 0 || !h.sperr) return false; const r = this.raumAn(k, x, z, eb); return [...h.plan.tueren, ...(h.plan.og?.tueren ?? [])].some(p => { const t = this.tueren.get(p.id); return t.hk === k && t.gesperrt && t.sperrRaum === r; }); }
}
export { MOEBEL };
