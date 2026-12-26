// Kollision mit Hausgrundrissen (Polygone) in einem Rasterindex; Wandgleiten. Server UND Client (Vorhersage) nutzen sie.
import { rumpfTrifft, rumpfStrahl } from './flugrumpf.mjs';
import { Zellgang, streckeKasten } from './gitterstrahl.mjs';
import { DrahtFeld } from './draht.mjs';
import { baumAnlehnen } from './baumanlehnen.mjs';
import { mitMassen } from './fahrzeuge.mjs';
import { KOERPER_RADIUS, KARTEN_RAND, BAUM_RADIUS } from './regeln.mjs';
import { Hindernisse, AUTO_HOEHE } from './hindernisse.mjs';
import { MoebelBruch } from './moebelbruch.mjs';
const BUSCH_HOEHE = 2.0;   // Laubhöhe eines großen Busches ≈ 2 × Kollisionsradius (0,9–1,7 m)
import { kreisTrifft } from './innenstuecke.mjs';
import { zellSchluessel as zs } from './raster.mjs';
import { rahmenVon } from './karte.mjs';
import { KLETTER_HOCH } from './zaeune.mjs';
import { baumKnickt, istHasel, stumpfHoehe, STUMPF_H, baumArt, istHaselArt, KRONE, HASEL_LAUB } from './baeume.mjs';
export const NIEDRIG_TEMPO = 0.75, NIEDRIG_REICH = 0.35;   // 0.96.0 Gregor: Tempo beim Übersteigen niedriger Büsche/Bäume/Wracks (≤ KLETTER_HOCH; 24.12. 0,4 → 0,75); Randzone in m

const ZELLE = 32;   // m
const KRONEN_ZELLE = 8, TEIL_TIEFER = 0.8;   // m: Suchgitter der Kronen; so viel unter dem Zielpunkt läuft der zweite Sichtstrahl (nur ganz Verdeckte sind unsichtbar)
let strahlNr = 0;   // laufende Nummer je Strahl: jedes Haus nur einmal prüfen (statt eines Sets je Strahl)
const GLEIT_WINKEL = [0.25, 0.5, 0.75, 1.0, 1.25, 1.45];   // rad, Gleiten an schrägen Wänden (bewege)

export const STAMM_LIEGT_RADIUS = 0.3, STAMM_LIEGT_HOEHE = 0.7, STAMM_LIEGT_ANTEIL = 0.7, STAMM_LIEGT_MAX = 8;   // gefällter Stamm: Kapsel vom Fuß in Fallrichtung (Länge = Anteil der Baumhöhe), Deckung bis 0,7 m
export const UEBER_STAEMME = Object.freeze({ staemmeFrei: true, steig: 2 });   // hopt der Zombies: über liegende Stämme steigen sie (langsam, server/zombie_ki.mjs)
export const STAMM_LIEGT_RADIUS_MAX = 0.6;
export const STAMM_STEIG_R = 0.7;   // 0.96.0 alle liegenden Stämme (Radius höchstens STAMM_LIEGT_RADIUS_MAX 0,6 m, also ≤ 1,2 m dick) lassen sich übersteigen – vorher sperrten Stämme ab 0,35 m Radius
const niedrigBusch = b => b.r * BUSCH_HOEHE <= KLETTER_HOCH;   // 0.96.0 Gregor: niedrig = Laubhöhe ≤ 1,4 m (übersteigbar)
const STAMM_HUB = 0.45;   // m: so hoch hebt sich eine Figur, die über einen liegenden Stamm steigt (Darstellung)

// 0.99.20 konvexe Ecken eines Rings (für Kollision.eckenBei)
function eckenVon(ring, k) {
  const n = ring.length - (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? 1 : 0); if (n < 3) return [];
  let a = 0; for (let i = 0; i < n; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n]; a += x0 * z1 - x1 * z0; }
  const sg = Math.sign(a) || 1, aus = [];
  const normale = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return { x: dz / l * sg, z: -dx / l * sg }; };
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[(i - 1 + n) % n], [x, z] = ring[i], [x2, z2] = ring[(i + 1) % n];
    const ax = x - x0, az = z - z0, bx = x2 - x, bz = z2 - z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la < 1 || lb < 1) continue;
    const kreuz = (ax * bz - az * bx) / (la * lb); if (kreuz * sg < 0.42) continue;   // konvex und mindestens ~25° Knick
    aus.push({ key: k + ':' + i, c: { x, z }, p0: { x: x0, z: z0 }, p2: { x: x2, z: z2 }, n0: normale(ax, az), n2: normale(bx, bz) });
  }
  return aus;
}

