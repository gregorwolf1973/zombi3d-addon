// 0.83.0 Zerschossene Fenster: Jeder Schuss (eigene, fremde, Soldaten), der eine Fensterscheibe durchschlägt, beschädigt sie – Splitter, Klirren –
// und sie bleibt kaputt (haus.kaputt, Glas-Shader client/nachtlicht.mjs). Der Zustand geht an den Server (server/scheiben.mjs), der ihn allen und
// Beitretenden schickt. Druckwellen (Einschläge) lassen Scheiben im Umkreis platzen; das rechnet jeder Client gleich aus (keine Meldung nötig).
// 0.99.251 (Gregor: „entweder ein Loch, oder die Scheibe stürzt ein“): Ein Treffer von außen lässt an der Trefferstelle ein Einschussloch mit
// Spinnennetz-Rissen (bis zu 2 je Scheibe) oder die Scheibe stürzt ein (1. Treffer 35 %, 2. 50 %, 3. immer). Von innen fällt sie ganz heraus.
import { hash01 } from '../gemeinsam/front.mjs';
import { FENSTER_B, FENSTER_H, SCHEIBE_B, SCHEIBE_H } from './fensterzimmer.mjs';

const ZELLE = 12;   // m Raster für die Suche
export const DRUCK_R = [5, 14, 32];   // m, in denen eine Druckwelle (Einschlag Stufe 1–3) Scheiben bricht: innen alle, nach außen immer weniger
// Meldung = Fensternummer + GANZ × Zustand. Zustand = Art + 4 × (Loch1 + 4096 × Loch2); Art 0 Einschüsse, 1 ganz heraus (Paket 3), 2 eingestürzt;
// 3 = frei (24.12.): offen, und auch Zeitung/Bretter davor sind weg. Loch = 1 + u + 64 × v (u, v in 64 Stufen über die Scheibe), 0 = keins
export const GANZ = 1 << 24, ART = { loch: 0, ganz: 1, sturz: 2, frei: 3 };
export const BRETT_TREFFER = 5;   // so viele Schüsse halten die Bretter vor einem Fenster aus
export const STURZ_CHANCE = [0.35, 0.5, 1];   // je Zahl schon vorhandener Löcher
const q6 = x => Math.max(0, Math.min(63, Math.round(x * 63)));
export function zustandCode(art, loecher = []) {
  let z = 0; loecher.slice(0, 2).forEach(([u, v], k) => { z += (1 + q6(u) + 64 * q6(v)) * (k ? 4096 : 1); });
  return art + 4 * z;
}
export function zustandLesen(z) {
  const art = z % 4, l = Math.floor(z / 4), loecher = [];
  for (const c of [l % 4096, Math.floor(l / 4096) % 4096]) if (c > 0) loecher.push([((c - 1) % 64) / 63, Math.floor((c - 1) / 64) / 63]);
  return { art: art === 1 ? 'ganz' : art === 2 ? 'sturz' : art === 3 ? 'frei' : 'loch', loecher };
}

