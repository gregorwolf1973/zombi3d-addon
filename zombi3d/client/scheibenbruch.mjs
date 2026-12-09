// 0.83.0 Zerschossene Fenster: Jeder Schuss (eigene, fremde, Soldaten), der eine Fensterscheibe durchschlägt, lässt sie zerspringen – Splitter, Klirren –
// und sie bleibt kaputt (haus.kaputt, Glas-Shader client/nachtlicht.mjs). Die Nummer geht an den Server (server/scheiben.mjs), der sie allen und
// Beitretenden schickt. Druckwellen (Einschläge) lassen Scheiben im Umkreis platzen; das rechnet jeder Client gleich aus (keine Meldung nötig).
import { hash01 } from '../gemeinsam/front.mjs';

const ZELLE = 12;   // m Raster für die Suche
export const DRUCK_R = [5, 14, 32];
// Paket 3 (Gregor 7.12.): „Schuss von innen lässt Glas ganz herausfallen“ – Meldung i + GANZ, kaputt-Wert ≥ 3 (Glas-Shader client/nachtlicht.mjs: alles offen)
export const GANZ = 1 << 24;   // m, in denen eine Druckwelle (Einschlag Stufe 1–3) Scheiben bricht: innen alle, nach außen immer weniger

export class ScheibenBruch {
  static aktiv = null;   // die eine im Spiel (Schüsse und Einschläge melden sich hier)
  // k: { haus (baueHaeuser: fenster, kaputt, lichtGeaendert), netz, effekte, ton: () => Ton }
  constructor(k) {
    Object.assign(this, k); ScheibenBruch.aktiv = this; this.raster = new Map(); this.gemeldet = []; this.geaendert = false; this.zahl = 0; this.kaputt = new Set(); this.ganz = new Set();
    (this.haus?.fenster ?? []).forEach((w, i) => { const s = `${Math.floor(w.x / ZELLE)},${Math.floor(w.z / ZELLE)}`; let l = this.raster.get(s); if (!l) this.raster.set(s, l = []); l.push(i); });
    if (this.netz) {
      this.netz.ereignis.fb = l => { for (const c of l) this.brechen(c % GANZ, false, true, null, c >= GANZ); };
      this.netz.ereignis.fba = l => { if (!l.length) { this.kaputt.clear(); this.ganz.clear(); this.runde = (this.runde ?? 0) + 1; return; } for (const c of l) this.brechen(c % GANZ, false, false, null, c >= GANZ); };
    }
  }
  // nach Kriegsschaden.setzen (setzt kaputt neu): die zerschossenen wieder eintragen
  anwenden() { const k = this.haus?.kaputt; if (!k) return; for (const i of this.kaputt) k[i] = Math.max(k[i], (this.ganz.has(i) ? 3.3 : 1.3) + (i % 7) * 0.06); this.geaendert = true; }
  // Fensternummern nahe der Strecke a → b ([x,y,z])
  *naehe(a, b) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(L / (ZELLE * 0.5))), da = new Set();
    for (let s = 0; s <= n; s++) {
      const x = a[0] + (b[0] - a[0]) * s / n, z = a[2] + (b[2] - a[2]) * s / n, cx = Math.floor(x / ZELLE), cz = Math.floor(z / ZELLE);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${cx + i},${cz + j}`; if (da.has(k)) continue; da.add(k); yield* this.raster.get(k) ?? []; }
    }
  }
  // Schuss von a nach b (Einschlagpunkt): durchschlagene Scheiben zerspringen. melden: an den Server (eigene und gesehene Schüsse)
  schuss(a, b, melden = true) {
    const f = this.haus?.fenster; if (!f || !a || !b) return 0;
    let n = 0; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    for (const i of this.naehe(a, b)) {
      if (this.kaputt.has(i)) continue;
      const w = f[i], nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), dn = d[0] * nx + d[2] * nz; if (Math.abs(dn) < 1e-6) continue;
      const t = ((w.x - a[0]) * nx + (w.z - a[2]) * nz) / dn; if (t <= 0 || t > 1.02) continue;
      const px = a[0] + d[0] * t - w.x, py = a[1] + d[1] * t - w.y, pz = a[2] + d[2] * t - w.z;
      if (Math.abs(px * nz - pz * nx) > w.sx / 2 || Math.abs(py) > w.sy / 2) continue;   // Tangente (cos yaw, −sin yaw)
      this.brechen(i, melden, true, [Math.sign(dn) * nx, Math.sign(dn) * nz], dn > 0); n++;   // dn > 0: von innen nach außen (Normale zeigt hinaus)
    }
    return n;
  }
  // Druckwelle bei p mit Stufe s (1–3); still = ohne Splitter/Klang (Beitritt). Gleiches Ergebnis auf allen Clients (Hash aus Nummer und Ort)
  druck(p, s, still = false) {
    const f = this.haus?.fenster, R = DRUCK_R[s - 1] ?? 0; if (!f || !R) return 0;
    let n = 0;
    for (const i of this.naehe([p[0] - R, 0, p[2]], [p[0] + R, 0, p[2]])) {
      if (this.kaputt.has(i)) continue;
      const w = f[i], d = Math.hypot(w.x - p[0], w.y - p[1], w.z - p[2]); if (d > R) continue;
      const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), zu = (p[0] - w.x) * nx + (p[2] - w.z) * nz, chance = (1 - d / R) * 1.6 * (zu > 0 ? 1 : 0.35);   // abgewandte Seite: weniger
      if (hash01(i, Math.round(p[0]) * 31 + Math.round(p[2]), 77) > chance) continue;
      this.brechen(i, false, !still && n < 25, [-Math.sign(zu) * nx, -Math.sign(zu) * nz], zu < 0 && d < R * 0.6); n++;   // Druck von innen drückt die Scheibe ganz hinaus
    }
    return n;
  }
  brechen(i, melden, sichtbar, nach = null, ganz = false) {
    const k = this.haus?.kaputt, w = this.haus?.fenster?.[i]; if (!k || !w || this.kaputt.has(i)) return;
    this.kaputt.add(i); this.zahl++; if (ganz) this.ganz.add(i);
    k[i] = Math.max(k[i], (ganz ? 3 : hash01(i, 5, 9) < 0.35 ? 2 : 1) + 0.45 * hash01(i, 6, 9)); this.geaendert = true;
    if (melden) this.gemeldet.push(ganz ? i + GANZ : i);
    if (!sichtbar) return;
    const [nx, nz] = nach ?? [Math.sin(w.yaw), Math.cos(w.yaw)], e = this.effekte?.glas ?? this.effekte?.funken;
    e?.ausstossen(w.x, w.y, w.z, (w.klein ? 10 : 18) * (ganz ? 2 : 1), { v: [nx * (ganz ? 3.2 : 2.5), -0.5, nz * (ganz ? 3.2 : 2.5)], streu: Math.max(0.6, w.sx * 0.6), auf: 1, leben: ganz ? 1.5 : 1.1 });
    this.ton?.()?.spiele('fensterBruch', [w.x, w.y, w.z], 0.85, 0.9 + hash01(i, 8, 9) * 0.25);
  }
  // je Bild: Glas einmal übertragen, Meldungen gesammelt senden
  aktualisieren() {
    if (this.geaendert) { this.geaendert = false; this.haus?.lichtGeaendert?.(); }
    if (this.gemeldet.length) { try { this.netz?.raum?.send('fb', this.gemeldet.splice(0, 40)); } catch { this.gemeldet.length = 0; } }
  }
}
