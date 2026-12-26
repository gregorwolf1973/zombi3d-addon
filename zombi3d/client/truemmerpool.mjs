// 0.97.0 Gregor: mehr und kleinere Brocken (Pool-Grenzen erde/brocken/stein/splitter angehoben); Haus-Trümmer bleiben liegen (q.haus), nur der Ringspeicher verdrängt die ältesten.
// 0.69.0 Fliegende Trümmer: reine Rechnung (ohne three.js, in node prüfbar). Je Art ein fester Ringspeicher: neue Stücke verdrängen die ältesten.
// h = halbe Höhe im Liegen (m), zug = Luftwiderstand (Papier und Stoff segeln), prall = Rückprall, max = Stücke am PC (Tablet: ein Drittel)
export const ARTEN = {
  // 16.12. Mauerstücke (Ziegel mit Fugen und Putz) und Betonplatten mit Bewehrungsstahl
  mauer:      { h: 0.07,  zug: 0.1,  prall: 0.12, max: 60 },
  platte:     { h: 0.065, zug: 0.1,  prall: 0.08, max: 40 },
  ziegel:     { h: 0.033, zug: 0.15, prall: 0.25, max: 400 },
  brocken:    { h: 0.075, zug: 0.1,  prall: 0.3,  max: 320 },
  erde:       { h: 0.055, zug: 0.25, prall: 0.1,  max: 900 },
  brett:      { h: 0.018, zug: 0.5,  prall: 0.3,  max: 120 },
  blech:      { h: 0.02,  zug: 1.5,  prall: 0.25, max: 50 },
  stange:     { h: 0.04,  zug: 0.2,  prall: 0.4,  max: 40 },
  scherbe:    { h: 0.012, zug: 0.6,  prall: 0.2,  max: 250 },
  stuhl:      { h: 0.24,  zug: 0.5,  prall: 0.25, max: 10 },
  topf:       { h: 0.12,  zug: 0.3,  prall: 0.45, max: 14 },
  koffer:     { h: 0.11,  zug: 0.35, prall: 0.2,  max: 10 },
  fernseher:  { h: 0.05,  zug: 0.4,  prall: 0.15, max: 8 },
  matratze:   { h: 0.10,  zug: 1.1,  prall: 0.1,  max: 6 },
  tuer:       { h: 0.03,  zug: 0.8,  prall: 0.15, max: 8 },
  buch:       { h: 0.03,  zug: 0.6,  prall: 0.15, max: 50 },
  papier:     { h: 0.006, zug: 4.5,  prall: 0,    max: 150 },
  // 0.90.0 Gregor: „Mehr Dreck und Zeug muss nach einer Explosion herumliegen. Kleidung, Fetzen, Kabel, Steine, Holzsplitter“
  stein:      { h: 0.035, zug: 0.1,  prall: 0.35, max: 700 },
  splitter:   { h: 0.012, zug: 0.7,  prall: 0.3,  max: 320 },
  fetzen:     { h: 0.005, zug: 3.0,  prall: 0,    max: 140 },
  kleidung:   { h: 0.02,  zug: 2.2,  prall: 0.05, max: 40 },
  kabel:      { h: 0.015, zug: 0.8,  prall: 0.2,  max: 50 },
};
export const LEBEN_S = 420, LEBEN_SPAR_S = 90, SINKEN_S = 4, G = 9.81;   // 0.90.0 länger liegen lassen (vorher 150 / 50)
export const STECKT = { erde: 0.55, brocken: 0.45, stein: 0.45, splitter: 0.3 };   // 26.12. so tief (Anteil der halben Höhe) stecken Erde und Steine im Boden
const WAND_HOCH = 9;   // m: darunter prallen Stücke von Hauswänden ab

