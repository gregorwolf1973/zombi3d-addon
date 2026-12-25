// E11: Rauch-, Staub-, Ruß- und Feuerteilchen (Panzerkanone, brennende Autos) – reine Rechnung ohne three.js (tests/rauch.test.mjs); gezeichnet von client/rauch.mjs.
// Feste Teilchenliste: nach dem Bau entsteht kein neues Teilchen-Objekt; ist sie voll, wird das älteste überschrieben. Metrisch, y oben.
import { BRAND_FEUER, BRAND_RAUCH } from '../gemeinsam/fahrzeuge.mjs';
import { wind as WIND, windDuenn } from './wind.mjs';
export const ART = { RAUCH: 0, STAUB: 1, FEUER: 2, RUSS: 3, NEBEL: 4, ERDE: 5, DUNST: 6, MUENDUNG: 7, PULVER: 8 };   // PULVER: graubrauner Pulverrauch der Haubitzen   // 0.96.0 ERDE: fast schwarzbrauner Erdkern der Einschlagwolke, DUNST: graue Dunstfahne danach   // 0.79.0 NEBEL: weißgraue Nebelwand der Rauchgranate   // grauer Pulverrauch, brauner Staub, Feuer (additiv), dunkler Ruß
export const RAUCH_MAX = 640;   // 0.97.0 mehr Platz für die langen bodennahen Staubwolken der Einschläge (vorher 260)
export { BRAND_FEUER, BRAND_RAUCH };
export const KEIN_BODEN = -1000;
export const BRAND_NAH = 4, BRAND_SICHT = 150;     // die nächsten Brände mit voller Menge; weiter weg als BRAND_SICHT m keine Teilchen
const TAU = Math.PI * 2;
export const MUENDUNG_DICHTE = 0.35;   // 11.12. Gregor: Mündungsrauch der Handwaffen stark ausgedünnt (vorher 1)
export const SCHUSS_STOSS = { weit: 4, quer: 1.5, v: 6, rest: 0.5, minRest: 0.5 };   // 0.99.151 Mündungsrauch: Wirkbereich vor der Mündung (m), Stoß (m/s), Restlebensdauer des alten Rauchs je Schuss (Faktor, mindestens minRest s)

export class RauchPool {
  constructor(max = RAUCH_MAX, zufall = Math.random) {
    this.max = max; this.zufall = zufall; this.menge = 1;   // menge: Faktor der Grafikstufe (0,3 … 1)
    this.boden = KEIN_BODEN;   // Geländehöhe der gerade entstehenden Teilchen (weicher Auslauf zum Boden, client/rauch.mjs)
    this.p = Array.from({ length: max }, () => ({ an: false, art: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 0, r1: 0, a0: 0, t: 0, T: 1, bremse: 0, auftrieb: 0, dreh: 0, boden: KEIN_BODEN, sx: 0, sy: 0, sz: 0 }));
  }
  aktiv() { let n = 0; for (const q of this.p) if (q.an) n++; return n; }
  grenze() { return Math.round(this.max * Math.max(0.35, this.menge)); }
  zahl(k) { return Math.max(1, Math.round(k * this.menge)); }
  // freien Platz nehmen (bis zur Grenze der Grafikstufe), sonst das am weitesten gealterte Teilchen überschreiben
  neu(art, x, y, z, vx, vy, vz, r0, r1, a0, T, bremse = 0, auftrieb = 0) {
    let frei = null, alt = null, au = -1, n = 0;
    for (const q of this.p) { if (!q.an) { frei ??= q; continue; } n++; const u = q.t / q.T; if (u > au) { au = u; alt = q; } }
    const w = frei && n < this.grenze() ? frei : alt ?? frei;
    Object.assign(w, { an: true, art, x, y, z, vx, vy, vz, r0, r1, a0, t: 0, T, bremse, auftrieb, dreh: this.zufall() * TAU, boden: this.boden, still: false, drift: 0, sx: 0, sy: 0, sz: 0 });   // drift: m, die der Wind ihn geschoben hat   // still: kein Wind (Rauch im Raum)
    return w;
  }
  // Partikel-Paket 2: ein Ballen einer Rauchspur (Rakete, Leuchtkugel) – klein, bremst schnell, steigt kaum; ohne Bodenbezug (in der Luft)
  spur(x, y, z, dick = 1, dauer = 2.4, art = ART.RAUCH) {
    const z0 = this.zufall, b = this.boden; this.boden = KEIN_BODEN;
    const q = this.neu(art, x, y, z, (z0() - 0.5) * 0.5, (z0() - 0.5) * 0.4, (z0() - 0.5) * 0.5, 0.1 * dick, (0.55 + z0() * 0.3) * dick, 0.5, dauer * (0.8 + z0() * 0.4), 1.2, 0.12);
    this.boden = b; return q;
  }
  // Partikel-Paket 3: Glutfunke über einem Brand – winziges Feuerteilchen, steigt mit der Hitze, treibt seitlich, verglimmt
  glut(x, y, z) { const z0 = this.zufall, b = this.boden; this.boden = KEIN_BODEN; const q = this.neu(ART.FEUER, x, y, z, (z0() - 0.5) * 1.6, 1.8 + z0() * 2.4, (z0() - 0.5) * 1.6, 0.05 + z0() * 0.03, 0.02, 1, 2 + z0() * 2.5, 0.35, 0.5); this.boden = b; return q; }
  schritt(dt, windX = WIND.x, windZ = WIND.z) {   // 11.12. Wind aus client/wind.mjs
    for (const q of this.p) {
      if (!q.an) continue;
      q.t += dt;
      if (q.t >= q.T) { q.an = false; continue; }
      const f = Math.exp(-q.bremse * dt), wind = q.art === ART.FEUER || q.still ? 0 : 1;
      q.vx *= f; q.vy *= f; q.vz *= f;
      if (wind) q.drift += Math.hypot(windX, windZ) * dt;
      q.x += (q.vx + windX * wind) * dt; q.y += (q.vy + q.auftrieb) * dt; q.z += (q.vz + windZ * wind) * dt;
    }
  }
  static radius(q) { return q.r0 + (q.r1 - q.r0) * Math.sqrt(q.t / q.T); }
  // Rauch bleibt erst dicht stehen und verweht im letzten Teil seiner Zeit; Feuer klingt gleichmäßig ab
  static alpha(q) { const u = q.t / q.T, aus = q.art === ART.FEUER ? 1 - u : Math.min(1, (1 - u) * 1.7); return q.a0 * aus * Math.min(1, u * 12 + 0.15) * windDuenn(q.drift ?? 0); }

