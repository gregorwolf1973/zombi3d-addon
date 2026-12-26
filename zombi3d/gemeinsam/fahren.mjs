// Fahren (0.16.0): EIN Fahrschritt für ein Fahrzeug – DIESELBE Funktion auf dem Server (maßgeblich, server/fahren.mjs) und im Client (Vorhersage, client/fahrnetz.mjs).
// Vorbild: zombies/server/fahrbar.mjs (Fahrwerk, Tempostufen, Gleiten am Hindernis), hier mit Gas/Lenkung statt Wunschrichtung (Kamera hinter dem Fahrzeug).
// Zustand f: { art, k (Index in der Autoliste), x, z, w (Richtung, vorwärts = (sin w, cos w)), v (m/s, negativ = rückwärts), lenk (geglätteter Einschlag −1..1) }
// Eingabe e: { g (Gas −1..1, negativ = rückwärts), l (Lenkung −1..1, positiv = rechts), b (Bremse 0/1), st (Tempostufe, Index in tempoStufenKmh), la (langsam 0/1), d (Dauer s) }
// werte: { vmax: { panzer, lkw, polizei, pkw, laster, bus, feuerwehr, rtw } } in m/s (aus der Verwaltung, Server → Client mit der Nachricht fzEinst).
import { FAHRZEUGE, FAHRKLASSE, PANZERKLASSE } from './fahrzeuge.mjs';
import { EINGABE_MAX_D } from './regeln.mjs';
import { BRECH_TEMPO } from './zaeune.mjs';
import { schlammFaktor } from './schlamm.mjs';
import { SCHLEPP } from './schleppen.mjs';
import { SCHUTT } from './einsturz.mjs';

// Tempostufen (0.40.0): Taste T schaltet [30, 50, 70, 100] km/h, soweit unter dem Höchsttempo des Fahrzeugs, und als letzte Stufe das Höchsttempo selbst
// (Pkw 90: 30/50/70/90, Panzer 60: 30/50/60, RTW 110: 30/50/70/100/110); danach wieder die erste. Umschalt = langsam (30 km/h).
// st = Index in dieser Liste; Werte über der Liste (TEMPO_STUFE_MAX auf der Leitung) bedeuten Höchsttempo – so ist „max“ für jedes Fahrzeug der Vorgabewert.
export const TEMPO_STUFEN_KMH = [30, 50, 70, 100];
export const TEMPO_STUFE_MAX = 7;
export const TEMPO_LANGSAM_KMH = 30;
export const tempoStufenKmh = vmax => { const k = Math.max(1, Math.round(vmax * 3.6)); return [...TEMPO_STUFEN_KMH.filter(t => t < k), k]; };   // vmax in m/s
export const tempoStufe = (v, vmax = Infinity) => {
  const n = Math.round(Number(v)), letzte = Number.isFinite(vmax) ? tempoStufenKmh(vmax).length - 1 : TEMPO_STUFE_MAX;
  return Number.isFinite(n) ? Math.max(0, Math.min(letzte, TEMPO_STUFE_MAX, n)) : letzte;
};
// 0.47.1: Wunschtempo (km/h oder 'max', im Browser gemerkt) → Stufe dieses Fahrzeugs: die erste Stufe ab dem Wunsch, sonst das Höchsttempo
export const TEMPO_WUNSCH_VORGABE = 50;
export const tempoStufeFuer = (wunsch, vmax) => { const l = tempoStufenKmh(vmax), i = wunsch === 'max' ? -1 : l.findIndex(t => t >= wunsch); return i < 0 ? l.length - 1 : i; };
export const tempoWunschLesen = text => text === 'max' ? 'max' : TEMPO_STUFEN_KMH.includes(Number(text)) ? Number(text) : TEMPO_WUNSCH_VORGABE;
export const tempoIstMax = (stufe, vmax) => tempoStufe(stufe, vmax) === tempoStufenKmh(vmax).length - 1;
export const tempoNaechste = (stufe, vmax) => { const n = tempoStufenKmh(vmax).length, i = tempoStufe(stufe, vmax); return i + 1 >= n ? 0 : i + 1; };
// Tempodeckel in m/s: die letzte Stufe (Höchsttempo) deckelt nicht (Infinity), Umschalt = höchstens 30 km/h
export const tempoDeckel = (stufe, langsam, vmax) => Math.min(tempoIstMax(stufe, vmax) ? Infinity : tempoStufenKmh(vmax)[tempoStufe(stufe, vmax)], langsam ? TEMPO_LANGSAM_KMH : Infinity) / 3.6;
export const tempoText = (stufe, vmax) => tempoIstMax(stufe, vmax) ? 'max' : String(tempoStufenKmh(vmax)[tempoStufe(stufe, vmax)]);