export class ScheibenBruch {
  static aktiv = null;   // die eine im Spiel (Schüsse und Einschläge melden sich hier)
  // k: { haus (baueHaeuser: fenster, kaputt, loch, lichtGeaendert), netz, effekte, ton: () => Ton, zufall }
  constructor(k) {
    Object.assign(this, k); ScheibenBruch.aktiv = this; this.zufall ??= Math.random; this.raster = new Map(); this.gemeldet = []; this.geaendert = false; this.zahl = 0;
    this.kaputt = new Set(); this.ganz = new Set(); this.loecher = new Map(); this.frei = new Set();   // kaputt: offen (eingestürzt oder ganz heraus); loecher: Fenster → [[u, v], …]
    (this.haus?.fenster ?? []).forEach((w, i) => { const s = `${Math.floor(w.x / ZELLE)},${Math.floor(w.z / ZELLE)}`; let l = this.raster.get(s); if (!l) this.raster.set(s, l = []); l.push(i); });
    if (this.netz) {
      this.netz.ereignis.fb = l => { for (const c of l) this.code(c, true); };
      this.netz.ereignis.fba = l => {
        if (!l.length) { this.kaputt.clear(); this.ganz.clear(); this.loecher.clear(); this.frei.clear(); this.haus?.loch?.fill(-1); this.runde = (this.runde ?? 0) + 1; return; }
        for (const c of l) this.code(c, false);
      };
    }
  }
  // empfangene Meldung anwenden
  code(c, sichtbar) {
    if (!Number.isSafeInteger(c) || c < 0) return;
    const i = c % GANZ, { art, loecher } = zustandLesen(Math.floor(c / GANZ));
    if (art === 'loch') { const alt = this.loecher.get(i)?.length ?? 0; if (!loecher.length) loecher.push(null); this.loecher.set(i, loecher); if (sichtbar && loecher.length > alt) this.splitter(i, 'loch'); this.eintragen(i); return; }
    if (art === 'frei') { this.freimachen(i, false, sichtbar); return; }
    this.oeffnen(i, art === 'ganz', false, sichtbar, null);
  }
  // nach Kriegsschaden.setzen (setzt kaputt neu): die zerschossenen wieder eintragen
  anwenden() { for (const i of this.loecher.keys()) this.eintragen(i); for (const i of this.kaputt) { this.eintragen(i); const h = this.haengt(i); if (h && (h.papier || this.frei.has(i))) h.wegnehmen(null, true); } }
  // Zeitung oder Bretter, die noch vor Fenster i hängen (client/kriegsschaden.mjs), oder null
  haengt(i) { return this.haus?.verhaengt?.get(i) ?? null; }
  // Zustand von Fenster i in haus.kaputt / haus.loch schreiben
  eintragen(i) {
    const k = this.haus?.kaputt; if (!k) return;
    const art = this.ganz.has(i) ? 3 : this.kaputt.has(i) ? 2 : 1;
    const soll = art + 0.45 * hash01(i, 6, 9); k[i] = art === 1 ? (k[i] >= 1 ? k[i] : soll) : Math.max(k[i], soll);   // Einschüsse ändern nur heile Scheiben; Kriegsschaden „eingestürzt“ bleibt
    const L = this.haus.loch; if (L && art === 1) { const l = this.loecher.get(i) ?? []; for (let j = 0; j < 2; j++) { const p = l[j]; L[i * 4 + j * 2] = p ? p[0] : -1; L[i * 4 + j * 2 + 1] = p ? p[1] : -1; } this.haengt(i)?.loecher?.(l.filter(Boolean)); }
    this.geaendert = true;
  }
  // Fensternummern nahe der Strecke a → b ([x,y,z])
  *naehe(a, b) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(L / (ZELLE * 0.5))), da = new Set();
    for (let s = 0; s <= n; s++) {
      const x = a[0] + (b[0] - a[0]) * s / n, z = a[2] + (b[2] - a[2]) * s / n, cx = Math.floor(x / ZELLE), cz = Math.floor(z / ZELLE);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${cx + i},${cz + j}`; if (da.has(k)) continue; da.add(k); yield* this.raster.get(k) ?? []; }
    }
  }
  // Schuss von a nach b (Einschlagpunkt): durchschlagene Scheiben bekommen ein Loch oder stürzen ein. melden: an den Server (eigene und gesehene Schüsse)
  schuss(a, b, melden = true) {
    const f = this.haus?.fenster; if (!f || !a || !b) return 0;
    let n = 0; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    for (const i of this.naehe(a, b)) {
      const hang = this.haengt(i); if (this.kaputt.has(i) && !hang) continue;
      const w = f[i], nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), dn = d[0] * nx + d[2] * nz; if (Math.abs(dn) < 1e-6) continue;
      const t = ((w.x - a[0]) * nx + (w.z - a[2]) * nz) / dn; if (t <= 0 || t > 1.02) continue;
      const px = a[0] + d[0] * t - w.x, py = a[1] + d[1] * t - w.y, pz = a[2] + d[2] * t - w.z, quer = px * nz - pz * nx;   // Tangente (cos yaw, −sin yaw) = Breite der Scheibe
      if (Math.abs(quer) > w.sx / 2 || py < 0 || py > w.sy) continue;   // w.y ist die Unterkante (client/haeuser.mjs: Glas von 0 bis sy)
      const nach = [Math.sign(dn) * nx, Math.sign(dn) * nz];
      if (hang && !hang.papier) {   // 24.12. Bretter: Späne, nach BRETT_TREFFER Schüssen fallen sie ab
        hang.treffer = (hang.treffer ?? 0) + 1; const ort = [w.x + px, w.y + py, w.z + pz];
        if (hang.treffer >= BRETT_TREFFER) { this.freimachen(i, melden, true, nach); n++; continue; }
        this.effekte?.holzTreffer?.(ort, d); this.ton?.()?.spiele('brettSchlag', ort, 0.35, 1.3 + this.zufall() * 0.3); if (this.kaputt.has(i)) { n++; continue; }
      }
      if (dn > 0) { this.oeffnen(i, true, melden, true, nach); n++; continue; }   // dn > 0: von innen nach außen (Normale zeigt hinaus) – ganz heraus
      const l = this.loecher.get(i) ?? [], B = w.sx * SCHEIBE_B / FENSTER_B, H = w.sy * SCHEIBE_H / FENSTER_H;
      if ((hang?.papier && l.length) || this.zufall() < STURZ_CHANCE[Math.min(2, l.length)]) {   // Zeitung: Der erste Treffer reißt ein Loch, spätestens beim zweiten fällt sie samt Scheibe
        this.oeffnen(i, false, melden, true, nach); n++; continue; }
      const uv = [Math.min(0.97, Math.max(0.03, 0.5 + quer / B)), Math.min(0.97, Math.max(0.03, (py - (w.sy - H) / 2) / H))];
      this.loecher.set(i, [...l.filter(Boolean), uv]); this.eintragen(i); this.zahl++;
      if (melden) this.gemeldet.push(i + GANZ * zustandCode(ART.loch, this.loecher.get(i)));
      this.splitter(i, 'loch', nach); n++;
    }
    return n;
  }
  // Druckwelle bei p mit Stufe s (1–3); still = ohne Splitter/Klang (Beitritt). Gleiches Ergebnis auf allen Clients (Hash aus Nummer und Ort)
  druck(p, s, still = false) {
    const f = this.haus?.fenster, R = DRUCK_R[s - 1] ?? 0; if (!f || !R) return 0;
    let n = 0;
    for (const i of this.naehe([p[0] - R, 0, p[2]], [p[0] + R, 0, p[2]])) {
      if (this.kaputt.has(i)) continue;
      const w = f[i], d = Math.hypot(w.x - p[0], w.y + w.sy / 2 - p[1], w.z - p[2]); if (d > R) continue;
      const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), zu = (p[0] - w.x) * nx + (p[2] - w.z) * nz, chance = (1 - d / R) * 1.6 * (zu > 0 ? 1 : 0.35);   // abgewandte Seite: weniger
      if (hash01(i, Math.round(p[0]) * 31 + Math.round(p[2]), 77) > chance) continue;
      this.oeffnen(i, zu < 0 && d < R * 0.6, false, !still && n < 25, [-Math.sign(zu) * nx, -Math.sign(zu) * nz]); n++;   // Druck von innen drückt die Scheibe ganz hinaus
    }
    return n;
  }
  // Scheibe stürzt ein (ganz: fällt ganz heraus)
  oeffnen(i, ganz, melden, sichtbar, nach = null) {
    const w = this.haus?.fenster?.[i]; if (!this.haus?.kaputt || !w || this.kaputt.has(i)) return;
    this.kaputt.add(i); this.zahl++; if (ganz) this.ganz.add(i); this.eintragen(i);
    if (melden) this.gemeldet.push(i + GANZ * zustandCode(ganz ? ART.ganz : ART.sturz));
    if (sichtbar) this.splitter(i, ganz ? 'ganz' : 'sturz', nach);
    const h = this.haengt(i); if (h?.papier) h.wegnehmen(nach, !sichtbar);   // das Papier klebte an der Scheibe
  }
  // 24.12. Fenster ganz frei: Scheibe heraus, Zeitung oder Bretter ab (Schüsse auf Bretter, Durchklettern)
  freimachen(i, melden, sichtbar, nach = null) {
    const h = this.haengt(i); if (this.frei.has(i) && !h) return; const w = this.haus?.fenster?.[i]; if (!w) return;
    this.frei.add(i); this.oeffnen(i, true, false, sichtbar && !h, nach);
    if (h) { h.wegnehmen(nach, !sichtbar); if (sichtbar && !h.papier) this.ton?.()?.spiele('holzBruch', [w.x, w.y + w.sy / 2, w.z], 0.6, 1.15); }
    if (melden) this.gemeldet.push(i + GANZ * zustandCode(ART.frei));
  }
  // Splitter und Klirren: Loch wenige, eingestürzt rieselt die ganze Fläche nach unten, ganz heraus fliegt sie hinaus
  splitter(i, art, nach = null) {
    const w = this.haus?.fenster?.[i], e = this.effekte?.glas ?? this.effekte?.funken; if (!w) return;
    const [nx, nz] = nach ?? [Math.sin(w.yaw), Math.cos(w.yaw)], tx = Math.cos(w.yaw), tz = -Math.sin(w.yaw), ym = w.y + w.sy / 2;
    if (art === 'loch') e?.ausstossen(w.x, ym, w.z, 4, { v: [nx * 2, -0.3, nz * 2], streu: 0.4, auf: 0.3, leben: 0.7 });
    else if (art === 'sturz') for (let a = -1; a <= 1; a++) for (let b = 0; b < 3; b++) e?.ausstossen(w.x + tx * a * w.sx * 0.32, w.y + w.sy * (0.2 + 0.32 * b), w.z + tz * a * w.sx * 0.32, w.klein ? 2 : 4, { v: [nx * 0.5, -1.2, nz * 0.5], streu: 0.35, auf: 0.15, leben: 1.2 });
    else e?.ausstossen(w.x, ym, w.z, w.klein ? 20 : 36, { v: [nx * 3.2, -0.5, nz * 3.2], streu: Math.max(0.6, w.sx * 0.6), auf: 1, leben: 1.5 });
    const laut = art === 'loch' ? 0.45 : 0.85, hoch = art === 'loch' ? 1.25 : 0.9;
    this.ton?.()?.spiele('fensterBruch', [w.x, ym, w.z], laut, hoch + hash01(i, 8, 9) * 0.25);
  }
  // je Bild: Glas einmal übertragen, Meldungen gesammelt senden
  aktualisieren() {
    if (this.geaendert) { this.geaendert = false; this.haus?.lichtGeaendert?.(); }
    if (this.gemeldet.length) { try { this.netz?.raum?.send('fb', this.gemeldet.splice(0, 40)); } catch { this.gemeldet.length = 0; } }
  }
}