  // Mündung der Panzerkanone: m = Mündung [x, y, z], d = Rohrrichtung, bodenY = Gelände darunter. Große Wolke, die einige Sekunden stehen bleibt und verweht.
  muendung(m, d, bodenY) {
    const z = this.zufall, j = s => (z() - 0.5) * s; this.boden = bodenY;
    for (let i = 0, n = this.zahl(52); i < n; i++) {   // Hauptwolke im Kegel nach vorn: Weg bis zum Stillstand 1 … 8 m; kleine und große Ballen, die unterschiedlich steigen
      const bremse = 2 + z(), v = (1 + z() * 7) * bremse, gross = z() ** 1.5;
      this.neu(ART.RAUCH, m[0] + j(0.7), m[1] + j(0.6), m[2] + j(0.7), (d[0] + j(0.5)) * v, (d[1] + j(0.35)) * v, (d[2] + j(0.5)) * v, 0.45 + gross * 0.45, 1.3 + gross * 2.6, 0.62 + z() * 0.25, 3.5 + z() * 4, bremse, 0.08 + z() * z() * 0.8);
    }
    for (let i = 0, n = this.zahl(8); i < n; i++) {   // seitlich und nach hinten
      const w = z() * TAU, v = 1.5 + z() * 2.5;
      this.neu(ART.RAUCH, m[0], m[1], m[2], Math.cos(w) * v - d[0] * 1.5, 0.2 + z() * 0.6, Math.sin(w) * v - d[2] * 1.5, 0.4, 1.3 + z() * 1.5, 0.52 + z() * 0.15, 2.5 + z() * 1.5, 1.5, 0.2);
    }
    for (let i = 0, n = this.zahl(3); i < n; i++) {   // kurze Feuerzunge
      const s = 0.3 + i * 0.7, v = 2 + z() * 3;
      this.neu(ART.FEUER, m[0] + d[0] * s, m[1] + d[1] * s, m[2] + d[2] * s, d[0] * v, d[1] * v, d[2] * v, 0.5, 1 + z() * 0.5, 0.9, 0.1 + z() * 0.1, 3);
    }
    for (let i = 0, n = this.zahl(14); i < n; i++) {   // aufgewirbelter Staub unter der Mündung
      const w = (i / n) * TAU + z() * 0.4, v = 2 + z() * 3;
      this.neu(ART.STAUB, m[0] + Math.cos(w), bodenY + 0.45, m[2] + Math.sin(w), Math.cos(w) * v, 0.2 + z() * 0.5, Math.sin(w) * v, 0.4, 1.2 + z() * 0.6, 0.45, 2 + z() * 1.5, 1.3, 0.1);
    }
  }
  // 0.99.150 Gregor 11.12.: Mündungsrauch nach Handwaffenschüssen (Spieler Ego und von außen, Bots, Soldaten): hellgraue Ballen (ART.MUENDUNG) vor der Mündung, rollen in Schussrichtung
  // aus, bremsen, steigen und treiben mit dem Wind 2–3 s; bei Dauerfeuer sammeln sie sich zu einer Wolke. k = Größe (1 Gewehr/MG, 0,6 Pistole). Niedrige Grafikstufe: weniger Ballen, nie aus.
  schussrauch(m, d, k = 1) {
    const z = this.zufall, b = this.boden; this.boden = KEIN_BODEN;
    // 0.99.151 Gregor 11.12.: jeder Schuss treibt den Rauch der vorherigen Schüsse vor der Mündung nach vorn, der verblasst dann schneller
    for (const q of this.p) {
      if (!q.an || q.art !== ART.MUENDUNG) continue;
      const rx = q.x - m[0], ry = q.y - m[1], rz = q.z - m[2], vor = rx * d[0] + ry * d[1] + rz * d[2];
      if (vor < -0.5 || vor > SCHUSS_STOSS.weit) continue;
      const qx = rx - vor * d[0], qy = ry - vor * d[1], qz = rz - vor * d[2], quer = Math.hypot(qx, qy, qz); if (quer > SCHUSS_STOSS.quer) continue;
      const s = SCHUSS_STOSS.v * k * (1 - 0.5 * Math.max(0, vor) / SCHUSS_STOSS.weit) * (1 - 0.5 * quer / SCHUSS_STOSS.quer);   // sanfter Abfall: auch der Rauch 3–4 m vorn wird noch spürbar weitergeschoben
      const vd = q.vx * d[0] + q.vy * d[1] + q.vz * d[2]; if (vd < s) { q.vx += d[0] * (s - vd); q.vy += d[1] * (s - vd); q.vz += d[2] * (s - vd); }   // auf Stoßtempo anheben, nicht aufaddieren (MG-Feuerstoß)
      q.T = q.t + Math.min(q.T - q.t, Math.max(SCHUSS_STOSS.minRest, (q.T - q.t) * SCHUSS_STOSS.rest));
    }
    for (let i = 0, n = Math.max(1, Math.round((k < 0.8 ? 1 : 2) * Math.max(0.4, this.menge))); i < n; i++) {   // 11.12. Gregor „stark ausdünnen“: 1 bzw. 2 Ballen statt 2 bzw. 3, Deckkraft × MUENDUNG_DICHTE, kürzer
      const v = (0.3 + z() * 0.7) * (0.6 + 0.4 * k);   // langsam: bleibt vor der Mündung stehen und steigt
      this.neu(ART.MUENDUNG, m[0] + d[0] * (0.05 + i * 0.1 * k), m[1] + d[1] * 0.1, m[2] + d[2] * (0.05 + i * 0.1 * k), d[0] * v + (z() - 0.5) * 0.5, d[1] * v + 0.2, d[2] * v + (z() - 0.5) * 0.5, 0.12 * k, (0.6 + z() * 0.4) * (0.55 + 0.45 * k), (0.75 + z() * 0.15) * MUENDUNG_DICHTE, 1.8 + z() * 0.7, 1.6, 0.3 + z() * 0.15);
    }
    this.boden = b;
  }
  // Granateinschlag bei p: Staubfontäne und Rauch (0.97.0 flach: Staub breitet sich seitlich aus, kaum Auftrieb)
  einschlag(p) {
    const z = this.zufall; this.boden = p[1];
    for (let i = 0, n = this.zahl(18); i < n; i++) {
      const w = z() * TAU, b = 0.9 + z() * 0.4, v = (2 + z() * 4) * b;
      this.neu(ART.STAUB, p[0], p[1] + 0.3, p[2], Math.cos(w) * v, 0.3 + z() * 1.5, Math.sin(w) * v, 0.5, 1.6 + z() * 1.2, 0.55, 14 + z() * 14, b, 0.04);
    }
    for (let i = 0, n = this.zahl(10); i < n; i++) {
      const w = z() * TAU, b = 1 + z() * 0.4, v = (1 + z() * 3) * b;
      this.neu(ART.RAUCH, p[0], p[1] + 0.6, p[2], Math.cos(w) * v, 0.3 + z(), Math.sin(w) * v, 0.6, 2 + z() * 1.5, 0.45, 12 + z() * 10, b, 0.05);
    }
  }
  // Paket 4 (Gregor 7.12.: „Eine Explosion sollte zunächst einen deutlich erkennbaren, schnellen Impuls haben“): Feuerblitz (≈ 0,1 s) und ein Staubring, der in ≈ 0,3 s
  // auf R m hinausschießt und dann stehen bleibt; danach 6–10 Pulverrauch-Ballen ungleicher Dichte und Größe (granate: Handgranate, kleiner)
  impuls(p, boden, R, granate = false) {
    const z = this.zufall, k = granate ? 0.7 : 1; this.boden = boden;
    for (let i = 0, n = this.zahl(granate ? 5 : 8); i < n; i++) {
      const w = z() * TAU, v = 3 + z() * 4;
      this.neu(ART.FEUER, p[0] + Math.cos(w) * 0.2, boden + 0.4 + z() * 0.5, p[2] + Math.sin(w) * 0.2, Math.cos(w) * v, 1 + z() * 3, Math.sin(w) * v, 0.5 * k, (1.6 + z() * 0.9) * k, 1, 0.07 + z() * 0.07, 6);
    }
    for (let i = 0, n = this.zahl(granate ? 16 : 26); i < n; i++) {
      const w = (i / n) * TAU + z() * 0.3, b = 6 + z() * 3, v = R * (0.7 + z() * 0.5) * b;
      this.neu(ART.STAUB, p[0] + Math.cos(w) * 0.5, boden + 0.25 + z() * 0.3, p[2] + Math.sin(w) * 0.5, Math.cos(w) * v, 0.3 + z() * 0.9, Math.sin(w) * v, 0.3, (1.1 + z() * 1.1) * k * (R > 5 ? 1.4 : 1), 0.35 + z() * 0.3, 2 + z() * 2, b, 0.06);
    }
    if (!granate) return;
    for (let i = 0, n = this.zahl(8); i < n; i++) {   // Pulverrauch der Handgranate: einzelne Ballen, grau bis schwarzgrau, manche dicht, manche fast durchsichtig
      const w = z() * TAU, d = z() * 1.2, b = 2.5 + z() * 2, v = (0.6 + z() * 1.8) * b, dicht = z();
      this.neu(dicht < 0.35 ? ART.RUSS : ART.RAUCH, p[0] + Math.cos(w) * d, boden + 0.5 + z() * 1.3, p[2] + Math.sin(w) * d, Math.cos(w) * v, (1 + z() * 2) * b, Math.sin(w) * v, 0.4 + z() * 0.3, 1.2 + z() * 1.6, 0.25 + dicht * 0.6, 6 + z() * 8, b, 0.08 + z() * 0.15);
    }
  }
  // Auto fliegt in die Luft: Feuerball und Rußwolke
  explosion(p, flach = false) {   // flach (0.97.0, Granateinschlag): Ruß bleibt bodennah und verteilt sich, ohne hohe Säule
    const z = this.zufall; this.boden = p[1] - 0.9;
    for (let i = 0, n = this.zahl(14); i < n; i++) {
      const w = z() * TAU, v = 2 + z() * 4;
      this.neu(ART.FEUER, p[0] + Math.cos(w) * 0.4, p[1], p[2] + Math.sin(w) * 0.4, Math.cos(w) * v, (0.3 + z() * 0.9) * v, Math.sin(w) * v, 0.6, 1.2 + z(), 0.9, 0.35 + z() * 0.45, 2.5);
    }
    for (let i = 0, n = this.zahl(12); i < n; i++) {
      const w = z() * TAU, v = 0.5 + z() * 2;
      if (flach) this.neu(ART.RUSS, p[0], p[1] + 0.4, p[2], Math.cos(w) * v * 2, 0.3 + z() * 0.8, Math.sin(w) * v * 2, 0.7, 2.4 + z(), 0.6, 6 + z() * 6, 1.2, 0.05);
      else this.neu(ART.RUSS, p[0], p[1] + 0.4, p[2], Math.cos(w) * v, 1 + z() * 2.5, Math.sin(w) * v, 0.6, 2 + z(), 0.6, 2.5 + z() * 2.5, 1, 0.5);
    }
  }
}

