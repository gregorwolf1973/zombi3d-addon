// 0.98.0 Gregor: Wetter für beide Spielarten, reine Rechnung (Server und Client). Alles hängt an der absoluten Spielzeit (Spielstunden seit Levelbeginn) und einer Saat,
// damit alle Mitspieler (und ein später Beitretender) dasselbe sehen. Bewölkung b (0…1): glatte Kurve zwischen Stützpunkten alle 3–6 Spielstunden.
// Stufen: klar < 0,25 ≤ heiter < 0,5 ≤ bedeckt < 0,75 ≤ trüb. Regen nur als kurzer Schauer (1–4 echte Minuten) bei trüb. Morgennebel (Spielzeit), bei trüb etwas häufiger.
export const NEBEL_ANTEIL = 0.7, TRUEB_VORGABE = 20, SCHAUER_WAHL = { aus: 0, selten: 0.3, normal: 0.7 }, SCHAUER_JETZT_S = 120;
export const LAGEN = { klar: 0.08, bedeckt: 0.62, trueb: 0.95 };
const STUETZ = 4.5, JITTER = 0.75, BEDECKT_ANTEIL = 0.22;
const zufall = (n, salz, saat = 0) => { let h = ((n + 7) * 2654435761 + salz * 40503 + (saat | 0) * 97) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mod24 = h => ((h % 24) + 24) % 24;
export const stufeVon = b => (b < 0.25 ? 'klar' : b < 0.5 ? 'heiter' : b < 0.75 ? 'bedeckt' : 'trüb');

const knotenZeit = (i, saat) => STUETZ * i + JITTER * (2 * zufall(i, 10, saat) - 1);   // Abstand benachbarter Stützpunkte 3…6 Spielstunden
function knotenWert(i, saat, trueb) {
  const pT = Math.max(0, Math.min(1, trueb)), pB = Math.min(BEDECKT_ANTEIL, 1 - pT), u = zufall(i, 11, saat), r = zufall(i, 12, saat);
  if (u < pT) return 0.8 + 0.2 * r;                       // trüb
  if (u < pT + pB) return 0.52 + 0.22 * r;                // bedeckt
  return u < pT + pB + (1 - pT - pB) / 2 ? 0.04 + 0.19 * r : 0.28 + 0.2 * r;   // klar / heiter
}
// abs = Spielstunden (absolut), trueb = Anteil trüber Stützpunkte 0…1
export function bewoelkung(abs, saat = 0, trueb = TRUEB_VORGABE / 100) {
  const i0 = Math.floor(abs / STUETZ);
  for (let i = Math.max(0, i0 - 1); i <= i0 + 1; i++) {
    const a = knotenZeit(i, saat), b = knotenZeit(i + 1, saat);
    if (abs >= a && abs < b) { const va = knotenWert(i, saat, trueb), vb = knotenWert(i + 1, saat, trueb); return va + (vb - va) * glatt(a, b, abs); }
  }
  return knotenWert(Math.max(0, i0), saat, trueb);
}
// Schauer: Zeitfenster von mindestens einer Spielstunde und 6 echten Minuten, darin höchstens ein Schauer (Wahrscheinlichkeit p, Beginn im ersten Drittel, nur bei b > 0,75);
// Dauer 1–4 echte Minuten, Ein-/Ausblenden bis 30 s. Fenster länger als jeder Schauer → kein Dauerregen, höchstens einer je Spielstunde.
export function schauer(abs, o = {}) {
  const p = typeof o.schauer === 'number' ? o.schauer : SCHAUER_WAHL[o.schauer ?? 'normal'] ?? 0;
  if (p <= 0) return 0;
  const tm = Math.max(1, o.tagMinuten ?? 45), proStunde = tm / 24 * 60, fenster = Math.max(1, 360 / proStunde), k = Math.floor(abs / fenster);   // proStunde = echte Sekunden je Spielstunde
  let best = 0;
  for (let kk = Math.max(0, k - 1); kk <= k; kk++) {
    if (zufall(kk, 20, o.saat) >= p) continue;
    const start = (kk + 0.3 * zufall(kk, 21, o.saat)) * fenster, dauer = 60 + 180 * zufall(kk, 22, o.saat), t = (abs - start) * proStunde;
    if (t < 0 || t > dauer || bewoelkung(start, o.saat, o.trueb) <= 0.75) continue;
    const f = Math.min(30, dauer / 3); best = Math.max(best, glatt(0, f, t) * glatt(0, f, dauer - t));
  }
  return best;
}
// Morgennebel (4:30–9:30 Spielzeit), pro Spieltag gewürfelt
export const nebel = (abs, b = 0, saat = 0) => (zufall(Math.floor(abs / 24), 2, saat) < 0.6 + 0.2 * b ? glatt(4.5, 6, mod24(abs)) * (1 - glatt(7.5, 9.5, mod24(abs))) : 0);
// 26.12. Wetrowsk: Bora, der eisige Fallwind an der Schwarzmeerküste. Etwa alle 14 echten Minuten ein Schneesturm von 3–5 min (40 s Anlauf): kaum Sicht (die Weltsicht des Servers folgt
// über `nebel`, gemeinsam/sichtweite.mjs), dazwischen leichter Schneefall je nach Bewölkung. Vor jedem Sturm liegen mindestens BORA.ruhe Sekunden Ruhe (auch gleich nach dem Start des Gebiets).
export const BORA = { fenster: 840, dauer: [180, 300], anlauf: 40, ruhe: 240, nebel: 0.9 };
export function sturm(abs, o = {}) {
  const tm = Math.max(1, o.tagMinuten ?? 45), s = abs * tm / 24 * 60, k = Math.floor(s / BORA.fenster); let best = 0;   // s = echte Sekunden
  for (let i = Math.max(0, k - 1); i <= k; i++) {
    const [d0, d1] = BORA.dauer, dauer = d0 + (d1 - d0) * zufall(i, 51, o.saat), start = i * BORA.fenster + BORA.ruhe + (BORA.fenster - BORA.ruhe - dauer) * zufall(i, 50, o.saat), t = s - start;
    if (t > 0 && t < dauer) best = Math.max(best, glatt(0, BORA.anlauf, t) * glatt(0, BORA.anlauf, dauer - t));
  }
  return best;
}
// o = { saat, trueb (0…1), schauer ('aus'|'selten'|'normal'), tagMinuten, lage ('echt'|'klar'|'bedeckt'|'trueb'), jetztS (Sekunden seit „Schauer jetzt“, sonst undefined), bora: Karte mit Schnee und Stürmen } → { b, regen, nebel, schnee, sturm }
export function wetterZustand(abs, o = {}) {
  const lage = o.lage ?? 'echt';
  if (o.bora) {   // Schnee statt Regen; „Schauer jetzt“ ruft den Sturm
    const b0 = LAGEN[lage] ?? bewoelkung(abs, o.saat, Math.max(0.35, o.trueb ?? 0)), t = o.jetztS, S = Math.max(lage === 'echt' ? sturm(abs, o) : 0, t !== undefined && t >= 0 && t <= SCHAUER_JETZT_S ? glatt(0, 25, t) * glatt(0, 25, SCHAUER_JETZT_S - t) : 0);
    return { b: Math.max(b0, 0.97 * glatt(0, 0.4, S)), regen: 0, nebel: Math.max(0.6 * nebel(abs, b0, o.saat), BORA.nebel * S), schnee: Math.max(0.55 * glatt(0.45, 0.9, b0), S), sturm: S };
  }
  let b = LAGEN[lage] ?? bewoelkung(abs, o.saat, o.trueb ?? TRUEB_VORGABE / 100), regen = lage === 'echt' ? schauer(abs, o) * glatt(0.55, 0.75, b) : 0;
  const j = o.jetztS;
  if (j !== undefined && j >= 0 && j <= SCHAUER_JETZT_S) { const f = 30; b = Math.max(b, 0.95 * glatt(0, 10, j)); regen = Math.max(regen, glatt(0, f, j) * glatt(0, f, SCHAUER_JETZT_S - j)); }
  return { b, regen, nebel: nebel(abs, b, o.saat) };
}

// 12.12. Gregor: Wind im normalen Spiel passend zum Wetter – mal windstill, mal 1–3 m/s, nie schneller, ein paar Böen. Grundwind aus Spielzeit + Saat + Wetterlage
// (Server und Client gleich: Rauchgranaten-Sperre, gemeinsam/nebel.mjs), Böen nur im Client (Rauch, Feuer, Pflanzen; boe()).
export const WIND_MAX = 3, WIND_GRUND_MAX = 2.3;
// 25.12. Gregor: „Mach in Kertsch mehr Wind, das ist am Meer“ – Karten mit wind: 'meer' (gemeinsam/levelkatalog.mjs): nie windstill, meist 2,5–4 m/s, kräftige Böen, aus Nordost vom Meer herein
export const WIND_MEER = { min: 2, faktor: 1.0, grund: 4.2, max: 6.5, boe: 2.6 };
// Bora: schon ohne Sturm frisch, im Sturm + `sturm` m/s (Windstärke 7–8, in Böen mehr)
export const WIND_BORA = { min: 2.5, faktor: 1.0, grund: 5, sturm: 10, max: 19, boe: 3.6 };
const windKnoten = (k, saat) => ({ s: zufall(k, 30, saat), d: zufall(k, 31, saat) });
// abs Spielstunden, w = { b, regen, nebel, sturm } (wetterZustand) → [x, z] in m/s (Richtung, in die er weht; meist aus Westen). art: `wind` der Karte ('meer', 'bora' oder nichts)
export function windGrund(abs, w = {}, saat = 0, art = null) {
  const b = w.b ?? 0.3, k = Math.floor(abs / 2), t = glatt(0, 1, abs / 2 - k), A = windKnoten(k, saat), B = windKnoten(k + 1, saat);
  const s = A.s + (B.s - A.s) * t, d = A.d + (B.d - A.d) * t;
  const still = Math.max(glatt(0.18, 0.4, s), glatt(0.45, 0.7, b));   // bei Sonne oft windstill, bei Wolken kaum
  let v = (0.5 + 1.5 * b) * (0.45 + 0.75 * s) * still + 0.6 * (w.regen ?? 0);
  v = Math.min(WIND_GRUND_MAX, v * (1 - 0.85 * (w.nebel ?? 0)));
  const M = art === 'bora' ? WIND_BORA : art === 'meer' ? WIND_MEER : null;
  if (M) { const u = Math.min(M.grund, M.min + v * M.faktor) + (M.sturm ?? 0) * (w.sturm ?? 0), g = Math.PI - 0.55 + (d - 0.5) * 1.6; return [Math.cos(g) * u, Math.sin(g) * u]; }   // weht nach Südwesten ± 45°
  const a = (d - 0.5) * 2.2;   // Westwind ± 63°: weht nach +x
  return [Math.cos(a) * v, Math.sin(a) * v];
}
// Böe (0…1) zur echten Zeit sek: in drei von vier 50-s-Abschnitten eine Böe von 3–7 s
export function boe(sek, saat = 0) {
  const n = Math.floor(sek / 50); let m = 0;
  for (let i = n - 1; i <= n; i++) {
    if (zufall(i, 40, saat) > 0.75) continue;
    const start = i * 50 + 40 * zufall(i, 41, saat), dauer = 3 + 4 * zufall(i, 42, saat), t = sek - start;
    if (t > 0 && t < dauer) m = Math.max(m, (0.5 + 0.5 * zufall(i, 43, saat)) * glatt(0, dauer * 0.3, t) * glatt(0, dauer * 0.5, dauer - t));
  }
  return m;
}
// Grundwind + Böe, höchstens WIND_MAX; bei Windstille fast keine Böen
export function windMitBoe([x, z], b, art = null) {
  const v = Math.hypot(x, z); if (v < 1e-3) return [0, 0];
  const M = art === 'bora' ? WIND_BORA : art === 'meer' ? WIND_MEER : null, neu = M ? Math.min(M.max, v + b * M.boe) : Math.min(WIND_MAX, v + b * 1.1 * glatt(0.15, 0.8, v)), f = neu / v;
  return [x * f, z * f];
}