// Fahrwerk je Klasse (m, s): beschl/bremse/rollen in m/s² (rollen = ohne Gas), rueck = Anteil des Höchsttempos rückwärts.
// Kette: dreh = rad/s in Fahrt, drehStand = auf der Stelle. Räder: radstand und größter Einschlag (rad) → Kurvenradius = radstand / tan(Einschlag).
export const FAHRWERK = {
  panzer: { kette: true, beschl: 5, bremse: 14, rollen: 6, rueck: 1 / 3, dreh: 1.35, drehStand: 0.8 },
  lkw: { beschl: 3.5, bremse: 11, rollen: 2.5, rueck: 1 / 3, radstand: 3.3, einschlag: 0.6 },
  polizei: { beschl: 5.5, bremse: 14, rollen: 2.5, rueck: 1 / 3, radstand: 3.0, einschlag: 0.62 },
  pkw: { beschl: 6, bremse: 14, rollen: 2.5, rueck: 1 / 3, radstand: 2.6, einschlag: 0.62 },
  // E7 – Wendekreis-Radius = radstand / tan(einschlag): Laster 7,0 m, Bus 9,4 m, Feuerwehr 6,7 m, RTW 5,3 m
  laster: { beschl: 3, bremse: 10, rollen: 2.2, rueck: 1 / 4, radstand: 4.4, einschlag: 0.56 },
  bus: { beschl: 2.2, bremse: 9, rollen: 2, rueck: 1 / 5, radstand: 6.0, einschlag: 0.57 },
  feuerwehr: { beschl: 3.4, bremse: 11, rollen: 2.2, rueck: 1 / 4, radstand: 4.2, einschlag: 0.56 },
  rtw: { beschl: 4.8, bremse: 13, rollen: 2.5, rueck: 1 / 3, radstand: 3.7, einschlag: 0.61 },
};
export const VMAX_VORGABE = { panzer: 60 / 3.6, lkw: 70 / 3.6, polizei: 100 / 3.6, pkw: 90 / 3.6, laster: 80 / 3.6, bus: 80 / 3.6, feuerwehr: 90 / 3.6, rtw: 110 / 3.6 };
export const UEBER_AUTO = 0.4;       // Panzer über einem (platten) Auto: Anteil des Höchsttempos
// Lenkung: aufbau = so schnell folgt der Einschlag der Eingabe (s), rueck = Rücklauf zur Mitte (Eingabe 0 oder entgegengesetzt), tempo = Anteil des
// Einschlags bei hohem Tempo: ab `ab` m/s abnehmend, ab LENK_BIS m/s nur noch dieser Anteil. 0.47.0: Räder weicher (Aufbau 0,5 → 1 s), Ketten wie bisher.
const LENK_RAD = { aufbau: 1.0, rueck: 0.25, tempo: 0.3, ab: 4 }, LENK_KETTE = { aufbau: 0.2, rueck: 0.15, tempo: 0.55, ab: 6 }, LENK_BIS = 22;   // 0.96.0 Gregor: Kette lenkt direkter (schneller Einschlag, weniger Nachlauf, mehr Drehung auch bei Tempo)
const QUER_MAX = 9;                  // m/s²: mehr Querbeschleunigung gibt es nicht (Räder)
const TEILSCHRITT = 0.25;            // m: nie durch eine Wand
const GLEIT_WINKEL = [0.2, 0.4, 0.6, 0.8, 1.0];   // rad: Bewegung so weit gedreht am Hindernis entlang versuchen
const GLEIT_FRONTAL = 0.25;          // rad: beide Seiten fast gleich weit frei = mittig getroffen (Baum, Pfahl): stehen bleiben
const GLEIT_DREHEN = 0.5;            // rad/s: beim Gleiten richtet sich das Fahrzeug leicht an der Kante aus
export const UMRISS_R = 0.3;         // m: Prüfkreise auf dem Umriss

const norm = w => { w %= 2 * Math.PI; return w < 0 ? w + 2 * Math.PI : w; };
export const winkelDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// Ein Schritt eines Turms/Rohrs: von w zum Ziel, höchstens tempo · dt
export function turmDrehen(w, ziel, dt, tempo) { const d = winkelDiff(w, ziel), m = tempo * dt; return Math.abs(d) <= m ? ziel : w + Math.sign(d) * m; }

