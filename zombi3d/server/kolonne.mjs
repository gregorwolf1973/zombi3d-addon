// 0.82.0 Panzerkolonnen (nur Krieg; Verwaltung „Feindliche Soldaten“ → „Panzerkolonne alle“, Testmenü „Panzerkolonne rufen“).
// Eine Kolonne der einen Seite (N: T-72, BTR-82, KamAZ, T-72; Bundeswehr: Lynx, Boxer, Boxer) taucht weit hinten auf ihrer Seite auf, außer Sicht, und fährt
// über das Straßennetz (server/strassennetz.mjs) auf einen Spieler der anderen Seite zu – im Abstand KOLONNE.abstand, Pkw im Weg werden plattgewalzt.
// Sie hält, sobald sie Feinde sieht oder ihnen nahe kommt (oder ein Fahrzeug der Kolonne zerstört ist und den Weg versperrt); dann sitzt die Infanterie
// ab (KamAZ, Schützenpanzer: ein Trupp, server/gegner.mjs) und die Bordwaffen feuern auf Spieler, Bots, Soldaten und Fahrzeuge der anderen Seite.
// Ist eine Weile niemand zu sehen, rückt sie weiter vor. Die Fahrzeuge sind die stillen Zielfahrzeuge (gemeinsam/postenpanzer.mjs ZIEL_NR) – Drohne,
// Panzerfaust und Panzerkanone zerstören sie wie die stehenden Ziele (server/kriegswaffen.mjs). Kanonenschuss im Bild: 'kn' wie beim Spielerpanzer.
import { istDach } from '../gemeinsam/hochdach.mjs';
import { artillerieDarf } from './artillerieregel.mjs';
import { fahrNetz, naechsterKnoten, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { funkSenden } from './funksenden.mjs';
import { weicheUnter, zaunBruch, moebelBruch } from '../gemeinsam/fahren.mjs';
import { FAHRNAME, lokalZuWelt, zielSeite, KETTE, WALZBAR } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_BRAND } from './fahrschema.mjs';
import { blickFrei, augeHoch, AUGE } from './sicht.mjs';
import { gelaendeWeg, pruefer, bahnStueck, abstandZurBahn } from './gelaendeweg.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { KANONE_WUCHT, mkAnzahl } from '../gemeinsam/panzertreffer.mjs';
import { PANZERUNG } from './kriegswaffen.mjs';
import { jenseits, frontQuer, frontLage, frontPunkt, himmelsName, SEITE } from '../gemeinsam/front.mjs';
import { rohrWinkelFrei } from './rohrfrei.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';
import { vonFahrzeug } from './schuetzenort.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { ZIEL_NR, WEG } from '../gemeinsam/postenpanzer.mjs';
import { einfallStrassen, einfallWaehlen, EINFALL } from './einfall.mjs';
import { unterBeschuss, raketenUebrig } from './gegner_ki.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { kampfGrenze, fahrzeugSicht } from '../gemeinsam/sichtweite.mjs';

const FZ_NAME = { t80: 'T-80', btr82: 'BTR-82', leopard: 'Leopard', lynx: 'Lynx', boxer: 'Boxer', marder: 'Marder', puma: 'Puma' };
const waffenName = (B, g) => (B.waffe === 'kanone' ? 'Panzerkanone ' : B.waffe === 'mg' ? 'Koax-MG ' : 'Bordwaffe ') + (FZ_NAME[g.art] ?? g.art);
const gleichesZiel = (a, b) => !!a && !!b && (a.sid != null ? a.sid === b.sid : a.soldat ? a.soldat === b.soldat : !!a.fz && a.fz === b.fz);   // 0.99.153 Paket K: feinde() baut die Zielobjekte jedes Mal neu

export const KOLONNE = Object.freeze({ tempo: 6, abstand: 20, halt: 170, sicht: 240, start: [320, 700], ruhe: [4, 7], steht: 8, liegt: 0.6, tief: 200, dahinter: 60, tiefStart: [250, 1100] });   // m/s, m, m, m, m Anfahrt, s, s, Sichtfaktor liegend
// 0.99.83 (Gregor 9.12.): Ziel mehr als `tief` m im Feindesland → die Kolonne kommt aus dem Hinterland (Start mindestens `dahinter` m tiefer als das Ziel), nicht über eine Einfallstraße von hinten
// 0.98.3 Abstand (Gregor 6.12.: „Die Panzer fahren ineinander“): fahrt/halt m Abstand der Hüllen zum Fahrzeug voraus (in Fahrt bremst die Kolonne ab fahrt, steht bei halt),
// voraus m Blick entlang der Bahn, takt s zwischen den Prüfungen, warte s bis ein stehendes Hindernis geräumt/umfahren wird, seite m Abstand zur Bahn am Straßenrand
export const ABST = Object.freeze({ fahrt: 14, halt: 5, voraus: 44, takt: 0.3, warte: 2.5, seite: 5.5, luft: 0.25, rechts: 2.6, geduld: 30, durch: 30 });
// 19.12. Gregor: „Die Feindpanzer fahren einfach durch die Wracks der alten Panzer – sie sollen drum herum fahren oder sie wegschieben.“
// Ein Wrack, an dem die Kolonne nicht vorbeikommt, schiebt das vordere Fahrzeug nach SCHIEBEN.ab s im Schritttempo zur Seite (statt nach ABST.geduld hindurchzufahren)
export const SCHIEBEN = Object.freeze({ ab: 9, tempo: 1.8, vor: 0.5, seit: 1, laerm: 1.5 });
// Wrack-Reserveplätze (gemeinsam/postenpanzer.mjs, wrack: true) tragen weder Klasse noch Netzkennung – ohne o.wrack sah die Kolonne Wracks aus früheren Runden nicht
// 20.12. Gregor: „Der Konvoi fährt auch durch Wracks oder Autos.“ Jedes harte Fahrzeug und Wrack (Lkw, Bus, Feuerwehr …) hält ihn jetzt auf; Pkw und Anhänger (WALZBAR) walzen
// nur Kettenfahrzeuge (KETTE) platt, Radfahrzeuge fahren vorbei oder warten, bis ein Kettenfahrzeug vor ihnen sie platt gefahren hat (flach: überrollt, nicht ausgebrannt)
const flach = o => !!o.platt && !(o.flags & FZ_BRAND) && !!WALZBAR[o.art];
const imWeg = (o, kette = true) => o.klasse === 'panzer' || o.nr !== undefined || !!o.kolonne || !!o.wrack || (!flach(o) && (!WALZBAR[o.art] || !kette));
// 16.12. Gregor: „Panzer auf der Straße werden von anderen einfach durchfahren, die sollten eigentlich auf die Seite fahren“: Stünde ein Fahrzeug (Lage x, z, w; Maße A) in der Hülle von o?
// 23.12. Was ein Panzer zur Seite schiebt: Wracks, abgestellte Autos, Lkw, Anhänger – nie besetzte Fahrzeuge und Panzer
const schiebbar = o => !!o && (!!o.platt || (!o.kolonne && !o.insassen?.length && !o.zivil && o.nr === undefined && o.klasse !== 'panzer'));
// 25.12. Gregor: „Der Konvoi fährt durch die PzH 2000“ – sie wich quer in den ersten Lkw hinein aus. Beiseitefahren: dreh rad/s auf der Stelle, ab dieser Abweichung (rad) steht sie dabei, luft m zur Kolonne
export const WEICH = Object.freeze({ dreh: 0.7, ab: 0.12, luft: 0.4, tempo: 3 });
// was diese Kolonne gerade wegschiebt: Wracks und Abgestelltes, als letzter Ausweg auch ein heiles, stehendes Fahrzeug ohne Spieler (statt hindurchzufahren)
const schiebtWeg = (K, o) => schiebbar(o) || (!!o && K.schieb?.o === o);
export function huellenNah(x, z, w, A, o, luft = 0) {
  const a = [Math.sin(w), Math.cos(w)], b = [Math.sin(o.w), Math.cos(o.w)], la = (A.kl ?? A.l) / 2, lb = (o.kl ?? o.l) / 2, ba = A.b / 2, bb = o.b / 2;
  const dx = o.x + b[0] * (o.kv ?? 0) - x - a[0] * (A.kv ?? 0), dz = o.z + b[1] * (o.kv ?? 0) - z - a[1] * (A.kv ?? 0), c = Math.abs(a[0] * b[0] + a[1] * b[1]), s = Math.abs(a[0] * b[1] - a[1] * b[0]);
  return Math.abs(dx * a[0] + dz * a[1]) < la + lb * c + bb * s + luft && Math.abs(dx * a[1] - dz * a[0]) < ba + lb * s + bb * c + luft
    && Math.abs(dx * b[0] + dz * b[1]) < lb + la * c + ba * s + luft && Math.abs(dx * b[1] - dz * b[0]) < bb + la * s + ba * c + luft;
}
export const ZUG = { n: ['t80', 'btr82', 'kamaz', 't80'], bw: ['boxer', 'boxer', 'boxer'] };   // 0.85.1 ohne Lynx
// Bordwaffen: Drehachse über Grund, Rohrlänge, Ladezeit [von, bis] s (Maschinenkanone: Feuerstoß aus `stoss` Schuss im Takt), Wirkung am Einschlag, Zielfehler (rad)
export const ROHR_UNTEN = -0.12;   // rad: so weit senkt sich das Rohr (Totwinkel nah am Fahrzeug, imTotwinkel)
const SP = 'sp:';   // Kennung der Spieler in der Trefferliste der Bordwaffen
export const WARTE = { vor: 6, quer: 0.8 };   // m: eigener Soldat so weit vor einem Glied (quer: über die halbe Wannenbreite hinaus) → Kolonne wartet
export const BORD = {
  t80: { hoch: 1.7, rohr: 5.7, waffe: 'kanone', pause: [8, 11], radius: 10, soldat: 300, spieler: 75, voll: 200, wucht: KANONE_WUCHT, fehler: 0.014 },
  lynx: { hoch: 2.7, rohr: 3.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, voll: 45, fehler: 0.012 },
  btr82: { hoch: 2.6, rohr: 2.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, voll: 45, fehler: 0.012 },
  boxer: { hoch: 3.0, rohr: 2.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, voll: 45, fehler: 0.012 },
  leopard: { hoch: 2.3, rohr: 5.3, waffe: 'kanone', pause: [7, 9], radius: 10, soldat: 300, spieler: 75, voll: 200, wucht: KANONE_WUCHT, fehler: 0.01 },   // 0.88.0 bemannte eigene Fahrzeuge
  marder: { hoch: 2.8, rohr: 2.4, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, voll: 45, fehler: 0.012 },
  puma: { hoch: 2.7, rohr: 2.6, waffe: 'mk', pause: [3, 5], stoss: 4, takt: 0.3, radius: 2, soldat: 130, spieler: 24, voll: 45, fehler: 0.01 },   // Paket 3c: wie der Marder (30-mm-MK)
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
const BEWEGLICH = new Set(['t80', 'btr82', 'boxer', 'leopard', 'marder', 'puma', 'kamaz']), VOR_WEIT = 1500, FREUND_ABSTAND = 45;
// 0.99.40 Gegenstoß (K.vorstoss): Feuer und Bewegung – nach SPRUNG.halt s Gefecht ein Sprung von SPRUNG.weit m mit SPRUNG.tempo auf den nächsten Feind zu (nicht näher als SPRUNG.nah),
// statt stehenzubleiben, solange irgendein Feind zu sehen ist (Gregor: „scheinen oft steckenzubleiben“)
export const SPRUNG = { halt: [8, 14], weit: [25, 40], tempo: 3, nah: 30, nahOhne: 8 };   // s, m, m/s, m, m (0.99.60: nah nur zu Feinden mit Panzerfaust/RPG, sonst nahOhne)
// 0.99.62 Gregor: „Der Feind will ja das ganze Land einnehmen, er wartet nur, wenn nicht genügend Soldaten da sind, um die Gegend zu sichern. Es sollten Soldaten nachkommen.“
// Im Gefecht rücken alle Kolonnen (auch Großangriff, Gegenstoß, Vorstoß; beide Seiten) nach SPRUNG.halt s Feuer einen Sprung vor – nur wenn SICHERN.min eigene Soldaten
// im Umkreis SICHERN.r m ums Führungsfahrzeug sind; sonst wartet die Kolonne und fordert alle NACHSCHUB.takt s einen Trupp an (höchstens NACHSCHUB.max je Kolonne),
// der außer Sicht NACHSCHUB.hinten m hinter ihr auf der eigenen Seite ankommt und zu ihr aufschließt.
export const SICHERN = { r: 60, min: 4 };   // m, Mann
export const NACHSCHUB = { takt: 60, max: 3, trupp: 6, hinten: [130, 190], frei: 90 };   // s, Trupps, Mann, m hinter dem Führungsfahrzeug, m ohne Feind um den Ankunftsort
export const ROLLEN = { rad: 0.4, tempo: 1.5, schaden: 12, takt: 1.5 };   // 0.99.60 Kolonne schiebt/überrollt Spieler zu Fuß: Körperradius m, ab m/s, Schaden je m/s, s
const KLAPPE_ROT = new Set(['btr82', 'boxer', 'lynx']);   // Schützenpanzer mit Innenraum (kamaz: Plane, kein Licht)
export const ABSITZEN = { kamaz: 5, btr82: 3, boxer: 3, lynx: 3 };   // Mann an Bord
const DREH = 0.8, ZIELEN = 0.04, SUCH_TAKT = 0.25;   // rad/s Turm; rad genau genug; s (12.12. E: 0,5 → 0,25 – wer kurz aus der Deckung tritt, wird schneller erfasst)
// 12.12. Gregor: „Die Panzer sind zu dumm“ (Leopard von hinten getroffen, blieb stehen; Puma wartete, bis ihn ein RPG-Schütze abschoss).
// A Treffer/Nahtreffer (Rakete, Kanone, server/kriegswaffen.mjs einschlag → beschossen): der Schütze ist bekannt (Feuerschweif, Staub). Der Turm schwenkt sofort hin,
//   nach `schreck` s fällt der erste Schuss; der Schütze ist `dauer` s Ziel Nummer 1, ist er nicht zu sehen, wird seine letzte Stelle `nieder` s niedergehalten.
//   `naehe` m: so nah am Einschlag gilt ein Fahrzeug als beschossen. `verraten` s: so lange nach dem Mündungsfeuer sind Schützen in Häusern/Stellungen Ziel (C).
export const DROHT = Object.freeze({ dauer: 20, schreck: [1, 2], nieder: 8, naehe: 15, verraten: 2 });
// C Vorrang (Entfernungsfaktor): wer uns beschossen hat, Panzerabwehrschützen bis `pzabwWeit` m
export const VORRANG = Object.freeze({ droht: 0.15, pzabw: 0.35, pzabwWeit: 200 });
// B Koax-MG der Kampfpanzer (MG3 im Leopard, PKT im T-80/T-90): gegen Einzelne; die Kanone nur auf Fahrzeuge, Gruppen, Panzerabwehrschützen, Schützen in Deckung und den,
// der uns beschossen hat. Kennung im Bild 'kn' Waffe 2 (MG3), 3 (PKT), 4 (MG4).
export const KOAX = {
  leopard: { hoch: 2.3, rohr: 1.6, waffe: 'mg', pause: [1.2, 2], stoss: 8, takt: 0.09, radius: 0.6, soldat: 45, spieler: 10, voll: 16, wucht: 0, fehler: 0.009, bild: 2 },
  // 25.12. Gregor: Marder und Puma nehmen gegen Einzelne ebenfalls das Bord-MG, die Maschinenkanone gegen Gruppen, Fahrzeuge, Stellungen und Panzerabwehr
  marder: { hoch: 2.58, rohr: 0.6, waffe: 'mg', pause: [1.2, 2], stoss: 8, takt: 0.09, radius: 0.6, soldat: 45, spieler: 10, voll: 16, wucht: 0, fehler: 0.009, bild: 2 },
  puma: { hoch: 2.36, rohr: 1.4, waffe: 'mg', pause: [1.2, 2], stoss: 8, takt: 0.08, radius: 0.6, soldat: 42, spieler: 9, voll: 15, wucht: 0, fehler: 0.009, bild: 4 },
  t80: { hoch: 1.7, rohr: 1.6, waffe: 'mg', pause: [1.2, 2], stoss: 8, takt: 0.09, radius: 0.6, soldat: 45, spieler: 10, voll: 16, wucht: 0, fehler: 0.011, bild: 3 },
};
// 24.12. Gregor: „Der Marder schießt auf einen N-Soldaten, es steht ein Wrack im Weg und er schießt ununterbrochen auf das Wrack. Der Marder sollte etwas vorfahren.“
// Die Optik sitzt höher als die Bahn des Geschosses: Das Ziel ist zu sehen, die Garbe bleibt am Hindernis hängen. Nach `schuss` Schüssen (Kanone: einem) wechselt das Fahrzeug
// die Stellung: `vor` m nach vorn, `quer` m seitlich, die erste Stelle mit freier Schussbahn. Geht das nicht, lässt es `sperre` s von diesem Ziel ab.
// `anker` m: weiter entfernt sich ein Fahrzeug, das seine Stellung hält (bleibt), dabei nicht; `pause` s zwischen zwei Wechseln; `nah` m: so nah am Ziel gilt ein Einschlag als Treffer
export const VERBAUT = Object.freeze({ schuss: 3, sperre: 8, vor: [6, 10, 15, 20, 26], quer: [0, 5, -5, 9, -9, 13, -13], anker: 24, pause: 6, nah: 5 });
const zufall = (rnd, [a, b]) => a + rnd() * (b - a);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));

