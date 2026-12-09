// Vor Garagentoren bleiben 5 m frei (Gregor 8.12.: „Zäune, Laternen und Büsche stehen vor den Toren“). EINE Regel für Server UND Client, einmal beim Laden gerechnet:
// je Garagentor ein Rechteck (Tiefe TIEFE nach außen, Torbreite + SEITE je Seite), in einem 8-m-Raster. Zaun-/Hecken-/Mauerstücke (≤ 2,5 m lang), Büsche, Laternen,
// Straßenmöbel, Straßendinge und Gartendinge im Streifen entfallen; Bäume und Häuser bleiben. Garagentor = Tor-Instanz (haeuser_inst.bin), die an einer Garage liegt.
import { garagenVerzeichnis } from './garagen.mjs';
import { BUSCH_NAMEN, BUSCH_RADIUS } from './buesche.mjs';
export const TIEFE = 5, SEITE = 0.5, ZELLE = 8, VOR = 0.3;   // m; VOR: so weit hinter der Torlinie (Wanddicke) beginnt der Streifen
const schl = (i, j) => (i + 4096) * 8192 + (j + 4096);

// tore: instanzenVon(…, 'tor') → [{ x, z, nx, nz, hb }] (n = Blickrichtung nach außen, hb = halbe Streifenbreite)
export function torStreifen(grund, info, tore) {
  const aus = [], v = garagenVerzeichnis(grund, info); if (!tore?.st) return aus;
  for (let i = 0; i < tore.n; i++) { const o = i * tore.st, x = tore.a[o], z = tore.a[o + 2], yaw = tore.a[o + 3], b = tore.a[o + 4]; if (v.bei(x, z) >= 0) aus.push({ x, z, nx: Math.sin(yaw), nz: Math.cos(yaw), hb: b / 2 + SEITE }); }
  return aus;
}
export class TorFrei {
  constructor(streifen = []) {
    this.s = streifen; this.gitter = new Map();
    streifen.forEach((s, k) => {
      const ex = [-s.hb, s.hb].flatMap(u => [-VOR, TIEFE].map(t => [s.x + s.nz * u + s.nx * t, s.z - s.nx * u + s.nz * t]));
      const xs = ex.map(p => p[0]), zs = ex.map(p => p[1]);
      for (let i = Math.floor(Math.min(...xs) / ZELLE); i <= Math.floor(Math.max(...xs) / ZELLE); i++) for (let j = Math.floor(Math.min(...zs) / ZELLE); j <= Math.floor(Math.max(...zs) / ZELLE); j++) { const c = schl(i, j); (this.gitter.get(c) ?? this.gitter.set(c, []).get(c)).push(k); }
    });
  }
  // Kreis (x, z, r) berührt einen Streifen? (Rechteck um r erweitert)
  imStreifen(x, z, r = 0) {
    const l = this.gitter.get(schl(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return false;
    for (const k of l) { const s = this.s[k], dx = x - s.x, dz = z - s.z, t = dx * s.nx + dz * s.nz, u = dx * s.nz - dz * s.nx; if (t >= -VOR - r && t <= TIEFE + r && Math.abs(u) <= s.hb + r) return true; }
    return false;
  }
  // Strecke berührt einen Streifen? (nur die Streifen der Zellen an Anfang, Mitte und Ende; Stücke sind kurz, ≤ 2,5 m)
  schneidet(x0, z0, x1, z1) {
    const ks = new Set(); for (const q of [0, 0.5, 1]) for (const k of this.gitter.get(schl(Math.floor((x0 + (x1 - x0) * q) / ZELLE), Math.floor((z0 + (z1 - z0) * q) / ZELLE))) ?? []) ks.add(k);
    for (const k of ks) {
      const s = this.s[k]; let a = 0, b = 1;
      const p0 = (x0 - s.x) * s.nz - (z0 - s.z) * s.nx, p1 = (x1 - s.x) * s.nz - (z1 - s.z) * s.nx, q0 = (x0 - s.x) * s.nx + (z0 - s.z) * s.nz, q1 = (x1 - s.x) * s.nx + (z1 - s.z) * s.nz;
      const kappen = (c0, c1, lo, hi) => { const d = c1 - c0; if (Math.abs(d) < 1e-9) return c0 >= lo && c0 <= hi; let t0 = (lo - c0) / d, t1 = (hi - c0) / d; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); return a <= b; };
      if (kappen(p0, p1, -s.hb, s.hb) && kappen(q0, q1, -VOR, TIEFE)) return true;
    }
    return false;
  }
  // zaeune.json-Liste [[art, höhe, x0, z0, x1, z1], …] ohne Stücke im Streifen
  zaeuneDaten(d) { return d?.l ? { ...d, l: this.zaeuneOhne(d.l) } : d; }
  zaeuneOhne(l) { return l.filter(e => !this.schneidet(e[2], e[3], e[4], e[5])); }
  // pflanzen.json (wird verändert): Büsche im Streifen entfallen → Anzahl
  buescheOhne(pflanzen) {
    const arten = pflanzen?.arten?.map((n, i) => (BUSCH_NAMEN.includes(n) ? i : -1)).filter(i => i >= 0); if (!arten?.length || !this.s.length) return 0;
    const vorher = pflanzen.p.length; pflanzen.p = pflanzen.p.filter(e => !arten.includes(e[2]) || !this.imStreifen(e[0], e[1], BUSCH_RADIUS * e[3] * 0.5)); return vorher - pflanzen.p.length;
  }
}
export const KEIN_TORFREI = new TorFrei();
