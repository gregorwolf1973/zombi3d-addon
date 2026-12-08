// 0.82.0 Panzerkolonnen (nur Krieg; Verwaltung „Feindliche Soldaten“ → „Panzerkolonne alle“, Testmenü „Panzerkolonne rufen“).
// Eine Kolonne der einen Seite (N: T-72, BTR-82, KamAZ, T-72; Bundeswehr: Lynx, Boxer, Boxer) taucht weit hinten auf ihrer Seite auf, außer Sicht, und fährt
// über das Straßennetz (server/strassennetz.mjs) auf einen Spieler der anderen Seite zu – im Abstand KOLONNE.abstand, Pkw im Weg werden plattgewalzt.
// Sie hält, sobald sie Feinde sieht oder ihnen nahe kommt (oder ein Fahrzeug der Kolonne zerstört ist und den Weg versperrt); dann sitzt die Infanterie
// ab (KamAZ, Schützenpanzer: ein Trupp, server/gegner.mjs) und die Bordwaffen feuern auf Spieler, Bots, Soldaten und Fahrzeuge der anderen Seite.
// Ist eine Weile niemand zu sehen, rückt sie weiter vor. Die Fahrzeuge sind die stillen Zielfahrzeuge (gemeinsam/postenpanzer.mjs ZIEL_NR) – Drohne,
// Panzerfaust und Panzerkanone zerstören sie wie die stehenden Ziele (server/kriegswaffen.mjs). Kanonenschuss im Bild: 'kn' wie beim Spielerpanzer.
import { fahrNetz, naechsterKnoten, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { weicheUnter } from '../gemeinsam/fahren.mjs';
import { FAHRNAME, lokalZuWelt, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { gelaendeWeg, pruefer, bahnStueck, abstandZurBahn } from './gelaendeweg.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { jenseits, frontQuer, SEITE } from '../gemeinsam/front.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { ZIEL_NR, WEG } from '../gemeinsam/postenpanzer.mjs';
import { einfallStrassen, einfallWaehlen, EINFALL } from './einfall.mjs';
import { unterBeschuss } from './gegner_ki.mjs';

export const KOLONNE = Object.freeze({ tempo: 6, abstand: 20, halt: 170, sicht: 240, start: [320, 700], ruhe: [4, 7], steht: 8, liegt: 0.6 });   // m/s, m, m, m, m Anfahrt, s, s, Sichtfaktor liegend
// 0.98.3 Abstand (Gregor 6.12.: „Die Panzer fahren ineinander“): fahrt/halt m Abstand der Hüllen zum Fahrzeug voraus (in Fahrt bremst die Kolonne ab fahrt, steht bei halt),
// voraus m Blick entlang der Bahn, takt s zwischen den Prüfungen, warte s bis ein stehendes Hindernis geräumt/umfahren wird, seite m Abstand zur Bahn am Straßenrand
export const ABST = Object.freeze({ fahrt: 14, halt: 5, voraus: 44, takt: 0.3, warte: 2.5, seite: 5.5 });
export const ZUG = { n: ['t80', 'btr82', 'kamaz', 't80'], bw: ['boxer', 'boxer', 'boxer'] };   // 0.85.1 ohne Lynx
// Bordwaffen: Drehachse über Grund, Rohrlänge, Ladezeit [von, bis] s (Maschinenkanone: Feuerstoß aus `stoss` Schuss im Takt), Wirkung am Einschlag, Zielfehler (rad)
export const BORD = {
  t80: { hoch: 1.7, rohr: 5.7, waffe: 'kanone', pause: [8, 11], radius: 6, soldat: 300, spieler: 75, wucht: 45, fehler: 0.014 },
  lynx: { hoch: 2.7, rohr: 3.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, wucht: 6, fehler: 0.012 },
  btr82: { hoch: 2.6, rohr: 2.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, wucht: 6, fehler: 0.012 },
  boxer: { hoch: 3.0, rohr: 2.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, wucht: 6, fehler: 0.012 },
  leopard: { hoch: 2.3, rohr: 5.3, waffe: 'kanone', pause: [7, 9], radius: 6, soldat: 300, spieler: 75, wucht: 45, fehler: 0.01 },   // 0.88.0 bemannte eigene Fahrzeuge
  marder: { hoch: 2.8, rohr: 2.4, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, wucht: 6, fehler: 0.012 },
};
// 0.88.0 Besatzung (Gregor 5.12.): abgestellte Fahrzeuge und alles, was im Testmenü hingestellt wird, sind bemannt (bemannen()).
// ARTI: Steilfeuer bzw. Salve auf aufgeklärte Feinde (gesehen von eigenen Soldaten, Spielern, Fahrzeugen oder von einer Beobachtungsdrohne markiert):
//   schuss Granaten bzw. Raketen je Feuerauftrag, pause s, Reichweite [min, max] m, Flug v m/s, bogen m Scheitelhöhe der Rakete im Bild ('rk'), s Stärke des Einschlags, streu m
// FLAK: holt Drohnen der anderen Seite herunter (Spielerdrohnen, Aufklärungsdrohnen): Reichweite m, aufschalten s, pause s, Trefferchance, Flug m/s, Startrohr über Grund
export const ARTI = {
  pzh: { schuss: 3, pause: [28, 36], weit: [400, 6000], v: 380, bogen: 0, s: 2, streu: 22, rohr: 3.4 },
  haubitze: { schuss: 3, pause: [30, 40], weit: [400, 6000], v: 360, bogen: 0, s: 2, streu: 25, rohr: 3.0 },   // 0.92.1 die 2S19 schießt auch (vorher ohne Eintrag: stumm)
  grad: { schuss: 10, pause: [70, 90], weit: [400, 6000], v: 280, bogen: 0.22, s: 2, streu: 45, rohr: 2.6, takt: 0.35 },
  smerch: { schuss: 4, pause: [100, 130], weit: [500, 8000], v: 300, bogen: 0.25, s: 3, streu: 35, rohr: 2.8, takt: 0.8 },
};
export const FLAK_DROHNEN = false;   // 0.90.0 Gregor: „die russische Flugabwehr soll nicht auf die Drohnen schießen, das ist unrealistisch“ – Panzir und Buk bleiben stumm
export const FLAK = { panzir: { weit: 1500, auf: 2.5, pause: [4, 6], treffer: 0.85, v: 650, rohr: 4.2 }, buk: { weit: 3000, auf: 4, pause: [9, 12], treffer: 0.9, v: 550, rohr: 4.6 } };
const BEWEGLICH = new Set(['t80', 'btr82', 'boxer', 'leopard', 'marder', 'kamaz']), VOR_WEIT = 1500, FREUND_ABSTAND = 45;
export const ABSITZEN = { kamaz: 5, btr82: 3, boxer: 3, lynx: 3 };   // Mann an Bord
const DREH = 0.8, ZIELEN = 0.04, SUCH_TAKT = 0.5;   // rad/s Turm; rad genau genug; s
const zufall = (rnd, [a, b]) => a + rnd() * (b - a);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));

