// Reihenhäuser (Schritt 1, Gregor 13.12.): reine Rechnung ohne three, Server und Client gleich. Erkennt
//  a) Gruppen aneinanderstoßender Wohnhäuser (hausReihen aus zaunarten.mjs) – jedes Haus der Gruppe ist eine Einheit,
//  b) einzelne lange, etwa rechteckige Wohnblöcke (Länge ≥ 12 m, Tiefe 7–13 m, ≤ 3 Geschosse), geteilt in Einheiten von 5,5–7,5 m Breite.
// Jedes Haus bekommt einen Rahmen (kleinstes umschließendes Rechteck, „vorn“ = Seite der Haustür bzw. fest per Hash).
// Koordinaten: x = Ost, z = Süd. Nummerierung der Einheiten entlang der Fassade von a nach b.
import { hausReihen } from './zaunarten.mjs';
import { hash01 } from './front.mjs';

export const REIHE_MIN_LAENGE = 12, TIEFE_MIN = 7, TIEFE_MAX = 13, ETAGEN_MAX = 3, BREITE_MIN = 5.5, BREITE_MAX = 7.5, RECHTECKIG = 0.85, RECHTECKIG_GRUPPE = 0.7, SAAT = 313, MAX_EINHEITEN = 12;

// kleinstes umschließendes Rechteck (Kantenrichtungen probieren): { cx, cz, ux, uz (lange Achse), len, tiefe, fuell }
export function umschliessend(ring) {
  const n = ring.length; let best = null, flaeche = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; flaeche += a[0] * b[1] - b[0] * a[1]; }
  flaeche = Math.abs(flaeche) / 2;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
    const ex = (b[0] - a[0]) / l, ez = (b[1] - a[1]) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of ring) { const u = x * ex + z * ez, v = -x * ez + z * ex; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const fl = (u1 - u0) * (v1 - v0); if (!best || fl < best.fl) best = { fl, ex, ez, u0, u1, v0, v1 };
  }
  if (!best) return null;
  let { ex, ez, u0, u1, v0, v1 } = best, du = u1 - u0, dv = v1 - v0;
  const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2, cx = mu * ex - mv * ez, cz = mu * ez + mv * ex;
  if (dv > du) { [ex, ez] = [-ez, ex]; [du, dv] = [dv, du]; }   // lange Achse nach u
  return { cx, cz, ux: ex, uz: ez, len: du, tiefe: dv, fuell: flaeche / Math.max(0.01, du * dv) };
}

// ringe: haeuser_grund.json; haeuser: haeuser_info.haeuser; → { einheiten[], trennlinien[], rahmen[] (je Haus oder null), einheitAn(haus, x, z) }
export function reihenEinheiten(ringe, haeuser) {
  const { reihe } = hausReihen(ringe), gross = new Map(); reihe.forEach((r, h) => { if (haeuser[h]?.kl === 'wohn') gross.set(r, (gross.get(r) ?? 0) + 1); });   // nur Wohnhäuser zählen (Garagen hängen oft an)
  const rahmen = new Array(ringe.length).fill(null), einheiten = [], trennlinien = [];
  const grund = [];   // Bereich je Haus für Nachbarprüfung
  ringe.forEach((ring, h) => {
    const info = haeuser[h]; if (!info || info.kl !== 'wohn' || !ring || ring.length < 3) return;
    const inGruppe = gross.get(reihe[h]) >= 2, o = umschliessend(ring); if (!o) return;
    const lang = o.len >= REIHE_MIN_LAENGE && o.tiefe >= TIEFE_MIN && o.tiefe <= TIEFE_MAX && (info.etagen ?? 2) <= ETAGEN_MAX && o.fuell >= RECHTECKIG;
    const gruppe = inGruppe && o.fuell >= RECHTECKIG_GRUPPE && o.tiefe >= 5 && o.len >= 4 && (info.etagen ?? 2) <= ETAGEN_MAX;
    if (!lang && !gruppe) return;
    // vorn = Normale zur Seite der Haustür; ohne Tür fest per Hash
    let vx = -o.uz, vz = o.ux; const t = info.tuer;
    if (t) { if ((t[0] - o.cx) * vx + (t[2] - o.cz) * vz < 0) { vx = -vx; vz = -vz; } }
    else if (hash01(h, 1, SAAT) < 0.5) { vx = -vx; vz = -vz; }
    // lange Achse so legen, dass a links der Fassade (von außen gesehen) liegt: u = (vz, -vx) bzw. umgekehrt – fest: u = (−vz, vx)
    const ux = -vz, uz = vx, n = lang ? Math.max(2, Math.min(Math.round(o.len / 6.5), Math.floor(o.len / BREITE_MIN))) : 1;
    if (lang && (o.len / n > BREITE_MAX + 0.01 || n > MAX_EINHEITEN)) return;   // passt nicht in 5,5–7,5 m
    rahmen[h] = { cx: o.cx, cz: o.cz, ux, uz, vx, vz, len: o.len, tiefe: o.tiefe, n, lang, reihe: reihe[h], flags: 0 };
  });
  const einhBreite = f => f.len / f.n;
  rahmen.forEach((f, h) => {
    if (!f) return;
    const fx = f.cx + f.vx * f.tiefe / 2, fz = f.cz + f.vz * f.tiefe / 2, w = einhBreite(f);
    for (let k = 0; k < f.n; k++) {
      const s0 = -f.len / 2 + k * w, s1 = s0 + w;
      einheiten.push({ haus: h, nr: k, n: f.n, a: [fx + f.ux * s0, fz + f.uz * s0], b: [fx + f.ux * s1, fz + f.uz * s1], vorn: [f.vx, f.vz], tiefe: f.tiefe, breite: w, reihe: f.reihe });
      if (k > 0) trennlinien.push({ haus: h, x: fx + f.ux * s0, z: fz + f.uz * s0, dx: -f.vx, dz: -f.vz, l: f.tiefe, links: k - 1, rechts: k });
    }
  });
  // Trennwände zwischen aneinanderstoßenden Häusern einer Gruppe: am Fassadenende, wenn dort ein anderes Haus der Reihe anliegt
  const gitter = new Map(), G = 8, zk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
  ringe.forEach((ring, h) => { if (!rahmen[h]) return; for (const [x, z] of ring) { const k = zk(x, z); (gitter.get(k) ?? gitter.set(k, []).get(k)).push([h, x, z]); } });
  rahmen.forEach((f, h) => {
    if (!f) return;
    const fx = f.cx + f.vx * f.tiefe / 2, fz = f.cz + f.vz * f.tiefe / 2;
    for (const s of [-1, 1]) {
      const px = fx + f.ux * s * f.len / 2, pz = fz + f.uz * s * f.len / 2; let nb = -1;
      for (let a = -1; a <= 1 && nb < 0; a++) for (let b = -1; b <= 1 && nb < 0; b++) for (const [h2, x, z] of gitter.get(((Math.floor(px / G) + a) * 65536) + Math.floor(pz / G) + b) ?? []) {
        if (h2 !== h && reihe[h2] === reihe[h] && Math.hypot(x - px, z - pz) < 1.2) { nb = h2; break; }
      }
      if (nb >= 0) f.flags |= s < 0 ? 1 : 2;   // Fassadenende stößt an ein Nachbarhaus (Bit 1 = Anfang a, Bit 2 = Ende b)
      if (nb > h) trennlinien.push({ haus: h, x: px, z: pz, dx: -f.vx, dz: -f.vz, l: f.tiefe, links: -1, rechts: -1, nachbar: nb });
    }
  });
  // Einheit an einer Stelle (Fassadenlängsrichtung) oder -1
  const einheitAn = (haus, x, z) => {
    const f = rahmen[haus]; if (!f) return -1;
    const u = (x - f.cx) * f.ux + (z - f.cz) * f.uz; return Math.max(0, Math.min(f.n - 1, Math.floor((u + f.len / 2) / (f.len / f.n))));
  };
  return { einheiten, trennlinien, rahmen, einheitAn };
}