const NUR_NIED = Object.freeze({ nied: true });
export class Kollision {
  // ringe: [[ [x,z], ... ], ...] (Grundrisse); halb = halbe Kartenbreite (Zahl) oder Rahmen (gemeinsam/karte.mjs); baeume: [[x, z, h, r?], ...] (Stämme = Kreise mit Radius r, gemeinsam/baeume.mjs;
  // ohne r gilt BAUM_RADIUS; optional)
  constructor(ringe, halb, baeume = []) {
    this.r = rahmenVon(halb); this.halb = this.r.halb; this.hind = null; this.moebelBruch = null; this.innen = null; this.grenze = null; this.zaeune = null; this.meer = null;   /* LVL3: (x, z) => zu tiefes Wasser (gemeinsam/meer.mjs) */   // hind: Autos (setzeAutos), niedrig: blockieren Figuren und Schüsse, nicht die Sicht
    this.baeume = baeume; this.baumGitter = new Map(); this.baumWeg = new Uint8Array(baeume.length); this.baumStumpf = new Uint8Array(baeume.length); this.stumpfPlatt = new Uint8Array(baeume.length); this.baumKipp = new Float32Array(baeume.length).fill(Math.PI / 2); this.staemme = []; this.stammGitter = new Map();   // baumWeg[k] = 1: gefällt (E6, zerstoerung.mjs) – kein Hindernis mehr
    this.baumNied = Uint8Array.from(baeume, b => (b[2] ?? 99) <= KLETTER_HOCH ? 1 : 0);   // 0.96.0 Gregor: niedrige Bäume (Höhe ≤ 1,4 m) übersteigt der Spieler
    this.baumHasel = Uint8Array.from(baeume, b => istHasel(b) ? 1 : 0);   // 12.12. Haselsträucher (gemeinsam/baeume.mjs): Fußgänger stoßen an, Fahrzeuge, Schüsse und Blicke nicht
    this.baumR = baeume.map(b => b[3] ?? BAUM_RADIUS); this.baumMax = this.baumR.reduce((m, r) => Math.max(m, r), 0);
    this.belaubt = false; this.laubDuenn = false; this.hochgras = null; this.baumKahl = new Uint8Array(baeume.length); this.kronen = null;   // 26.12. Laub als Sichtschutz: belaubt = Frühling (server/welt.mjs), baumKahl = entlaubt (server/zerstoerung.mjs)
    this.turmKreise = new Map(); this.buesche = []; this.buschGitter = new Map(); this.buschMax = 0;   // große Büsche (setzeBuesche)
    baeume.forEach(([x, z], k) => { const s = zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE)); if (!this.baumGitter.has(s)) this.baumGitter.set(s, []); this.baumGitter.get(s).push(k); });
    this.polys = ringe.map(ring => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { ring, x0, x1, z0, z1 };
    });
    this.gitter = new Map();
    this.polys.forEach((p, k) => {
      for (let cx = Math.floor((p.x0 - 2) / ZELLE); cx <= Math.floor((p.x1 + 2) / ZELLE); cx++)
        for (let cz = Math.floor((p.z0 - 2) / ZELLE); cz <= Math.floor((p.z1 + 2) / ZELLE); cz++) {
          const s = zs(cx, cz); if (!this.gitter.has(s)) this.gitter.set(s, []); this.gitter.get(s).push(k);
        }
    });
  }
  // 13.12. zusätzliche massive Umrisse (Baustelle Lorenzareal, gemeinsam/baustelle.mjs) hinter den Häusern anhängen → erste neue Nummer
  ringeDazu(ringe) {
    const k0 = this.polys.length;
    ringe.forEach((ring, i) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const p = { ring, x0, x1, z0, z1 }; this.polys.push(p);
      for (let cx = Math.floor((x0 - 2) / ZELLE); cx <= Math.floor((x1 + 2) / ZELLE); cx++)
        for (let cz = Math.floor((z0 - 2) / ZELLE); cz <= Math.floor((z1 + 2) / ZELLE); cz++) { const s = zs(cx, cz); if (!this.gitter.has(s)) this.gitter.set(s, []); this.gitter.get(s).push(k0 + i); }
    });
    return k0;
  }
  // M4a: begehbare Häuser (gemeinsam/innenwelt.mjs): ihre Umriss-Polygone entfallen, dafür blockieren Wände, Möbel und geschlossene Haustüren (Innen.blockiert/strahl)
  setzeInnen(innen) {   // tot = ohne Umriss-Kollision; nachgeladene Häuser (Client, Innen.ergaenze) kommen dazu – bis dahin bleibt der Umriss ein massiver Block
    this.innen = innen; if (innen) innen.oberkante = nr => this.polys[nr]?.top;   // 0.84.1 Firsthöhe aus setzeHoehen (auch wenn sie später kommt)
    if (innen) { for (const nr of innen.ringIndizes) this.polys[nr].tot = true; innen.beiNeu?.push(neu => { for (const h of neu) if (this.polys[h.nr]) this.polys[h.nr].tot = true; }); }
  }
  // 0.39.0: Spielfläche mit sichtbaren Rändern (gemeinsam/grenze.mjs): draußen und an Zaun, Wand, Sperre ist alles blockiert (ersetzt die unsichtbare Randwand, die als Rückfall bleibt)
  setzeGrenze(grenze) { this.grenze = grenze ?? null; }
  // 0.66.0: Gartenzäune, Hecken, Mauern (gemeinsam/zaeune.mjs)
  setzeZaeune(zaeune) { this.zaeune = zaeune ?? null; }
  zaunKlettern(x, z, eb = 0) { return !eb && !!this.zaeune?.kletternAn(x, z); }
  // Maße je Fahrzeugart (gemeinsam/fahrzeuge.mjs); fest: weitere Rechtecke hinter den Fahrzeugen (Kisten und Paletten, gemeinsam/kisten.mjs) – die Fahrzeug-Indizes bleiben
  // 0.99.46 Zusatz-Hindernisse im laufenden Spiel (Sandsackwälle, server/stellungen.mjs): eigenes Feld, die Fahrzeuglage in hind bleibt unberührt
  setzeDraht(schluessel, rollen) { (this.draht ??= new DrahtFeld()).setze(schluessel, rollen); }
  drahtLuecken(l) { (this.draht ??= new DrahtFeld()).lueckenSetzen(l); return this.draht.luecken; }   // 20.12. Gassen vom Server ('dg', gemeinsam/draht.mjs)   // 20.12. Stacheldraht je Quelle ('linie' LVL2, 'stellungen')
  setzeZusatz(liste) { this.zus = liste?.length ? new Hindernisse(liste) : null; }
  setzeBuehne(liste) { this.bue = liste?.length ? new Hindernisse(liste) : null; }   // 11.12. Geländer der Podeste im Schießstand (gemeinsam/standbuehne.mjs)
  setzeSan(liste, eb = 0) { this.san = liste?.length ? new Hindernisse(liste) : null; this.sanEb = eb; }   // eb: Geschoss (13.12. Verbandsplatz in der Tiefgarage)   // Sanitätsstelle (gemeinsam/sanitaet.mjs): Wagen und Feldbetten
  setzeVp(liste) { this.vp = liste?.length ? new Hindernisse(liste) : null; }   // 24.12. Kisten, Betten, Startschienen der Vorposten (gemeinsam/vorposten.mjs)
  setzeFlugzeug(F) { this.flug = F ?? null; }   // 25.12. stehender A400M (gemeinsam/flugrumpf.mjs)
  setzeAutos(autos, fest = this.fest ?? []) { this.fest = fest; this.autosRoh = autos; this.turmKreise = new Map(); const liste = [...mitMassen(autos ?? []), ...fest]; this.hind = liste.length ? new Hindernisse(liste) : null; this.moebelBruch?.binden(this.hind); this.gartenBruch?.binden(this.hind, 'gid'); this.plakatBruch?.binden(this.hind, 'pid'); }
  // 17.12. weitere feste Hindernisse dazu (Gartendinge, Säulen und Kübel der Kirche), Fahrzeuge bleiben wie zuletzt gesetzt
  festDazu(liste) { if (liste.length) this.setzeAutos(this.autosRoh, [...(this.fest ?? []), ...liste]); }
  // 9.12. Straßenmöbel, die Panzer/Lkw umfahren (gemeinsam/strassenmoebel.mjs umfahrListe, Index = Id); nach setzeAutos aufrufen
  setzeMoebel(liste, klein = []) { this.moebelBruch = liste?.length || klein.length ? new MoebelBruch(liste ?? [], klein) : null; this.moebelBruch?.binden(this.hind); }
  // 9.12. Verkehrszeichen und Ampeln dazu (kleinListe aus gemeinsam/strassenausstattung.mjs); nach setzeMoebel
  setzeKlein(klein) { if (!this.moebelBruch) { if (klein.length) this.moebelBruch = new MoebelBruch([], klein); } else this.moebelBruch.kleinSetzen(klein); }
  // 0.96.0 abgesprengter Turm eines zerstörten Panzers (gemeinsam/turmlage.mjs turmKreis): niedriges Hindernis { x, z, r, h } je Fahrzeug k; null = weg. Spieler (hopt.nied) und Panzer (hopt.panzer) steigen/fahren darüber.
  setzeTurm(k, kreis) { if (!kreis) this.turmKreise.delete(k); else if (!this.turmKreise.has(k)) this.turmKreise.set(k, kreis); }
  turmTrifft(x, z, r, hopt = null) {
    if (hopt && (hopt.nied || hopt.panzer || hopt.fahrzeug)) return false;   // Fahrzeuge (auch Kolonnen auf der Straße) fahren drüber: sonst sperrt der Turm die Straße
    for (const t of this.turmKreise.values()) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + r) ** 2) return true;
    return false;
  }
  // Große Büsche [{ x, z, r }] (gemeinsam/buesche.mjs): halten Körper auf, nicht Schüsse und Blicke; hopt.buescheFrei: Fahrzeuge fahren darüber
  setzeBuesche(liste) {
    this.buesche = liste ?? [];     this.buschGitter = new Map(); this.buschMax = this.buesche.reduce((m, b) => Math.max(m, b.r), 0);
    for (const b of this.buesche) { const s = zs(Math.floor(b.x / ZELLE), Math.floor(b.z / ZELLE)); if (!this.buschGitter.has(s)) this.buschGitter.set(s, []); this.buschGitter.get(s).push(b); }
  }
  // Busch näher als r an (x, z)? (der erste gefundene oder null)
  buschTrifft(x, z, r, nied = false) {
    const rand = this.buschMax + r;
    for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++)
      for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++) {
        const l = this.buschGitter.get(zs(i, j)); if (!l) continue;
        for (const b of l) if (!(nied && niedrigBusch(b)) && (b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + r) ** 2) return b;
      }
    return null;
  }
  // Nummern der Häuser (nicht begehbare Blöcke), deren Wand höchstens r von (x, z) entfernt ist (server/einsturz.mjs)
  polysBei(x, z, r) { const aus = new Set(); for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const k of this.gitter.get(zs(Math.floor((x + dx) / ZELLE), Math.floor((z + dz) / ZELLE))) ?? []) { const p = this.polys[k]; if (!p.tot && randNah(p.ring, x, z, r)) aus.add(p.haus ?? k); } return aus; }
  // hopt (nur fahrende Fahrzeuge, gemeinsam/fahren.mjs): { ohne, panzer } → Hindernisse.trifft
  blockiert(x, z, r = KOERPER_RADIUS, eb = 0, hopt = null) {
    const rf = this.r; if (x < rf.xw + KARTEN_RAND || x > rf.xe - KARTEN_RAND || z < rf.zn + KARTEN_RAND || z > rf.zs - KARTEN_RAND) return true;   // Randwand
    if (this.meer && this.meer(x, z)) return true;   // LVL3 Kertsch: das Meer
    if (this.grenze && this.grenze.zu(x, z, r)) return true;   // Ränder: Fläche, Zäune, Wände, Sperren
    if (this.hind && this.hind.trifft(x, z, r, hopt)) return true;
    if (this.hind?.rohrN && !eb && !hopt?.fahrzeug && !hopt?.panzer && this.hind.rohrTrifft(x, z, r, hopt, this.rohrBoden, this.rohrY0, this.turmKreise)) return true;   // 21.12. Kanonenrohr der Panzer (gemeinsam/rohr.mjs); Fahrzeuge fahren darunter hindurch
    if (this.zus && !hopt?.panzer && this.zus.trifft(x, z, r, null)) return true;   // 0.99.46 Sandsackwälle der Stellungen (Panzer fahren darüber)
    if (this.bue && eb === 0 && this.bue.trifft(x, z, r, null)) return true;
    if (this.vp && !eb && this.vp.trifft(x, z, r, hopt?.nied || hopt?.fahrzeug ? NUR_NIED : null)) return true;
    if (this.san && eb === (this.sanEb ?? 0) && this.san.trifft(x, z, r, hopt?.nied || hopt?.fahrzeug ? NUR_NIED : null)) return true;   // über die Feldbetten steigt man; 13.12. Gregor: Fahrzeuge fahren durch die Betten (blieben daran hängen), nur der Unimog sperrt
    if (this.flug && !eb && !(hopt?.ohne >= 0 && hopt.ohne === this.flug.ohne) && rumpfTrifft(this.flug, x, z, r)) return true;   // 25.12. A400M am Boden; sein geladenes Fahrzeug fährt aus ihm heraus
    if (this.zaeune && eb === 0 && this.zaeune.blockiert(x, z, r, hopt)) return true;
    if (this.sperre && eb === 0 && kreisTrifft(this.sperre, x, z, r)) return true;   // P3: der stehende Evakuierungsbus
    if (this.baeume.length && !(hopt && hopt.baeumeFrei) && this.baumTrifft(x, z, r, !!hopt?.nied, !!hopt?.fahrzeug, !!hopt?.panzer)) return true;   /* 20.12. Gregor: Panzer fahren immer über Baumstümpfe */ // baeumeFrei: ein Panzer walzt Bäume um; Fahrzeuge fahren über Haselsträucher
    if (this.staemme.length && !(hopt && (hopt.baeumeFrei || hopt.staemmeFrei || hopt.panzer)) && this.stammTrifft(x, z, r, STAMM_STEIG_R)) return true;   /* 20.12. Gregor: Panzer fahren immer über liegende Stämme */   // liegende Stämme: Panzer walzen drüber, Zombies steigen drüber
    if (this.turmKreise.size && this.turmTrifft(x, z, r, hopt)) return true;   // 0.96.0 gelandeter Panzerturm
    if (this.buesche.length && !(hopt && hopt.buescheFrei) && this.buschTrifft(x, z, r, !!hopt?.nied)) return true;   // nied: Spieler steigt über niedrige Büsche
    if (this.innen && this.innen.blockiert(x, z, r, eb, hopt)) return true;
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE)));
    if (!l) return false;
    for (const k of l) {
      const p = this.polys[k]; if (p.tot) continue;
      if (x < p.x0 - r || x > p.x1 + r || z < p.z0 - r || z > p.z1 + r) continue;
      if (randNah(p.ring, x, z, r) || imPolygon(p.ring, x, z)) return true;
    }
    return false;
  }
  // steht bei (x, z) der Block eines anderen Hauses als Nr. `ausser`? (Brandwände: gemeinsam/wandloch.mjs lochPlanen)
  hausBlock(x, z, ausser = -1) { return !!this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE)))?.some(k => k !== ausser && !this.polys[k].tot && imPolygon(this.polys[k].ring, x, z)); }
  // Stamm (Kreis je Baum) näher als r? Nachbarzellen werden mitgeprüft, damit Stämme am Zellrand nicht fehlen.
  baumTrifft(x, z, r, nied = false, fahrzeug = false, panzer = false) {   // 20.12. panzer: Stümpfe zählen nicht
    const rand = this.baumMax + r;
    for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++)
      for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++) {
        const l = this.baumGitter.get(zs(i, j)); if (!l) continue;
        for (const k of l) { const b = this.baeume[k]; if ((!this.baumWeg[k] || (this.baumStumpf[k] && !panzer)) && !(nied && (this.baumNied[k] || (this.baumStumpf[k] && this.stumpfHoch(k) <= STUMPF_H.steig))) && !(fahrzeug && this.baumHasel[k]) && (b[0] - x) ** 2 + (b[1] - z) ** 2 < (this.baumR[k] + r) ** 2) return true; }
      }
    return false;
  }
  // Stehende Bäume, deren Stamm näher als r an (x, z) steht (Indizes) – Einschlag einer Granate, Panzerwanne
  baeumeBei(x, z, r) {
    const aus = [], rand = this.baumMax + r;
    for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++) for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++)
      for (const k of this.baumGitter.get(zs(i, j)) ?? []) { const b = this.baeume[k]; if (!this.baumWeg[k] && (b[0] - x) ** 2 + (b[1] - z) ** 2 < (this.baumR[k] + r) ** 2) aus.push(k); }
    return aus;
  }
  // 20.12. Stumpfhöhe je Baum (gemeinsam/baeume.mjs stumpfHoehe), ein Panzer staucht sie auf höchstens 0,5 m (server/zerstoerung.mjs walzen, Nachricht 'wz' u)
  stumpfHoch(k) { return stumpfHoehe(k, !!this.stumpfPlatt[k]); }
  stumpfStauchen(k) { if (!this.baumStumpf[k] || this.stumpfPlatt[k]) return false; this.stumpfPlatt[k] = 1; return true; }
  stuempfeBei(x, z, r) {
    const aus = [], rand = this.baumMax + r;
    for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++) for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++)
      for (const k of this.baumGitter.get(zs(i, j)) ?? []) { const b = this.baeume[k]; if (this.baumStumpf[k] && this.baumWeg[k] && !this.stumpfPlatt[k] && (b[0] - x) ** 2 + (b[1] - z) ** 2 < (this.baumR[k] + r) ** 2) aus.push(k); }
    return aus;
  }
  // Baum k fällen (wahr, wenn er noch stand) / alle wieder aufstellen (Raumende)
  // w (rad, Fallrichtung wie `blick`) gesetzt: der liegende Stamm bleibt als Hindernis (Kapsel, Fuß → Spitze)
  baumFaellen(k, w = null) {
    if (!(k >= 0 && k < this.baeume.length) || this.baumWeg[k]) return false; this.baumWeg[k] = 1;
    if (this.baumHasel[k]) return true;   // 12.12. Haselstrauch umgedrückt: kein Stumpf, kein Stamm am Boden (die Ruten liegen flach)
    if (w !== null && Number.isFinite(w) && baumKnickt(k, w, this.baumR[k]) && !this.stumpfFrei?.(this.baeume[k][0], this.baeume[k][1])) this.baumStumpf[k] = 1;   // 13.12. stumpfFrei(x, z): dort kein Stumpf (Schießstand-Bahn)   // 0.99.44 auf 1 m abgebrochen: der Stumpf bleibt Hindernis
    if (w !== null && Number.isFinite(w)) { const l = baumAnlehnen(this, k, w); this.baumKipp[k] = l.kipp; this.stammLegen(k, w, l.d); }   // 11.12. an Gebäuden angelehnt: nur das Stück bis zur Wand liegt am Boden
    return true;
  }
  // 12.12. liegenden Stamm k ganz wegnehmen (Schießstand: Stämme auf der Bahn, server/schiessstand.mjs) – auch aus dem Gitter
  stammWeg(k) {
    const n = this.staemme.length; this.staemme = this.staemme.filter(q => q.k !== k); if (this.staemme.length === n) return false;
    for (const [q, l] of this.stammGitter) { const r = l.filter(t => t.k !== k); if (r.length) this.stammGitter.set(q, r); else this.stammGitter.delete(q); }
    return true;
  }
  baeumeStellen() { this.baumWeg.fill(0); this.baumStumpf.fill(0); this.stumpfPlatt.fill(0); this.baumKipp.fill(Math.PI / 2); this.staemme = []; this.stammGitter.clear(); }
  stammLegen(k, w, bis = Infinity) {
    const b = this.baeume[k], L = Math.max(0.5, Math.min(STAMM_LIEGT_MAX, (b[2] ?? 6) * STAMM_LIEGT_ANTEIL, bis)), s = { k, x0: b[0], z0: b[1], x1: b[0] + Math.sin(w) * L, z1: b[1] + Math.cos(w) * L, r: Math.max(STAMM_LIEGT_RADIUS, Math.min(STAMM_LIEGT_RADIUS_MAX, this.baumR[k] - 0.05)), L, ux: Math.sin(w), uz: Math.cos(w) };
    this.staemme.push(s); const m = 6;
    for (let i = Math.floor((Math.min(s.x0, s.x1) - m) / ZELLE); i <= Math.floor((Math.max(s.x0, s.x1) + m) / ZELLE); i++) for (let j = Math.floor((Math.min(s.z0, s.z1) - m) / ZELLE); j <= Math.floor((Math.max(s.z0, s.z1) + m) / ZELLE); j++) { const q = zs(i, j); if (!this.stammGitter.has(q)) this.stammGitter.set(q, []); this.stammGitter.get(q).push(s); }
    return s;
  }
  // Abstand (x,z) zur Stammachse kleiner als r + Stammradius?
  stammTrifft(x, z, r, ab = -1) {   // ab: dünnere Stämme (Radius ≤ ab) zählen nicht
    const l = this.stammGitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return false;
    for (const s of l) {
      if (s.r <= ab) continue;
      const t = Math.max(0, Math.min(s.L, (x - s.x0) * s.ux + (z - s.z0) * s.uz)), dx = x - (s.x0 + s.ux * t), dz = z - (s.z0 + s.uz * t);
      if (dx * dx + dz * dz < (s.r + r) ** 2) return true;
    }
    return false;
  }
  // 0.96.0 Gregor: steckt (x, z) im Randbereich eines niedrigen Busches/Baums (≤ 1,4 m)? → { t: 0..1, h } wie Zaeune.kletternAn, sonst null
  niedrigAn(x, z) {
    let t = 0, h = 0; const rand = Math.max(this.buschMax, this.baumMax) + NIEDRIG_REICH;
    const nimm = (cx, cz, cr, ch) => { const R = cr + NIEDRIG_REICH, d = Math.hypot(cx - x, cz - z); if (d < R && 1 - d / R > t) { t = 1 - d / R; h = ch; } };
    for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++) for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++) {
      for (const b of this.buschGitter.get(zs(i, j)) ?? []) if (niedrigBusch(b)) nimm(b.x, b.z, b.r, b.r * BUSCH_HOEHE);
      for (const k of this.baumGitter.get(zs(i, j)) ?? []) if (this.baumNied[k] && !this.baumWeg[k]) nimm(this.baeume[k][0], this.baeume[k][1], this.baumR[k], this.baeume[k][2]);
        else if (this.baumStumpf[k] && this.baumWeg[k]) { const sh = this.stumpfHoch(k); if (sh <= STUMPF_H.steig) nimm(this.baeume[k][0], this.baeume[k][1], this.baumR[k], sh / 0.6); }   // 20.12. niedriger Stumpf: langsam drübersteigen (Hub = Höhe)
    }
    for (const c of this.turmKreise.values()) nimm(c.x, c.z, c.r, c.h);   // 0.96.0 gelandeter Panzerturm
    const kq = this.hind?.niedrigKiste?.(x, z, NIEDRIG_REICH); if (kq && kq.t > t) { t = kq.t; h = kq.h / 0.6; }   // 0.99.22 niedriger Palettenstapel: oben stehen (Hub = h)
    return t > 0 ? { t, h } : null;
  }
  niedrigKlettern(x, z, eb = 0) { return !eb && (this.buesche?.length || this.baeume?.length || this.turmKreise.size || this.hind?.liste.length) && !!this.niedrigAn(x, z); }
  niedrigHub(x, z) { const k = this.niedrigAn(x, z); return k ? k.h * 0.6 * Math.sin(Math.min(1, k.t * 1.6) * Math.PI / 2) : 0; }
  // Stehende Bäume und Büsche, in denen ein Körper (Radius r) bei (x, z) steckt: [{ x, z, tief }]
  kreiseBei(x, z, r, hopt = null) {
    const aus = [], nimm = (cx, cz, cr) => { const tief = cr + r - Math.hypot(cx - x, cz - z); if (tief > 0) aus.push({ x: cx, z: cz, tief }); };
    if (!hopt?.baeumeFrei) for (const k of this.baeumeBei(x, z, r)) if (!(hopt?.nied && this.baumNied[k]) && !(hopt?.fahrzeug && this.baumHasel[k])) nimm(this.baeume[k][0], this.baeume[k][1], this.baumR[k]);
    if (!hopt?.buescheFrei && this.buesche.length) {
      const rand = this.buschMax + r;
      for (let i = Math.floor((x - rand) / ZELLE); i <= Math.floor((x + rand) / ZELLE); i++) for (let j = Math.floor((z - rand) / ZELLE); j <= Math.floor((z + rand) / ZELLE); j++)
        for (const b of this.buschGitter.get(zs(i, j)) ?? []) if (!(hopt?.nied && niedrigBusch(b))) nimm(b.x, b.z, b.r);
    }
    return aus;
  }
  // Wie weit steckt ein Körper (Radius r) bei (x, z) in einem liegenden Stamm? (0 = gar nicht)
  stammTiefe(x, z, r, ab = -1) {   // ab: Stämme bis zu diesem Radius zählen nicht (übersteigbar)
    const l = this.stammGitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return 0;
    let tief = 0;
    for (const s of l) {
      if (s.r <= ab) continue;
      const t = Math.max(0, Math.min(s.L, (x - s.x0) * s.ux + (z - s.z0) * s.uz)), d = Math.hypot(x - (s.x0 + s.ux * t), z - (s.z0 + s.uz * t));
      tief = Math.max(tief, s.r + r - d);
    }
    return tief;
  }
  // 0.96.0 Radius des Stamms, in dem (x, z) am tiefsten steckt (0 = keiner): dickere Stämme heben die Figur höher
  stammRadiusBei(x, z) {
    let best = 0, tief = 0; const l = this.stammGitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return 0;
    for (const s of l) { const t = Math.max(0, Math.min(s.L, (x - s.x0) * s.ux + (z - s.z0) * s.uz)), q = s.r + 0.3 - Math.hypot(x - (s.x0 + s.ux * t), z - (s.z0 + s.uz * t)); if (q > tief) { tief = q; best = s.r; } }
    return best;
  }
  // Höhe, um die eine Figur bei (x, z) angehoben gezeichnet wird: sie steigt gerade über einen liegenden Stamm
  stammHub(x, z) { const t = this.staemme.length ? this.stammTiefe(x, z, 0.3) : 0; return Math.max(t > 0 ? STAMM_HUB * Math.min(2, Math.max(1, this.stammRadiusBei(x, z) / 0.3)) * Math.sin(Math.min(1, t / 0.5) * Math.PI / 2) : 0, this.zaeune?.hub(x, z) ?? 0, this.buesche?.length || this.baeume?.length || this.turmKreise.size || this.hind?.liste.length ? this.niedrigHub(x, z) : 0); }   // auch beim Klettern über Zäune und niedrige Büsche
  // Strahl gegen liegende Stämme (Kapseln): Anteil t des ersten Stamms mit erlaubt(t) (Höhenprüfung), sonst 1; wer schon im Stamm steht, wird nicht von ihm gedeckt
  stammStrahl(x0, z0, x1, z1, erlaubt = () => true) {
    if (!this.staemme.length) return 1;
    let best = 1; const dx = x1 - x0, dz = z1 - z0, a = dx * dx + dz * dz; if (a < 1e-12) return 1;
    for (const s of this.staemme) {
      if (Math.min(x0, x1) > Math.max(s.x0, s.x1) + s.r || Math.max(x0, x1) < Math.min(s.x0, s.x1) - s.r || Math.min(z0, z1) > Math.max(s.z0, s.z1) + s.r || Math.max(z0, z1) < Math.min(s.z0, s.z1) - s.r) continue;
      const px = x0 - s.x0, pz = z0 - s.z0, u0 = px * s.ux + pz * s.uz, v0 = -px * s.uz + pz * s.ux, du = dx * s.ux + dz * s.uz, dv = -dx * s.uz + dz * s.ux;
      if (u0 >= -s.r && u0 <= s.L + s.r && Math.abs(v0) <= s.r && (u0 >= 0 && u0 <= s.L || Math.hypot(u0 < 0 ? u0 : u0 - s.L, v0) <= s.r)) continue;   // Start im Stamm
      const kand = [];
      { let ta = 0, tb = 1, ok = true;   // Rechteck u ∈ [0, L], v ∈ [−r, r]
        for (const [p0, d, lo, hi] of [[u0, du, 0, s.L], [v0, dv, -s.r, s.r]]) {
          if (Math.abs(d) < 1e-12) { if (p0 < lo || p0 > hi) ok = false; } else { let t1 = (lo - p0) / d, t2 = (hi - p0) / d; if (t1 > t2) [t1, t2] = [t2, t1]; ta = Math.max(ta, t1); tb = Math.min(tb, t2); }
        }
        if (ok && ta <= tb) kand.push(ta); }
      for (const cu of [0, s.L]) { const qx = u0 - cu, bb = 2 * (qx * du + v0 * dv), c = qx * qx + v0 * v0 - s.r * s.r, dd = bb * bb - 4 * (du * du + dv * dv) * c; if (dd >= 0) { const t = (-bb - Math.sqrt(dd)) / (2 * (du * du + dv * dv)); if (t >= 0 && t <= 1) kand.push(t); } }
      for (const t of kand) if (t < best && erlaubt(t)) best = t;
    }
    return best;
  }
  // Strahl (x0,z0) → (x1,z1) gegen Hausgrundrisse: Anteil t (0..1) des ersten Treffers, sonst 1. Für Kamera und Sichtlinie der Zombies.
  // zaehlt: Filter der Kamera für Innenwände (gemeinsam/innenwelt.mjs sichtVerdeckt)
  // hoch[2] (24.12., Kanonen): Fenster zählen als Wand
  // hoch = [y0, y1] (0.75.0): Höhe am Anfang und Ende – begehbare Häuser dann mit Fenstern und beiden Geschossen (innenwelt strahlHoch), eb zählt nicht
  strahl(x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) {
    let best = this.innen ? (hoch ? this.innen.strahlHoch(x0, z0, x1, z1, hoch[0], hoch[1], hoch[2]) : this.innen.strahl(x0, z0, x1, z1, eb, zaehlt)) : 1;
    const dx = x1 - x0, dz = z1 - z0, nr = ++strahlNr, gang = new Zellgang(x0, z0, x1, z1, ZELLE);
    do {
      const l = this.gitter.get(zs(gang.cx, gang.cz)); if (!l) continue;
      for (const k of l) {
        const p = this.polys[k]; if (p.strahlNr === nr || p.tot) continue; p.strahlNr = nr;
        if (!streckeKasten(x0, z0, dx, dz, p.x0, p.z0, p.x1, p.z1, best)) continue;
        const ueber = hoch && p.top != null ? t => hoch[0] + (hoch[1] - hoch[0]) * t > p.top : null;   // 0.84.1 über den First hinweg (setzeHoehen)
        if (x0 >= p.x0 && x0 <= p.x1 && z0 >= p.z0 && z0 <= p.z1 && imPolygon(p.ring, x0, z0) && !ueber?.(0)) return 0;
        for (let a = 0, b = p.ring.length - 1; a < p.ring.length; b = a++) {
          const t = schnitt(x0, z0, x1, z1, p.ring[b][0], p.ring[b][1], p.ring[a][0], p.ring[a][1]);
          if (t !== null && t < best && !ueber?.(t)) best = t;
        }
      }
    } while (gang.weiter(best));
    return best;
  }
  // 0.84.1 Oberkante je Grundriss (Weltmaß y, gleiche Reihenfolge wie die Ringe; tools/haushoehen.py): Strahlen mit Höhe (strahl … hoch) fliegen darüber hinweg
  // Begehbare Garagen (gemeinsam/garagen.mjs garagenBuchten): Grundriss mit Bucht hinter dem offenen Tor; nur beim Weltaufbau, vor Wegfeld und Innenräumen
  setzeGaragen(buchten) { for (const [k, ring] of buchten) if (this.polys[k] && !this.polys[k].tot) this.polys[k].ring = ring; this.garagen = buchten; }
  setzeHoehen(tops) { this.mitHoehen = tops.length > 0 && tops.every(t => Number.isFinite(t)); tops.forEach((t, k) => { if (this.polys[k] && Number.isFinite(t)) this.polys[k].top = t; }); }   // mitHoehen: alle Häuser bekannt, Granaten rechnen mit der echten Höhe (gemeinsam/kanone.mjs)
  // 0.99.20 Hausecken (server/eckesichern.mjs): konvexe Ecken der Grundrisse (auch begehbarer Häuser) im Umkreis r um (x, z). Je Ecke: c (Ecke), p0/p2 (Nachbarpunkte),
  // n0/n2 (Außennormalen der Wände p0→c bzw. c→p2), key. Fast gerade Knicke (< 25°) und Wände unter 1 m zählen nicht.
  eckenBei(x, z, r) {
    const aus = [], gesehen = new Set(), cx = Math.floor(x / ZELLE), cz = Math.floor(z / ZELLE);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = this.gitter.get(zs(cx + dx, cz + dz)); if (!l) continue;
      for (const k of l) {
        if (gesehen.has(k)) continue; gesehen.add(k);
        const p = this.polys[k]; if (p.ohneEcke || x < p.x0 - r || x > p.x1 + r || z < p.z0 - r || z > p.z1 + r) continue;
        for (const e of (p.ecken ??= eckenVon(p.ring, k))) if (Math.hypot(e.c.x - x, e.c.z - z) <= r) aus.push(e);
      }
    }
    return aus;
  }
  // 1.0 Granaten (gemeinsam/granaten.mjs): Firsthöhe des Hauses bei (x, z) – Umriss mit Höhe (setzeHoehen) oder begehbares Haus (Innen.haushoehe); null = dort kein Haus mit bekannter Höhe
  dachAn(x, z) {
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE)));
    if (l) for (const k of l) { const p = this.polys[k]; if (!p.tot && p.top != null && x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && imPolygon(p.ring, x, z)) return p.top; }
    return this.innen?.haushoehe(x, z) ?? null;
  }
  // 1.0 Wurfbahn (x0,y0,z0) → (x1,y1,z1): Hauswände nur bis zum First, Zäune nur bis zu ihrer Höhe (vorher galt jede Wand als unendlich hoch – Granaten prallten hoch über einer Garage ab).
  // boden(x, z) = Geländehöhe
  wurfFrei(x0, y0, z0, x1, y1, z1, eb, boden) {
    if (this.strahl(x0, z0, x1, z1, eb, null, [y0, y1]) < 1) return false;
    if (eb === 0 && this.zaeune) { const h = this.zaeune.strahl(x0, z0, x1, z1); if (h.t < 1 && y0 + (y1 - y0) * h.t < boden(x0 + (x1 - x0) * h.t, z0 + (z1 - z0) * h.t) + h.h) return false; }
    return true;
  }
  // Strahl gegen Baumstämme (Kreise je Baum): Anteil t des ersten Stamms, für den erlaubt(k, t) wahr ist (z. B. Höhenprüfung), sonst 1. Für Schüsse.
  baumStrahl(x0, z0, x1, z1, erlaubt = () => true, rf = 1) {   // rf: Anteil des Kollisionsradius (Schüsse: schmaler)
    let best = 1; const gesehen = new Set(), dx = x1 - x0, dz = z1 - z0, a = dx * dx + dz * dz;
    if (a < 1e-12) return 1;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (ZELLE / 2)));
    let vx = Infinity, vz = Infinity;
    for (let i = 0; i <= n; i++) {
      const gx = Math.floor((x0 + dx * i / n) / ZELLE), gz = Math.floor((z0 + dz * i / n) / ZELLE);
      if (gx === vx && gz === vz) continue;   // 26.12. dieselbe Zelle wie eben: nichts Neues
      const ax = vx, az = vz; vx = gx; vz = gz;
      for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
        if (Math.abs(gx + cx - ax) <= 1 && Math.abs(gz + cz - az) <= 1) continue;
        const l = this.baumGitter.get(zs(gx + cx, gz + cz)); if (!l) continue;
        for (const k of l) {
          if (gesehen.has(k) || this.baumWeg[k] || this.baumHasel[k]) continue; gesehen.add(k);   // Haselsträucher: dünne Ruten, Schüsse und Blicke gehen durch
          const b = this.baeume[k], px = x0 - b[0], pz = z0 - b[1], bb = 2 * (px * dx + pz * dz), c = px * px + pz * pz - (this.baumR[k] * rf) ** 2, disc = bb * bb - 4 * a * c;
          if (disc < 0) continue;
          const s = Math.sqrt(disc);
          for (const t of [(-bb - s) / (2 * a), (-bb + s) / (2 * a)]) if (t >= 0 && t <= 1 && t < best && erlaubt(k, t)) { best = t; break; }
        }
      }
    }
    return best;
  }
  // Ebenen (M4b): zwischen verschiedenen Geschossen sperrt die Decke Sicht, Schuss und Lärm; e1 = e0, wenn nicht angegeben
  // 0.75.0 Sicht von Punkt a nach b (je { x, y, z } in Weltkoordinaten, y = Augen- bzw. Zielhöhe): Wände beider Geschosse mit Fenstern, Decken, Zäune
  // boden(x, z): Geländehöhe – nur damit zählen hohe Hecken und Mauern (darüber sieht man hinweg)
  // 0.75.0 steht ein Fahrzeug (bis zu seiner Höhe) zwischen a und b ({ x, y, z }, y Weltkoordinate)? boden(x, z) = Geländehöhe
  autoZwischen(a, b, boden) {
    if (this.festZwischen(a, b, boden)) return true;
    if ((!this.hind && !this.zus) || !boden) return false;
    const unter = (f, auto) => a.y + (b.y - a.y) * f < boden(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f) + (auto?.h ?? AUTO_HOEHE);
    return (this.hind?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1 || (this.zus?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1;
  }
  // 25.12. Gregor: „Bietet alles, wo ich nicht hindurchsehen kann, auch Sichtschutz vor dem Feind?“ – Wagen der Sanitätsstelle, Kisten und Feldküche der Vorposten, Rumpf des A400M
  festZwischen(a, b, boden) {
    if (this.flug && rumpfStrahl(this.flug, a, b) < 1) return true; if ((!this.vp && !(this.san && !this.sanEb)) || !boden) return false;
    const unter = (f, h) => a.y + (b.y - a.y) * f < boden(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f) + h.h;
    return (this.vp?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1 || (!this.sanEb && (this.san?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1);
  }
  // 0.75.0 Baumstamm zwischen a und b, bis zur Stammhöhe (wie gemeinsam/schuss.mjs: 45 % der Baumhöhe, höchstens 7 m)
  stammZwischen(a, b, boden) {
    if (!this.baeume.length || !boden) return false;
    return this.baumStrahl(a.x, a.z, b.x, b.z, (k, f) => { const q = this.baeume[k]; return a.y + (b.y - a.y) * f < boden(q[0], q[1]) + Math.min(q[2] * 0.45, 7); }) < 1;
  }
  // Fahrzeug oder Baumstamm dazwischen: Deckung, die Blick und Kugel aufhält
  deckungZwischen(a, b, boden) { return this.autoZwischen(a, b, boden) || this.stammZwischen(a, b, boden) || this.grenzeZwischen(a, b, boden); }
  // 0.96.0 Gregor („Feinde schießen durch Panzer durch“): die stehenden Posten-Panzer, Kisten, Zäune und Wände der Grenze (gemeinsam/grenze.mjs strahl) halten auch Sicht und Schüsse der KI auf, bis zu ihrer Höhe
  grenzeZwischen(a, b, boden) {
    const K = this.grenze?.kasten; if (!K?.length || !boden) return false;
    const dx = b.x - a.x, dz = b.z - a.z;
    for (const k of K) {   // gedrehte Rechtecke (stehende Posten-Panzer, Kisten): Slab-Schnitt, Höhe an der Eintrittsstelle
      if (k.aus) continue;
      const px = a.x - k.cx, pz = a.z - k.cz; if (Math.abs(px) > k.r + Math.abs(dx) + 1 && Math.abs(pz) > k.r + Math.abs(dz) + 1) continue;
      let t0 = 0, t1 = 1, ok = true;
      for (const [p, d, h] of [[px * k.su + pz * k.cu, dx * k.su + dz * k.cu, k.a], [px * k.cu - pz * k.su, dx * k.cu - dz * k.su, k.b]]) {
        if (Math.abs(d) < 1e-12) { if (Math.abs(p) > h) ok = false; continue; }
        let ta = (-h - p) / d, tb = (h - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      }
      if (!ok || t0 > t1) continue;
      const x = a.x + dx * t0, z = a.z + dz * t0;
      if (a.y + (b.y - a.y) * t0 < boden(x, z) + (k.hoehe ?? 1.5)) return true;
    }
    return false;
  }
  // Sichtschutz ohne Deckung (Schüsse gehen durch): große Büsche, niedrige Hecken und Mauern, dichtes Laub der Bäume (26.12.)
  buschZwischen(a, b, boden) { return this.straeucherZwischen(a, b, boden) || (!!boden && !!this.zaeune?.niedrigZwischen(a, b, boden)) || !!this.hochgras?.zwischen(a, b, boden) || this.kroneZwischen(a, b, boden); }   // 26.12. hochgras: Streifen am Straßenrand
  // 26.12. Suchgitter der Kronen, erst beim ersten Blick gebaut (dann stehen Nadelanteil und Haselsträucher fest): je Baum [x, z, Radius, Unterkante, Oberkante] über dem Fuß
  kronenBauen() {
    const n = this.baeume.length, d = new Float64Array(n * 5), gitter = new Map();
    this.baeume.forEach(([x, z, h = 6], k) => {
      const art = baumArt(x, z), hasel = istHaselArt(art), [u, o, r] = hasel ? [0, 0, 0] : KRONE[art], R = hasel ? HASEL_LAUB : r * h;
      d.set([x, z, R, hasel ? -1 : u * h, hasel ? h * 0.9 : o * h], k * 5);
      for (let i = Math.floor((x - R) / KRONEN_ZELLE); i <= Math.floor((x + R) / KRONEN_ZELLE); i++) for (let j = Math.floor((z - R) / KRONEN_ZELLE); j <= Math.floor((z + R) / KRONEN_ZELLE); j++) { const s = zs(i, j); (gitter.get(s) ?? gitter.set(s, []).get(s)).push(k); }
    });
    return (this.kronen = { d, gitter, art: Uint8Array.from(this.baeume, ([x, z]) => baumArt(x, z)) });
  }
  // 26.12. Laub zwischen a (Auge) und b (Ziel): verdeckt erst, wenn der Strahl zum Kopf UND der 0,8 m tiefere durch eine Krone gehen – wer nur halb verdeckt ist, wird gesehen.
  // Im Winter (belaubt = false) tragen nur die Nadelbäume dicht; gefällte und entlaubte Bäume zählen nicht.
  kroneZwischen(a, b, boden) {
    if (!this.baeume.length || !boden) return false;
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz; if (L2 < 1) return false;
    const { d, gitter, art } = this.kronen ?? this.kronenBauen(), rand = 0.6 / Math.sqrt(L2), gang = new Zellgang(a.x, a.z, b.x, b.z, KRONEN_ZELLE);
    let kopf = 0, rumpf = 0;   // 26.12. laubDuenn (Kertsch seit dem Auslichten): erst zwei Laubkronen hintereinander verdecken, Nadelbäume und Haselsträucher weiter allein
    do {
      const l = gitter.get(zs(gang.cx, gang.cz)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const k = l[q], p = k * 5, t = ((d[p] - a.x) * dx + (d[p + 1] - a.z) * dz) / L2; if (t <= rand || t >= 1 - rand) continue;
        const qx = a.x + dx * t - d[p], qz = a.z + dz * t - d[p + 1]; if (qx * qx + qz * qz > d[p + 2] * d[p + 2]) continue;
        if (this.baumWeg[k] || this.baumKahl[k] || (!this.belaubt && (art[k] < 5 || istHaselArt(art[k])))) continue;
        const fuss = boden(d[p], d[p + 1]), unten = fuss + d[p + 3], oben = fuss + d[p + 4], y = a.y + (b.y - a.y) * t, y2 = y - TEIL_TIEFER * t;
        const voll = this.laubDuenn && art[k] < 5 ? 0.5 : 1; if (y >= unten && y <= oben) kopf += voll; if (y2 >= unten && y2 <= oben) rumpf += voll;
        if (kopf >= 1 && rumpf >= 1) return true;
      }
    } while (gang.weiter(1));
    return false;
  }
  // 0.75.0 großer Busch zwischen a und b, unterhalb seiner Laubhöhe
  straeucherZwischen(a, b, boden) {
    if (!this.buesche.length || !boden) return false;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.5) return false;
    const n = Math.ceil(L / ZELLE) + 1; let vx = Infinity, vz = Infinity;
    for (let i = 0; i <= n; i++) {
      const cx = Math.floor((a.x + dx * i / n) / ZELLE), cz = Math.floor((a.z + dz * i / n) / ZELLE);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        if (Math.abs(cx + ox - vx) <= 1 && Math.abs(cz + oz - vz) <= 1) continue;   // 26.12. die Zelle war beim Schritt davor schon dran
        for (const q of this.buschGitter.get(zs(cx + ox, cz + oz)) ?? []) {
        const t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / (L * L); if (t <= 0 || t >= 1 || t * L < 0.6 || (1 - t) * L < 0.6) continue;
        const px = a.x + dx * t, pz = a.z + dz * t; if (Math.hypot(px - q.x, pz - q.z) > q.r * 0.9) continue;
        if (a.y + (b.y - a.y) * t < boden(q.x, q.z) + q.r * BUSCH_HOEHE) return true;
        }
      }
      vx = cx; vz = cz;
    }
    return false;
  }
  durchsicht(a, b, boden = null) {
    if (this.buschZwischen(a, b, boden)) return false;
    if (this.strahl(a.x, a.z, b.x, b.z, 0, null, [a.y, b.y]) < 1) return false;
    if (this.deckungZwischen(a, b, boden)) return false;
    if (this.zaeune && boden) { const h = this.zaeune.strahl(a.x, a.z, b.x, b.z); if (h.t < 1) { const x = a.x + (b.x - a.x) * h.t, z = a.z + (b.z - a.z) * h.t; if (a.y + (b.y - a.y) * h.t < boden(x, z) + h.h) return false; } }
    return this.innen?.deckeTreffer?.([a.x, a.y, a.z], [b.x, b.y, b.z]) == null;
  }
  sichtfrei(x0, z0, x1, z1, e0 = 0, e1 = e0) { return e0 === e1 && this.strahl(x0, z0, x1, z1, e0) >= 1 && (e0 !== 0 || !this.zaeune || this.zaeune.strahl(x0, z0, x1, z1).t >= 1); }
  // Körperbreite: auch zwei parallele Strahlen im Abstand r (ein Zombie passt nicht durch eine Türlücke, durch die nur der Mittelstrahl geht)
  sichtfreiBreit(x0, z0, x1, z1, r, eb = 0) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * r, nz = dx / l * r;
    return this.sichtfrei(x0, z0, x1, z1, eb) && this.sichtfrei(x0 + nx, z0 + nz, x1 + nx, z1 + nz, eb) && this.sichtfrei(x0 - nx, z0 - nz, x1 - nx, z1 - nz, eb)
      && !this.barrikadeZwischen(x0, z0, x1, z1, eb) && (eb !== 0 || !this.zaeune || this.zaeune.strahl(x0, z0, x1, z1, false, true).t >= 1);   // hohe Maschendrahtzäune: Blick ja, Weg nein
  }
  barrikadeZwischen(x0, z0, x1, z1, eb = 0) { return this.innen ? this.innen.barrikadeZwischen(x0, z0, x1, z1, eb) : false; }   // P3: Bretter vor einer Tür
  // Schritt von (x,z) nach (nx,nz): erst gerade, sonst an der Wand entlang (erst x, dann z). Liefert [x, z].
  ebeneNach(x, z, eb) { return this.innen ? this.innen.ebeneNach(x, z, eb) : 0; }
  // Drübersteigen über niedrige Möbel (gemeinsam/bewegung.mjs): steht der Kreis auf einem? Höhe für die Darstellung; Hindernis nur wegen eines niedrigen Möbels?
  steigAuf(x, z, r = KOERPER_RADIUS, eb = 0) { return this.innen ? this.innen.steigAuf(x, z, r, eb) : false; }
  moebelHub(x, z, eb = 0) { return this.innen ? this.innen.moebelHub(x, z, eb) : 0; }
  niedrigVoraus(nx, nz, r = KOERPER_RADIUS, eb = 0) { return (!!this.innen || !!this.erdwerke) && this.blockiert(nx, nz, r, eb) && !this.blockiert(nx, nz, r, eb, { steig: 2 }); }
  bewege(x, z, nx, nz, r = KOERPER_RADIUS, eb = 0, hopt = null) {
    if (this.draht?.zahl && !eb) { const f = this.draht.faktor(x, z, nx, nz, !!hopt?.liegt); if (f < 1) { nx = x + (nx - x) * f; nz = z + (nz - z) * f; } }   // 20.12. Stacheldraht: hängen bleiben, liegend langsam durch (gemeinsam/draht.mjs)
    if (hopt?.steig === 1) hopt = { ...hopt, steigX: x, steigZ: z };
    // Wer schon in einem Stamm steht (der Baum ist auf ihn gefallen), darf entlang und hinaus, nur nicht tiefer hinein – sonst hinge er für immer
    const tief = this.staemme.length && !hopt?.staemmeFrei && !hopt?.panzer ? this.stammTiefe(x, z, r, STAMM_STEIG_R) : 0;   // 0.96.0 übersteigbare Stämme: kein „nicht tiefer hinein“ (vorher hing man am Stamm fest)
    let zu = tief > 0 ? (px, pz) => this.blockiert(px, pz, r, eb, { ...hopt, staemmeFrei: true }) || this.stammTiefe(px, pz, r, STAMM_STEIG_R) > tief + 1e-9 : (px, pz) => this.blockiert(px, pz, r, eb, hopt);
    if (!zu(nx, nz)) return [nx, nz];
    // Dasselbe für stehende Bäume und Büsche (jemand wurde hineingeschoben oder dort abgesetzt): aus jedem, in dem er steckt, darf er heraus, nicht tiefer hinein
    const drin = this.kreiseBei(x, z, r, hopt);
    if (drin.length) {
      const ohne = { ...hopt, baeumeFrei: true, buescheFrei: true }, mitStaemmen = this.staemme.length && !(hopt && (hopt.baeumeFrei || hopt.staemmeFrei || hopt.panzer));
      zu = (px, pz) => this.blockiert(px, pz, r, eb, ohne) || (mitStaemmen && (tief > 0 ? this.stammTiefe(px, pz, r, STAMM_STEIG_R) > tief + 1e-9 : this.stammTrifft(px, pz, r, STAMM_STEIG_R)))
        || this.kreiseBei(px, pz, r, hopt).some(c => { const alt = drin.find(d => d.x === c.x && d.z === c.z); return !alt || c.tief > alt.tief + 1e-9; });
      if (!zu(nx, nz)) return [nx, nz];
    }
    if (!zu(nx, z)) return [nx, z];
    if (!zu(x, nz)) return [x, nz];
    // schräge Wände (und Türlaibungen): an der Wand entlanggleiten statt stehenbleiben – Schrittrichtung schrittweise drehen (Länge ∝ cos), erster freier Winkel gewinnt
    const dx = nx - x, dz = nz - z;
    for (const a of GLEIT_WINKEL) for (const v of [a, -a]) {
      const c = Math.cos(v), s = Math.sin(v), gx = x + (dx * c - dz * s) * c, gz = z + (dz * c + dx * s) * c;
      if (!zu(gx, gz)) return [gx, gz];
    }
    return [x, z];
  }
}

export function imPolygon(ring, x, z) {
  let drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {   // ohne Zerlegen ([xi, zi] = …): heißer Pfad, sonst Iterator-Müll je Ecke (Tablet, 0.51.1)
    const pi = ring[i], pj = ring[j], xi = pi[0], zi = pi[1], xj = pj[0], zj = pj[1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) drin = !drin;
  }
  return drin;
}

export function randAbstand(ring, x, z) {
  let best = 1e9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

// randAbstand(ring, x, z) < r, nur schneller: ohne Wurzel und Abbruch bei der ersten nahen Kante (heißer Pfad: Bewegung und Aufbau des Wegfelds)
export function randNah(ring, x, z, r) {
  const r2 = r * r;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], ax = a[0], az = a[1], dx = b[0] - ax, dz = b[1] - az, l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const u = x - ax - t * dx, v = z - az - t * dz;
    if (u * u + v * v < r2) return true;
  }
  return false;
}

// Schnittpunkt Strecke P(p0→p1) mit Strecke Q(q0→q1): Anteil t auf P oder null
function schnitt(px, pz, qx, qz, ax, az, bx, bz) {
  const rx = qx - px, rz = qz - pz, sx = bx - ax, sz = bz - az, d = rx * sz - rz * sx;
  if (Math.abs(d) < 1e-12) return null;
  const t = ((ax - px) * sz - (az - pz) * sx) / d, u = ((ax - px) * rz - (az - pz) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

// 0.84.1 Oberkanten aus haeuser_info (zg = Grund, hf = Firsthöhe darüber; Dachstärke/Überstand als Zugabe); ohne hf keine Grenze
export const DACH_ZUGABE = 0.4;
export const hausOberkanten = info => info.map(h => Number.isFinite(h?.hf) && Number.isFinite(h?.zg) ? h.zg + h.hf + DACH_ZUGABE : NaN);
