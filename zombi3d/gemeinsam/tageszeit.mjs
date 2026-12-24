// Tag und Nacht: reine Rechnung ohne three.js (Server und Client). Spielstunde h = 0..24.
// Nacht von `nachtBeginn` bis `nachtEnde` (über Mitternacht), davor/danach je DAEMMERUNG Stunden weicher Übergang (Abend-/Morgendämmerung).
// Die Sonne läuft zwischen Nachtende (Aufgang, Osten) und Nachtbeginn (Untergang, Westen) über den Himmel; nachts leuchtet nur ein schwacher Mond.
// Wie dunkel die volle Nacht ist, stellt die Verwaltung (nachtDunkel, zwischen NACHT_HELL und NACHT_DUNKEL).
// 0.99.152 Gregor 11.12.: Dämmerung doppelt so lang (vorher 0,75 h), volle Nacht dafür kürzer (22:00–5:30 statt 21:30–6:00); Abenddämmerung 20:30–22:00, Morgendämmerung 5:30–7:00; Gesamtzyklus unverändert
// 24.12. Gregor: „Mach die Nacht kürzer und die Dämmerphasen morgens und abends länger“: volle Nacht 23:30–3:30 (4 h = 7,5 echte Minuten, vorher 14), Dämmerung je 3 h
// (5,6 echte Minuten, vorher 2,8): abends 20:30–23:30, morgens 3:30–6:30
export const DAEMMERUNG = 3;             // Spielstunden
export const ZEIT_VORGABE = { tagMinuten: 45, startStunde: 15, nachtBeginn: 23.5, nachtEnde: 3.5, nachtDunkel: 100 };
export const SONNE_MAX = 62 * Math.PI / 180;   // höchster Sonnenstand (rad)

