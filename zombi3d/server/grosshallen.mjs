// 0.99.47 Paket D: Besatzung der Großhallen (gemeinsam/grosshalle.mjs, Pläne mit plan.gross) – nur Krieg/Gefecht.
// Je Halle würfelt ein neues Spiel einmal: mit GH.besetzt Wahrscheinlichkeit hat sich der Feind (Seite N) dort festgesetzt, GH.mann Mann je nach Fläche (dazu ab Runde 2
// je Runde einer mehr). Posten unten (frei, nicht am Tor, nicht unter der Treppe) und oben auf der Galerie an der Brüstung zum Lichthof. Sie halten ihren Platz,
// schießen auf Feinde in Reichweite, knien sonst (z.sturm wie server/stellungen.mjs). Leistung: die Figuren gibt es nur, solange ein Spieler (kein Bot) näher als
// GH.ruhe m ist; Gefallene bleiben gefallen (rest zählt mit). Auftrag „Halle einnehmen und halten“: server/auftraege.mjs halle.
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN, GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { imPolygon, randAbstand } from '../gemeinsam/kollision.mjs';
import { imHof } from '../gemeinsam/grosshalle.mjs';
import { vor, feuern, LAUF, KNIEN, STEHEN } from './gegner_ki.mjs';

export const GH = { besetzt: 0.8, mann: [6, 16], jeM2: 110, oben: 0.3, aktiv: 230, ruhe: 290, takt: 1, abstand: 4, torFrei: 7, rand: 15, bots: 60 };   // rand: so weit (m) vor den Wänden zählt man beim Halten noch mit; bots: Bots in der Halle halten sie, solange ein Spieler so nah ist
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));
const flaeche = r => Math.abs(r.reduce((a, p, k) => a + p[0] * r[(k + 1) % r.length][1] - r[(k + 1) % r.length][0] * p[1], 0)) / 2;