// Prüfpunkte auf dem Umriss der Wanne im Fahrzeugrahmen: [längs, quer], Kreise mit UMRISS_R (der Umriss ist um den Radius eingerückt)
const umrisse = {};
export function umriss(art) {
  if (umrisse[art]) return umrisse[art];
  const m = FAHRZEUGE[art], hl = (m.kl ?? m.l) / 2 - UMRISS_R, hb = m.b / 2 - UMRISS_R, kv = m.kv ?? 0, p = [];
  const nl = Math.max(2, Math.ceil(2 * hl / 0.55)), nb = Math.max(2, Math.ceil(2 * hb / 0.55));
  for (let i = 0; i <= nl; i++) { const u = -hl + 2 * hl * i / nl; p.push([u + kv, -hb], [u + kv, hb]); }
  for (let i = 1; i < nb; i++) { const q = -hb + 2 * hb * i / nb; p.push([-hl + kv, q], [hl + kv, q]); }
  return (umrisse[art] = p);
}
const OPT = { ohne: -1, umfahr: false, panzer: false, nurWeich: false, baeumeFrei: false, buescheFrei: true, fahrzeug: true, tempo: 0, hecken: false, hoehe: 0, eb: 0 };   // hoehe, eb: Tiefgarage (gemeinsam/tiefgarage.mjs: Höhenbalken, Geschoss)
const STEHT = { fahrzeug: true, panzer: false, hecken: false, tempo: 0 };   // Aufstellprüfung: Hecken und Zäune sperren
const UMFAHRER = new Set(['panzer', 'lkw', 'laster']);   // 9.12. Gregor: „Briefkästen, Schilder etc. muss ich alles umfahren können mit dem Panzer, LKW etc.“ – Straßenmöbel fallen unter der Wanne
const DURCH_HECKEN = new Set(['lkw', 'laster']);   // Gregor 8.12.: „Alle Panzerfahrzeuge und LKW sollen durch Büsche und Hecken fahren können“ (Büsche halten ohnehin kein Fahrzeug)   // Büsche halten kein Fahrzeug auf
// Steht die Wanne des Fahrzeugs (Art, Index k) an (x, z, w) frei? (Büsche zählen nicht.) Häuser, Innenwände, Bäume, Kartenrand, andere Fahrzeuge (ein Panzer walzt weiche Autos: zählen nicht)
// baeumeFrei (werte.baumWalzen): Bäume halten einen Panzer nicht auf – der Server fällt sie unter der Wanne (server/zerstoerung.mjs)
export function fahrzeugFrei(kol, art, k, x, z, w, baeumeFrei = false, tempo = 0, stehen = false, eb = 0, geschoben = false) {   // geschoben: 23.12. Wrack, das der Büffel schiebt oder zieht – Hecken, Straßenmöbel und Bäume geben nach wie unter einem Panzer
    // eb: Geschoss (13.12. Tiefgarage UG)   // stehen: Aufstellplatz – dort zählen Hecken und Zäune auch für Panzer und Lkw (nur beim Fahren fahren sie hindurch)
  OPT.tempo = tempo; OPT.partner = kol.hind?.liste[k]?.partner ?? -1;   // 22.12. Schleppzug: der Angehängte sperrt nicht
  const ux = Math.sin(w), uz = Math.cos(w); OPT.ohne = k; OPT.panzer = geschoben || FAHRKLASSE[art] === 'panzer'; OPT.hecken = geschoben || DURCH_HECKEN.has(FAHRKLASSE[art]); OPT.umfahr = geschoben || UMFAHRER.has(FAHRKLASSE[art]); OPT.nurWeich = false; OPT.baeumeFrei = OPT.panzer && baeumeFrei;
  OPT.hoehe = FAHRZEUGE[art]?.h ?? 0; OPT.eb = eb;
  for (const [l, q] of umriss(art)) if (kol.blockiert(x + l * ux + q * uz, z + l * uz - q * ux, UMRISS_R, eb, OPT)) return false;
  if (stehen && kol.zaeune) for (const [l, q] of umriss(art)) if (kol.zaeune.blockiert(x + l * ux + q * uz, z + l * uz - q * ux, UMRISS_R, STEHT)) return false;
  return true;
}
// Weiche Autos unter der Wanne (Panzer): Liste der Hindernis-Einträge
export function weicheUnter(kol, art, k, x, z, w, aus = []) {
  if (!kol.hind) return aus;
  const ux = Math.sin(w), uz = Math.cos(w); OPT.ohne = k; OPT.partner = -1; OPT.panzer = false; OPT.nurWeich = true; OPT.baeumeFrei = false;
  for (const [l, q] of umriss(art)) { const a = kol.hind.treffer(x + l * ux + q * uz, z + l * uz - q * ux, UMRISS_R, OPT); if (a && !aus.includes(a)) aus.push(a); }
  return aus;
}
// Lage auf dem Gelände: Höhe der Mitte, Neigung (nach vorn ansteigend = positiv) und Schräglage (rechts höher = positiv), aus vier Punkten unter der Wanne
export function lageAufGelaende(gel, art, x, z, w, eb = 0) {   // eb: Geschoss; an der Tiefgarage (gel.tg) zählen Rampe und Garagenboden
  const m = FAHRZEUGE[art], hl = (m.kl ?? m.l) * 0.4, hb = m.b * 0.4, kv = m.kv ?? 0, ux = Math.sin(w), uz = Math.cos(w), tg = gel.tg?.nah(x, z, 12);
  const ew = gel.erdwerke;   // 21.12. Panzerlöcher, Gräben, Trichter: das Fahrzeug steht auf dem Grund (Erdwerke-Höhe), nicht darüber
  const h = tg ? (l, q) => gel.hoeheAn(x + l * ux + q * uz, z + l * uz - q * ux, eb) : ew ? (l, q) => { const px = x + l * ux + q * uz, pz = z + l * uz - q * ux; return ew.hoehe(px, pz, gel.terrainAn(px, pz)); } : (l, q) => gel.terrainAn(x + l * ux + q * uz, z + l * uz - q * ux);
  const es = gel.einsturz?.n ? gel.einsturz : null, h1 = es ? (l, q) => { const px = x + l * ux + q * uz, pz = z + l * uz - q * ux, y = h(l, q); return Math.max(y, es.hoehe(px, pz) ?? y); } : h;   // 25.12. Schuttberg eines eingestürzten Hauses
  const R = gel.laderaum, H = R ? (l, q) => h1(l, q) + R(x + l * ux + q * uz, z + l * uz - q * ux) : h1;   // 24.12. im Laderaum und auf der Rampe des A400M (client/a400mklient.mjs)
  const vorn = H(kv + hl, 0), hinten = H(kv - hl, 0), rechts = H(kv, hb), links = H(kv, -hb);
  return { y: (vorn + hinten + rechts + links) / 4, neigung: Math.atan2(vorn - hinten, 2 * hl), schraeg: Math.atan2(rechts - links, 2 * hb) };
}