// Brennende Wracks: Flammen BRAND_FEUER s (die letzten 8 s abklingend), Rauch bis BRAND_RAUCH s
export class Braende {
  constructor(pool, zufall = Math.random) { this.pool = pool; this.zufall = zufall; this.liste = new Map(); }
  // k = Fahrzeugindex, (x, y, z) Mitte am Boden, w Richtung, l/b Länge/Breite, alter s (später Beigetretene)
  start(k, x, y, z, w, l, b, alter = 0) { if (alter < BRAND_RAUCH) this.liste.set(k, { k, x, y, z, w, l, b, alter, fa: 0, fr: 0, d: 0 }); }
  stopp(k) { this.liste.delete(k); }
  static feuerStaerke(alter) { return Math.max(0, Math.min(1, (BRAND_FEUER - alter) / 8)); }
  static rauchStaerke(alter) { return Math.max(0, Math.min(1, (BRAND_RAUCH - alter) / (BRAND_RAUCH - BRAND_FEUER))); }
  // (hx, hz) = Ort des Hörers/Spielers
  schritt(dt, hx, hz) {
    const z = this.zufall, pool = this.pool;
    for (const [k, b] of this.liste) { b.alter += dt; if (b.alter >= BRAND_RAUCH) this.liste.delete(k); else b.d = Math.hypot(b.x - hx, b.z - hz); }
    let nr = 0;
    for (const b of [...this.liste.values()].sort((a, c) => a.d - c.d)) {
      if (b.d > BRAND_SICHT) break;
      const teil = (nr++ < BRAND_NAH ? 1 : 0.25) * pool.menge, f = Braende.feuerStaerke(b.alter), r = Braende.rauchStaerke(b.alter), sw = Math.sin(b.w), cw = Math.cos(b.w);
      pool.boden = b.y;
      const ort = () => { const lang = (z() - 0.5) * 0.7 * b.l, quer = (z() - 0.5) * 0.6 * b.b; return [b.x + sw * lang + cw * quer, b.z + cw * lang - sw * quer]; };
      b.fa = Math.min(4, b.fa + dt * 10 * f * teil);
      for (; b.fa >= 1; b.fa--) { const [x, y] = ort(); pool.neu(ART.FEUER, x, b.y + 0.5 + z() * 0.8, y, (z() - 0.5) * 0.4, 0.8 + z(), (z() - 0.5) * 0.4, 0.35 + z() * 0.25, 0.75 + z() * 0.45, 0.45, 0.45 + z() * 0.45, 1, 0.3); if (z() < 0.12) pool.glut(x, b.y + 1 + z(), y); }
      b.fr = Math.min(3, b.fr + (r > 0 ? dt * 5 * (0.4 + 0.6 * r) * teil : 0));
      for (; b.fr >= 1; b.fr--) { const [x, y] = ort(); pool.neu(ART.RUSS, x, b.y + 1.2 + z() * 0.4, y, 0, 0, 0, 0.6, 2 + z() * 1.3, 0.85 * (0.35 + 0.65 * r), 4 + z() * 2.5, 0, 0.9 + z() * 0.8); }
    }
  }
  // alle noch brennenden Wracks für den Feuerschein (client/feuerschein.mjs)
  scheine(aus) { for (const b of this.liste.values()) { const s = Braende.feuerStaerke(b.alter); if (s > 0) aus.push({ x: b.x, y: b.y + 2.2, z: b.z, s: 0.7 * s, r: 12 }); } }
  // Stelle des nächsten noch brennenden Wracks (für das Flackerlicht) oder null
  licht(hx, hz, weit = 60) {
    let best = null, bd = weit;
    for (const b of this.liste.values()) { const s = Braende.feuerStaerke(b.alter), d = Math.hypot(b.x - hx, b.z - hz); if (s > 0 && d < bd) { bd = d; best = { x: b.x, y: b.y, z: b.z, s }; } }
    return best;
  }
}
// 25.12. Liegt der Ballen (x, z, Radius r) von der Kamera (kx, kz) aus gesehen hinter einer der Wolken [{ x, z, r }]? Nur die Richtung in der Ebene zählt (Rauch steigt)
export function dahinter(wolken, x, z, r, kx, kz) {
  const dx = x - kx, dz = z - kz, d = Math.hypot(dx, dz); if (d < 1) return false;
  for (const w of wolken) {
    const wx = w.x - kx, wz = w.z - kz, vor = (wx * dx + wz * dz) / d;   // Strecke bis neben die Wolke
    if (vor > 0 && d > vor + w.r * 0.6 && Math.abs(wx * dz - wz * dx) / d < w.r + r * vor / d) return true;
  }
  return false;
}