// Was fliegt: [Art, Anzahl, Tempo seitlich (Höchstwert m/s), Tempo hoch (Höchstwert m/s)] je Stärke; haus = Einschlag an oder in einem Haus
// 0.97.0 Gregor (Vorbild Granatfotos 1917/1944): Erdfontäne – viel mehr, kleinere Brocken, hoch (Stärke 1 ≈ 10 m, 2 ≈ 20 m, 3 ≈ 35 m) und weit (bis ≈ 40 m) verstreut, sie regnen herab
export const STEIG = [14.7, 21, 27.5], SEIT = [8, 10, 12];   // m/s: höchste Steiggeschwindigkeit bzw. seitlich je Stärke 1–3
export const KLEIN = { erde: 0.6, brocken: 0.65, stein: 0.6, splitter: 0.7, ziegel: 0.8 };   // Größenfaktor der Brocken
export function mischung(staerke, haus) {
  const s = staerke, vh = STEIG[s - 1], vs = SEIT[s - 1];
  const aus = [['erde', 70 * s, vs, vh], ['brocken', 12 + 12 * s, vs * 0.8, vh * 0.9], ['stein', 40 * s, vs, vh], ['splitter', 14 * s, vs, vh * 0.9], ['fetzen', 3 * s, 3 + s, 4 + s]];
  if (haus) {
    const sh = 4 + s * 1.5, vo = 5 + s * 2.5;   // Hausrat fliegt weniger hoch als die Erde
    if (s >= 2) aus.push(['stange', s, 4 + s, 5 + s], ['blech', s, 3 + s, 6 + s], ['brett', 2 * s, 4 + s, 5 + s]);
    aus.push(['mauer', 3 * s, 2 + s, 2 + s], ['platte', 2 * s - 1, 1.5 + s * 0.7, 1.5 + s]);
    aus.push(['ziegel', 30 * s, sh, vo], ['scherbe', 14 * s, 3 + s, 3 + s], ['brett', 3 * s, 3 + s, 4 + s], ['papier', 8 * s, 2 + s, 5 + s], ['buch', 4 * s, 2 + s, 4 + s]);
    aus.push(['splitter', 14 * s, 4 + s * 1.5, 4 + s * 2], ['fetzen', 8 * s, 2 + s, 5 + s], ['kleidung', 2 * s, 2 + s, 4 + s], ['kabel', 2 * s, 3 + s, 4 + s], ['stein', 6 * s, 3 + s, 3 + s]);
    if (s >= 2) aus.push(['stuhl', s - 1, 2 + s, 4 + s], ['topf', s, 3 + s, 4 + s], ['koffer', s - 1, 2 + s, 4 + s], ['fernseher', 1, 2 + s, 3 + s], ['matratze', s - 1, 2, 5 + s], ['tuer', s - 1, 3, 4 + s], ['blech', s, 3 + s, 5 + s]);
  }
  return aus;
}
// Arten, die vom Boden kommen (Erdfontäne): wenig Luftwiderstand, damit sie wirklich hoch kommen
const FONTAENE = new Set(['erde', 'brocken', 'stein', 'splitter', 'ziegel']);
const ERDE = new Set(['erde', 'brocken', 'stein', 'splitter']);   // Erde und Steine vom Boden versinken nach LEBEN_S, Hausrat (Ziegel, Scherben, Bretter …) bleibt bis zum Neustart
export const HAUS_MAX = 1500;   // 0.97.0 Haus-Trümmer: höchstens so viele (Summe der Ringspeicher der Haus-Arten ≈ 1350 am PC), die ältesten verschwinden zuerst