// kürzeste Wege im Fahrnetz zum Knoten `ziel` (die Kanten gelten in beide Richtungen): dist, vor (nächster Knoten Richtung Ziel)
export function wegeZu(netz, ziel, erlaubt = null) {   // 22.12. erlaubt(Knoten): gesperrte Knoten meiden (Konvoi nahe der Front)
  const k = netz.knoten, dist = new Float64Array(k.length).fill(Infinity), vor = new Int32Array(k.length).fill(-1), heap = [[0, ziel.i]];
  dist[ziel.i] = 0;
  const raus = () => { const o = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return o; };
  const rein = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  while (heap.length) {
    const [d, i] = raus(); if (d > dist[i]) continue;
    for (const [j, l] of k[i].nach) if (d + l < dist[j] && (!erlaubt || erlaubt(k[j]))) { dist[j] = d + l; vor[j] = i; rein([d + l, j]); }
  }
  return { dist, vor };
}

export class KolonnenSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.t = {}; this.nr = 0; this.mit = new Set(); }
  neuStart() {
    const fahr = this.raum.fahr; fahr?.postenZurueck(f => !!f.kolonne);
    for (const f of fahr?.liste ?? []) if (f.kolonne) { f.kolonne = null; f.kz = null; }
    this.liste = []; this.t = {}; this.mit.clear();
  }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }

  // Kolonnenwarnung: nur an Spieler der anderen Seite, denen ein fahrendes Glied auf FUNK_NAH nahe ist, je Kolonne einmal
  warnen() {
    const r = this.raum;
    for (const K of this.liste) {
      if (!K.warnung || K.phase !== 'fahrt') continue;
      for (const c of r.clients ?? []) {
        const l = r.lauf.get(c.sessionId); if (!l || K.gewarnt.has(c.sessionId) || (l.seite ?? SEITE.BW) === K.seite) continue;
        const g = K.glieder.filter(q => !q.platt).sort((p, q) => Math.hypot(p.x - l.x, p.z - l.z) - Math.hypot(q.x - l.x, q.z - l.z))[0];
        if (g && funkSenden(c, K.warnung, { x: g.x, z: g.z }, null, r)) K.gewarnt.add(c.sessionId);
      }
    }
  }
  schritt(dt) {
    const r = this.raum, alle = r.einst.truppen?.kolonne;
    if (!this.krieg) { if (this.liste.length || this.mit.size) this.neuStart(); return; }
    this.weiterschieben(dt);
    this.warnen();
    if (alle > 0) for (const seite of [SEITE.N, SEITE.BW]) {
      if (seite === SEITE.N && r.grossangriff?.ruhtN()) continue;   // 0.99.85 Ruhephase nach einem Großangriff (server/grossangriff.mjs)
      if (!r.gegner.spieler(seite).size || this.liste.some(K => K.seite === seite && !(K.einzel && K.bleibt))) { this.t[seite] = Math.min(this.t[seite] ?? alle * 0.6, alle); continue; }
      if ((this.t[seite] = (this.t[seite] ?? alle * 0.6) - dt) <= 0) { this.t[seite] = this.starten(seite) ? alle * (0.8 + this.rnd() * 0.4) : 20; }
    }
    for (const K of [...this.liste]) this.denken(K, dt);
  }

  // Kolonne der Seite `seite` auf einen Spieler der anderen Seite (ziel: Lauf, sonst zufällig) losschicken; start: [min, max] m Fahrstrecke
  // 0.89.0 arten: eigene Zusammenstellung (Großangriff); mit ziel auch ohne Spieler der Gegenseite
  // 0.99.40 Zusammenstellung aus der Verwaltung (Angriffe → Panzerkolonnen): N – ein T-90 vorn, dann BTR-82 und Kamaz, die übrigen T-90 hinten; BW – Leopard, Boxer, Marder, Puma
  zug(seite) {
    const T = this.raum.einst.truppen ?? {}, n = (k, vor) => { const v = T[k]; return Number.isFinite(+v) && v !== null && v !== '' ? Math.max(0, Math.round(+v)) : vor; }, viel = (art, k) => Array.from({ length: k }, () => art);
    if (seite === SEITE.N) { const t = n('koT80', 2); return [...viel('t80', Math.min(1, t)), ...viel('btr82', n('koBtr', 1)), ...viel('kamaz', n('koKamaz', 1)), ...viel('t80', Math.max(0, t - 1))]; }
    return [...viel('leopard', n('koLeopard', 0)), ...viel('boxer', n('koBoxer', 3)), ...viel('marder', n('koMarder', 0)), ...viel('puma', n('koPuma', 0))];
  }
  starten(seite, ziel = null, start = KOLONNE.start, arten = this.zug(seite), fest = false) {   // Paket 4 fest: an der nächsten Einfallstraße (Großangriff, Gegenstoß)
    const r = this.raum, fahr = r.fahr, sp = [...r.gegner.spieler(seite).values()]; if ((!sp.length && !ziel) || !fahr || !arten?.length) return null;
    const p = ziel ?? sp[Math.floor(this.rnd() * sp.length)], netz = fahrNetz(r.welt), front = r.gegner.front, sg = seite === SEITE.BW ? -1 : 1;
    const ende = naechsterKnoten(netz, p.x, p.z, true); if (!ende) return null;   // 23.12. nur am Hauptnetz: neben einer abgehängten Straße kam die Kolonne sonst von hinten statt aus dem Hinterland
    const alle = [...r.lauf.values()], tiefe = sg * jenseits(front, p);
    const kandVon = (von, mehr, [s0, s1] = start) => { const { dist, vor } = wegeZu(netz, von); return { vor, kand: netz.knoten.filter(k => !k.zufahrt && dist[k.i] >= s0 && dist[k.i] <= s1 && sg * jenseits(front, k) > 40 && mehr(k) && alle.every(q => { const d = Math.hypot(q.x - k.x, q.z - k.z); return d > KOLONNE.halt + 60 && (d > KOLONNE.sicht || !r.welt.kollision.sichtfrei(q.x, q.z, k.x, k.z, 0)); })) }; };   // außer Sicht
    let ein = null, wahl = !fest && tiefe > KOLONNE.tief ? kandVon(ende, k => sg * jenseits(front, k) > tiefe + KOLONNE.dahinter, KOLONNE.tiefStart) : null;   // 0.99.83 tief drin: aus dem Hinterland (die Straßen dorthin sind oft länger)
    if (!wahl?.kand.length) { ein = this.einfall(seite, p, fest, netz, ende, arten[0]); wahl = kandVon(ein ? netz.knoten[ein.knoten] : ende, () => true); }   // Paket 4: über eine von 2–3 Einfallstraßen
    const { kand, vor } = wahl;
    if (!kand.length) return null;
    const glieder = this.gliederFuer(arten);
    if (glieder.length < Math.min(2, arten.length)) return null;
    const lang = (glieder.length - 1) * KOLONNE.abstand + 30;
    const quer = Math.hypot(ende.x - p.x, ende.z - p.z) > 25 ? gelaendeWeg(r.welt, glieder[0].art, { x: ende.x, z: ende.z }, { x: p.x, z: p.z }, { max: 4000 }) : null;   // 0.98.3 das letzte Stück querfeldein zum Ziel
    for (let v = 0; v < 6; v++) {
      const s = kand[Math.floor(this.rnd() * kand.length)], pkt = [];
      for (let i = s.i; i >= 0; i = vor[i]) pkt.push([netz.knoten[i].x, netz.knoten[i].z]);
      if (ein) pkt.push(...ein.rest);
      if (quer && !ein?.gelaende) pkt.push(...quer.p.slice(1));
      const bahn = bahnVon(pkt); if (bahn.lang < lang + 60) continue;
      return this.aufBahn(seite, bahn, glieder, p);
    }
    return null;
  }
  // 0.89.0 Fahrzeuge für eine neue Kolonne: zuerst der Pool außerhalb der Karte, nie Wracks oder Fahrzeuge in Stellung
  gliederFuer(arten) {
    const fahr = this.raum.fahr, genommen = new Set(), glieder = [];
    const frei = q => q.nr !== undefined && !q.schema && !q.platt && !genommen.has(q) && !q.bereit && !(q.kolonne?.K.einzel && q.kolonne.K.bleibt);   // 0.90.1 nie ein Wrack in die neue Kolonne holen; Paket 4: nie die in Stellung (Hinterland, Bereitstellung)
    const imPool = q => q.x >= WEG / 2;   // Paket 4: zuerst, was unsichtbar außerhalb der Karte parkt (vorher holte die erste Kolonne den aufgestellten T-90 aus dem Hinterland weg)
    for (const art of arten) { const g = fahr.liste.find(q => q.art === art && frei(q) && imPool(q) && q.nr >= ZIEL_NR) ?? fahr.liste.find(q => q.art === art && frei(q) && imPool(q)) ?? fahr.liste.find(q => q.art === art && frei(q)); if (g) { genommen.add(g); glieder.push(g); } }   // 0.89.0 zuerst der Pool, nicht die Postenpanzer
    return glieder;
  }
  // 20.12. LVL2 Stufe 5 (server/linie.mjs): querfeldein von `von` durch die Gasse `durch` bis `bis` (Punkt oder Liste), ohne Straßennetz; null = kein Weg
  startenQuer(seite, von, durch, bis, arten) {
    if (!this.raum.fahr || !arten?.length) return null;
    const glieder = this.gliederFuer(arten); if (glieder.length < Math.min(2, arten.length)) return null;
    const a = gelaendeWeg(this.raum.welt, glieder[0].art, von, durch); if (!a) return null;
    let b = null; for (const z of Array.isArray(bis) ? bis : [bis]) if ((b = gelaendeWeg(this.raum.welt, glieder[0].art, durch, z))) { bis = z; break; }   // bis: auch mehrere Ziele, das erste erreichbare
    if (Array.isArray(bis)) bis = durch;
    const bahn = bahnVon([...a.p, ...(b ? b.p.slice(1) : [])]);
    if (bahn.lang < (glieder.length - 1) * KOLONNE.abstand + 90) return null;
    return this.aufBahn(seite, bahn, glieder, bis);
  }
  aufBahn(seite, bahn, glieder, p) {
    const fahr = this.raum.fahr;
    const K = { nr: ++this.nr, seite, bahn, s: (glieder.length - 1) * KOLONNE.abstand, v: 0, phase: 'fahrt', glieder, ziel: p, ruhe: 0, steht: 0, abgesessen: false, vorruecken: false };
    glieder.forEach((g, i) => {
      const q = this.pose(K, i);
      fahr.postenFreigeben(g.nr, q.x, q.z, q.w, q.w); Object.assign(g, { klasse: null, kolonne: { K, i }, kz: null, rohr: 0 });
    });
    this.liste.push(K);
    const zahl = new Map(); for (const g of glieder) zahl.set(FAHRNAME[g.art], (zahl.get(FAHRNAME[g.art]) ?? 0) + 1);
    K.warnung = `📻 Funk: „Feindmeldung: Panzerkolonne aus ${himmelsName(seite)}! ${[...zahl].map(([n, z]) => (z > 1 ? z + ' × ' : '') + n).join(', ')}. Panzerabwehr bereithalten!“`; K.gewarnt = new Set(); this.warnen();   // Gregor 8.12.: Warnung nur in der Nähe – jeder hört sie einmal, sobald die Kolonne auf FUNK_NAH heran ist
    return K;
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

  // 10.12. Pseudo-Kolonnen (Nachschub-Lkw, Konvoi aus server/auftraege.mjs) rücken jeden Takt vor, nicht nur im 0,5-s-Takt der Aufträge
  // (Gregor „lkw bewegung“: sonst sprang der Lkw zweimal je Sekunde). Die Aufträge setzen nur K.v; abgemeldet ist K, sobald kein Glied mehr darauf zeigt
  mitfahren(K) { this.mit.add(K); }
  weiterschieben(dt) {
    for (const K of this.mit) {
      if (!K.glieder.some(g => g.kolonne?.K === K)) { this.mit.delete(K); continue; }
      if (!K.bahn) continue;
      const lead = K.glieder.find(g => !g.platt); if (!lead || !(K.v > 0)) { K.ist = 0; continue; }
      const hin = K.durch > 0 ? null : this.voraus(K, lead, dt); this.aufloesen(K, lead, hin, dt);   // 16.12. auch Konvoi und Nachschub-Lkw bremsen und weichen aus
      const T = K.v * (hin ? Math.max(0, Math.min(1, (hin.gap - ABST.halt) / (ABST.fahrt - ABST.halt))) : 1); K.ist = T < (K.ist ?? K.v) ? Math.max(T, (K.ist ?? K.v) - 6 * dt) : Math.min(T, (K.ist ?? K.v) + 2 * dt);
      if (!this.vorschub(K, K.ist * dt)) K.ist = 0;
    }
  }

  // ein Takt eines Kolonnenfahrzeugs (aus FahrSystem.schritt): Lage auf der Bahn, Pkw unter der Wanne plattwalzen
  fahre(f) {
    const { K, i } = f.kolonne; if (f.platt || !K.bahn) { f.v = 0; if (!f.platt && !f.kz?.ziel && K.bahn) f.turm = norm(f.turm); return; }
    const q = this.pose(K, i), innen = this.raum.welt.innen;
    if (innen && innen.hausAn(q.x, q.z) >= 0 && innen.hausAn(f.x, f.z) < 0) { f.v = 0; return; }   // 0.99.77 Gregor: „der Panzer stand im Safehouse (Kirche)“ – nie in ein Haus hinein
    const A = K.weich?.bahn === K.bahn ? K.weich : null;   // 25.12. fährt gerade beiseite (ausweichen): erst auf der Stelle drehen, dann vorwärts oder rückwärts
    if (A) { const dw = norm(q.w + (A.rueck ? Math.PI : 0) - f.w); q.w = norm(f.w + Math.max(-WEICH.dreh * 0.05, Math.min(WEICH.dreh * 0.05, dw))); A.dreht = Math.abs(dw) > WEICH.ab; }
    f.x = q.x; f.z = q.z; f.w = q.w; f.v = (K.ist ?? K.v) * (A?.rueck ? -1 : 1); f.lenk = 0;
    if (!f.kz?.ziel) f.turm = norm(f.turm + Math.max(-DREH * 0.05, Math.min(DREH * 0.05, norm(f.w - f.turm))));   // ohne Ziel: Turm nach vorn
    if (K.v > 0.5) {
      const fahr = this.raum.fahr, k = this.raum.welt.kollision;
      if (KETTE[f.art]) for (const a of weicheUnter(k, f.art, f.k, f.x, f.z, f.w)) { const g = fahr.liste[a.k]; if (g && !g.kolonne && !g.insassen.length && !(K.seite === SEITE.BW && g.hinterland?.art === 'sperre')) fahr.plattmachen(g, 0); }   // 0.99.131 die eigene Sperre wird geräumt, nicht überrollt
      const ux = Math.sin(f.w), uz = Math.cos(f.w), kv = f.kv ?? 0;
      this.raum.zerst?.walzen(f.x + ux * kv, f.z + uz * kv, ux, uz, (f.kl ?? f.l) / 2, f.b / 2, f.w, null, !!KETTE[f.art]);   // Bäume am Weg fallen
      zaunBruch(f, k, true); moebelBruch(f, k);   // 9.12. Gregor „Briefkästen, Schilder etc. muss ich alles umfahren können“ (Meldung: zerst.moebelMelden)   // 9.12. Gregor „BW-Panzervorstoß fährt keine Hecken oder Zäune um“: die Pose kommt von der Bahn, fahrSchritt (mit zaunBruch) läuft hier nicht – Zäune und Hecken unter der Wanne fallen (Meldung: fahren.mjs zaeuneMelden je Takt)
      this.ueberrollen(f, K, ux, uz, kv);
    }
  }

  // 0.99.62 genug eigene Soldaten (nicht gefangen, nicht aufgesessen) um das Führungsfahrzeug, um die Gegend zu sichern?
  gesichert(K, lead) {
    let n = 0; for (const z of this.raum.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.seite === K.seite && !z.reiter && Math.hypot(z.x - lead.x, z.z - lead.z) < SICHERN.r && ++n >= SICHERN.min) return true;
    return false;
  }
  // 0.99.62 Nachschub für eine wartende Kolonne: ein Trupp kommt außer Sicht hinter ihr (eigene Seite der Linie) an und schließt zum Führungsfahrzeug auf
  nachschub(K, lead) {
    const r = this.raum, jetzt = r.zombies.zeit; if ((K.nachN ?? 0) >= NACHSCHUB.max || jetzt < (K.nachT ?? -1e9)) return false;
    K.nachT = jetzt + NACHSCHUB.takt;
    const f = r.gegner.front, k = r.welt.kollision, sg = K.seite === SEITE.BW ? -1 : 1, feinde = this.feinde(K.seite);
    if (!f) return false;
    for (let v = 0; v < 40; v++) {
      const hin = zufall(this.rnd, NACHSCHUB.hinten) + v * 4, o = frontPunkt(f, frontLage(f, lead) + sg * hin, frontQuer(f, lead) + (this.rnd() - 0.5) * (20 + v * 2));
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, 1) || (r.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0 || feinde.some(t => Math.hypot(t.x - o.x, t.z - o.z) < NACHSCHUB.frei)) continue;
      const vor = r.gegner.trupps.length, n = r.gegner.trupp(r.gegner.spieler(K.seite), NACHSCHUB.trupp, 0, false, false, K.seite, o); if (!n || r.gegner.trupps.length === vor) return false;
      const t = r.gegner.trupps.at(-1); t.punkt = lead; t.nachschubFuer = K.nr; K.nachN = (K.nachN ?? 0) + 1;   // folgt dem Fahrzeug (gegner.befehl: Ziel = t.punkt)
      if (K.seite === SEITE.BW) r.gegner.funk(`Panzer bei ${r.welt.meta ? pktText(lead.x, lead.z, rahmen(r.welt.meta)) : 'der Kolonne'}: Infanterie rückt nach.`, SEITE.N, { x: lead.x, z: lead.z });
      return true;
    }
    return false;
  }
  // 0.99.60 Gregor (a): Kolonnenfahrzeuge halten für Spieler zu Fuß nicht mehr an – wer in der Wanne steht, wird zur Seite geschoben,
  // die andere Seite ab ROLLEN.tempo zusätzlich überrollt (Schaden je m/s, höchstens alle ROLLEN.takt s)
  ueberrollen(f, K, ux, uz, kv) {
    const r = this.raum, k = r.welt.kollision, cx = f.x + ux * kv, cz = f.z + uz * kv, hl = (f.kl ?? f.l) / 2, hb = f.b / 2, weit = hl + 2;
    for (const [sid, l] of r.lauf) {
      if (l.fz != null || l.anBord || l.unten || (l.ebene ?? 0) !== 0 || Math.abs(l.x - cx) > weit || Math.abs(l.z - cz) > weit) continue;
      const dx = l.x - cx, dz = l.z - cz, lang = dx * ux + dz * uz, quer = dx * uz - dz * ux;
      if (Math.abs(lang) > hl + ROLLEN.rad || Math.abs(quer) > hb + ROLLEN.rad) continue;
      const s = quer >= 0 ? 1 : -1, weg = hb + ROLLEN.rad + 0.08 - Math.abs(quer);
      for (let i = 0; i < 4; i++) [l.x, l.z] = k.bewege(l.x, l.z, l.x + uz * s * weg / 4, l.z - ux * s * weg / 4, ROLLEN.rad, 0);
      l.queue && (l.queue.length = 0);
      if ((l.seite ?? SEITE.BW) !== K.seite && K.v > ROLLEN.tempo && !(l.rollT > r.zombies.zeit)) { l.rollT = r.zombies.zeit + ROLLEN.takt; r.spielerGetroffen?.(sid, K.v * ROLLEN.schaden, false, undefined, 'rumpf', `überrollt – ${FAHRNAME[f.art] ?? 'Panzer'}`); }
    }
    // 9.12. Gregor: „Ein Panzer hat einen eigenen BW-Soldaten totgefahren – das soll nur bei den N-Soldaten passieren“: Soldaten der eigenen Seite werden beiseitegeschoben
    // (sie weichen vorher selbst aus: gegner_ki.mjs ausweichen, die Kolonne wartet: blockiert), Soldaten der anderen Seite ab ROLLEN.tempo überrollt
    for (const z of r.zombies.liste.values()) {
      if (!z.soldat || z.tot || z.reiter || (z.ebene ?? 0) !== 0 || Math.abs(z.x - cx) > weit || Math.abs(z.z - cz) > weit) continue;
      const dx = z.x - cx, dz = z.z - cz, lang = dx * ux + dz * uz, quer = dx * uz - dz * ux;
      if (Math.abs(lang) > hl + ROLLEN.rad || Math.abs(quer) > hb + ROLLEN.rad) continue;
      if (z.seite !== K.seite && K.v > ROLLEN.tempo) { r.zombies.treffer(z, z.lp + 1, f.x, f.z, null); continue; }
      const s = quer >= 0 ? 1 : -1, weg = hb + ROLLEN.rad + 0.08 - Math.abs(quer);
      for (let i = 0; i < 4; i++) [z.x, z.z] = k.bewege(z.x, z.z, z.x + uz * s * weg / 4, z.z - ux * s * weg / 4, ROLLEN.rad, 0);
    }
  }
  // 0.99.60 Gregor (c): hat der Feind eine Panzerfaust/RPG (Spieler, Bot oder Soldat)? Nur von solchen hält ein vorrückender Panzer SPRUNG.nah Abstand
  panzerabwehr(t) {
    if (t.soldat) return !!GEGNER_WAFFEN[GEGNER[t.soldat.soldat]?.waffe]?.rakete && raketenUebrig(t.soldat);   // 10.12. verschossene Raketen zählen nicht
    const l = t.sid != null ? this.raum.lauf.get(t.sid) : t.inv ? t : null; if (!l) return false;
    return !!(l.w?.plaetze?.some(p => p && WAFFEN[p.art]?.rakete) || l.inv?.plaetze?.some(p => p && WAFFEN[p.id]?.rakete));
  }

  // Feinde der Seite `seite`: Spieler und Bots der anderen Seite (zu Fuß oder ihr Fahrzeug), Soldaten der anderen Seite
  feinde(seite) {
    const r = this.raum, aus = [];
    for (const [sid, l] of r.lauf) {
      if (l.unten || l.versteckt || l.suUnsichtbar || l.anBord || (l.seite ?? SEITE.BW) === seite) continue;   // 0.95.0 suUnsichtbar: Testmenü
      if (l.fz != null) { const g = r.fahr.liste[l.fz]; if (g) aus.push({ x: g.x, z: g.z, y: 1.2, fz: g, sid, gs: fahrzeugSicht(r.lauf, g) ?? l.geraetSicht }); continue; }
      if ((l.ebene ?? 0) !== 0) continue;
      aus.push({ x: l.x, z: l.z, y: l.hingelegt ? 0.3 : l.geduckt ? 0.9 : 1.2, liegt: !!l.hingelegt, geduckt: !!l.geduckt, sid, gs: l.geraetSicht });
    }
    for (const K of this.liste) if (K.seite !== seite) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K) aus.push({ x: g.x, z: g.z, y: 1.5, fz: g });   // 0.88.0 bemannte Fahrzeuge der anderen Seite
    if (seite === SEITE.N) for (const g of this.abgestellte()) if (!g.platt && g.x < 1e5 && !g.kolonne) aus.push({ x: g.x, z: g.z, y: 1.5, fz: g });
    const jetzt = r.zombies.zeit ?? 0;
    for (const z of r.zombies.liste.values()) {
      if (!z.soldat || z.tot || z.gefangen || z.seite === seite) continue;
      if ((z.ebene ?? 0) === 0 && !z.stellung) aus.push({ x: z.x, z: z.z, y: z.hingelegt ? 0.3 : 1, liegt: !!z.hingelegt, soldat: z });   // 0.85.5 nicht „z“: das überschrieb die Koordinate
      else if ((z.mfBis ?? -Infinity) + DROHT.verraten > jetzt) aus.push({ x: z.x, z: z.z, y: 1.3, soldat: z, deckung: true });   // 12.12. C: Schütze in Haus/Stellung, durch sein Mündungsfeuer verraten
    }
    return aus;
  }
  // 24.12. Gregor: „Die N-Panzer sind an einigen PzH in Kertsch vorbeigefahren, ohne sie zu bekämpfen“ – die Haubitzen, Lkw und der Skyranger des Stützpunkts sind keine Kolonne
  // und standen darum in keiner Feindliste, ebenso eine PzH nach ihrem Auftrag. Höchstens jede Sekunde neu gesucht (die Fahrzeugliste ist lang).
  abgestellte() {
    const jetzt = this.raum.zombies?.zeit ?? 0;
    if (!this.abgestellt || Math.abs(jetzt - this.abgestelltT) >= 1) { this.abgestelltT = jetzt; this.abgestellt = (this.raum.fahr?.liste ?? []).filter(g => (g.stuetz || (g.art === 'pzh' && g.nr !== undefined && !g.auftragPool)) && !g.platt && g.x < 1e5 && !g.insassen?.length); }
    return this.abgestellt;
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
  // 11.12. this.sichtM: eigene Sichtweite des Raums (Schießstand: STAND_SICHT), sonst KOLONNE.sicht – gilt auch für die Reichweite der Bordwaffen (schuss)
  // 0.99.153 Paket K: nie weiter als die Weltsicht (Nacht, Regen, Nebel) und als das Gerät des Ziels zeichnet (t.gs); laufend = schon bekämpftes Ziel (× VERFOLGEN)
  sieht(g, t, laufend = false) {
    const r = this.raum, d = Math.hypot(t.x - g.x, t.z - g.z);
    // 12.12. C: Schützen in Häusern/Stellungen (t.deckung) verraten sich durch ihr Mündungsfeuer – Mauern und Sandsäcke verdecken das nicht
    return d < Math.min((this.sichtM ?? KOLONNE.sicht) * (t.liegt ? KOLONNE.liegt : 1), kampfGrenze(r.zeit?.weltSicht?.(), t.gs, laufend)) && (t.deckung
      ? !r.nebelSperrt?.(g.x, g.z, t.x, t.z) && !r.welt.gelaende?.kuppeZwischen?.(g, g.soldat ? AUGE.steht : AUGE.fahrzeug, t, AUGE.steht)
      : blickFrei(r, g, t, g.soldat ? AUGE.steht : AUGE.fahrzeug, t.fz ? AUGE.fahrzeug : augeHoch(t)));   // 21.12. gemeinsame Sichtregel (sicht.mjs)   // 0.99.117 nicht durch Hügel (Fahrzeuge: Optik 2,4 m hoch)
  }

  denken(K, dt) {
    const r = this.raum, leben = K.glieder.filter(g => !g.platt && g.kolonne?.K === K);
    if (!leben.length) { if (!K.spaeter?.length) this.liste.splice(this.liste.indexOf(K), 1); else for (const e of [...K.spaeter]) if ((e.t -= dt) <= 0) { e.fn(); K.spaeter.splice(K.spaeter.indexOf(e), 1); } return; }
    const feinde = this.feinde(K.seite);
    if (K.phase === 'fahrt') {
      const kaputt = leben.length < K.glieder.length, lead = K.glieder[0], nah = Math.min(Infinity, ...feinde.map(t => Math.hypot(t.x - lead.x, t.z - lead.z)));
      const gesehen = leben.some(g => feinde.some(t => this.sieht(g, t)));
      const hin = K.durch > 0 || K.raeumt ? null : this.voraus(K, lead, dt), blockiert = !K.raeumt && (!(K.durch > 0) && this.blockiert(K, lead) || (!!hin && hin.gap <= ABST.halt));   // 23.12. K.raeumt: der Büffel räumt gerade ein Wrack (server/strassenraeumer.mjs), der Panzer hält
      if (K.raeumt) { K.eng = K.schieb = null; K.durch = 0; } else this.aufloesen(K, lead, hin, dt);
      K.steht = blockiert || K.eng ? K.steht + dt : 0;
      K.sperre = K.seite === SEITE.BW && !!this.raum.hinterland?.imWeg(lead.x + Math.sin(lead.w) * (lead.l / 2 + 3), lead.z + Math.cos(lead.w) * (lead.l / 2 + 3));   // 0.99.131 kurz warten, bis die Polizei den Wagen weggefahren hat
      const springt = K.sprungBis > K.s; if (!springt) K.sprungBis = undefined;
      if (kaputt && springt) { this.aufteilen(K); if (K.glieder[0] !== lead) return; }
      const droht = leben.some(g => g.kz?.droht);   // 12.12. A: beschossen – halten und kämpfen; im Sprung schießt das beschossene Fahrzeug in der Fahrt zurück
      if (droht && springt) for (const g of leben) if (g.kz?.droht && BORD[g.art]) this.bordwaffe(K, g, feinde, dt);
      if ((kaputt && !springt) || (gesehen && !springt) || (droht && !springt) || (!K.vorruecken && nah < KOLONNE.halt) || K.s >= K.bahn.lang - 1 || K.steht > KOLONNE.steht) K.phase = 'halt';
      else { const T = K.raeumt || (K.weich?.bahn === K.bahn && K.weich.dreht) ? 0 : (K.tempo ?? KOLONNE.tempo) * (hin ? Math.max(0, Math.min(1, (hin.gap - ABST.halt) / (ABST.fahrt - ABST.halt))) : 1); K.v = blockiert || K.sperre ? Math.max(0, K.v - 6 * dt) : K.v > T ? Math.max(T, K.v - 4 * dt) : Math.min(T, K.v + 1.5 * dt);   // 0.97.0 K.tempo: Vorstoß mit Infanterie fährt langsam, 0 = wartet
      if (K.schieb) K.v = Math.min(K.v, SCHIEBEN.tempo);   // 19.12. ein Wrack schiebt man im Schritttempo
      if (!this.vorschub(K, K.v * dt)) K.v = 0; }
    }
    if (K.phase === 'halt') {
      K.v = Math.max(0, K.v - 4 * dt); if (!this.vorschub(K, K.v * dt)) K.v = 0;
      if (!K.v) { if (!K.abgesessen && !K.wechsel) this.absitzen(K, leben); K.wechsel = false; K.phase = 'kampf'; K.ruhe = 0; }
    }
    if (K.phase === 'kampf' && K.feuerschutz && !K.geteilt) {   // 0.89.0 Gegenstoß: der Kampfpanzer stößt allein vor, der Schützenpanzer bleibt und gibt Feuerschutz
      K.geteilt = true;
      for (const g of leben.slice(0, -1)) { g.kolonne = null; const E = this.bemannen(g, K.seite); if (E) { E.vorstoss = !!K.vorstoss; this.vorruecken(E, g, feinde); } }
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
      const gefecht = this.raum.einst.spielart === 'gefecht';
      if (K.einzel && (K.vorstoss || gefecht) && !K.bleibt) {   // 0.99.40 Feuer und Bewegung; 0.99.62 im Gefecht jedes Einzelfahrzeug (Vorstoß, Gegenstoß), nur mit genug Infanterie
        K.kampfT = (K.kampfT ?? 0) + dt; const haltS = K.haltS ??= zufall(this.rnd, SPRUNG.halt);
        if (K.kampfT > haltS && K.ruhe <= ruheS && !this.gesichert(K, leben[0])) { this.nachschub(K, leben[0]); K.kampfT = haltS - 2; }   // 0.99.62 zu wenig eigene Soldaten: warten, Nachschub
        else if ((K.kampfT > haltS || K.ruhe > ruheS) && this.vorruecken(K, leben[0], feinde, SPRUNG.nah)) { K.sprungBis = zufall(this.rnd, SPRUNG.weit); K.kampfT = 0; K.haltS = undefined; K.ruhe = 0; K.steht = 0; K.ruheS = undefined; }
        else if (K.kampfT > haltS) K.kampfT = haltS - 2;   // kein Weg: in 2 s wieder versuchen
      } else if (gefecht && !K.einzel && !K.bleibt && K.s < K.bahn.lang - 10) {   // 0.99.62 Kolonne im Gefecht: Feuer und Bewegung auf ihrer Route
        K.kampfT = (K.kampfT ?? 0) + dt; const haltS = K.haltS ??= zufall(this.rnd, SPRUNG.halt);
        if (K.kampfT > haltS || K.ruhe > ruheS) {
          if (K.ruhe <= ruheS && !this.gesichert(K, leben[0])) { this.nachschub(K, leben[0]); K.kampfT = haltS - 2; }   // im Feuer sichern; niemand zu sehen: weiter wie bisher
          else { this.aufteilen(K); K.phase = 'fahrt'; K.vorruecken = true; K.sprungBis = K.s + zufall(this.rnd, SPRUNG.weit); K.kampfT = 0; K.haltS = undefined; K.ruhe = 0; K.steht = 0; K.ruheS = undefined; }
        }
      } else if (K.einzel) { if (K.ruhe > ruheS && !K.bleibt && this.vorruecken(K, leben[0], feinde)) { K.ruhe = 0; K.steht = 0; K.ruheS = undefined; } }
      else if (K.ruhe > ruheS && leben.length === K.glieder.length && K.s < K.bahn.lang - 10) { K.phase = 'fahrt'; K.vorruecken = true; K.ruhe = 0; K.steht = 0; K.ruheS = undefined; }   // niemand zu sehen: weiter vor
    }
    for (const e of K.spaeter ?? []) if ((e.t -= dt) <= 0) { e.fn(); K.spaeter.splice(K.spaeter.indexOf(e), 1); }
  }
  // 0.98.3 Fahrzeug voraus (andere Kolonnen, Einzelfahrzeuge, Postenpanzer, Wracks) auf der Bahn der Kolonne: { o, gap (m zwischen den Hüllen), d (Bahnstrecke), steht } oder null; höchstens alle ABST.takt s
  voraus(K, lead, dt) {
    if ((K.hinT = (K.hinT ?? 0) - dt) > 0) return K.hin ?? null;
    K.hinT = ABST.takt; K.hin = null;
    const fahr = this.raum.fahr, bahn = K.bahn; if (!bahn || !fahr) return null;
    const mein = new Set(K.glieder.filter(g => !g.platt)), halb = lead.b / 2 + 0.8, kand = fahr.liste.filter(o => !mein.has(o) && o !== K.ohne && !mein.has(o.gezogenVon) && o.x < 1e5 && !o.zivil && imWeg(o, !!KETTE[lead.art]));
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
  // 16.12. Kolonne um ds m vorrücken – nur, wenn dabei kein Glied (nicht nur das erste) in ein anderes Militärfahrzeug oder ein Wrack fährt. → false: sie muss stehen bleiben (K.eng)
  vorschub(K, ds) {
    if (!(ds > 0)) return true;
    // 23.12. Gregor („der N-Panzer fährt mitten durch die Wracks“): Beim Schieben war 30 m lang die Erkennung für die ganze Kolonne aus – nur das eine Wrack wich, durch alle
    // weiteren fuhr sie hindurch. Jetzt schiebt jedes Glied alles Schiebbare; vor einem heilen Panzer endet das Schieben.
    if (K.schieb && (K.eng = this.engstelle(K, true))) { K.schieb = null; K.durch = 0; return false; }
    if (K.durch > 0) { K.durch -= ds; K.eng = null; } else if ((K.eng = this.engstelle(K))) return false;
    K.s = Math.min(K.bahn.lang, K.s + ds);
    if (K.durch > 0 || K.schieb) this.schieben(K, ds);
    return true;
  }
  engstelle(K, nurFeste = false) {   // nurFeste: nur, was sich nicht wegschieben lässt
    const alle = this.raum.fahr?.liste; if (!alle) return null;
    for (const [i, g] of K.glieder.entries()) {
      if (g.platt || g.kolonne?.K !== K || K.s <= i * KOLONNE.abstand) continue;
      let nah = null; for (const o of alle) if (o !== g && o !== K.ohne && o.gezogenVon !== g && Math.abs(o.x - g.x) < 14 && Math.abs(o.z - g.z) < 14 && !o.zivil && imWeg(o, !!KETTE[g.art]) && (o.kolonne?.K !== K || o.platt) && !(nurFeste && schiebtWeg(K, o))) (nah ??= []).push(o);
      if (nah) for (const d of [0.6, 2]) {
        const s = Math.min(K.bahn.lang, K.s - i * KOLONNE.abstand + d), [x, z] = bahnPunkt(K.bahn, s), w = bahnWinkel(K.bahn, s);
        for (const o of nah) if (huellenNah(x, z, w, g, o, ABST.luft) && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - g.x, o.z - g.z)) return { o, i, d: d - i * KOLONNE.abstand, gap: 0, steht: true };   // wer schon darin steckt, darf heraus
      }
    }
    return null;
  }
  // Hindernis voraus: entgegenkommende Fahrzeuge → beide nach rechts; stehende → der andere fährt an den Rand, sonst daran vorbei. Geht ABST.geduld s lang gar nichts, fährt sie eben durch
  // (wie der Unimog, Gregor 13.12.: „wenn es nicht geht, dann eben doch durchfahren“) – sonst stünde die Kolonne für immer
  aufloesen(K, lead, hin, dt) {
    const eng = K.eng ?? (hin?.steht && hin.gap <= ABST.halt + 2 ? hin : null), F = hin && !hin.steht ? hin.o.kolonne?.K : null;
    if (F && F !== K.begegnet && Math.cos(hin.o.w - lead.w) < -0.3) { K.begegnet = F; this.vorbei(K, lead, hin, [ABST.rechts, 3.6, 4.8], F); }
    if (!eng) { K.warte = 0; K.engT = Math.max(0, (K.engT ?? 0) - dt); if (!K.engT) K.versuche = 0; return; }
    K.warte = (K.warte ?? 0) + dt; K.engT = (K.engT ?? 0) + dt;
    if (schiebbar(eng.o) && K.engT > SCHIEBEN.ab && !K.schieb) { K.schieb = { o: eng.o }; K.durch = ABST.durch; K.engT = 0; K.warte = 0; K.eng = null; K.versuche = 0; return; }   // 19.12. Wrack: wegschieben
    if (K.engT > ABST.geduld && this.schiebbarHeil(K, eng.o)) { K.schieb = { o: eng.o }; K.durch = ABST.durch; K.engT = 0; K.warte = 0; K.eng = null; K.versuche = 0; return; }   // 25.12. heiles Fahrzeug ohne Ausweg: sichtbar zur Seite drücken statt hindurch
    if (K.engT > ABST.geduld) { K.durch = ABST.durch; K.engT = 0; K.warte = 0; K.eng = null; K.versuche = 0; return; }
    if (K.warte >= ABST.warte && (K.versuche ?? 0) < 4) { K.warte = 0; K.versuche = (K.versuche ?? 0) + 1; if (this.raeumen(K, lead, eng)) K.eng = null; }
  }
  // heiles Militärfahrzeug, das nicht weiterkommt: ohne Spieler, ohne eigene Kolonne (Einzelfahrzeug oder leer), steht
  schiebbarHeil(K, o) {
    const F = o?.kolonne?.K; if (!o || o.platt || o.zivil || o.insassen?.length || F === K || (F && !F.einzel) || Math.abs(F?.v ?? 0) > 0.2) return false;
    if (F) Object.assign(F, { bahn: null, weich: null, s: 0, v: 0, phase: 'kampf' });   // sonst setzt seine alte Bahn es wieder zurück
    return true;
  }
  // die Bahn ein Stück seitlich versetzen (+q = rechts) und danach auf die alte zurück; F: entgegenkommende Kolonne (so lang bleibt man drüben). → false: kein Platz
  vorbei(K, lead, hin, spuren, F = null) {
    const r = this.raum, bahn = K.bahn, o = hin.o, b = Math.max(...K.glieder.filter(g => !g.platt).map(g => g.b)), P = pruefer(r.welt, lead.art), rampe = Math.max(5, Math.min(14, hin.gap - 1)), s0 = K.s + 1.5;
    const s1 = Math.min(bahn.lang, K.s + hin.d + (F ? F.glieder.length * KOLONNE.abstand * 0.6 + 12 : (o.kl ?? o.l) + (lead.kl ?? lead.l) / 2 + 3)), s2 = Math.min(bahn.lang, s1 + 14); if (s2 - s0 < 8) return false;
    const andere = r.fahr.liste.filter(g => g.x < 1e5 && !g.zivil && !K.glieder.includes(g) && (!F || g.kolonne?.K !== F) && imWeg(g, !!KETTE[lead.art]) && Math.hypot(g.x - lead.x, g.z - lead.z) < s2 - K.s + 20), glatt = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    spur: for (const q of spuren) {
      const neu = [];
      for (let s = s0; s <= s2; s += 2) {
        const [x, z] = bahnPunkt(bahn, s), w = bahnWinkel(bahn, s), v = q * Math.min(glatt((s - s0) / rampe), s2 < bahn.lang ? glatt((s2 - s) / 14) : 1), px = x + Math.cos(w) * v, pz = z - Math.sin(w) * v;
        if ((Math.abs(v) > 0.8 && Math.hypot(px - lead.x, pz - lead.z) > (lead.kl ?? lead.l) / 2 + b / 2 + 1 && !P.frei(px, pz, b / 2 + 0.3)) || andere.some(g => abstandZurHuelle(g, px, pz) < b / 2 + 0.4)) continue spur;
        neu.push([px, pz]);
      }
      this.neueBahn(K, [...neu, ...(s2 < bahn.lang - 3 ? bahnStueck(bahn, s2 + 2 > bahn.lang ? bahn.lang : s2 + 1, bahn.lang) : [])], s0); return true;
    }
    return false;
  }
  // 19.12. Die Fahrzeuge drücken Wracks vor sich her und zur Seite, auf der sie schon liegen, bis die Bahn frei ist (dann wieder normal: K.durch = 0)
  // 23.12. alle Glieder, alle Wracks im Weg (vorher nur das vordere Fahrzeug und das erste Wrack); wer schon in der Wanne steckt, weicht schneller
  schieben(K, ds) {
    const S = K.schieb, fahr = this.raum.fahr; if (!fahr || !K.bahn) { K.schieb = null; return; }
    let kontakt = false;
    for (const [i, g] of K.glieder.entries()) {
      if (g.platt || g.kolonne?.K !== K || K.s <= i * KOLONNE.abstand) continue;
      const sg0 = K.s - i * KOLONNE.abstand, lage = d => { const s = Math.min(K.bahn.lang, sg0 + d), [x, z] = bahnPunkt(K.bahn, s); return [x, z, bahnWinkel(K.bahn, s)]; }, jetzt = lage(0), gleich = lage(0.6), bald = lage(2.5);
      for (const o of fahr.liste) {
        if (o === g || o === K.ohne || o.gezogenVon === g || Math.abs(o.x - g.x) > 14 || Math.abs(o.z - g.z) > 14 || !schiebtWeg(K, o) || !imWeg(o, !!KETTE[g.art])) continue;
        if (!huellenNah(...gleich, g, o, ABST.luft) && !huellenNah(...bald, g, o, ABST.luft)) continue;
        kontakt = true;
        for (let n = 0; n < 3; n++) {
          const nah = huellenNah(...gleich, g, o, 0); if (n && !nah) break;
          const [x, z, w] = jetzt, q = (o.x - x) * Math.cos(w) - (o.z - z) * Math.sin(w), sg = q < 0 ? -1 : 1, vor = n ? 0 : ds * (nah ? 1 : SCHIEBEN.vor), seit = sg * ds * SCHIEBEN.seit;
          fahr.wrackSchieben?.(o, o.x + Math.sin(w) * vor + Math.cos(w) * seit, o.z + Math.cos(w) * vor - Math.sin(w) * seit, o.w + sg * ds * 0.04);
        }
        if ((K.laerm = (K.laerm ?? 0) - ds) <= 0) { K.laerm = SCHIEBEN.laerm * 1.5; this.raum.broadcast('fzc', [o.k, 1, Math.round(o.x * 100), Math.round(o.z * 100)]); }   // Blechkrach, Staub und Funken (client/fahrklient.mjs crashEreignis)
      }
    }
    if (kontakt && S) S.dran = true;
    if (kontakt) { K.durch = Math.max(K.durch ?? 0, 5); return; }   // solange etwas im Weg liegt, weiterschieben
    const o = S?.o, lead = K.glieder[0];
    if (S && (!o || o.x > 1e5 || !(K.durch > 0) || (S.dran && Math.hypot(o.x - lead.x, o.z - lead.z) > (lead.kl ?? lead.l) + (o.kl ?? o.l)))) { K.schieb = null; K.durch = 0; }   // frei: wieder auf Hindernisse achten; S.dran: erst heranfahren (vorher brach das Schieben bei großem Abstand sofort ab, die Kolonne stand für immer)
  }
  // Wracks gehören nicht mehr zur Kolonne: Was hinter einem Wrack fährt, wird eine eigene Kolonne und weicht ihm aus (sonst führen die hinteren mitten hindurch). Niemand springt dabei nach vorn
  aufteilen(K) {
    const teile = []; let teil = null;
    for (const [i, g] of K.glieder.entries()) { if (g.platt || g.kolonne?.K !== K) { if (g.kolonne?.K === K) { g.kolonne = null; g.kz = null; } teil = null; } else { if (!teil) teile.push(teil = { i, g: [] }); teil.g.push(g); } }
    if (!teile.length || (teile.length === 1 && teile[0].g.length === K.glieder.length)) return;
    const s = K.s; for (const [n, t] of teile.entries()) {
      const Q = n ? { ...K, nr: ++this.nr, spaeter: [], hin: null, eng: null } : K; Object.assign(Q, { glieder: t.g, s: Math.max(0, s - t.i * KOLONNE.abstand) });
      t.g.forEach((g, i) => { g.kolonne = { K: Q, i }; }); if (n) { this.liste.push(Q); Q.sprungBis = Q.s + zufall(this.rnd, SPRUNG.weit); Q.phase = 'fahrt'; Q.vorruecken = true; Q.kampfT = 0; Q.haltS = undefined; Q.ruhe = 0; Q.ruheS = undefined; Q.steht = 0; }
    }
  }
  // ab der Bahnstelle s0 (≥ K.s) auf den Punkten weiter; dahinter bleibt die Spur für die folgenden Fahrzeuge, wie sie war
  neueBahn(K, punkte, s0 = K.s) {
    const von = Math.max(0, K.s - (K.glieder.length - 1) * KOLONNE.abstand - 2), tail = bahnStueck(K.bahn, von, s0); let sNeu = -(s0 - K.s);
    for (let i = 1; i < tail.length; i++) sNeu += Math.hypot(tail[i][0] - tail[i - 1][0], tail[i][1] - tail[i - 1][1]);
    K.bahn = bahnVon([...tail, ...punkte]); K.s = Math.max(0, Math.min(K.bahn.lang, sNeu)); K.steht = 0; K.hin = null; K.hinT = 0; K.umfahrt = (K.umfahrt ?? 0) + 1;
  }
  // 0.98.3 stehendes Hindernis auf der Bahn: ein eigenes Einzelfahrzeug fährt an den Straßenrand (≥ ABST.seite m neben die Bahn); sonst (fremde Seite, Wrack, Spielerfahrzeug) fährt die Kolonne herum
  raeumen(K, lead, hin) {
    const o = hin.o, F = o.kolonne?.K;
    if (!o.platt && !o.insassen?.length && zielSeite(o.art) === K.seite && (!F || F.einzel) && this.ausweichen(K, lead, hin)) return true;
    if (hin.i) return false;   // ein hinteres Fahrzeug hängt fest: die Bahn vorn zu ändern hilft nicht
    return this.vorbei(K, lead, hin, [2.6, -2.6, 3.6, -3.6, 4.8, -4.8, 6, -6]) || this.umfahren(K, lead, hin);
  }
  ausweichen(K, lead, hin) {
    const o = hin.o, r = this.raum, bahn = K.bahn, sH = Math.min(bahn.lang, K.s + hin.d), [bx, bz] = bahnPunkt(bahn, sH), w = bahnWinkel(bahn, sH), nx = Math.cos(w), nz = -Math.sin(w);
    const P = pruefer(r.welt, o.art), von = Math.max(0, K.s - (K.glieder.length - 1) * KOLONNE.abstand - 15), hw = o.b / 2;
    for (const dist of [8, 11, 15, 20]) for (const sg of [1, -1]) {
      const cx = bx + sg * nx * dist, cz = bz + sg * nz * dist;
      if (abstandZurBahn(bahn, von, sH + 70, cx, cz) < ABST.seite + hw || !P.frei(cx, cz, hw + 1)) continue;
      const weg = gelaendeWeg(r.welt, o.art, { x: o.x, z: o.z }, { x: cx, z: cz }, { max: 1500, scheiben: [{ x: lead.x, z: lead.z, r: lead.b / 2 + 1 }] }); if (!weg || weg.lang > 90) continue;
      const w0 = bahnWinkel(weg, 0), zuerst = Math.cos(w0 - o.w) < 0, rueck = [zuerst, !zuerst].find(rw => this.ausfahrtFrei(K, o, weg, rw)); if (rueck === undefined) continue;   // 25.12. auf dem ganzen Weg kein Fahrzeug der Kolonne in der Wanne
      const Ko = o.kolonne?.K ?? this.bemannen(o, zielSeite(o.art)); if (!Ko) return false;
      const bleibt = Ko.bleibt; Object.assign(Ko, { bahn: weg, weich: { bahn: weg, rueck, dreht: true }, s: 0, v: 0, phase: 'fahrt', tempo: WEICH.tempo, bleibt: true, abgesessen: true, ziel: null, steht: 0, vorruecken: true, eng: null, engT: 0, durch: 0, schieb: null });
      (Ko.spaeter ??= []).push({ t: 45, fn: () => { Ko.bleibt = bleibt ?? false; } }); return true;
    }
    return false;
  }
  // 25.12. kommt o auf dem Weg beiseite (erst drehen, dann fahren; dieselbe Bewegung wie in fahre) an allen Fahrzeugen der Kolonne vorbei?
  ausfahrtFrei(K, o, weg, rueck) {
    const L = K.glieder.filter(g => !g.platt), dazu = rueck ? Math.PI : 0, frei = (x, z, w) => L.every(g => !huellenNah(x, z, w, o, g, WEICH.luft));
    const d0 = norm(bahnWinkel(weg, 0) + dazu - o.w), n = Math.ceil(Math.abs(d0) / 0.15);
    for (let i = 1; i <= n; i++) if (!frei(o.x, o.z, o.w + d0 * i / n)) return false;
    for (let s = 1; s < weg.lang + 1; s += 1) { const [x, z] = bahnPunkt(weg, Math.min(s, weg.lang)); if (!frei(x, z, bahnWinkel(weg, Math.min(s, weg.lang)) + dazu)) return false; }
    return true;
  }
  // die Kolonne fährt um das Hindernis herum und kehrt auf ihre Bahn zurück (Bahn wird umgebaut, die Glieder behalten ihre Plätze dahinter)
  umfahren(K, lead, hin) {
    const r = this.raum, o = hin.o, bahn = K.bahn, rO = Math.hypot((o.kl ?? o.l) / 2, o.b / 2) + lead.b / 2 + 1.5, sH = K.s + hin.d;
    for (const extra of [rO + 12, rO + 30, rO + 60]) {
      const sj = Math.min(bahn.lang, sH + extra), [jx, jz] = bahnPunkt(bahn, sj);
      const weg = gelaendeWeg(r.welt, lead.art, { x: lead.x, z: lead.z }, { x: jx, z: jz }, { max: 3500, scheiben: [{ x: o.x, z: o.z, r: rO }] }); if (!weg) continue;
      this.neueBahn(K, [...weg.p.slice(1), ...(sj < bahn.lang - 3 ? bahnStueck(bahn, sj, bahn.lang).slice(1) : [])]);
      return true;
    }
    return false;
  }
  // steht vor dem ersten Fahrzeug ein Panzer oder ein Wrack, das nicht plattzuwalzen ist? (0.99.60: Spieler zu Fuß nicht mehr – sie werden beiseitegeschoben/überrollt)
  blockiert(K, lead) {
    const r = this.raum, ux = Math.sin(lead.w), uz = Math.cos(lead.w), vx = lead.x + ux * (lead.l / 2 + 3), vz = lead.z + uz * (lead.l / 2 + 3);
    for (const g of r.fahr.aktiv) if (!g.kolonne && (g.klasse === 'panzer' || g.nr !== undefined) && abstandZurHuelle(g, vx, vz) < 1.5) return true;
    return this.eigeneVorne(K);
  }
  // 9.12. Gregor „Die BW-Panzer warten, die Soldaten weichen aus“: steht ein Soldat der eigenen Seite bis WARTE.vor m vor einem fahrenden Glied (quer in der Wannenbreite), hält die Kolonne
  eigeneVorne(K) {
    const L = (K?.glieder ?? []).filter(g => g && !g.platt); if (!L.length) return false;
    for (const z of this.raum.zombies.liste.values()) {
      if (!z.soldat || z.tot || z.seite !== K.seite || (z.ebene ?? 0) !== 0) continue;
      for (const g of L) {
        const ux = Math.sin(g.w), uz = Math.cos(g.w), kv = g.kv ?? 0, dx = z.x - (g.x + ux * kv), dz = z.z - (g.z + uz * kv), lang = dx * ux + dz * uz - (g.kl ?? g.l) / 2, quer = Math.abs(dx * uz - dz * ux);
        if (lang > -0.5 && lang < WARTE.vor && quer < g.b / 2 + WARTE.quer) return true;
      }
    }
    return false;
  }
  // 9.12. Totwinkel: das Rohr senkt sich höchstens ROHR_UNTEN – ein Ziel tiefer als das (meist näher als 10–15 m am Fahrzeug) kann die Bordwaffe nicht treffen
  imTotwinkel(g, B, t) { const flach = Math.hypot(t.x - g.x, t.z - g.z) - B.rohr; return flach < 1 || Math.atan2(this.boden(t.x, t.z) + t.y - (this.boden(g.x, g.z) + B.hoch), flach) < ROHR_UNTEN - 0.02; }
  // Infanterie sitzt hinter ihren Fahrzeugen ab und greift als Trupp an
  absitzen(K, leben) {
    K.abgesessen = true;
    const r = this.raum, k = r.welt.kollision;
    for (const g of leben) {
      const n = ABSITZEN[g.art]; if (!n) continue;
      if (KLAPPE_ROT.has(g.art)) r.broadcast('klappe', [Math.round(g.x * 100), Math.round(g.z * 100)]);   // 13.12. rotes Innenlicht bei offener Heckklappe (client/spiel.mjs lampenAktualisieren)
      for (const [lang, quer] of [[-(g.l / 2 + 2), 0], [0, g.b / 2 + 2], [0, -(g.b / 2 + 2)], [-(g.l / 2 + 5), 0]]) {
        const [x, z] = lokalZuWelt(g, lang, quer); if (k.blockiert(x, z, 0.8) || (r.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
        r.gegner.trupp(r.gegner.spieler(K.seite), n, 0, false, false, K.seite, { x, z }); break;
      }
    }
  }
  // Turm auf das nächste sichtbare Ziel drehen und feuern; true = hat ein Ziel
  // 12.12. A/B/C/E: wer uns beschossen hat, zuerst (VORRANG.droht), dann Panzerabwehrschützen (VORRANG.pzabw), Fahrzeuge (0,7); ohne Sicht auf den Schützen
  // wird seine letzte Stelle niedergehalten (DROHT.nieder). Kampfpanzer: Kanone auf lohnende Ziele, sonst Koax-MG (KOAX, eigene Ladezeit).
  bordwaffe(K, g, feinde, dt) {
    if (g.platt) return false;
    const B = BORD[g.art], M = KOAX[g.art], kz = g.kz ??= { lade: zufall(this.rnd, B.pause) * 0.6, ziel: null, suchT: 0, stoss: B.stoss ?? 1 };
    let D = kz.droht ?? null, dz = null;
    if (kz.sperr && (kz.sperr.rest -= dt) <= 0) kz.sperr = null; if (kz.wechselT > 0) kz.wechselT -= dt;
    if (D) { D.rest -= dt; D.schreck -= dt; dz = D.rest > 0 ? this.drohZiel(D) : null; if (!dz) D = kz.droht = null; }
    if (M) { kz.mgLade = (kz.mgLade ?? zufall(this.rnd, M.pause) * 0.5) - dt; kz.mgStoss ??= M.stoss; }
    if ((kz.suchT -= dt) <= 0) {
      kz.suchT = SUCH_TAKT; let best = null, bd = Infinity;
      for (const t of dz ? [dz, ...feinde] : feinde) {
        if (kz.sperr && gleichesZiel(kz.sperr.ziel, t)) continue;   // 24.12. Schusslinie verbaut, vorerst ein anderes Ziel
        const d0 = Math.hypot(t.x - g.x, t.z - g.z), istD = !!dz && (t === dz || gleichesZiel(dz, t)), pz = !istD && d0 < VORRANG.pzabwWeit && this.panzerabwehr(t);
        const stumpf = !!t.fz && B.waffe === 'mk' && !!PANZERUNG[t.fz.art] && mkAnzahl(t.fz.art, g.art, true) === Infinity;   // 25.12. Marder gegen Kampfpanzer: wirkungslos, darum erst nach allen anderen
        const d = d0 * (stumpf ? 4 : t.fz ? 0.7 : 1) * (istD ? VORRANG.droht : pz ? VORRANG.pzabw : 1);   // Fahrzeuge zuerst; 12.12. C: Bedrohung und Panzerabwehr vor allem anderen
        if (d >= bd || (B.waffe === 'kanone' && !M && !istD && !pz && !t.deckung && !lohnt(t, feinde))) continue;
        if (this.imTotwinkel(g, B, t) || !this.sieht(g, t, gleichesZiel(kz.ziel, t)) || this.eigeneImWeg(K, g, t)) continue;   // 9.12. nicht im Totwinkel
        bd = d; best = t; if (istD) { D.x = t.x; D.z = t.z; D.nieder = DROHT.nieder; }   // gesehen: Stelle merken, Niederhalten beginnt von vorn
      }
      kz.ziel = best;
      if (!best && D && D.nieder > 0) { const p = { x: D.x, z: D.z, y: 1.2, punkt: true, deckung: true }; if (!this.imTotwinkel(g, B, p) && !this.eigeneImWeg(K, g, p)) kz.ziel = p; }   // A: letzte Stelle niederhalten
    }
    const t = kz.ziel, blick = t ?? (D ? { x: D.x, z: D.z, y: 1.2 } : null); if (!blick) return false;
    const soll = Math.atan2(blick.x - g.x, blick.z - g.z), diff = norm(soll - g.turm);
    g.turm = norm(g.turm + Math.max(-DREH * dt, Math.min(DREH * dt, diff)));
    const y0 = this.boden(g.x, g.z), ty = this.boden(blick.x, blick.z) + blick.y, flach = Math.max(1, Math.hypot(blick.x - g.x, blick.z - g.z) - B.rohr);
    g.rohr = Math.max(ROHR_UNTEN, Math.min(0.35, Math.atan2(ty - (y0 + B.hoch), flach)));
    if (!t) return true;   // A: Turm schwenkt schon auf den Schützen, Ziel noch nicht erfasst
    if (this.imTotwinkel(g, B, t)) { kz.ziel = null; kz.suchT = 0; return true; }   // 9.12. ins Totwinkel gerutscht: anderes Ziel
    if (t.punkt && D) D.nieder -= dt;
    const kanone = !M || t.fz || t.deckung || t.punkt || (dz && gleichesZiel(dz, t)) || this.panzerabwehr(t) || lohnt(t, feinde);
    kz.lade -= dt;
    if ((D && D.schreck > 0) || Math.abs(diff) > ZIELEN) return true;   // A: erst der Schreck, dann der Schuss
    if (kanone ? kz.lade > 0 : kz.mgLade > 0) return true;
    if (this.eigeneImWeg(K, g, t)) { kz.ziel = null; kz.suchT = SUCH_TAKT; return true; }   // 0.99.25 nicht durch eigene Fahrzeuge schießen
    if (kanone) {
      const b = this.schuss(K, g, B, t); kz.rohrT = this.raum.zombies?.zeit ?? 0;
      if (B.stoss && --kz.stoss > 0) kz.lade = B.takt; else { kz.stoss = B.stoss ?? 1; kz.lade = zufall(this.rnd, B.pause); }
      this.verbautPruefen(K, g, B, t, b);
    } else {
      const b = this.schuss(K, g, M, t); kz.mgT = this.raum.zombies?.zeit ?? 0;
      if (--kz.mgStoss > 0) kz.mgLade = M.takt; else { kz.mgStoss = M.stoss; kz.mgLade = zufall(this.rnd, M.pause); }
      this.verbautPruefen(K, g, M, t, b);
    }
    return true;
  }
  // 24.12. Schussbahn ohne Streuung von (x, z) auf t: frei, wenn nichts deutlich vor dem Ziel im Weg steht
  linieFrei(x, z, g, B, t) {
    const w = this.raum.welt, y0 = this.boden(x, z) + B.hoch, ziel = [t.x, this.boden(t.x, t.z) + t.y, t.z], a = Math.atan2(t.x - x, t.z - z), rohr = Math.atan2(ziel[1] - y0, Math.max(1, Math.hypot(t.x - x, t.z - z)));
    const m = [x + Math.sin(a) * B.rohr, y0 + Math.sin(rohr) * B.rohr, z + Math.cos(a) * B.rohr], v = ziel.map((c, i) => c - m[i]), L = Math.hypot(...v); if (L < 1) return true;
    const b = schussBahn({ m, d: v.map(c => c / L), reichweite: L, kollision: w.kollision, gelaende: w.gelaende, k: g.k, zaun: 'hart' });
    return b.art === 'luft' || Math.hypot(b.punkt[0] - t.x, b.punkt[2] - t.z) <= VERBAUT.nah + (t.fz ? 2 : 0);
  }
  verbautPruefen(K, g, B, t, b) {
    if (!b?.punkt || !g.kz) return; const kz = g.kz;
    if (Math.hypot(b.punkt[0] - t.x, b.punkt[2] - t.z) <= VERBAUT.nah) { kz.verbaut = 0; return; }
    if ((!['auto', 'haus', 'baum'].includes(b.art) && b.zaun === undefined) || this.linieFrei(g.x, g.z, g, B, t)) return;   // Streuung zählt nicht
    kz.verbaut = (kz.verbaut ?? 0) + 1; if (kz.verbaut < (B.stoss ? VERBAUT.schuss : 1)) return;
    kz.verbaut = 0; if (this.stellungswechsel(K, g, B, t)) return;
    kz.sperr = { ziel: t, rest: VERBAUT.sperre }; if (t.punkt && kz.droht) kz.droht.nieder = 0; kz.ziel = null; kz.suchT = 0;
  }
  // ein Stück vor oder seitlich an eine Stelle, von der das Ziel zu sehen und zu treffen ist; true = fährt. Vorstoß-Fahrzeuge führt server/vorruecken.mjs auf eigener Bahn – die lassen nur vom Ziel ab
  stellungswechsel(K, g, B, t) {
    if (!K.einzel || K.raeumt || this.raum.vorruecken?.liste?.some(v => v.fz === g) || !BEWEGLICH.has(g.art) || g.kz.wechselT > 0) return false;
    const r = this.raum, P = pruefer(r.welt, g.art), ux = Math.sin(g.w), uz = Math.cos(g.w), anker = K.anker ??= { x: g.x, z: g.z }, halb = (g.b ?? 3) / 2 + 0.8;
    const andere = (r.fahr?.liste ?? []).filter(o => o !== g && o.x < 1e5 && !(KETTE[g.art] && !o.platt && o.klasse !== 'panzer' && !o.kolonne) && Math.hypot(o.x - g.x, o.z - g.z) < 45), frei = (x, z) => P.frei(x, z) && !andere.some(o => abstandZurHuelle(o, x, z) < halb);
    for (const vor of VERBAUT.vor) for (const quer of VERBAUT.quer) {
      if (Math.abs(quer) > vor * 0.7) continue;
      const punkt = f => { const q = quer * f * f * (3 - 2 * f); return [g.x + ux * vor * f + uz * q, g.z + uz * vor * f - ux * q]; }, [x, z] = punkt(1);
      if ((K.bleibt && Math.hypot(x - anker.x, z - anker.z) > VERBAUT.anker) || Math.hypot(x - t.x, z - t.z) < SPRUNG.nah) continue;
      if (!this.linieFrei(x, z, g, B, t) || !this.sieht({ ...g, x, z }, t, true) || this.eigeneImWeg(K, { ...g, x, z }, t)) continue;
      const n = Math.ceil(vor / 1.5), pkt = Array.from({ length: n + 1 }, (_, i) => punkt(i / n)), L = (g.kl ?? g.l ?? 6) / 2;
      if (pkt.some(([px, pz], i) => i / n * vor > 2 && !frei(px, pz)) || !frei(x + ux * L, z + uz * L)) continue;   // Weg und Platz für den Bug
      const bahn = bahnVon(pkt); g.kz.wechselT = VERBAUT.pause;
      Object.assign(K, { bahn, s: 0, v: 0, phase: 'fahrt', wechsel: true, sprungBis: bahn.lang, steht: 0, ruhe: 0, kampfT: 0 }); return true;
    }
    return false;
  }
  // 12.12. A: das aktuelle Zielobjekt des Schützen D (wie feinde() es baut) oder null, wenn er tot, gefangen, versteckt oder weg ist
  drohZiel(D) {
    const r = this.raum;
    if (D.soldat) { const z = D.soldat; if (z.tot || z.gefangen) return null; const deckung = !!(z.stellung || (z.ebene ?? 0) > 0); return { x: z.x, z: z.z, y: deckung ? 1.3 : z.hingelegt ? 0.3 : 1, liegt: !deckung && !!z.hingelegt, soldat: z, deckung, dach: this.dachHoch(z) }; }
    if (D.sid != null) {
      const l = r.lauf.get(D.sid); if (!l || l.unten || l.anBord || l.suUnsichtbar || (l.seite ?? SEITE.BW) === D.seite) return null;
      if (l.fz != null) { const f = r.fahr?.liste?.[l.fz]; return f && !f.platt ? { x: f.x, z: f.z, y: 1.2, fz: f, sid: D.sid } : null; }
      return { x: l.x, z: l.z, y: l.hingelegt ? 0.3 : l.geduckt ? 0.9 : 1.2, liegt: !!l.hingelegt, sid: D.sid, deckung: (l.ebene ?? 0) !== 0, dach: this.dachHoch(l) };
    }
    if (D.fz) return D.fz.platt || D.fz.x > 1e5 ? null : { x: D.fz.x, z: D.fz.z, y: 1.5, fz: D.fz };
    return null;
  }
  // 24.12. Höhe eines Hochhausdachs über dem Boden, wenn o darauf steht (gemeinsam/hochdach.mjs): der Panzer hält auf die Brüstung
  dachHoch(o) { return istDach(o.ebene) ? this.raum.welt.gelaende.hoeheAn(o.x, o.z, o.ebene) - this.boden(o.x, o.z) : 0; }
  // 12.12. A: Fahrzeug g dieser Kolonnen wurde (beinahe) getroffen; q = { x, z, soldat | sid | fz } Ort und Schütze. true = reagiert
  beschossen(g, q) {
    const K = g?.kolonne?.K, B = BORD[g?.art]; if (!K || !B || g.platt || !q) return false;
    if (q.fz === g || (q.soldat && q.soldat.seite === K.seite) || (q.fz?.kolonne?.K?.seite === K.seite)) return false;
    if (q.sid != null && (this.raum.lauf.get(q.sid)?.seite ?? SEITE.BW) === K.seite) return false;
    const kz = g.kz ??= { lade: zufall(this.rnd, B.pause) * 0.6, ziel: null, suchT: 0, stoss: B.stoss ?? 1 }, alt = kz.droht;
    const schreck = alt ? Math.min(alt.schreck, 0.3) : zufall(this.rnd, DROHT.schreck);
    kz.droht = { x: q.x, z: q.z, soldat: q.soldat ?? null, sid: q.sid ?? null, fz: q.fz ?? null, seite: K.seite, rest: DROHT.dauer, schreck, nieder: DROHT.nieder };
    // E: gleich nach dem Schreck feuerbereit. 25.12. nur beim ersten Treffer und nur, wenn das Rohr nicht gerade geschossen hat: vorher setzte jeder weitere Treffer die Ladezeit auf 0,3 s –
    // ein T-90 im Feuer einer Maschinenkanone schoss fast ohne Pause und zerstörte den Puma sofort (Gregor)
    kz.suchT = 0; const jetzt = this.raum.zombies?.zeit ?? 0, bereit = (T, W) => !(jetzt - (T ?? -Infinity) < W.pause[1]);
    if (!alt && bereit(kz.rohrT, B)) kz.lade = Math.min(kz.lade, schreck); if (!alt && KOAX[g.art] && bereit(kz.mgT, KOAX[g.art])) kz.mgLade = Math.min(kz.mgLade ?? Infinity, schreck);
    K.ruhe = 0; return true;
  }
  // 12.12. A: Einschlag bei (x, z) – alle Fahrzeuge der anderen Seite näher als DROHT.naehe wissen, woher geschossen wurde
  einschlagBei(x, z, q) {
    let n = 0;
    for (const K of this.liste) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K && g.x < 1e5 && abstandZurHuelle(g, x, z) <= DROHT.naehe && this.beschossen(g, q)) n++;
    return n;
  }
  schuss(K, g, B, t) {
    if (g.platt) { g.kz = null; return; }   // 0.90.1 ein Wrack schießt nie
    const r = this.raum, welt = r.welt, y0 = this.boden(g.x, g.z), st = Math.sin(g.turm), ct = Math.cos(g.turm);
    const m = [g.x + st * B.rohr, y0 + B.hoch + Math.sin(g.rohr) * B.rohr, g.z + ct * B.rohr], ziel = [t.x, this.boden(t.x, t.z) + t.y + (t.dach ?? 0), t.z];
    let d = ziel.map((c, i) => c - m[i]); const L = Math.hypot(...d) || 1; d = d.map(c => c / L);
    const f = B.fehler * (1 + L / 200), e = [(this.rnd() - 0.5) * 2 * f, (this.rnd() - 0.5) * f, (this.rnd() - 0.5) * 2 * f];
    d = d.map((c, i) => c + e[i]); const n = Math.hypot(...d); d = d.map(c => c / n);
    const zombies = []; for (const z of r.zombies.liste.values()) if (!z.tot && (z.ebene ?? 0) === 0 && !(z.soldat && z.seite === K.seite)) zombies.push(z);
    // 9.12. Gregor: „Der russische Schützenpanzer trifft mich nicht oder verletzt mich kaum“ – Spieler standen nicht in der Trefferliste: die Garbe flog durch sie
    // hindurch und schlug 20–30 m dahinter ein (Splitterradius 2 m). Jetzt hält der Spieler die Bahn auf; ein Volltreffer kostet zusätzlich B.voll (ohne Westenschutz)
    for (const [sid, l] of r.lauf) if (!l.unten && !l.anBord && l.fz == null && (l.ebene ?? 0) === 0 && (l.seite ?? SEITE.BW) !== K.seite) zombies.push({ id: SP + sid, x: l.x, z: l.z, hingelegt: !!l.hingelegt, geduckt: !!l.geduckt });
    const b = schussBahn({ m, d, reichweite: (this.sichtM ?? KOLONNE.sicht) + 40, kollision: welt.kollision, gelaende: welt.gelaende, zombies, k: g.k, zaun: 'hart' }), [ix, iy, iz] = b.punkt;
    const quelle = vonFahrzeug(g, K.seite); if (b.art !== 'luft') r.schuetzen?.einschlag(ix, iz, B.radius ?? 0, quelle);   // 26.12. Anzeige: woher
    if (b.art === 'zombie' && String(b.id).startsWith(SP) && B.voll) r.spielerGetroffen(String(b.id).slice(SP.length), B.voll, false, undefined, 'rumpf', waffenName(B, g) + ' – Volltreffer');
    if (b.art !== 'luft') {
      r.einschlaege.sprengen(ix - d[0] * 0.4, iz - d[2] * 0.4, { radius: B.radius, soldat: B.soldat, spieler: B.spieler, schont: K.seite, eb: b.art === 'haus' ? welt.innen?.ebeneBei?.(ix, iy, iz) ?? 0 : 0, haus: b.art === 'haus' ? welt.kollision.hoch?.treffer(ix, iy, iz) ?? null : null }, null, waffenName(B, g) + (K.seite === 'bw' ? ' (BW)' : ' (Feind)'));
      const fz = r.kriegswaffen.fahrzeuge().find(q => q.g !== g && !(q.g?.kolonne?.K.seite === K.seite) && abstandZurHuelle(q.f, ix, iz) <= 0.8);
      const mk = B.waffe === 'mk', mkN = fz && mk ? mkAnzahl(fz.f.art, g.art, true) : 0;   // 25.12. Maschinenkanone: feste Trefferzahl wie beim Spieler (gemeinsam/panzertreffer.mjs), Autos und Lkw brennen nach 6–8 Treffern (bisher sofort)
      if (fz) for (const sid of fz.g?.insassen ?? []) r.schuetzen?.melden(sid, quelle);
      if (fz && (B.wucht || mk)) { if (B.wucht) r.kriegswaffen.panzerTreffer(fz, B.wucht, d, null); else if (!PANZERUNG[fz.f.art]) r.fahr.mkAufAuto?.(g, ix, iz); else if (mkN < Infinity) r.kriegswaffen.panzerTreffer(fz, 0, d, null, false, 'mk', false, mkN); if (fz.g) this.beschossen(fz.g, { x: g.x, z: g.z, fz: g }); else r.militaer?.beschossen?.(fz.f, { x: g.x, z: g.z, fz: g }); }   // 12.12. A: der Getroffene weiß, wer schoss
      if (B.waffe === 'kanone') {
        for (const q of r.fahr.liste) if (!q.kolonne && q.klasse !== 'panzer' && q.nr === undefined && q.x < 1e5 && abstandZurHuelle(q, ix, iz) <= 1.5) r.fahr.plattmachen(q, 2);
        r.zerst?.einschlag(b, 'kanone', d, m);
      } else if (mk && b.zaun !== undefined) r.zerst?.einschlag(b, 'mk', d);   // 25.12. Betonzaun und Mauer: die Bordkanone schießt sich durch
      else if (b.art === 'auto' && B.waffe !== 'mg') r.fahr.mkLoch(ix, iz);
      for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite !== K.seite && Math.hypot(z.x - ix, z.z - iz) < 15) unterBeschuss(z, 3);
      r.menschen?.schuss(ix, iz, 100); r.zombies.merkeLaerm?.(ix, iz);
    }
    r.menschen?.schuss(g.x, g.z, 100);
    r.broadcast('kn', [g.k, B.bild ?? (B.waffe === 'kanone' ? 0 : 1), ...m.map(zuCm), zuCm(ix), zuCm(iy), zuCm(iz), ['luft', 'boden', 'haus', 'baum', 'auto', 'zombie'].indexOf(b.art)]);
    return b;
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
  vorruecken(K, g, feinde, nahMin = KOLONNE.halt * 0.6) {
    if (!BEWEGLICH.has(g.art) || (g.art === 'kamaz' && K.abgesessen)) return false;
    const r = this.raum, andere = [...r.gegner.spieler(K.seite === SEITE.BW ? SEITE.N : SEITE.BW).values()].filter(l => !l.unten);
    let ziel = null, bd = VOR_WEIT;
    for (const t of [...feinde, ...andere]) { const d = Math.hypot(t.x - g.x, t.z - g.z), min = nahMin === SPRUNG.nah && !t.fz && !this.panzerabwehr(t) ? SPRUNG.nahOhne : nahMin; if (d < bd && d > min) { bd = d; ziel = t; } }   // 0.99.60 (c)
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
    if (!artillerieDarf(r, K.seite, t.x, t.z)) { kz.lade = 10; return; }   // server/artillerieregel.mjs: kein Schlag ohne Überzahl des Gegners
    const w = Math.atan2(t.x - g.x, t.z - g.z); if (!A.bogen && rohrWinkelFrei(r.welt, g.art, g.x, g.z, g.w, w) > 0.9) { kz.lade = 4; return; }   // 26.12. ein Haus im Rohr oder in der Flugbahn: gleich noch einmal ein anderes Ziel suchen (server/rohrfrei.mjs)
    kz.lade = zufall(this.rnd, A.pause); g.turm = w; g.rohr = 0.9;
    for (let i = 0; i < A.schuss; i++) K.spaeter.push({ t: i * (A.takt ?? 2.2), fn: () => {
      if (g.platt) return;   // 0.90.1 zerstört: die Salve bricht ab
      const m = [g.x + Math.sin(w) * A.rohr * 0.5, y0 + A.rohr, g.z + Math.cos(w) * A.rohr * 0.5];
      if (A.bogen) r.broadcast('rk', [...m.map(zuCm), zuCm(t.x), zuCm(this.boden(t.x, t.z)), zuCm(t.z), Math.round(flug * 1000), Math.round(weit * A.bogen)]);   // Rakete im Bogen
      else r.broadcast('kn', [g.k, 0, ...m.map(zuCm), zuCm(m[0] + Math.sin(w) * 60), zuCm(m[1] + 80), zuCm(m[2] + Math.cos(w) * 60), 0]);   // Mündungsfeuer, Granate steigt
      r.menschen?.schuss(g.x, g.z, 200);
    } });
    r.aufklaerung?.auftrag({ drohne: null, geschuetz: g, seite: K.seite, x: t.x, z: t.z, t: -flug, n: 0, walze: A.schuss, walzeS: (A.takt ?? 2.2) * A.schuss, streu: A.streu, s: A.s, ohneEinschiessen: true, warte: 0 });
    if (r.gegner?.funk) r.gegner.funk(`📻 Funk: „${FAHRNAME[g.art]}: Feuer auf ${t.markiert ? 'markiertes ' : ''}Ziel, ${Math.round(weit)} Meter. Einschlag in ${Math.round(flug)} Sekunden.“`, K.seite, t);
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
  panzer() { const aus = []; for (const K of this.liste) for (const g of K.glieder) if (!g.platt && BORD[g.art]) aus.push({ x: g.x, z: g.z, seite: K.seite, w: g.w, v: K.v, l: g.kl ?? g.l, b: g.b }); return aus; }
}
// 0.85.5 (Gregor): die Hauptkanone schießt nicht auf Einzelne – nur auf Fahrzeuge oder Gruppen (GRUPPE.n Mann im Umkreis GRUPPE.r m)
export const GRUPPE = { n: 3, r: 8 };
export function lohnt(t, feinde) { if (t.fz) return true; let n = 0; for (const q of feinde) if (!q.fz && Math.hypot(q.x - t.x, q.z - t.z) < GRUPPE.r && ++n >= GRUPPE.n) return true; return false; }
