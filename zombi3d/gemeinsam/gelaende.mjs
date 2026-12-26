import { rahmen } from './karte.mjs';
// Gelände-Höhe aus dem Höhenraster (Float32, Zeile 0 = Nord, relativ zu zref). Bilinear, wie im Prototyp.
// Server und Client nutzen dieselbe Klasse; die Rohdaten laden sie jeweils selbst (fs bzw. fetch).
export const VERDECKT_RAND = 1.5;
export class Gelaende {
  constructor(hoehe, meta) {
    this.innen = null;   // M4a: Innen.boden(x, z, t) hebt die Höhe in begehbaren Häusern und auf der Rampe vor der Haustür auf Hausboden-Niveau
    this.hoehe = hoehe; this.nh = meta.nh; this.raster = meta.raster; this.halb = meta.groesse / 2; this.r = rahmen(meta); this.zref = meta.zref; this.meer = Number.isFinite(meta.meer?.y) ? meta.meer.y : null;   // LVL3: Wasserspiegel (gemeinsam/meer.mjs), null = kein Meer
    this.seen = meta.seen?.length ? meta.seen : null;   // 25.12. kleine Seen [{ y, kasten: [x0, z0, x1, z1] }] mit eigenem Spiegel
    this.schiff = null; this.decks = null; this.terrasse = null;   // LVL3: begehbare Flächen über dem Gelände (Kai, Stege, Schiff: gemeinsam/hafen.mjs)
  }
  // x = Ost, z = Süd, Ursprung = Kartenmitte
  hoeheAn(x, z, eb = 0) { const t = this.terrainAn(x, z); return this.innen ? this.innen.boden(x, z, t, eb) : t; }
  // 0.99.117 Gregor („lag hinter einem Hügel und wurde trotzdem getroffen“): liegt der Boden zwischen den Punkten a und b { x, y (Welt), z } über der Sichtlinie?
  // Geprüft je Rasterweite; die ersten und letzten VERDECKT_RAND m zählen nicht (eigene Kuhle, Bordstein-Rauschen)
  verdeckt(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 2 * VERDECKT_RAND + 1) return false;
    for (let t = VERDECKT_RAND; t <= L - VERDECKT_RAND; t += this.raster || 2) { const f = t / L; if (this.terrainAn(a.x + dx * f, a.z + dz * f) > a.y + (b.y - a.y) * f + 0.05) return true; }
    return false;
  }
  // dasselbe für zwei Figuren am Boden: Höhe der Augen hA über a, des Ziels hB über b
  kuppeZwischen(a, hA, b, hB) { return this.verdeckt({ x: a.x, y: this.hoeheAn(a.x, a.z, a.ebene ?? a.e ?? 0) + hA, z: a.z }, { x: b.x, y: this.hoeheAn(b.x, b.z, b.ebene ?? b.e ?? 0) + hB, z: b.z }); }
  terrainAn(x, z) { const t = this.grundAn(x, z); if (this.decks) { const d = this.decks.an(x, z); if (d !== null && d > t) return d; } return t; }
  // Gelände ohne Decks (Meeresgrund unter Kai, Stegen und Schiff)
  grundAn(x, z) {
    const { hoehe: h, nh, raster, r: rf } = this;
    let fc = (x + rf.ox) / raster, fr = (z + rf.oz) / raster;
    fc = Math.min(Math.max(fc, 0), nh - 1.001); fr = Math.min(Math.max(fr, 0), nh - 1.001);
    const c = Math.floor(fc), r = Math.floor(fr), tc = fc - c, tr = fr - r, i = r * nh + c;
    return (h[i] * (1 - tc) + h[i + 1] * tc) * (1 - tr) + (h[i + nh] * (1 - tc) + h[i + nh + 1] * tc) * tr;
  }
  // 17.12. Höhe des gezeichneten Bodens: Das Netz (client/bodenkacheln.mjs) teilt jede Zelle in zwei ebene Dreiecke und weicht auf Kuppen von terrainAn ab (bilinear, stellenweise über 10 cm).
  // Für alles, was flach auf dem Boden liegt (Brandflecken, Grashalme) – sonst sticht der Boden hindurch
  netzAn(x, z) {
    const dk = this.decks?.an(x, z) ?? null; if (dk !== null) return Math.max(dk, this.grundAn(x, z));   // Kai, Steg, Schiff
    const { hoehe: h, nh, raster, r: rf } = this, fc = Math.min(Math.max((x + rf.ox) / raster, 0), nh - 1.001), fr = Math.min(Math.max((z + rf.oz) / raster, 0), nh - 1.001);
    const c = Math.floor(fc), r = Math.floor(fr), a = fc - c, b = fr - r, i = r * nh + c, o = h[i + 1], u = h[i + nh];
    return a + b <= 1 ? h[i] + (o - h[i]) * a + (u - h[i]) * b : h[i + nh + 1] + (u - h[i + nh + 1]) * (1 - a) + (o - h[i + nh + 1]) * (1 - b);
  }
  // Fläche auf dem gezeichneten Boden: Quadrat mit halber Seite s um (x, z), um w gedreht, aus denselben Dreiecken wie der Boden → hängt pos, uv, idx an (uv außerhalb 0…1: dort ist das Bild durchsichtig)
  auflage(x, z, s, w, hoch, pos, uv, idx) {
    const { hoehe: h, nh, raster: D, r: rf } = this, c = Math.cos(w), sn = Math.sin(w), R = s * (Math.abs(c) + Math.abs(sn)), g = v => Math.min(Math.max(v, 0), nh - 1);
    // 20.12. Gregor („Brandfleck schwebt“): auf Gräben, Wällen und Trichtern liegt der Fleck nicht auf den Bodendreiecken, sondern auf einem 0,4-m-Netz über die echte Höhe (hoeheAn mit Erdwerken)
    if (this.decks && this.decks.an(x, z) !== null) { const v = pos.length / 3; for (const [a, b] of [[-s, -s], [s, -s], [-s, s], [s, s]]) { const px = x + a * c - b * sn, pz = z + a * sn + b * c; pos.push(px, this.terrainAn(x, z) + hoch + 0.03, pz); uv.push(0.5 + a / (2 * s), 0.5 + b / (2 * s)); } idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); return; }   // LVL3: flach auf Kai und Deck
    const ew = this.erdwerke;
    if (ew?.da && [[0, 0], [R, R], [-R, R], [R, -R], [-R, -R]].some(([a, b]) => ew.da(x + a, z + b))) {
      const F = 0.4, k = Math.ceil(R / F) + 1, m = 2 * k + 1, v1 = pos.length / 3, gx = Math.round(x / F), gz = Math.round(z / F);   // 26.12. gleiches Gitter wie das Netz der Trichter (client/erdwerke.mjs): der Fleck liegt überall gleich hoch darüber
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const px = (gx + j - k) * F, pz = (gz + i - k) * F, dx = px - x, dz = pz - z; pos.push(px, this.hoeheAn(px, pz) + hoch, pz); uv.push(0.5 + (dx * c + dz * sn) / (2 * s), 0.5 + (dz * c - dx * sn) / (2 * s)); }
      const raus = (a, b, d) => [0, 1].some(q => { const l = [a, b, d].map(i => uv[(v1 + i) * 2 + q]); return Math.max(...l) <= 0 || Math.min(...l) >= 1; });
      for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, d = a + m; for (const t of [[a, d, a + 1], [a + 1, d, d + 1]]) if (!raus(...t)) idx.push(...t.map(q => v1 + q)); }
      return;
    }
    const c0 = g(Math.floor((x - R + rf.ox) / D)), c1 = g(Math.ceil((x + R + rf.ox) / D)), r0 = g(Math.floor((z - R + rf.oz) / D)), r1 = g(Math.ceil((z + R + rf.oz) / D)), v0 = pos.length / 3, n = c1 - c0 + 1;
    for (let r = r0; r <= r1; r++) for (let k = c0; k <= c1; k++) { const px = k * D - rf.ox, pz = r * D - rf.oz, dx = px - x, dz = pz - z; pos.push(px, h[r * nh + k] + hoch, pz); uv.push(0.5 + (dx * c + dz * sn) / (2 * s), 0.5 + (dz * c - dx * sn) / (2 * s)); }
    const aussen = (a, b, d) => [0, 1].some(q => { const l = [a, b, d].map(i => uv[(v0 + i) * 2 + q]); return Math.max(...l) <= 0 || Math.min(...l) >= 1; });
    for (let r = 0; r < r1 - r0; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k, d = a + n; for (const t of [[a, d, a + 1], [a + 1, d, d + 1]]) if (!aussen(...t)) idx.push(...t.map(i => v0 + i)); }
  }
}
