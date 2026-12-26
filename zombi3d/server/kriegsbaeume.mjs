// 26.12. Kriegsbäume auf dem Server (Regel: gemeinsam/kriegsbaum.mjs). Zu Spielbeginn je Linienabstand einmal: verkohlt, kahl, abgebrochen oder gelichtet – über server/zerstoerung.mjs,
// damit alle dasselbe sehen, ein kahler Baum niemanden mehr verdeckt (kollision.baumKahl) und der Stand gespeichert wird. Während des Spiels: neben einem ausbrennenden Panzer oder
// Auto fällt das Laub, die nächsten Bäume verkohlen nach und nach; neben einem einstürzenden Haus brechen sie ab.
import { schaden, jenseits } from '../gemeinsam/front.mjs';
import { KRIEGSBAUM, baumSchicksal, haselSchicksal, STUFE, FAELLT, NAH_RUINE, NAH_WRACK } from '../gemeinsam/kriegsbaum.mjs';
import { kampfplatzListe } from '../gemeinsam/kampfplatz.mjs';
import { baumKnickt } from '../gemeinsam/baeume.mjs';
import { FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';

export const WEIT = 520, SAFE_FREI = 35;   // m: so weit jenseits der Linie; um das Safehouse bleibt alles, wie es ist
export const BRAND = Object.freeze({ panzer: 11, auto: 7, kohle: 0.6, von: 5, bis: 22 });   // m: hier fällt das Laub; bis kohle · Radius verkohlt der Baum nach von…bis s
const ZELLE = 24, RICHTUNGEN = 16;

export class KriegsBaeume {
  constructor(raum) { this.raum = raum; this.spaeter = []; this.zahl = null; }
  // Weg der Fahrzeuge: Dort liegt zu Spielbeginn kein Stamm
  get strassen() {
    if (this._str) return this._str; const g = this._str = new Map();
    for (const s of this.raum.welt.strassen ?? []) for (let i = 0; i + 3 < (s.p?.length ?? 0); i += 2) { const [ax, az, bx, bz] = s.p.slice(i, i + 4), q = [ax, az, bx, bz, (s.b ?? 5) / 2 + 0.8], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / ZELLE));
      const da = new Set(); for (let k = 0; k <= n; k++) { const x = Math.floor((ax + (bx - ax) * k / n) / ZELLE), z = Math.floor((az + (bz - az) * k / n) / ZELLE); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) da.add((x + u) + ',' + (z + v)); }
      for (const k of da) (g.get(k) ?? g.set(k, []).get(k)).push(q); }
    return g;
  }
  aufStrasse(x, z) { return (this.strassen.get(Math.floor(x / ZELLE) + ',' + Math.floor(z / ZELLE)) ?? []).some(([ax, az, bx, bz, h]) => distSegment(x, z, ax, az, bx, bz) < h); }
  // Richtung, in die Baum k umbrechen kann: Stumpf bleibt stehen, der Stamm liegt frei (nicht auf der Straße, nicht im Haus oder Auto) – null = keine
  richtung(k, start = 0) {
    const kol = this.raum.welt.kollision, b = kol.baeume[k], L = Math.min(12, (b[2] ?? 6) * 0.9);
    for (let i = 0; i < RICHTUNGEN; i++) {
      const w = Math.round((start + i * 2.399963) % (2 * Math.PI) * 100) / 100; if (!baumKnickt(k, w, kol.baumR[k])) continue;
      let gut = true; for (let d = kol.baumR[k] + 1; d <= L && gut; d += 1.2) { const x = b[0] + Math.sin(w) * d, z = b[1] + Math.cos(w) * d; gut = !this.aufStrasse(x, z) && !kol.blockiert(x, z, 0.4); }
      if (gut) return w;
    }
    return null;
  }
  // Orte mit Zerstörung [x, z, Radius]: Ruinen, Wracks, eingestürzte Häuser, umkämpfte Plätze
  orte(f, R) {
    const r = this.raum, aus = [];
    for (const ring of r.zerst.einsturz?.E?.ringe ?? (r.welt.innen?.haeuser ?? []).map(h => h.plan?.ring)) { const c = mitte(ring); if (!c) continue;   // alle Häuser, nicht nur die begehbaren
      const { x, z } = c;
      const j = jenseits(f, { x, z }); if (j > WEIT || !(schaden(f, x, z) >= R.ruine)) continue; aus.push([x, z, Math.max(...ring.map(p => Math.hypot(p[0] - x, p[1] - z))) + NAH_RUINE, ring]); }
    for (const g of r.fahr?.liste ?? []) if (g.platt && g.x < 1e5) aus.push([g.x, g.z, NAH_WRACK]);
    for (const [x, z, rad] of kampfplatzListe(r.einst.level)) aus.push([x, z, rad]);
    return aus;
  }
  anwenden(f) {
    const r = this.raum, R = KRIEGSBAUM[r.einst.level], z = r.zerst, kol = r.welt.kollision; if (!R || !z?.einst.baeume || !kol.baeume?.length) return;
    const t0 = performance.now(), nah = new Uint8Array(kol.baeume.length), safe = mitte(r.welt.innen?.haeuser[r.chat?.safeHaus ?? -1]?.plan?.ring), n = { kohle: 0, kahl: 0, bruch: 0, licht: 0, hasel: 0 }, aus = { b: [], l: [], a: [], k: [], neu: 0 };
    for (const [x, y, rad, ring] of this.orte(f, R)) for (const k of kol.baeumeBei(x, y, rad)) { if (nah[k]) continue; const b = kol.baeume[k]; if (ring && !amRing(ring, b[0], b[1], NAH_RUINE)) continue; nah[k] = 1; }
    for (let k = 0; k < kol.baeume.length; k++) {
      if (kol.baumWeg[k]) continue; const [x, y] = kol.baeume[k], j = jenseits(f, { x, z: y }); if (j > WEIT) continue;
      if (safe && Math.hypot(safe.x - x, safe.z - y) < SAFE_FREI) continue;
      if (kol.baumHasel?.[k]) { if (haselSchicksal(R, { x, z: y, nah: !!nah[k], j, s: f.saat ?? 0 }) && z.haselKahl(k, false)) { aus.k.push(k); n.hasel++; } continue; }
      let st = baumSchicksal(R, { x, z: y, nah: !!nah[k], j, st: schaden(f, x, y), s: f.saat ?? 0 }); if (!st) continue;
      if (st === FAELLT) { const w = this.richtung(k, k * 1.7); if (w !== null && z.baumFaellen(k, w, false)) { aus.b.push([k, Math.round(w * 100)]); n.bruch++; continue; } st = STUFE.KAHL; }
      if (z.baumStufe(k, st, aus)) n[st === STUFE.KOHLE ? 'kohle' : st === STUFE.KAHL ? 'kahl' : 'licht']++;
    }
    if (aus.b.length || aus.a.length || aus.k.length) r.broadcast('wz', aus);
    this.zahl = n; const ms = performance.now() - t0; if (ms > 50) console.log(`[kriegsbaeume] ${JSON.stringify(n)} in ${Math.round(ms)} ms`);
  }
  // Ein Fahrzeug brennt aus (server/fahren.mjs plattmachen)
  brand(g) {
    const r = this.raum, z = r.zerst, kol = r.welt.kollision; if (r.einst.spielart !== 'gefecht' || !z?.einst.baeume) return;
    const rad = FAHRKLASSE[g.art] === 'panzer' ? BRAND.panzer : BRAND.auto, aus = { b: [], l: [], a: [], neu: 1 };
    for (const k of kol.baeumeBei(g.x, g.z, rad)) { if (kol.baumHasel?.[k]) continue; const b = kol.baeume[k], d = Math.hypot(b[0] - g.x, b[1] - g.z);
      z.laubVerlieren(k, d < rad * BRAND.kohle ? 3 : 2, aus); if (d < rad * BRAND.kohle) this.spaeter.push([BRAND.von + (BRAND.bis - BRAND.von) * d / (rad * BRAND.kohle), k]); }
    if (aus.a.length) r.broadcast('wz', aus);
  }
  // Ein Hausabschnitt stürzt ein (server/einsturz.mjs stuerzen): Mitte x, z, Radius der Trümmer
  einsturz(x, z, rad) {
    const r = this.raum, ze = r.zerst, kol = r.welt.kollision; if (!ze?.einst.baeume) return; const aus = { b: [], l: [], a: [], neu: 1 };
    for (const k of kol.baeumeBei(x, z, rad + 5)) { const b = kol.baeume[k], d = Math.hypot(b[0] - x, b[1] - z); if (kol.baumHasel?.[k]) { if (ze.haselKahl(k, false)) (aus.k ??= []).push(k); continue; }
      if (d < rad && k % 2 === 0) { const w = Math.atan2(b[0] - x, b[1] - z); if (ze.baumFaellen(k, w, false)) { aus.b.push([k, Math.round(w * 100)]); continue; } } ze.laubVerlieren(k, d < rad ? 3 : 2, aus); }
    if (aus.b.length || aus.a.length || aus.k?.length) r.broadcast('wz', aus);
  }
  schritt(dt) {
    if (!this.spaeter.length) return; const aus = { b: [], l: [], a: [], neu: 1 };
    this.spaeter = this.spaeter.filter(e => { if ((e[0] -= dt) > 0) return true; if (!this.raum.welt.kollision.baumWeg[e[1]]) this.raum.zerst.baumStufe(e[1], STUFE.KOHLE, aus); return false; });
    if (aus.a.length) this.raum.broadcast('wz', aus);
  }
}
const mitte = ring => (ring?.length >= 3 ? { x: ring.reduce((s, p) => s + p[0], 0) / ring.length, z: ring.reduce((s, p) => s + p[1], 0) / ring.length } : null);
const distSegment = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// Punkt höchstens m von der Hauswand entfernt?
function amRing(ring, x, z, m) { for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (distSegment(x, z, a[0], a[1], b[0], b[1]) <= m) return true; } return false; }