// steht (x, z) auf dem Schuttberg eines eingestürzten Hauses (mehr als der flache Rand)?
export function aufSchutt(gel, x, z) { const es = gel?.einsturz; if (!es?.n || !es.bei(x, z)) return false; const t = es.boden(x, z), h = es.hoehe(x, z, t); return h !== null && h - t > 0.3; }

// Boden unter der Mitte eines Fahrzeugs: Gelände oder, wo ein Schuttberg liegt, die Höhe, auf der die Wanne wirklich steht. 26.12. Gregor: „wenn ich mit dem Leo über die Schutthaufen fahre, sehe ich
// erst das Innere des Leopard und dann das Innere des Schutthügels“ – Kamera, Visier und Rohrmündung rechneten mit dem Gelände darunter
export function fahrHoehe(gel, f) {
  const t = gel.terrainAn(f.x, f.z), es = gel.einsturz; if (!es?.n || (f.eb ?? 0) || !FAHRZEUGE[f.art]) return t;
  const w = f.w ?? 0, l = FAHRZEUGE[f.art].l * 0.45, nah = [0, l, -l].some(s => es.bei(f.x + Math.sin(w) * s, f.z + Math.cos(w) * s)); return nah ? Math.max(t, lageAufGelaende(gel, f.art, f.x, f.z, w).y) : t;
}

export const klasseVon = art => FAHRKLASSE[art] ?? null;

