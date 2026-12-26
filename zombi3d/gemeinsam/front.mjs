// 0.72.2 Gefecht: Der Gegner kommt immer aus Nordosten. Die Demarkationslinie läuft quer dazu (Nordwest–Südost), `d` Meter vom Bezugspunkt (Safehouse)
// nach Nordosten. Weltkoordinaten: x nach Osten, z nach Süden.
// 0.74.0: Die Linie ist nicht mehr gerade. Der Server legt sie entlang echter Straßen (server/frontlinie.mjs) und schickt sie als Kurve `k` mit:
// je `dt` m entlang der Linie (ab t0) die Lage n in m nach Nordosten. Jedes Haus liegt damit auf einer Seite; Straßen sind die Grenze.
import { kampfplatzSchaden } from './kampfplatz.mjs';
const W = Math.SQRT1_2;
export const SEITE = { BW: 'bw', N: 'n' };   // 0.74.0 jede Figur gehört einer Seite (Spieler, Bots, Soldaten); Grundlage für Seitenwahl und Spieler gegeneinander
// LVL2 (Stufe 3): Die Richtung zum Feind ist eine Eigenschaft des Levels (gemeinsam/levelkatalog.mjs `front`). Die beiden Objekte bleiben dieselben (alle Module importieren sie),
// frontRichtungSetzen() ändert sie an Ort und Stelle – ein Prozess spielt immer genau ein Level (Server: beim Start, Client: nach /info). Vorgabe: Nordost (Geretsried).
export const NORDOST = { x: W, z: -W }, ENTLANG = { x: W, z: W };   // NORDOST = Richtung zum Feind (Name aus Geretsried), ENTLANG = quer dazu (90° rechts davon, bei Nordost: Südost)
export const FRONT_RICHTUNGEN = Object.freeze({ NORD: [0, -1], NORDOST: [W, -W], OST: [1, 0], SUEDOST: [W, W], SUED: [0, 1], SUEDWEST: [-W, W], WEST: [-1, 0], NORDWEST: [-W, -W] });
const HIMMEL = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
export function frontRichtungSetzen(name = 'NORDOST') {
  const r = FRONT_RICHTUNGEN[name] ?? FRONT_RICHTUNGEN.NORDOST;
  NORDOST.x = r[0]; NORDOST.z = r[1]; ENTLANG.x = -r[1]; ENTLANG.z = r[0];   // ENTLANG = NORDOST um 90° im Uhrzeigersinn (von oben, x Ost, z Süd): Nordost (W, −W) → (W, W)
  return NORDOST;
}
// Himmelsrichtung als Wort: seite N (Feind) kommt aus der Richtung NORDOST, die Bundeswehr (BW) aus der Gegenrichtung
export const himmelsName = (seite = SEITE.N) => { const s = seite === SEITE.BW ? -1 : 1, w = Math.atan2(s * NORDOST.x, -s * NORDOST.z); return HIMMEL[(Math.round(w / (Math.PI / 4)) + 8) % 8]; };
export const frontLage = (ref, p) => (p.x - ref.x) * NORDOST.x + (p.z - ref.z) * NORDOST.z;      // m nach Nordosten
export const frontQuer = (ref, p) => (p.x - ref.x) * ENTLANG.x + (p.z - ref.z) * ENTLANG.z;      // m entlang der Linie (nach Südosten)
export const frontPunkt = (ref, n, t) => ({ x: ref.x + NORDOST.x * n + ENTLANG.x * t, z: ref.z + NORDOST.z * n + ENTLANG.z * t });

// Lage der Linie (m nach Nordosten) an der Stelle t entlang der Linie; ohne Kurve gerade bei d
export function linieAn(f, t) {
  const k = f.k; if (!k || !k.n?.length) return f.d;
  const i = (t - k.t0) / k.dt, n = k.n; if (i <= 0) return n[0]; if (i >= n.length - 1) return n[n.length - 1];
  const a = Math.floor(i), u = i - a; return n[a] * (1 - u) + n[a + 1] * u;
}
// m jenseits der Linie (> 0: Feindgebiet, < 0: eigene Seite)
export const jenseits = (f, p) => frontLage(f, p) - linieAn(f, frontQuer(f, p));
// Punkte der Linie zum Zeichnen (von t0 bis t1, Schritt s)
export function linienPunkte(f, t0 = -3000, t1 = 3000, s = 8) {
  const aus = [], k = f.k, a = k ? Math.max(t0, k.t0 - 400) : t0, b = k ? Math.min(t1, k.t0 + k.dt * (k.n.length - 1) + 400) : t1;
  if (a > t0) aus.push(frontPunkt(f, linieAn(f, t0), t0));
  for (let t = a; t < b; t += k ? Math.min(s, k.dt) : b - a) aus.push(frontPunkt(f, linieAn(f, t), t));
  aus.push(frontPunkt(f, linieAn(f, b), b)); if (b < t1) aus.push(frontPunkt(f, linieAn(f, t1), t1));
  return aus;
}

// LVL2 Stufe 5 (Gregor 19.12.: „gebaute Linie“): feste Frontlinie aus Weltpunkten (verteidigung.json `front`) als Kurve im Rahmen von f (Bezugspunkt Safehouse)
export function kurveAusLinie(f, punkte, dt = 4) {
  const tn = punkte.map(([x, z]) => [frontQuer(f, { x, z }), frontLage(f, { x, z })]).sort((a, b) => a[0] - b[0]);
  if (tn.length < 2) return null;
  const t0 = Math.ceil(tn[0][0] / dt) * dt, n = []; let j = 0;
  for (let t = t0; t <= tn[tn.length - 1][0]; t += dt) { while (j + 2 < tn.length && tn[j + 1][0] < t) j++; const [ta, na] = tn[j], [tb, nb] = tn[j + 1], u = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0; n.push(+(na + (nb - na) * u).toFixed(2)); }
  return { t0, dt, n };
}

// fester Zufall 0..1 aus zwei Zahlen und einer Saat (Server und Client gleich)
export function hash01(a, b, s = 0) {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(s | 0, 83492791)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
// 0.74.0 Kriegsschaden an einer Stelle (0 = heil … 1 = verwüstet): jenseits der Linie schwer (ab 0,55, nach 150 m bis 0,95), diesseits nur in den ersten
// 60 m; dazu je Häuserblock (Raster 30 m) stärker oder schwächer getroffen
export const SCHADEN_RASTER = 30;
export function schaden(f, x, z) {
  const j = jenseits(f, { x, z }), grund = Math.max(kampfplatzSchaden(x, z), j > 0 ? 0.55 + 0.4 * Math.min(1, j / 150) : 0.35 * (1 + j / 60));   // 26.12. umkämpfte Plätze (gemeinsam/kampfplatz.mjs)
  if (grund <= 0) return 0;
  const block = 0.45 + 0.85 * hash01(Math.floor(x / SCHADEN_RASTER), Math.floor(z / SCHADEN_RASTER), (f.saat ?? 0) + 17);
  return Math.min(1, grund * block);
}