// ---- Schritt 2: je Einheit eigener Putzton, Haustür- und Fensterladenfarbe (fest per hash01, Server und Client gleich) ----
// Putzpalette (sRGB, gedeckt): weiß, cremig, hellgelb, zartrosa, hellgrau, salbei, apricot, hellblaugrau
export const PUTZ = [[0.93, 0.92, 0.88], [0.89, 0.84, 0.70], [0.92, 0.85, 0.56], [0.89, 0.74, 0.70], [0.76, 0.76, 0.74], [0.69, 0.75, 0.62], [0.91, 0.75, 0.58], [0.72, 0.77, 0.81]];
const PUTZ_GEWICHT = [0.22, 0.18, 0.10, 0.10, 0.14, 0.10, 0.08, 0.08];
export const TUER = [[0.55, 0.12, 0.10], [0.15, 0.25, 0.50], [0.12, 0.30, 0.18], [0.33, 0.20, 0.10], [0.20, 0.21, 0.23], [0.90, 0.90, 0.88], [0.75, 0.58, 0.15], [0.35, 0.10, 0.20]];
export const LADEN = [[0.20, 0.38, 0.22], [0.30, 0.20, 0.12], [0.22, 0.23, 0.25], [0.90, 0.90, 0.88], [0.50, 0.15, 0.12], [0.40, 0.55, 0.70]];
export const HOLZ_ANTEIL = 0.18;

function putzWahl(u) { let s = 0; for (let i = 0; i < PUTZ_GEWICHT.length; i++) { s += PUTZ_GEWICHT[i]; if (u < s) return i; } return PUTZ.length - 1; }
// Stil der Einheit k von Haus h: Nachbareinheiten desselben Hauses haben nie denselben Putzton oder zweimal Holz hintereinander
export function einheitStil(haus, k, vorher = null) {
  let putz = putzWahl(hash01(haus, k, SAAT + 1)), z = 0;
  while (vorher && putz === vorher.putz && z++ < 20) putz = putzWahl(hash01(haus, k + 100 * z, SAAT + 1));
  const holz = hash01(haus, k, SAAT + 2) < HOLZ_ANTEIL && !(vorher && vorher.holz) ? 1 : 0;
  return { putz, holz, tuer: Math.floor(hash01(haus, k, SAAT + 3) * TUER.length), laden: Math.floor(hash01(haus, k, SAAT + 4) * LADEN.length) };
}
export function stilListe(haus, n) { const l = []; for (let k = 0; k < n; k++) l.push(einheitStil(haus, k, l[k - 1] ?? null)); return l; }
// Code je Einheit für die Datentextur: Putzindex (0–7) + 8 · Holz (4 Bit); 6 Einheiten je Zahl (24 Bit, in Float32 exakt)
export function stilPaket(haus, n) { const l = stilListe(haus, Math.min(n, MAX_EINHEITEN)), p = [0, 0]; l.forEach((s, k) => { p[k < 6 ? 0 : 1] += (s.putz + 8 * s.holz) * 16 ** (k % 6); }); return p; }