// 0.66.0: schnell genug (oder Panzer): Zäune unter der Wanne fallen, das bremst
export function zaunBruch(f, kol, panzer) {   // 9.12. auch von den Kolonnen (server/kolonne.mjs fahre) gerufen
  if (!kol.zaeune || !(panzer ? f.v : Math.abs(f.v) >= BRECH_TEMPO)) return;
  const ux = Math.sin(f.w), uz = Math.cos(f.w); let n = 0;
  for (const [l, q] of umriss(f.art)) n += kol.zaeune.brechen(f.x + l * ux + q * uz, f.z + l * uz - q * ux, UMRISS_R + 0.05, panzer);
  if (n && !panzer) f.v *= 0.93 ** Math.min(n, 3);
}

// 9.12. Panzer/Lkw: Straßenmöbel unter der Wanne fallen (kein Hindernis mehr; Server meldet es, Client blendet es aus). Aufruf nach jeder Bewegung des Fahrzeugs
// (fahrSchritt tut es selbst; für Fahrzeuge, die nicht über fahrSchritt laufen, z. B. Kolonnen: moebelBruch(f, kol) mit f { art, x, z, w }). → Anzahl gefallener Stücke
export function moebelBruch(f, kol) {
  const mb = kol.moebelBruch, pb = kol.plakatBruch; if ((!mb && !kol.gartenBruch && !pb) || !(UMFAHRER.has(FAHRKLASSE[f.art]) || PANZERKLASSE[f.art])) return 0;   // 0.99.150 auch Kolonnenpanzer ohne Fahrklasse (T-80, BTR)
  const ux = Math.sin(f.w), uz = Math.cos(f.w), gb = kol.gartenBruch; let n = 0;   // 0.99.150 Gregor 11.12.: Gartenhäuser (und alle Gartendinge) werden plattgewalzt
  for (const [l, q] of umriss(f.art)) { const x = f.x + l * ux + q * uz, z = f.z + l * uz - q * ux; n += mb ? mb.brechen(x, z, UMRISS_R + 0.05) : 0; if (gb) gb.brechen(x, z, UMRISS_R + 0.05); if (pb) pb.brechen(x, z, UMRISS_R + 0.05); }
  return n;
}

