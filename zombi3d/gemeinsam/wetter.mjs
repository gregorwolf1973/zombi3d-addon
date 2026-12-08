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
// o = { saat, trueb (0…1), schauer ('aus'|'selten'|'normal'), tagMinuten, lage ('echt'|'klar'|'bedeckt'|'trueb'), jetztS (Sekunden seit „Schauer jetzt“, sonst undefined) } → { b, regen, nebel }
export function wetterZustand(abs, o = {}) {
  const lage = o.lage ?? 'echt';
  let b = LAGEN[lage] ?? bewoelkung(abs, o.saat, o.trueb ?? TRUEB_VORGABE / 100), regen = lage === 'echt' ? schauer(abs, o) * glatt(0.55, 0.75, b) : 0;
  const j = o.jetztS;
  if (j !== undefined && j >= 0 && j <= SCHAUER_JETZT_S) { const f = 30; b = Math.max(b, 0.95 * glatt(0, 10, j)); regen = Math.max(regen, glatt(0, f, j) * glatt(0, f, SCHAUER_JETZT_S - j)); }
  return { b, regen, nebel: nebel(abs, b, o.saat) };
}