export class GrosshallenSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = null; this.t = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht' && !!this.raum.gegner?.front && !!this.raum.einst.truppen?.hallen; }
  neuStart() { for (const H of this.liste ?? []) this.ruhen(H); this.liste = null; this.t = 0; }
  mehr() { return Math.max(0, (this.raum.aufgaben?.runde ?? 1) - 1); }

  schritt(dt) {
    if ((this.t -= dt) > 0) return; this.t = GH.takt;
    if (!this.krieg) { if (this.liste) this.neuStart(); return; }
    if (!this.liste) this.anlegen();
    for (const H of this.liste) this.pruefen(H);
  }
  anlegen() {
    const r = this.raum, inn = r.welt.innen, f = r.gegner.front;
    this.liste = (inn?.haeuser ?? []).filter(h => h.plan.gross).map(h => {
      const p = h.plan, A = flaeche(p.ring), n = Math.min(GH.mann[1], Math.max(GH.mann[0], Math.round(A / GH.jeM2))) + this.mehr();
      const besetzt = this.rnd() < GH.besetzt, ort = { x: p.eingang?.[0] ?? (p.bbox[0] + p.bbox[2]) / 2, z: p.eingang?.[1] ?? (p.bbox[1] + p.bbox[3]) / 2 };
      return { k: h.k, plan: p, ort, mitte: { x: (p.bbox[0] + p.bbox[2]) / 2, z: (p.bbox[1] + p.bbox[3]) / 2 }, seite: jenseits(f, ort) > 0 ? SEITE.N : SEITE.BW,
        besetzt, start: besetzt ? n : 0, rest: besetzt ? n : 0, posten: null, mann: [], trupp: null, zustand: 'ruht' };
    });
  }
  // Plätze: unten im 2-m-Raster (frei, weg von Wänden, nicht am Tor), oben an der Brüstung (1 m hinter der Lichthofkante)
  postenSuchen(H) {
    const r = this.raum, k = r.welt.kollision, p = H.plan, [x0, z0, x1, z1] = p.bbox, unten = [], oben = [];
    for (let x = x0 + 1; x < x1; x += 2) for (let z = z0 + 1; z < z1; z += 2) {
      if (!imPolygon(p.ring, x, z) || randAbstand(p.ring, x, z) < 1.5 || Math.hypot(x - H.ort.x, z - H.ort.z) < GH.torFrei || k.blockiert(x, z, 0.6, 0)) continue;
      if (p.treppe && Math.hypot(x - p.treppe.x, z - p.treppe.z) < p.treppe.L / 2 + 1.5) continue;
      unten.push({ x, z, e: 0 });
    }
    if (p.galerie) {
      const h = p.galerie.hof, mx = h.reduce((s, q) => s + q[0], 0) / 4, mz = h.reduce((s, q) => s + q[1], 0) / 4;
      for (let i = 0; i < 4; i++) {
        const a = h[i], b = h[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let u = 2; u < L - 2; u += 4) {
          const t = u / L, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, dx = x - mx, dz = z - mz, d = Math.hypot(dx, dz) || 1, px = x + dx / d * 1.0, pz = z + dz / d * 1.0;
          if (imHof(p, px, pz) || !imPolygon(p.ring, px, pz) || k.blockiert(px, pz, 0.45, 1)) continue;
          oben.push({ x: px, z: pz, e: 1, blick: Math.atan2(-dx, -dz) });
        }
      }
    }
    const mischen = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    const wahl = [], nimm = (l, n) => { for (const q of mischen(l)) { if (wahl.length >= n) break; if (wahl.every(o => o.e !== q.e || abst(o, q) >= GH.abstand)) wahl.push(q); } };
    nimm(oben, Math.round(H.start * GH.oben)); nimm(unten, H.start);
    for (const q of wahl) q.blick ??= Math.atan2(H.ort.x - q.x, H.ort.z - q.z);   // unten: Blick zum Tor
    return wahl;
  }
  spielerNah(p, r) { for (const l of this.raum.lauf.values()) if (!l.bot && abst(l, p) < r) return true; return false; }
  lebende(H) { const L = this.raum.zombies.liste; return H.mann.filter(z => !z.tot && L.get(z.id) === z); }
  pruefen(H) {
    if (!H.besetzt) return;
    if (H.zustand === 'ruht') { if (H.rest > 0 && this.spielerNah(H.mitte, GH.aktiv)) this.aufstellen(H); return; }
    const da = this.lebende(H); H.rest = da.length; H.mann = da;
    if (!da.length) { this.truppWeg(H); H.zustand = 'ruht'; return; }
    if (!this.spielerNah(H.mitte, GH.ruhe)) this.ruhen(H);
  }
  aufstellen(H) {
    const r = this.raum, zs = r.zombies, SW = SEITEN_WAFFEN[SEITE.N];
    H.posten ??= this.postenSuchen(H);
    const t = { ziel: null, art: 'hinterhalt', seit: zs.zeit, seite: SEITE.N, reihe: false, start: H.rest, nebel: 0, halle: H };
    H.mann = [];
    for (const [m, p] of H.posten.slice(0, H.rest).entries()) {
      const art = waehleArt(artenMit(SEITE.N, m % 4 === 1 ? SW.mg : SW.schuetze), () => this.rnd());
      const o = zs.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf(art), p.e, {}, 0); if (!o) continue;
      Object.assign(o, { trupp: t, seite: SEITE.N, inHalle: H, blick: p.blick, ebene: p.e });
      o.s.gh = { post: p };
      o.sturm = (q, ziel, ctx, dt) => this.halten(H, q, ziel, ctx, dt);
      H.mann.push(o);
    }
    if (!H.mann.length) return false;
    r.gegner.trupps.push(t); H.trupp = t; H.zustand = 'aktiv';
    return true;
  }
  ruhen(H) {
    const zs = this.raum.zombies;
    for (const z of H.mann) if (zs.liste.get(z.id) === z) zs.liste.delete(z.id);
    this.truppWeg(H); H.mann = []; H.zustand = 'ruht';
  }
  truppWeg(H) { const G = this.raum.gegner, i = G.trupps.indexOf(H.trupp); if (i >= 0) G.trupps.splice(i, 1); H.trupp = null; }
  // ein Besatzer (Rückruf aus gegner_ki.mjs denken); true = er handelt hier
  halten(H, z, ziel, ctx, dt) {
    const S = z.s, P = S.gh; if (!P || H.zustand !== 'aktiv' || !this.liste?.includes(H)) { z.sturm = null; return false; }
    const W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe], d = abst(z, P.post), sieht = !!ziel && S.sieht, e = ziel ? abst(ziel, z) : 1e9;
    if (S.deckung) { S.deckung = null; S.phase = 'frei'; }
    S.lageBei = null; S.lage = sieht && e <= W.reich ? STEHEN : KNIEN;
    if (sieht && e <= W.reich && d < 3) { feuern(z, ziel, e, W, ctx, dt); return true; }
    if (d > 0.8) { if (!vor(z, { x: P.post.x, z: P.post.z, e: P.post.e }, LAUF, ctx, dt)) z.haengtN = 0; return true; }
    z.anim = ZA.stehen; z.geduckt = true;
    const soll = ziel ? Math.atan2(ziel.x - z.x, ziel.z - z.z) : P.post.blick, dw = norm(soll - z.blick); z.blick = norm(z.blick + Math.max(-2 * dt, Math.min(2 * dt, dw)));
    return true;
  }
  // Auftrag: freie besetzte Halle (nicht schon in Arbeit)
  frei(belegt = []) { return (this.liste ?? []).filter(H => H.besetzt && H.rest > 0 && !belegt.includes(H)); }
  drinnen(H) { const inn = this.raum.welt.innen; return [...this.raum.lauf.values()].filter(l => !l.unten && !l.bot && (l.seite ?? SEITE.BW) !== SEITE.N && inn.hausAn(l.x, l.z) === H.k); }
  // 24.12. Gregor: „Haltet die Halle, habe ich eigentlich erfüllt, aber es wurde nicht gezählt“ – gezählt wurde nur, wer genau innerhalb der Wände stand; am Tor oder
  // beim Abwehren davor galt die Halle nach 20 s als aufgegeben. Jetzt zählt auch die Umgebung, und Bots halten sie mit, solange ein Spieler in der Nähe ist
  haelt(H) {
    const r = this.raum, inn = r.welt.innen, bw = [...r.lauf.values()].filter(l => !l.unten && (l.seite ?? SEITE.BW) !== SEITE.N), weit = l => (imPolygon(H.plan.ring, l.x, l.z) ? 0 : randAbstand(H.plan.ring, l.x, l.z));
    const sp = bw.filter(l => !l.bot).map(weit); if (sp.some(d => d <= GH.rand)) return true;
    return sp.some(d => d <= GH.bots) && bw.some(l => l.bot && inn.hausAn(l.x, l.z) === H.k);
  }
}