export function fahrSchritt(f, e, kol, werte, gel = null, d = e.d) {
  const kl = FAHRKLASSE[f.art], fw = FAHRWERK[kl]; if (!fw || f.liegt || f.gezogen) return f;   // 22.12. liegengeblieben / am Haken: keine eigene Fahrt
  d = Math.min(Math.max(Number(d) || 0, 0), EINGABE_MAX_D);
  const g = Math.max(-1, Math.min(1, Number(e.g) || 0)), le = Math.max(-1, Math.min(1, Number(e.l) || 0)), br = !!e.b;
  const vAbs = werte?.vmax?.[kl] ?? VMAX_VORGABE[kl];
  let VM = Math.min(vAbs, tempoDeckel(e.st ?? TEMPO_STUFE_MAX, e.la, vAbs));
  f.ueber = kl === 'panzer' && weicheUnter(kol, f.art, f.k, f.x, f.z, f.w).length > 0;
  if (f.ueber) VM *= UEBER_AUTO;
  if (gel) {   // bergauf langsamer, bergab etwas schneller (Steigung in Fahrtrichtung)
    const s = Math.tan(lageAufGelaende(gel, f.art, f.x, f.z, f.w, f.eb ?? 0).neigung) * (f.v < 0 ? -1 : 1);
    VM *= Math.max(0.55, Math.min(1.1, 1 - 1.5 * s));
  }
  f.schutt = kl === 'panzer' && aufSchutt(gel, f.x, f.z); if (f.schutt) VM *= SCHUTT.tempo;   // 25.12. über einen Schuttberg nur langsam
  if (f.schlepp) VM = Math.min(VM, SCHLEPP.vmax);   // 22.12. Büffel mit Last: höchstens 15 km/h
  if (!(f.eb > 0)) VM *= schlammFaktor(kol, f.x, f.z, fw.kette ? 'kette' : 'rad');   // 19.12. nasser Schlamm (LVL2): Kette −20 %, Rad −40 %
  // Gas, Bremse, Ausrollen
  const soll = br ? 0 : g > 0 ? VM * g : g < 0 ? VM * fw.rueck * g : 0;
  if (soll > f.v) f.v = Math.min(soll, f.v + (f.v < 0 ? (br || g > 0 ? fw.bremse : fw.rollen) : fw.beschl) * d);
  else if (soll < f.v) f.v = Math.max(soll, f.v - (f.v > 0 ? (br || g < 0 ? fw.bremse : fw.rollen) : fw.beschl) * d);
  if (f.ueber) f.v = Math.max(-VM * fw.rueck, Math.min(VM, f.v));   // über einem Auto sofort langsam
  if (Math.abs(f.v) < 0.05 && soll === 0) f.v = 0;
  // Lenken
  const lk = fw.kette ? LENK_KETTE : LENK_RAD, l0 = f.lenk ?? 0, tau = Math.abs(le) < Math.abs(l0) || le * l0 < 0 ? lk.rueck : lk.aufbau;   // Richtung Mitte schneller als nach außen
  f.lenk = l0 + (le - l0) * Math.min(1, d / tau);
  if (Math.abs(f.lenk) < 1e-3 && le === 0) f.lenk = 0;
  const weich = 1 - (1 - lk.tempo) * Math.max(0, Math.min(1, (Math.abs(f.v) - lk.ab) / (LENK_BIS - lk.ab)));
  let dw = 0;
  if (fw.kette) dw = -f.lenk * (fw.drehStand + (fw.dreh - fw.drehStand) * Math.min(1, Math.abs(f.v) / (vAbs * 0.3))) * weich * (f.v < -0.2 ? -1 : 1) * d;
  else if (Math.abs(f.v) > 0.02) {
    let om = f.v * Math.tan(fw.einschlag * f.lenk * weich) / fw.radstand;
    const grenze = QUER_MAX / Math.max(Math.abs(f.v), 1); om = Math.max(-grenze, Math.min(grenze, om));
    dw = -om * d;
  }
  const bw = !!werte?.baumWalzen, frei = (x, z, w) => fahrzeugFrei(kol, f.art, f.k, x, z, w, bw, f.v, false, f.eb ?? 0);
  const geschoss = () => { if (kol.tg?.nah(f.x, f.z, 2)) f.eb = kol.ebeneNach(f.x, f.z, f.eb ?? 0) ?? 0; };   // 13.12. Tiefgarage: Geschoss nach der Lage auf der Rampe
  const fest = !frei(f.x, f.z, f.w);   // steht schon in etwas (z. B. dicht geparkt): darf heraus, sonst käme es nie los
  if (dw && (fest || frei(f.x, f.z, f.w + dw))) { f.w = norm(f.w + dw); moebelBruch(f, kol); }
  // Vorrücken in Teilschritten; am Hindernis gleiten oder stehen
  f.anstoss = 0;
  const weg = f.v * d;
  if (weg) {
    const n = Math.max(1, Math.ceil(Math.abs(weg) / TEILSCHRITT)), ds = weg / n, seite = f.lenk > 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const ux = Math.sin(f.w), uz = Math.cos(f.w), nx = f.x + ux * ds, nz = f.z + uz * ds;
      if (fest || frei(nx, nz, f.w)) { f.x = nx; f.z = nz; geschoss(); zaunBruch(f, kol, kl === 'panzer'); moebelBruch(f, kol); continue; }
      // Gleitrichtung: je Seite der kleinste freie Winkel; beide fast gleich = frontal (stehen), sonst zur freieren Seite (bei Gleichstand zur Lenkseite)
      let glitt = false; const lage = (s, a) => { const c = Math.cos(a), gx = f.x + Math.sin(f.w + s * a) * ds * c, gz = f.z + Math.cos(f.w + s * a) * ds * c; return frei(gx, gz, f.w) ? [gx, gz] : null; };
      let a1 = null, a2 = null, p1 = null, p2 = null;
      for (const a of GLEIT_WINKEL) { if (!p1 && (p1 = lage(seite, a))) a1 = a; if (!p2 && (p2 = lage(-seite, a))) a2 = a; if (p1 && p2) break; }
      if ((p1 || p2) && !(p1 && p2 && Math.abs(a1 - a2) < GLEIT_FRONTAL)) {
        const erste = p1 && (!p2 || a1 <= a2), a = erste ? a1 : a2, s = erste ? seite : -seite, c = Math.cos(a);
        [f.x, f.z] = erste ? p1 : p2; glitt = true; geschoss();
        const grenze = vAbs * c * c; f.anstoss = Math.max(f.anstoss, Math.abs(f.v) * Math.sin(a) ** 2); f.v = Math.max(-grenze, Math.min(grenze, f.v));
        const nw = f.w + s * GLEIT_DREHEN * d / n * Math.sign(ds); if (frei(f.x, f.z, nw)) f.w = norm(nw);
        moebelBruch(f, kol);
      }
      if (!glitt) { f.anstoss = Math.abs(f.v); f.v = 0; break; }
    }
  }
  return f;
}