export class TruemmerPool {
  // boden(x, z) → Höhe; wand(x, z) → true, wenn dort ein Haus steht; 0.97.0 dach(x, z) → Dachhöhe in m oder NaN (unbekannt)
  constructor({ sparen = false, zufall = Math.random, boden = () => 0, wand = null, dach = null } = {}) {
    this.zufall = zufall; this.boden = boden; this.wand = wand; this.dach = dach; this.leben = sparen ? LEBEN_SPAR_S : LEBEN_S; this.teil = sparen ? 1 / 3 : 1;
    this.arten = Object.fromEntries(Object.entries(ARTEN).map(([n, a]) => [n, { ...a, art: n, p: Array.from({ length: Math.max(3, Math.round(a.max * this.teil)) }, () => ({ an: false })), k: 0, neu: new Set() }]));
  }
  neu(art, x, y, z, vx, vy, vz, gr = 1, haus = false, zf = 1) {
    const a = this.arten[art], i = a.k++ % a.p.length, r = this.zufall;
    const q = a.p[i] = { an: true, ruht: false, drin: !!this.wand?.(x, z), haus, zf, dachY: null, x, y, z, vx, vy, vz, gr, alter: 0, sink: 0, ton: r(),
      ex: r() * 6.283, ey: r() * 6.283, ez: r() * 6.283, wx: (r() - 0.5) * 14, wy: (r() - 0.5) * 8, wz: (r() - 0.5) * 14 };
    a.neu.add(i); return q;
  }
  // Fontäne ab (x, y, z); nach = [dx, dz] bevorzugte Richtung (weg von der Wand) oder null
  werfen(staerke, haus, x, y, z, nach = null) {
    const r = this.zufall; let n = 0;
    for (const [art, anzahl, seit, hoch] of mischung(staerke, haus)) {
      const m = Math.max(1, Math.round(anzahl * this.teil * 1.5)), fontaene = FONTAENE.has(art), klein = KLEIN[art] ?? 1;
      for (let i = 0; i < Math.min(m, anzahl); i++) {
        const w = r() * 6.283;
        let vy, v;
        if (fontaene) {   // 0.97.0 wenige fliegen am höchsten; je höher, desto weniger weit (Wurfweite bis ≈ 40 m)
          const u = r(); vy = hoch * (0.3 + 0.7 * u); v = seit * (0.15 + 0.85 * r()) * (1.15 - 0.6 * vy / hoch);
        } else { v = (0.25 + r() * 0.9) * seit; vy = (0.3 + r() * 0.9) * hoch; }
        let vx = Math.cos(w) * v, vz = Math.sin(w) * v;
        if (nach) { vx += nach[0] * seit * 0.5; vz += nach[1] * seit * 0.5; }
        this.neu(art, x + Math.cos(w) * 0.3, y + r() * 0.6, z + Math.sin(w) * 0.3, vx, vy, vz, (0.7 + r() * 0.6) * klein, haus && !ERDE.has(art), fontaene ? 0.3 : 1); n++;
      }
    }
    return n;
  }
  // schon liegende Stücke rund um einen alten Krater (für später Beigetretene)
  liegen(staerke, haus, x, z) {
    const r = this.zufall;
    for (const [art, anzahl] of mischung(staerke, haus)) for (let i = 0; i < Math.ceil(anzahl * this.teil * 0.6); i++) {
      const w = r() * 6.283, d = 0.6 + r() * staerke * 2.4, px = x + Math.cos(w) * d, pz = z + Math.sin(w) * d;
      if (this.wand?.(px, pz)) continue;
      const q = this.neu(art, px, 0, pz, 0, 0, 0, (0.7 + r() * 0.6) * (KLEIN[art] ?? 1), haus && !ERDE.has(art)); this.hinlegen(q, this.arten[art]);
    }
  }
  // aufgeworfener Kraterrand: liegende Erd- und Gesteinsklumpen im Ring mit Radius r
  rand(x, z, r) {
    const zf = this.zufall;
    for (let i = 0, n = Math.round(r * 9 * Math.max(0.5, this.teil)); i < n; i++) {
      const w = zf() * 6.283, d = r * (0.72 + zf() * 0.35), px = x + Math.cos(w) * d, pz = z + Math.sin(w) * d, art = zf() < 0.75 ? 'erde' : 'brocken';
      if (!this.wand?.(px, pz)) this.hinlegen(this.neu(art, px, 0, pz, 0, 0, 0, 0.6 + zf() * 0.9), this.arten[art]);
    }
  }
  // 20.12. der Boden hat sich im Umkreis R geändert (frischer Trichter): liegende Stücke neu auflegen (Dachstücke bleiben)
  neuSetzen(x, z, R) {
    let n = 0;
    for (const a of Object.values(this.arten)) for (let i = 0; i < a.p.length; i++) { const q = a.p[i]; if (!q.an || !q.ruht || q.dachY != null || Math.hypot(q.x - x, q.z - z) > R) continue; this.auflegen(q, a); a.neu.add(i); n++; }
    return n;
  }
  // 26.12. Gregor („Steine scheinen zu schweben“): an der Kraterwand lagen die Stücke waagrecht auf ihrem Mittelpunkt, talseits war Luft darunter. Jetzt nach dem Hang gekippt (nx, nz: Neigung des Bodens,
  // gezeichnet in client/truemmer.mjs), auf dem tieferen der Bodenpunkte ringsum, und Erde und Steine stecken etwas im Boden
  auflegen(q, a) {
    const h = a.h * q.gr; if (q.dachY != null) { q.y = q.dachY + h; q.nx = q.nz = 0; return; }
    const d = Math.max(0.1, h * 1.5), { x, z } = q, m = this.boden(x, z), l = this.boden(x - d, z), r = this.boden(x + d, z), v = this.boden(x, z - d), u = this.boden(x, z + d), eng = w => Math.max(-1, Math.min(1, w));
    q.nx = eng((l - r) / (2 * d)); q.nz = eng((v - u) / (2 * d)); q.y = Math.min(m, Math.max(m - h, Math.min((l + r) / 2, (v + u) / 2))) + h * Math.hypot(q.nx, 1, q.nz) * (1 - (STECKT[a.art] ?? 0));
  }
  hinlegen(q, a) { q.ruht = true; q.vx = q.vy = q.vz = 0; this.auflegen(q, a); q.ex = (this.zufall() - 0.5) * 0.25; q.ez = (this.zufall() - 0.5) * 0.25; }
  schritt(dt) {
    dt = Math.min(dt, 0.05);
    for (const a of Object.values(this.arten)) for (let i = 0; i < a.p.length; i++) {
      const q = a.p[i]; if (!q.an) continue;
      q.alter += dt;
      if ((!q.haus || this.uebung) && q.alter >= this.leben) { q.an = false; a.neu.add(i); continue; }   // 0.97.0 Haus-Trümmer bleiben liegen; Übungsplatz (client/truemmer.mjs UEBUNG_S): auch Hausrat verschwindet
      if (!q.haus && q.alter > this.leben - SINKEN_S) { q.sink = (q.alter - (this.leben - SINKEN_S)) / SINKEN_S * a.h * 2.5 * q.gr; a.neu.add(i); }
      if (q.ruht) continue;
      a.neu.add(i);
      const f = Math.exp(-a.zug * q.zf * dt);
      q.vy = (q.vy - G * dt) * f; q.vx *= f; q.vz *= f;
      if (a.zug > 3) { q.vx += Math.sin(q.alter * 5 + q.ton * 20) * dt * 2; q.vz += Math.cos(q.alter * 4 + q.ton * 31) * dt * 2; }
      let x = q.x + q.vx * dt, z = q.z + q.vz * dt;
      if (this.wand && !q.drin && q.y - this.boden(q.x, q.z) < WAND_HOCH && this.wand(x, z)) { q.vx *= -0.3; q.vz *= -0.3; x = q.x; z = q.z; }
      q.x = x; q.z = z; q.y += q.vy * dt;
      q.ex += q.wx * dt; q.ey += q.wy * dt; q.ez += q.wz * dt;
      let g = this.boden(q.x, q.z) + a.h * q.gr, dach = NaN;
      const aufHaus = !!this.wand && !q.drin && this.wand(q.x, q.z);
      if (aufHaus) { dach = this.dach?.(q.x, q.z) ?? NaN; if (Number.isFinite(dach)) g = dach + a.h * q.gr; }   // 0.97.0 bekannte Dachhöhe: Stück bleibt auf dem Dach liegen
      if (q.y > g) continue;
      if (aufHaus && !Number.isFinite(dach)) { q.an = false; continue; }   // 0.84.0 über die Wand geflogen: liegt auf dem Dach (nicht zu sehen)
      if (aufHaus && q.y < dach - 1.5) { q.an = false; continue; }   // unter der Traufe angekommen: in der Wand
      q.dachY = aufHaus ? dach : null; if (aufHaus) q.haus = true;
      q.y = g;
      if (q.vy < -2.2 && a.prall > 0) { q.vy *= -a.prall; q.vx *= 0.6; q.vz *= 0.6; q.wx *= 0.55; q.wy *= 0.55; q.wz *= 0.55; }
      else if (Math.hypot(q.vx, q.vz) > 0.8) { q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; q.wx *= 0.8; q.wz *= 0.8; }
      else this.hinlegen(q, a);
    }
  }
  leeren() { for (const a of Object.values(this.arten)) a.p.forEach((q, i) => { if (q.an) { q.an = false; a.neu.add(i); } }); }
  zahl() { let n = 0; for (const a of Object.values(this.arten)) for (const q of a.p) if (q.an) n++; return n; }
}