const mod24 = h => ((h % 24) + 24) % 24;
const klemme = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const glatt = x => { x = klemme(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// cfg → saubere Werte (Zahlen, in Grenzen); fehlende Werte aus der Vorgabe
export function zeitCfg(c = {}) {
  const z = (v, vor, min, max) => { const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN; return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : vor; };
  return {
    tagMinuten: z(c.tagMinuten, ZEIT_VORGABE.tagMinuten, 1, 1440), startStunde: mod24(z(c.startStunde, ZEIT_VORGABE.startStunde, 0, 24)),
    nachtBeginn: mod24(z(c.nachtBeginn, ZEIT_VORGABE.nachtBeginn, 0, 24)), nachtEnde: mod24(z(c.nachtEnde, ZEIT_VORGABE.nachtEnde, 0, 24)),
    nachtDunkel: z(c.nachtDunkel, ZEIT_VORGABE.nachtDunkel, 0, 100),   // %: 100 = dunkle Nacht, 0 = helle Nacht wie bis 0.28
  };
}
// Spielstunde nach `sek` echten Sekunden seit dem Start
export const stundeNach = (sek, c) => mod24(c.startStunde + sek / 60 * 24 / c.tagMinuten);
export const uhrText = h => { const m = Math.floor(mod24(h) * 60 + 1e-6); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

// 0 = hell, 1 = volle Nacht
export function dunkel(h, c) {
  const laenge = mod24(c.nachtEnde - c.nachtBeginn);     // Dauer der vollen Nacht (0 → keine Nacht)
  if (laenge < 1e-6) return 0;
  const d = Math.min(DAEMMERUNG, (24 - laenge) / 2);
  const seit = mod24(h - c.nachtBeginn);                 // Stunden seit Nachtbeginn
  if (seit < laenge) return 1;
  if (seit >= 24 - d) return glatt((seit - (24 - d)) / d);   // Abenddämmerung
  const nach = mod24(h - c.nachtEnde);                   // Stunden seit Nachtende
  if (nach < d) return 1 - glatt(nach / d);              // Morgendämmerung
  return 0;
}

// Sonne: Höhe (rad, nachts negativ) und Richtung zur Sonne (Einheitsvektor; +x Osten, +z Süden, y oben)
export function sonnenstand(h, c) {
  // 24.12. Auf- und Untergang liegen 45 Spielminuten neben der Mitte der Dämmerung (wo der Mond das Sonnenlicht ablöst), nicht an ihrem dunklen Ende: sonst erlischt
  // die Sonne bei der langen Dämmerung hoch am Himmel
  const laenge = mod24(c.nachtEnde - c.nachtBeginn), rand = Math.max(0, Math.min(DAEMMERUNG, (24 - laenge) / 2) / 2 - 0.75), tag = 24 - laenge - 2 * rand;
  const roh = mod24(h - c.nachtEnde - rand) / tag, u = klemme(roh, 0, 1);
  const hoehe = roh > 1 ? -0.3 : Math.sin(Math.PI * u) * SONNE_MAX;
  const az = Math.PI * u;                                 // 0 = Osten, π/2 = Süden (Mittag), π = Westen
  const ch = Math.cos(Math.max(hoehe, 0.0));
  return { hoehe, richtung: [Math.cos(az) * ch, Math.sin(Math.max(hoehe, 0.02)), Math.sin(az) * ch * 0.85 + 0.25 * ch] };
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
export const MOND_RICHTUNG = norm([-0.35, 0.8, -0.45]);   // bis 0.99.260 feste Richtung des Mondlichts

// 0.99.261 Gregor 14.12.: „Nachts will ich einen Mond, der genau wie die Sonne wandert. Halbmond.“ Der Mond läuft auf derselben Bahn wie die Sonne
// (Aufgang Osten, Süden, Untergang Westen), aber durch die Nacht: Aufgang mitten in der Abenddämmerung (wo das Mondlicht das Sonnenlicht ablöst, dunkel = 0,5),
// Untergang mitten in der Morgendämmerung. Halbmond (zunehmend): die helle Hälfte zeigt nach Westen – in Laufrichtung der Bahn, leicht nach unten (Sonne unter dem Horizont).
export const MOND_MAX = 55 * Math.PI / 180;
export function mondstand(h, c) {
  const laenge = mod24(c.nachtEnde - c.nachtBeginn);
  if (laenge < 1e-6) return { hoehe: -0.3, richtung: MOND_RICHTUNG, hell: [0, -1, 0], u: -1 };
  const d = Math.min(DAEMMERUNG, (24 - laenge) / 2), dauer = laenge + d, roh = mod24(h - (c.nachtBeginn - d / 2)) / dauer, u = klemme(roh, 0, 1);
  const hoehe = roh > 1 ? -0.3 : Math.sin(Math.PI * u) * MOND_MAX, ch = Math.cos(Math.max(hoehe, 0)), az = Math.PI * u;
  const richtung = norm([Math.cos(az) * ch, Math.sin(Math.max(hoehe, 0.02)), Math.sin(az) * ch * 0.85 + 0.25 * ch]);
  const punkt = v => { const hh = Math.sin(Math.PI * v) * MOND_MAX, c2 = Math.cos(hh), a = Math.PI * v; return norm([Math.cos(a) * c2, Math.sin(hh), Math.sin(a) * c2 * 0.85 + 0.25 * c2]); };
  const p0 = punkt(u), p1 = punkt(u + 0.01), t = norm(p1.map((v, i) => v - p0[i])), k = -richtung[1];   // t: Laufrichtung; unten = (0,−1,0) in der Tangentialebene
  const unten = norm([-k * richtung[0], -1 - k * richtung[1], -k * richtung[2]]);
  return { hoehe, richtung, hell: norm(t.map((v, i) => v + 0.6 * unten[i])), u: roh > 1 ? -1 : u };
}
// 0.99.261 Gregor 14.12.: „Wenn weniger Wolken sind, hellere Nacht, wenn mehr sind, dunklere Nacht.“ Verschiebung der Nachtdunkelheit (Anteil wie nachtDunkel/100)
// durch die Bewölkung b (gemeinsam/wetter.mjs LAGEN: klar 0,08 → −0,19, bedeckt 0,62 → +0,19, trüb 0,95 → +0,42); ohne Angabe 0 (wie bis 0.99.260).
export const wolkenNacht = bew => (Number.isFinite(bew) ? klemme((bew - 0.35) * 0.7, -0.2, 0.45) : 0);
// Dunkelheit für die Sicht der KI (Soldaten, Panzer, Zombies): wolkenlos etwas weiter, bedeckt kürzer als in einer mittleren Nacht
export const sichtDunkel = (d, bew) => d * klemme(1 + 0.6 * wolkenNacht(bew), 0.85, 1.12);   // höchstens 12 % über voller Nacht (Sichtweiten werden nicht negativ)

// Farben (sRGB 0..1) je Stufe: Tag, Sonnenuntergang/-aufgang (warm), blaue Stunde, Nacht
const HIMMEL = { tag: [0.663, 0.78, 0.902], warm: [0.93, 0.6, 0.4], blau: [0.2, 0.26, 0.46] };
// Volle Nacht: Mondlicht, Himmelslicht (Umgebung), Himmel- und Nebelfarbe, Anteil, um den der Nebel näher rückt
export const NACHT_HELL = { mond: 0.75, himmelsLicht: 0.55, himmel: [0.03, 0.045, 0.1], nebel: 0.45 };
export const NACHT_DUNKEL = { mond: 0.2, himmelsLicht: 0.25, himmel: [0.012, 0.018, 0.042], nebel: 0.6 };
const HEMI_OBEN = { tag: [0.875, 0.918, 1], warm: [1, 0.78, 0.62], blau: [0.4, 0.45, 0.75], nacht: [0.3, 0.4, 0.72] };
const HEMI_UNTEN = { tag: [0.549, 0.541, 0.47], warm: [0.55, 0.4, 0.3], blau: [0.2, 0.2, 0.3], nacht: [0.08, 0.09, 0.14] };
const stufen = (f, d, warm) => (d < 0.5 ? mix(mix(f.tag, f.warm, warm), f.blau, d * 2) : mix(f.blau, f.nacht, d * 2 - 1));
const SONNE_HOCH = [1, 0.945, 0.84], SONNE_TIEF = [1, 0.5, 0.2], MOND = [0.55, 0.65, 1];

// 18.12. Gregor: „Nachts ist es teilweise zu dunkel – die Nächte anfangs länger dämmrig, früher ein Morgengrauen, das länger hält; stockfinster nur wenige
// Minuten oder abwechselnd von Nacht zu Nacht.“ Anteil der eingestellten Nachtdunkelheit im Lauf der Nacht (0..1): abends 0,42 → 0,6, dann kurz der dunkelste Teil
// (Plateau ±0,05 der Nachtlänge, über 90 % etwa 1,3 Spielstunden = 2½ echte Minuten), ab etwa zwei Dritteln das Morgengrauen 0,38 → 0,3. Abwechselnd: jede zweite Nacht wird es
// ganz finster (Spitze 1, die erste Nacht ist die hellere), sonst 0,62–0,82; die Lage der Spitze wandert etwas. abs: fortlaufende Spielstunden (Nummer der Nacht); ohne Angabe Nacht 0
const nachtZufall = (n, q) => { const v = Math.sin(n * 127.1 + q * 311.7) * 43758.5453; return v - Math.floor(v); };
export function nachtTiefe(h, c, abs) {
  const L = mod24(c.nachtEnde - c.nachtBeginn); if (L < 1e-6) return 1;
  const seit = mod24(h - c.nachtBeginn), a = seit < L ? seit / L : seit > L + (24 - L) / 2 ? 0 : 1;   // vor der Nacht (Abenddämmerung) 0, danach (Morgendämmerung) 1
  const n = Number.isFinite(abs) ? Math.floor((abs - c.nachtBeginn + 12) / 24) : 0;
  const spitze = ((n % 2) + 2) % 2 === 1 ? 1 : 0.62 + 0.2 * nachtZufall(n, 2), pk = 0.36 + 0.1 * nachtZufall(n, 3);
  const P = [[0, 0.42], [pk - 0.2, 0.6], [pk - 0.05, spitze], [pk + 0.05, spitze], [pk + 0.27, 0.38], [1, 0.3]];
  for (let i = 1; i < P.length; i++) if (a <= P[i][0]) { const [a0, v0] = P[i - 1], [a1, v1] = P[i]; return v0 + (v1 - v0) * glatt((a - a0) / Math.max(1e-6, a1 - a0)); }
  return P[P.length - 1][1];
}
// Alle Lichtwerte der Szene zu einer Spielstunde. Tag-Basis: Umgebung 1,35 und Sonne 1,9 wie vor 0.24.
// bew: Bewölkung 0…1 (0.99.261, macht die Nacht heller oder dunkler; ohne Angabe wie bis 0.99.260)
export function licht(h, c, bew, abs) {
  const d = dunkel(h, c), s = sonnenstand(h, c), tagW = 1 - d, m = mondstand(h, c);
  // 0.99.261: über NACHT_DUNKEL hinaus (Wolkendecke) weiter gerechnet, mit Untergrenzen; der Mond scheint bei dichten Wolken kaum durch
  const staerke = klemme((klemme((c.nachtDunkel ?? 100) / 100) + wolkenNacht(bew)) * nachtTiefe(h, c, abs), 0, 1.45), mondSicht = Number.isFinite(bew) ? 1 - 0.8 * glatt((bew - 0.45) / 0.45) : 1;
  const nachtWert = k => Math.max(k === 'himmelsLicht' ? 0.12 : 0.02, NACHT_HELL[k] + (NACHT_DUNKEL[k] - NACHT_HELL[k]) * staerke);
  const himmel = { ...HIMMEL, nacht: mix(NACHT_HELL.himmel, NACHT_DUNKEL.himmel, staerke).map(v => Math.max(0.006, v)) };
  const warm = tagW * Math.max(1 - klemme(s.hoehe / 0.45), 0.6 * klemme(d / 0.08));   // je tiefer die Sonne, desto roter; 24.12. in der langen Dämmerung von Anfang an Abend- bzw. Morgenrot
  const sonneAktiv = d < 0.5;
  const sonneI = 1.9 * glatt(s.hoehe / 0.14) * (0.5 + 0.5 * klemme(s.hoehe / 0.6)) * (sonneAktiv ? glatt((0.5 - d) * 2) : 0), mondI = sonneAktiv ? 0 : nachtWert('mond') * glatt((d - 0.5) * 2) * mondSicht * (0.35 + 0.65 * glatt(m.hoehe / 0.35));   // 0.99.261 tiefer Mond scheint schwächer
  return {
    dunkel: d, nachtStaerke: staerke, stunde: mod24(h), hoehe: s.hoehe, warm, mond: m, mondSicht,
    himmel: stufen(himmel, d, warm), hemiOben: stufen(HEMI_OBEN, d, warm), hemiUnten: stufen(HEMI_UNTEN, d, warm),
    hemiI: 1.35 * (1 - d) + nachtWert('himmelsLicht') * d,
    sonnenFarbe: sonneAktiv ? mix(SONNE_TIEF, SONNE_HOCH, klemme(s.hoehe / 0.5)) : MOND,
    sonnenI: sonneAktiv ? sonneI : mondI,
    richtung: sonneAktiv ? norm(s.richtung) : m.richtung, sonneAktiv,   // false: das Richtungslicht ist der Mond
    nebelF: 1 - nachtWert('nebel') * d,                     // Sichtweite des Nebels; nachts kürzer
  };
}
// Wirkung auf die Zombies: Sichtfaktor für einen Spieler (mit/ohne Taschenlampe) bei Dunkelheit d (0..1); w = { sichtOhne, sichtLampe } als Faktoren
export const nachtSicht = (d, lampe, w) => 1 + d * ((lampe ? w.sichtLampe : w.sichtOhne) - 1);
// Helligkeit selbstleuchtend gezeichneter Dinge ohne eigenes Licht (Blutflecken, Blut- und Staubteilchen): 1 am Tag und bei „hell wie früher“, in dunkler Nacht 0,25
export const unbeleuchtetHell = (d, staerke = 1) => 1 - 0.75 * klemme(d) * klemme(staerke);