// kürzeste Wege im Fahrnetz zum Knoten `ziel` (die Kanten gelten in beide Richtungen): dist, vor (nächster Knoten Richtung Ziel)
export function wegeZu(netz, ziel) {
  const k = netz.knoten, dist = new Float64Array(k.length).fill(Infinity), vor = new Int32Array(k.length).fill(-1), heap = [[0, ziel.i]];
  dist[ziel.i] = 0;
  const raus = () => { const o = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return o; };
  const rein = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  while (heap.length) {
    const [d, i] = raus(); if (d > dist[i]) continue;
    for (const [j, l] of k[i].nach) if (d + l < dist[j]) { dist[j] = d + l; vor[j] = i; rein([d + l, j]); }
  }
  return { dist, vor };
}

export class KolonnenSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.t = {}; this.nr = 0; }
  neuStart() {
    const fahr = this.raum.fahr; fahr?.postenZurueck(f => !!f.kolonne);
    for (const f of fahr?.liste ?? []) if (f.kolonne) { f.kolonne = null; f.kz = null; }
    this.liste = []; this.t = {};
  }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }

  schritt(dt) {
    const r = this.raum, alle = r.einst.truppen?.kolonne;
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    if (alle > 0) for (const seite of [SEITE.N, SEITE.BW]) {
      if (!r.gegner.spieler(seite).size || this.liste.some(K => K.seite === seite && !(K.einzel && K.bleibt))) { this.t[seite] = Math.min(this.t[seite] ?? alle * 0.6, alle); continue; }
      if ((this.t[seite] = (this.t[seite] ?? alle * 0.6) - dt) <= 0) { this.t[seite] = this.starten(seite) ? alle * (0.8 + this.rnd() * 0.4) : 20; }
    }
    for (const K of [...this.liste]) this.denken(K, dt);
  }

  // Kolonne der Seite `seite` auf einen Spieler der anderen Seite (ziel: Lauf, sonst zufällig) losschicken; start: [min, max] m Fahrstrecke
  // 0.89.0 arten: eigene Zusammenstellung (Großangriff); mit ziel auch ohne Spieler der Gegenseite
  starten(seite, ziel = null, start = KOLONNE.start, arten = ZUG[seite], fest = false) {   // Paket 4 fest: an der nächsten Einfallstraße (Großangriff, Gegenstoß)
    const r = this.raum, fahr = r.fahr, sp = [...r.gegner.spieler(seite).values()]; if ((!sp.length && !ziel) || !fahr) return null;
    const p = ziel ?? sp[Math.floor(this.rnd() * sp.length)], netz = fahrNetz(r.welt), front = r.gegner.front, sg = seite === SEITE.BW ? -1 : 1;
    const ende = naechsterKnoten(netz, p.x, p.z); if (!ende) return null;
    const ein = this.einfall(seite, p, fest, netz, ende, arten[0]), von = ein ? netz.knoten[ein.knoten] : ende;   // Paket 4: über eine von 2–3 Einfallstraßen
    const { dist, vor } = wegeZu(netz, von), alle = [...r.lauf.values()];
    const kand = netz.knoten.filter(k => !k.zufahrt && dist[k.i] >= start[0] && dist[k.i] <= start[1] && sg * jenseits(front, k) > 40 && alle.every(q => { const d = Math.hypot(q.x - k.x, q.z - k.z); return d > KOLONNE.halt + 60 && (d > KOLONNE.sicht || !r.welt.kollision.sichtfrei(q.x, q.z, k.x, k.z, 0)); }));   // außer Sicht
    if (!kand.length) return null;
    const genommen = new Set(), glieder = [];
    const frei = q => q.nr !== undefined && !q.schema && !q.platt && !genommen.has(q) && !q.bereit && !(q.kolonne?.K.einzel && q.kolonne.K.bleibt);   // 0.90.1 nie ein Wrack in die neue Kolonne holen; Paket 4: nie die in Stellung (Hinterland, Bereitstellung)
    const imPool = q => q.x >= WEG / 2;   // Paket 4: zuerst, was unsichtbar außerhalb der Karte parkt (vorher holte die erste Kolonne den aufgestellten T-90 aus dem Hinterland weg)
    for (const art of arten) { const g = fahr.liste.find(q => q.art === art && frei(q) && imPool(q) && q.nr >= ZIEL_NR) ?? fahr.liste.find(q => q.art === art && frei(q) && imPool(q)) ?? fahr.liste.find(q => q.art === art && frei(q)); if (g) { genommen.add(g); glieder.push(g); } }   // 0.89.0 zuerst der Pool, nicht die Postenpanzer
    if (glieder.length < Math.min(2, arten.length)) return null;
    const lang = (glieder.length - 1) * KOLONNE.abstand + 30;
    const quer = Math.hypot(ende.x - p.x, ende.z - p.z) > 25 ? gelaendeWeg(r.welt, glieder[0].art, { x: ende.x, z: ende.z }, { x: p.x, z: p.z }, { max: 4000 }) : null;   // 0.98.3 das letzte Stück querfeldein zum Ziel
    for (let v = 0; v < 6; v++) {
      const s = kand[Math.floor(this.rnd() * kand.length)], pkt = [];
      for (let i = s.i; i >= 0; i = vor[i]) pkt.push([netz.knoten[i].x, netz.knoten[i].z]);
      if (ein) pkt.push(...ein.rest);
      if (quer && !ein?.gelaende) pkt.push(...quer.p.slice(1));
      const bahn = bahnVon(pkt); if (bahn.lang < lang + 60) continue;
      const K = { nr: ++this.nr, seite, bahn, s: (glieder.length - 1) * KOLONNE.abstand, v: 0, phase: 'fahrt', glieder, ziel: p, ruhe: 0, steht: 0, abgesessen: false, vorruecken: false };
      glieder.forEach((g, i) => {
        const q = this.pose(K, i);
        fahr.postenFreigeben(g.nr, q.x, q.z, q.w, q.w); Object.assign(g, { klasse: null, kolonne: { K, i }, kz: null, rohr: 0 });
      });
      this.liste.push(K);
      const zahl = new Map(); for (const g of glieder) zahl.set(FAHRNAME[g.art], (zahl.get(FAHRNAME[g.art]) ?? 0) + 1);
      r.gegner.funk(`📻 Funk: „Feindmeldung: Panzerkolonne aus ${seite === SEITE.BW ? 'Südwest' : 'Nordost'}! ${[...zahl].map(([n, z]) => (z > 1 ? z + ' × ' : '') + n).join(', ')}. Panzerabwehr bereithalten!“`, seite);
      return K;
    }
    return null;
  }
  // Paket 4 (Gregor 7.12.): Einfallstraße wählen (server/einfall.mjs) – zufällig eine der EINFALL.waehlen nächsten brauchbaren, nicht dieselbe wie beim letzten Mal;
  // fest (Großangriff): die nächste. Brauchbar: von dort führt die Straße zum Ziel, ohne wieder tief ins eigene Gebiet zurückzugehen; sonst querfeldein (gelaendeWeg),
  // wenn das Ziel höchstens 700 m entfernt ist. Liefert { knoten (Fahrnetz, eigene Seite), rest: Punkte von dort zum Ziel, gelaende, e } oder null (dann wie früher).
  einfall(seite, p, fest, netz, ende, art) {
    const r = this.raum, f = r.gegner.front, liste = einfallStrassen(r.welt, f); if (!liste.length) return null;
    const sg = seite === SEITE.BW ? -1 : 1, letzt = this.einfallLetzt ??= {}; let vor = null;
    const weg = e => {
      const eigen = sg > 0 ? e.n : e.b, ueber = netz.knoten[sg > 0 ? e.b : e.n], rest = []; let zurueck = false;
      vor ??= wegeZu(netz, ende).vor;
      for (let i = vor[eigen], n = 0; i >= 0 && n < 5000; i = vor[i], n++) { const k = netz.knoten[i]; rest.push([k.x, k.z]); if (n > 3 && sg * jenseits(f, k) > 30) zurueck = true; }
      if (!zurueck && (rest.length || eigen === ende.i)) return { knoten: eigen, rest, gelaende: false, e };
      if (Math.hypot(ueber.x - p.x, ueber.z - p.z) > 700) return null;
      const g = gelaendeWeg(r.welt, art, { x: ueber.x, z: ueber.z }, { x: p.x, z: p.z }, { max: 4000 });
      return g && g.lang > 5 ? { knoten: eigen, rest: [[ueber.x, ueber.z], ...g.p.slice(1)], gelaende: true, e } : null;
    };
    if (fest) { const e = einfallWaehlen(liste, f, p, this.rnd, null, true), w = e && weg(e); if (w) letzt[seite] = e; return w; }
    const tp = frontQuer(f, p), gut = [];
    for (const e of [...liste].filter(e => Math.abs(e.t - tp) <= EINFALL.weit).sort((a, b) => Math.abs(a.t - tp) - Math.abs(b.t - tp))) { const w = weg(e); if (w) gut.push(w); if (gut.length >= EINFALL.waehlen) break; }
    if (!gut.length) return null;
    const ohne = gut.filter(w => w.e !== letzt[seite]), aus = ohne.length ? ohne : gut, w = aus[Math.floor(this.rnd() * aus.length)];
    letzt[seite] = w.e; return w;
  }
  pose(K, i) { const s = Math.max(0, K.s - i * KOLONNE.abstand), [x, z] = bahnPunkt(K.bahn, s); return { x, z, w: bahnWinkel(K.bahn, s) }; }

  // ein Takt eines Kolonnenfahrzeugs (aus FahrSystem.schritt): Lage auf der Bahn, Pkw unter der Wanne plattwalzen
  fahre(f) {
    const { K, i } = f.kolonne; if (f.platt || !K.bahn) { f.v = 0; if (!f.platt && !f.kz?.ziel && K.bahn) f.turm = norm(f.turm); return; }
    const q = this.pose(K, i); f.x = q.x; f.z = q.z; f.w = q.w; f.v = K.v; f.lenk = 0;
    if (!f.kz?.ziel) f.turm = norm(f.turm + Math.max(-DREH * 0.05, Math.min(DREH * 0.05, norm(f.w - f.turm))));   // ohne Ziel: Turm nach vorn
    if (K.v > 0.5) {
      const fahr = this.raum.fahr, k = this.raum.welt.kollision;
      for (const a of weicheUnter(k, f.art, f.k, f.x, f.z, f.w)) { const g = fahr.liste[a.k]; if (g && !g.kolonne && !g.insassen.length) fahr.plattmachen(g, 0); }
      const ux = Math.sin(f.w), uz = Math.cos(f.w), kv = f.kv ?? 0;
      this.raum.zerst?.walzen(f.x + ux * kv, f.z + uz * kv, ux, uz, (f.kl ?? f.l) / 2, f.b / 2, f.w);   // Bäume am Weg fallen
    }
  }

  // Feinde der Seite `seite`: Spieler und Bots der anderen Seite (zu Fuß oder ihr Fahrzeug), Soldaten der anderen Seite
  feinde(seite) {
    const r = this.raum, aus = [];
    for (const [sid, l] of r.lauf) {
      if (l.unten || l.versteckt || l.suUnsichtbar || l.anBord || (l.seite ?? SEITE.BW) === seite) continue;   // 0.95.0 suUnsichtbar: Testmenü
      if (l.fz != null) { const g = r.fahr.liste[l.fz]; if (g) aus.push({ x: g.x, z: g.z, y: 1.2, fz: g, sid }); continue; }
      if ((l.ebene ?? 0) !== 0) continue;
      aus.push({ x: l.x, z: l.z, y: l.hingelegt ? 0.3 : l.geduckt ? 0.9 : 1.2, liegt: !!l.hingelegt, sid });
    }
    for (const K of this.liste) if (K.seite !== seite) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K) aus.push({ x: g.x, z: g.z, y: 1.5, fz: g });   // 0.88.0 bemannte Fahrzeuge der anderen Seite
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.seite !== seite && (z.ebene ?? 0) === 0 && !z.stellung) aus.push({ x: z.x, z: z.z, y: z.hingelegt ? 0.3 : 1, liegt: !!z.hingelegt, soldat: z });   // 0.85.5 nicht „z“: das überschrieb die Koordinate
    return aus;
  }
  // 0.99.25 Gregor 7.12.: „Der N-Schützenpanzer hat durch einen N-LKW auf uns geschossen“ – steht ein Fahrzeug der eigenen Seite in der Schusslinie, wird nicht gefeuert
  eigeneImWeg(K, g, t) {
    const dx = t.x - g.x, dz = t.z - g.z, L = Math.hypot(dx, dz); if (L < 1) return false;
    const ux = dx / L, uz = dz / L, von = (g.l ?? 6) / 2 + 0.5, bis = L - 2;
    for (const K2 of this.liste) {
      if (K2.seite !== K.seite) continue;
      for (const q of K2.glieder) {
        if (q === g || q.platt || q.x > 1e5) continue;
        const s = (q.x - g.x) * ux + (q.z - g.z) * uz, quer = Math.abs((q.x - g.x) * uz - (q.z - g.z) * ux), r = Math.max(q.l ?? 6, q.b ?? 3) / 2 + 0.6;
        if (s < von - r || s > bis + r || quer > r) continue;   // grob: Kreis um das Fahrzeug weit weg von der Linie
        for (let a = Math.max(von, s - r); a <= Math.min(bis, s + r); a += 0.5) if (abstandZurHuelle(q, g.x + ux * a, g.z + uz * a) <= 0.4) return true;
      }
    }
    return false;
  }
  sieht(g, t) {
    const r = this.raum, d = Math.hypot(t.x - g.x, t.z - g.z);
    return d < KOLONNE.sicht * (t.liegt ? KOLONNE.liegt : 1) && r.welt.kollision.sichtfrei(g.x, g.z, t.x, t.z, 0) && !r.nebelSperrt?.(g.x, g.z, t.x, t.z);
  }

  denken(K, dt) {
    const r = this.raum, leben = K.glieder.filter(g => !g.platt && g.kolonne?.K === K);
    if (!leben.length) { if (!K.spaeter?.length) this.liste.splice(this.liste.indexOf(K), 1); else for (const e of [...K.spaeter]) if ((e.t -= dt) <= 0) { e.fn(); K.spaeter.splice(K.spaeter.indexOf(e), 1); } return; }
    const feinde = this.feinde(K.seite);
    if (K.phase === 'fahrt') {
      const kaputt = leben.length < K.glieder.length, lead = K.glieder[0], nah = Math.min(Infinity, ...feinde.map(t => Math.hypot(t.x - lead.x, t.z - lead.z)));
      const gesehen = leben.some(g => feinde.some(t => this.sieht(g, t)));
      const hin = this.voraus(K, lead, dt), blockiert = this.blockiert(K, lead) || (!!hin && hin.gap <= ABST.halt);
      if (hin?.steht && K.v < 0.3 && hin.gap <= ABST.halt + 2) { K.warte = (K.warte ?? 0) + dt; if (K.warte >= ABST.warte && (K.versuche ?? 0) < 4) { K.warte = 0; K.versuche = (K.versuche ?? 0) + 1; this.raeumen(K, lead, hin); } } else K.warte = 0;
      K.steht = blockiert ? K.steht + dt : 0;
      if (kaputt || gesehen || (!K.vorruecken && nah < KOLONNE.halt) || K.s >= K.bahn.lang - 1 || K.steht > KOLONNE.steht) K.phase = 'halt';
      else { const T = (K.tempo ?? KOLONNE.tempo) * (hin ? Math.max(0, Math.min(1, (hin.gap - ABST.halt) / (ABST.fahrt - ABST.halt))) : 1); K.v = blockiert ? Math.max(0, K.v - 6 * dt) : K.v > T ? Math.max(T, K.v - 4 * dt) : Math.min(T, K.v + 1.5 * dt);   // 0.97.0 K.tempo: Vorstoß mit Infanterie fährt langsam, 0 = wartet
      K.s = Math.min(K.bahn.lang, K.s + K.v * dt); }
    }
    if (K.phase === 'halt') {
      K.v = Math.max(0, K.v - 4 * dt); K.s = Math.min(K.bahn.lang, K.s + K.v * dt);
      if (!K.v) { if (!K.abgesessen) this.absitzen(K, leben); K.phase = 'kampf'; K.ruhe = 0; }
    }
    if (K.phase === 'kampf' && K.feuerschutz && !K.geteilt) {   // 0.89.0 Gegenstoß: der Kampfpanzer stößt allein vor, der Schützenpanzer bleibt und gibt Feuerschutz
      K.geteilt = true;
      for (const g of leben.slice(0, -1)) { g.kolonne = null; const E = this.bemannen(g, K.seite); if (E) this.vorruecken(E, g, feinde); }
      return;
    }
    if (K.phase === 'kampf') {
      let zielt = false;
      for (const g of leben) {
        if (BORD[g.art] && this.bordwaffe(K, g, feinde, dt)) zielt = true;
        if (ARTI[g.art]) this.artillerie(K, g, feinde, dt);
        if (FLAK[g.art] && FLAK_DROHNEN) this.flak(K, g, dt);
      }
      if (K.einzel && !K.abgesessen && ABSITZEN[leben[0].art] && leben.some(g => feinde.some(t => !t.fz && Math.hypot(t.x - g.x, t.z - g.z) < 120 && this.sieht(g, t)))) this.absitzen(K, leben);   // Feind nah: Infanterie raus
      K.ruhe = zielt ? 0 : K.ruhe + dt;
      const ruheS = K.ruheS ??= zufall(this.rnd, KOLONNE.ruhe);
      if (K.einzel) { if (K.ruhe > ruheS && !K.bleibt && this.vorruecken(K, leben[0], feinde)) { K.ruhe = 0; K.steht = 0; K.ruheS = undefined; } }
      else if (K.ruhe > ruheS && leben.length === K.glieder.length && K.s < K.bahn.lang - 10) { K.phase = 'fahrt'; K.vorruecken = true; K.ruhe = 0; K.steht = 0; K.ruheS = undefined; }   // niemand zu sehen: weiter vor
    }
    for (const e of K.spaeter ?? []) if ((e.t -= dt) <= 0) { e.fn(); K.spaeter.splice(K.spaeter.indexOf(e), 1); }
  }
  // 0.98.3 Fahrzeug voraus (andere Kolonnen, Einzelfahrzeuge, Postenpanzer, Wracks) auf der Bahn der Kolonne: { o, gap (m zwischen den Hüllen), d (Bahnstrecke), steht } oder null; höchstens alle ABST.takt s
  voraus(K, lead, dt) {
    if ((K.hinT = (K.hinT ?? 0) - dt) > 0) return K.hin ?? null;
    K.hinT = ABST.takt; K.hin = null;
    const fahr = this.raum.fahr, bahn = K.bahn; if (!bahn || !fahr) return null;
    const mein = new Set(K.glieder), halb = lead.b / 2 + 0.8, kand = fahr.liste.filter(o => !mein.has(o) && o.x < 1e5 && !o.zivil && (o.klasse === 'panzer' || o.nr !== undefined || o.kolonne));
    if (!kand.length) return null;
    const vorn = (lead.kl ?? lead.l) / 2;
    for (let d = 0; d <= ABST.voraus; d += 2) {
      const s = K.s + d; if (s > bahn.lang + 4) break;
      const [px, pz] = bahnPunkt(bahn, Math.min(s, bahn.lang));
      for (const o of kand) if (abstandZurHuelle(o, px, pz) < halb) {
        const moving = Math.abs(o.v ?? 0) > 0.5 && !o.platt;
        return (K.hin = { o, gap: Math.max(0, d - vorn), d, steht: !moving });
      }
    }
    return null;
  }
  // 0.98.3 stehendes Hindernis auf der Bahn: ein eigenes Einzelfahrzeug fährt an den Straßenrand (≥ ABST.seite m neben die Bahn); sonst (fremde Seite, Wrack, Spielerfahrzeug) fährt die Kolonne herum
  raeumen(K, lead, hin) {
    const o = hin.o, F = o.kolonne?.K;
    if (!o.platt && !o.insassen?.length && zielSeite(o.art) === K.seite && (!F || F.einzel) && this.ausweichen(K, lead, hin)) return true;
    return this.umfahren(K, lead, hin);
  }
  ausweichen(K, lead, hin) {
    const o = hin.o, r = this.raum, bahn = K.bahn, sH = Math.min(bahn.lang, K.s + hin.d), [bx, bz] = bahnPunkt(bahn, sH), w = bahnWinkel(bahn, sH), nx = Math.cos(w), nz = -Math.sin(w);
    const P = pruefer(r.welt, o.art), von = Math.max(0, K.s - (K.glieder.length - 1) * KOLONNE.abstand - 15), hw = o.b / 2;
    for (const dist of [8, 11, 15, 20]) for (const sg of [1, -1]) {
      const cx = bx + sg * nx * dist, cz = bz + sg * nz * dist;
      if (abstandZurBahn(bahn, von, sH + 70, cx, cz) < ABST.seite + hw || !P.frei(cx, cz, hw + 1)) continue;
      const weg = gelaendeWeg(r.welt, o.art, { x: o.x, z: o.z }, { x: cx, z: cz }, { max: 1500, scheiben: [{ x: lead.x, z: lead.z, r: lead.b / 2 + 1 }] }); if (!weg || weg.lang > 90) continue;
      const Ko = o.kolonne?.K ?? this.bemannen(o, zielSeite(o.art)); if (!Ko) return false;
      const bleibt = Ko.bleibt; Object.assign(Ko, { bahn: weg, s: 0, v: 0, phase: 'fahrt', tempo: 3, bleibt: true, abgesessen: true, ziel: null, steht: 0, vorruecken: true });
      (Ko.spaeter ??= []).push({ t: 45, fn: () => { Ko.bleibt = bleibt ?? false; } }); return true;
    }
    return false;
  }
  // die Kolonne fährt um das Hindernis herum und kehrt auf ihre Bahn zurück (Bahn wird umgebaut, die Glieder behalten ihre Plätze dahinter)
  umfahren(K, lead, hin) {
    const r = this.raum, o = hin.o, bahn = K.bahn, n = K.glieder.length, rO = Math.hypot((o.kl ?? o.l) / 2, o.b / 2) + lead.b / 2 + 1.5, sH = K.s + hin.d;
    const von = Math.max(0, K.s - (n - 1) * KOLONNE.abstand - 2);
    for (const extra of [rO + 12, rO + 30, rO + 60]) {
      const sj = Math.min(bahn.lang, sH + extra), [jx, jz] = bahnPunkt(bahn, sj);
      const weg = gelaendeWeg(r.welt, lead.art, { x: lead.x, z: lead.z }, { x: jx, z: jz }, { max: 3500, scheiben: [{ x: o.x, z: o.z, r: rO }] }); if (!weg) continue;
      const tail = bahnStueck(bahn, von, K.s), rest = sj < bahn.lang - 3 ? bahnStueck(bahn, sj, bahn.lang) : [];
      let sNeu = 0; for (let i = 1; i < tail.length; i++) sNeu += Math.hypot(tail[i][0] - tail[i - 1][0], tail[i][1] - tail[i - 1][1]);
      K.bahn = bahnVon([...tail, ...weg.p.slice(1), ...rest.slice(1)]); K.s = Math.min(K.bahn.lang, sNeu); K.steht = 0; K.hin = null; K.hinT = 0; K.umfahrt = (K.umfahrt ?? 0) + 1;
      return true;
    }
    return false;
  }
  // steht vor dem ersten Fahrzeug ein Spieler zu Fuß, ein Panzer oder ein Wrack, das nicht plattzuwalzen ist?
  blockiert(K, lead) {
    const r = this.raum, ux = Math.sin(lead.w), uz = Math.cos(lead.w), vx = lead.x + ux * (lead.l / 2 + 3), vz = lead.z + uz * (lead.l / 2 + 3);
    for (const l of r.lauf.values()) if (l.fz == null && !l.anBord && Math.hypot(l.x - vx, l.z - vz) < 3) return true;
    for (const g of r.fahr.aktiv) if (!g.kolonne && (g.klasse === 'panzer' || g.nr !== undefined) && abstandZurHuelle(g, vx, vz) < 1.5) return true;
    return false;
  }
  // Infanterie sitzt hinter ihren Fahrzeugen ab und greift als Trupp an
  absitzen(K, leben) {
    K.abgesessen = true;
    const r = this.raum, k = r.welt.kollision;
    for (const g of leben) {
      const n = ABSITZEN[g.art]; if (!n) continue;
      for (const [lang, quer] of [[-(g.l / 2 + 2), 0], [0, g.b / 2 + 2], [0, -(g.b / 2 + 2)], [-(g.l / 2 + 5), 0]]) {
        const [x, z] = lokalZuWelt(g, lang, quer); if (k.blockiert(x, z, 0.8) || (r.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
        r.gegner.trupp(r.gegner.spieler(K.seite), n, 0, false, false, K.seite, { x, z }); break;
      }
    }
  }
  // Turm auf das nächste sichtbare Ziel drehen und feuern; true = hat ein Ziel
  bordwaffe(K, g, feinde, dt) {
    if (g.platt) return false;
    const B = BORD[g.art], kz = g.kz ??= { lade: zufall(this.rnd, B.pause) * 0.6, ziel: null, suchT: 0, stoss: B.stoss ?? 1 };
    if ((kz.suchT -= dt) <= 0) {
      kz.suchT = SUCH_TAKT; let best = null, bd = Infinity;
      for (const t of feinde) { if (B.waffe === 'kanone' && !lohnt(t, feinde)) continue; const d = Math.hypot(t.x - g.x, t.z - g.z) * (t.fz ? 0.7 : 1); if (d < bd && this.sieht(g, t) && !this.eigeneImWeg(K, g, t)) { bd = d; best = t; } }   // Fahrzeuge zuerst
      kz.ziel = best;
    }
    const t = kz.ziel; if (!t) return false;
    const soll = Math.atan2(t.x - g.x, t.z - g.z), diff = norm(soll - g.turm);
    g.turm = norm(g.turm + Math.max(-DREH * dt, Math.min(DREH * dt, diff)));
    const y0 = this.boden(g.x, g.z), ty = this.boden(t.x, t.z) + t.y, flach = Math.max(1, Math.hypot(t.x - g.x, t.z - g.z) - B.rohr);
    g.rohr = Math.max(-0.12, Math.min(0.35, Math.atan2(ty - (y0 + B.hoch), flach)));
    if ((kz.lade -= dt) > 0 || Math.abs(diff) > ZIELEN) return true;
    if (this.eigeneImWeg(K, g, t)) { kz.ziel = null; kz.suchT = SUCH_TAKT; return true; }   // 0.99.25 nicht durch eigene Fahrzeuge schießen
    this.schuss(K, g, B, t);
    if (B.stoss && --kz.stoss > 0) kz.lade = B.takt; else { kz.stoss = B.stoss ?? 1; kz.lade = zufall(this.rnd, B.pause); }
    return true;
  }
  schuss(K, g, B, t) {
    if (g.platt) { g.kz = null; return; }   // 0.90.1 ein Wrack schießt nie
    const r = this.raum, welt = r.welt, y0 = this.boden(g.x, g.z), st = Math.sin(g.turm), ct = Math.cos(g.turm);
    const m = [g.x + st * B.rohr, y0 + B.hoch + Math.sin(g.rohr) * B.rohr, g.z + ct * B.rohr], ziel = [t.x, this.boden(t.x, t.z) + t.y, t.z];
    let d = ziel.map((c, i) => c - m[i]); const L = Math.hypot(...d) || 1; d = d.map(c => c / L);
    const f = B.fehler * (1 + L / 200), e = [(this.rnd() - 0.5) * 2 * f, (this.rnd() - 0.5) * f, (this.rnd() - 0.5) * 2 * f];
    d = d.map((c, i) => c + e[i]); const n = Math.hypot(...d); d = d.map(c => c / n);
    const zombies = []; for (const z of r.zombies.liste.values()) if (!z.tot && (z.ebene ?? 0) === 0 && !(z.soldat && z.seite === K.seite)) zombies.push(z);
    const b = schussBahn({ m, d, reichweite: KOLONNE.sicht + 40, kollision: welt.kollision, gelaende: welt.gelaende, zombies, k: g.k }), [ix, iy, iz] = b.punkt;
    if (b.art !== 'luft') {
      r.einschlaege.sprengen(ix - d[0] * 0.4, iz - d[2] * 0.4, { radius: B.radius, soldat: B.soldat, spieler: B.spieler, schont: K.seite }, null, (B.waffe === 'kanone' ? 'Panzerkanone ' : 'Bordwaffe ') + ({ t80: 'T-80', btr82: 'BTR-82', leopard: 'Leopard', lynx: 'Lynx', boxer: 'Boxer', marder: 'Marder' }[g.art] ?? g.art) + (K.seite === 'bw' ? ' (BW)' : ' (Feind)'));
      const fz = r.kriegswaffen.fahrzeuge().find(q => q.g !== g && !(q.g?.kolonne?.K.seite === K.seite) && abstandZurHuelle(q.f, ix, iz) <= 0.8);
      if (fz) r.kriegswaffen.panzerTreffer(fz, B.wucht, d, null);
      if (B.waffe === 'kanone') {
        for (const q of r.fahr.liste) if (!q.kolonne && q.klasse !== 'panzer' && q.nr === undefined && q.x < 1e5 && abstandZurHuelle(q, ix, iz) <= 1.5) r.fahr.plattmachen(q, 2);
        r.zerst?.einschlag(b, 'kanone', d);
      }
      for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite !== K.seite && Math.hypot(z.x - ix, z.z - iz) < 15) unterBeschuss(z, 3);
      r.menschen?.schuss(ix, iz, 100); r.zombies.merkeLaerm?.(ix, iz);
    }
    r.menschen?.schuss(g.x, g.z, 100);
    r.broadcast('kn', [g.k, B.waffe === 'kanone' ? 0 : 1, ...m.map(zuCm), zuCm(ix), zuCm(iy), zuCm(iz), ['luft', 'boden', 'haus', 'baum', 'auto', 'zombie'].indexOf(b.art)]);
  }
  // 0.88.0 Fahrzeug g bekommt eine Besatzung der Seite `seite`; bleibt: hält die Stellung (abgestellt im Hinterland), sonst rückt es vor, wenn niemand zu sehen ist
  bemannen(g, seite, bleibt = false) {
    if (!g || g.platt || (!BORD[g.art] && !ARTI[g.art] && !FLAK[g.art] && !ABSITZEN[g.art])) return null;
    if (g.kolonne) return g.kolonne.K;
    const K = { nr: ++this.nr, seite, bahn: null, s: 0, v: 0, phase: 'kampf', glieder: [g], ziel: null, ruhe: 0, steht: 0, abgesessen: false, vorruecken: true, einzel: true, bleibt, spaeter: [] };
    Object.assign(g, { kolonne: { K, i: 0 }, kz: null, rohr: 0 });
    this.liste.push(K); return K;
  }
  // Besatzung steigt aus (ein Spieler übernimmt das Fahrzeug, server/fahren.mjs einsteigen)
  absteigen(g) {
    const K = g?.kolonne?.K; if (!K?.einzel) return false;
    g.kolonne = null; g.kz = null; g.v = 0; this.liste.splice(this.liste.indexOf(K), 1);
    return true;
  }
  // Einzelfahrzeug: über die Straßen auf den nächsten Feind (sonst den nächsten Spieler der anderen Seite) zu
  vorruecken(K, g, feinde) {
    if (!BEWEGLICH.has(g.art) || (g.art === 'kamaz' && K.abgesessen)) return false;
    const r = this.raum, andere = [...r.gegner.spieler(K.seite === SEITE.BW ? SEITE.N : SEITE.BW).values()].filter(l => !l.unten);
    let ziel = null, bd = VOR_WEIT;
    for (const t of [...feinde, ...andere]) { const d = Math.hypot(t.x - g.x, t.z - g.z); if (d < bd && d > KOLONNE.halt * 0.6) { bd = d; ziel = t; } }
    if (!ziel) return false;
    // 0.98.3 querfeldein (nur nicht durch Häuser, Mauern und große Bäume, server/gelaendeweg.mjs); schlägt das fehl, bleibt die Straße
    let bahn = Math.hypot(ziel.x - g.x, ziel.z - g.z) < 700 ? gelaendeWeg(r.welt, g.art, { x: g.x, z: g.z }, { x: ziel.x, z: ziel.z }, { max: 5000 }) : null;
    if (!bahn || bahn.lang < 30) {
      const netz = fahrNetz(r.welt), a = naechsterKnoten(netz, g.x, g.z), e = naechsterKnoten(netz, ziel.x, ziel.z); if (!a || !e || a === e) return false;
      const { vor } = wegeZu(netz, e); if (vor[a.i] < 0) return false;
      const pkt = [[g.x, g.z]]; for (let i = a.i; i >= 0; i = vor[i]) pkt.push([netz.knoten[i].x, netz.knoten[i].z]);
      bahn = bahnVon(pkt); if (bahn.lang < 30) return false;
    }
    Object.assign(K, { bahn, s: 0, v: 0, phase: 'fahrt', ziel });
    return true;
  }
  // aufgeklärte Feinde der Seite gegen `seite`: markiert (Beobachtungsdrohne) oder von einer Aufklärungsdrohne der Seite gesehen
  // 0.99.11 Gregor (b): nicht mehr alles, was näher als 130 m an eigenen Leuten ist – das ließ beim Angriff gleich die Artillerie kommen
  aufgeklaert(seite, feinde) {
    const r = this.raum, aus = [...(r.drohnen?.markierte?.(seite) ?? [])];
    for (const t of feinde) if (r.aufklaerung?.siehtDrohne?.(seite, t.x, t.z)) aus.push(t);
    return aus;
  }
  // Steilfeuer (PzH 2000) bzw. Raketensalve (Grad, Smerch) auf ein aufgeklärtes Ziel; die Einschläge kommen nach der Flugzeit (server/aufklaerung.mjs artillerie)
  artillerie(K, g, feinde, dt) {
    const A = ARTI[g.art], kz = g.kz ??= { lade: zufall(this.rnd, A.pause) * 0.3, suchT: 0 };
    if ((kz.lade -= dt) > 0) return;
    const r = this.raum, freunde = [...r.lauf.values()].filter(l => (l.seite ?? SEITE.BW) === K.seite);
    const ziele = this.aufgeklaert(K.seite, feinde).filter(t => { const d = Math.hypot(t.x - g.x, t.z - g.z); return d >= A.weit[0] && d <= A.weit[1] && freunde.every(l => Math.hypot(l.x - t.x, l.z - t.z) > FREUND_ABSTAND); });
    if (!ziele.length) { kz.lade = 2; return; }
    const frei = r.aufklaerung?.frei(K.seite) ?? 0; if (frei > 0) { kz.lade = Math.min(frei, 10); return; }   // 0.90.0 ein Schlag je 5 min und Seite
    const t = ziele[Math.floor(this.rnd() * ziele.length)], weit = Math.hypot(t.x - g.x, t.z - g.z), flug = weit / A.v, y0 = this.boden(g.x, g.z);
    kz.lade = zufall(this.rnd, A.pause);
    const w = Math.atan2(t.x - g.x, t.z - g.z); g.turm = w; g.rohr = 0.9;
    for (let i = 0; i < A.schuss; i++) K.spaeter.push({ t: i * (A.takt ?? 2.2), fn: () => {
      if (g.platt) return;   // 0.90.1 zerstört: die Salve bricht ab
      const m = [g.x + Math.sin(w) * A.rohr * 0.5, y0 + A.rohr, g.z + Math.cos(w) * A.rohr * 0.5];
      if (A.bogen) r.broadcast('rk', [...m.map(zuCm), zuCm(t.x), zuCm(this.boden(t.x, t.z)), zuCm(t.z), Math.round(flug * 1000), Math.round(weit * A.bogen)]);   // Rakete im Bogen
      else r.broadcast('kn', [g.k, 0, ...m.map(zuCm), zuCm(m[0] + Math.sin(w) * 60), zuCm(m[1] + 80), zuCm(m[2] + Math.cos(w) * 60), 0]);   // Mündungsfeuer, Granate steigt
      r.menschen?.schuss(g.x, g.z, 200);
    } });
    r.aufklaerung?.auftrag({ drohne: null, geschuetz: g, seite: K.seite, x: t.x, z: t.z, t: -flug, n: 0, walze: A.schuss, walzeS: (A.takt ?? 2.2) * A.schuss, streu: A.streu, s: A.s, ohneEinschiessen: true, warte: 0 });
    if (r.gegner?.funk) r.gegner.funk(`📻 Funk: „${FAHRNAME[g.art]}: Feuer auf ${t.markiert ? 'markiertes ' : ''}Ziel, ${Math.round(weit)} Meter. Einschlag in ${Math.round(flug)} Sekunden.“`, K.seite);
  }
  // Flugabwehr: Drohnen der anderen Seite aufschalten und abschießen (Rakete im Bild 'rk')
  flak(K, g, dt) {
    const F = FLAK[g.art], kz = g.kz ??= { lade: 0, ziel: null, auf: 0 }, r = this.raum, y0 = this.boden(g.x, g.z);
    const ziele = [];
    for (const [sid, l] of r.lauf) if (l.drohne && (l.seite ?? SEITE.BW) !== K.seite) ziele.push({ id: 's' + sid, sid, d: l.drohne });
    for (const q of r.aufklaerung?.liste ?? []) if (!q.faellt && q.seite !== K.seite) ziele.push({ id: 'a' + q.nr, a: q, d: q });
    const nah = ziele.filter(z => Math.hypot(z.d.x - g.x, z.d.z - g.z) < F.weit && z.d.y - this.boden(z.d.x, z.d.z) > 5)
      .sort((a, b) => Math.hypot(a.d.x - g.x, a.d.z - g.z) - Math.hypot(b.d.x - g.x, b.d.z - g.z))[0];
    if (!nah) { kz.ziel = null; kz.auf = 0; kz.lade = Math.max(0, kz.lade - dt); return; }
    if (kz.ziel !== nah.id) { kz.ziel = nah.id; kz.auf = 0; }
    g.turm = norm(g.turm + Math.max(-DREH * 2 * dt, Math.min(DREH * 2 * dt, norm(Math.atan2(nah.d.x - g.x, nah.d.z - g.z) - g.turm))));
    kz.auf += dt; kz.lade -= dt;
    if (kz.auf < F.auf || kz.lade > 0) return;
    kz.lade = zufall(this.rnd, F.pause);
    const m = [g.x, y0 + F.rohr, g.z], p = [nah.d.x, nah.d.y, nah.d.z], flug = Math.max(0.5, Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) / F.v), trifft = this.rnd() < F.treffer;
    r.broadcast('rk', [...m.map(zuCm), ...p.map(zuCm), Math.round(flug * 1000), 0]);
    K.spaeter.push({ t: flug, fn: () => {
      if (nah.sid !== undefined) { const l = r.lauf.get(nah.sid), d = l?.drohne; if (!d) return; r.einschlaege.ausloesen(d.x, d.y, d.z, 1); if (trifft) r.drohnen.ende(nah.sid, 'abgeschossen'); }
      else { const q = nah.a; if (q.faellt || !r.aufklaerung.liste.includes(q)) return; r.einschlaege.ausloesen(q.x, q.y, q.z, 1); if (trifft) { q.faellt = 0.01; q.phase = 'faellt'; } }
    } });
  }
  // für die Soldaten der anderen Seite (server/gegner.mjs panzer): Kolonnenfahrzeuge mit Bordwaffe
  panzer() { const aus = []; for (const K of this.liste) for (const g of K.glieder) if (!g.platt && BORD[g.art]) aus.push({ x: g.x, z: g.z, seite: K.seite }); return aus; }
}
// 0.85.5 (Gregor): die Hauptkanone schießt nicht auf Einzelne – nur auf Fahrzeuge oder Gruppen (GRUPPE.n Mann im Umkreis GRUPPE.r m)
export const GRUPPE = { n: 3, r: 8 };
export function lohnt(t, feinde) { if (t.fz) return true; let n = 0; for (const q of feinde) if (!q.fz && Math.hypot(q.x - t.x, q.z - t.z) < GRUPPE.r && ++n >= GRUPPE.n) return true; return false; }
