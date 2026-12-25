// 25.12. Gregor: „Der A400M ist durch ein Wrack gefahren … Wenn Wracks den Weg versperren, könnte der A400M daneben landen?“ und „dort stand ein T-80, der sofort den Puma zerstört hat;
// wenn dort ein lebender Feindpanzer steht, sollte zuerst ein Panzerabwehrtrupp den Panzer wegräumen“. Vor jeder Landung (server/transportflug.mjs):
//  1. steht ein lebender Feindpanzer am Halteplatz (BAHN.nah, mit Sicht BAHN.sicht), wartet die Maschine; Trupp Luchs (Panzerfäuste) greift ihn an, nach BAHN.drohneAb s auch Panzerabwehrdrohnen
//  2. liegt etwas auf dem Weg vom Aufsetzen bis zum Abheben, landet sie auf der nächsten freien Spur daneben (gemeinsam/transportflug.mjs versetzt)
//  3. ist keine Spur frei, räumen Pioniere die Wracks an den Rand – sieht ein Spieler zu, wird gesprengt
// Taucht beides erst im Anflug auf, startet sie durch (höchstens BAHN.durch mal) und kommt noch einmal.
import { mass, zeitplan, flugLage, versetzt, palettenOrte, DURCH, SPUREN } from '../gemeinsam/transportflug.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { WALZBAR } from '../gemeinsam/fahrzeuge.mjs';
import { KARTEN_RAND } from '../gemeinsam/regeln.mjs';
import { FZ_BRAND } from './fahrschema.mjs';
import { funk, pkt } from './auftraege.mjs';

export const BAHN = Object.freeze({
  baeume: 5,                                       // so viele Bäume fällen die Pioniere für eine Ausweichspur
  propHoch: 1.6, rumpf: 2.6, vor: 14.5, zurueck: -16, prop: 15.6, propVon: 5.5, propBis: 13, luft: 0.7,   // m an der Maschine: Propeller drehen über Hindernisse bis zu dieser Höhe hinweg, halbe Rumpfbreite, Nase, Heck, äußere Propellerspitze und ihr Bereich längs
  entladen: [-27, 3.4],                            // m hinter der Mitte und halbe Breite: hier rollt die Fracht heraus
  arten: ['t80', 'btr82', 'lynx'], nah: 230, sicht: 420,   // m: Feindpanzer, die sie nicht landen lassen
  trupp: ['pzabw', 'pzabw', 'schuetze', 'mg'], trupps: 2, hoechstens: 5, wieder: 25, ab: [70, 100], fern: 45,   // gleichzeitig, insgesamt, s dazwischen, m vom Panzer, m von Spielern
  drohneAb: 110, drohne: 35, geduld: 480,          // s bis zur ersten Drohne, dazwischen, längstes Warten
  durch: 2, runde: 20, rand: [40, 70], sprengS: 5,   // Durchstarten, s bis zum neuen Anflug, m neben der Mitte legen die Pioniere Wracks ab, s Vorwarnung
});
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), flach = f => !!f.platt && !(f.flags & FZ_BRAND) && !!WALZBAR[f.art];

// Lagen der Maschine am Boden alle 2,5 m: [{ x, z, s, c (sin, cos der Nase), t }]
const spuren = new WeakMap();
export function spur(L, boden) {
  let S = spuren.get(L); if (S) return S; const M = mass(L), Z = zeitplan(M); S = []; let alt = null;
  for (let t = Z.ausrollen - 0.6; t < Z.abflug + 0.3; t += 0.05) { const l = flugLage(t, L, boden, M); if (alt && abst(l, alt) < 2.5) continue; alt = l; S.push({ x: l.x, z: l.z, s: Math.sin(l.w), c: Math.cos(l.w), t }); }
  const h = flugLage(Z.entladen, L, boden, M); S.halt = { x: h.x, z: h.z, s: Math.sin(h.w), c: Math.cos(h.w), t: Z.entladen }; S.lage = h; spuren.set(L, S); return S;
}

export class Landebahn {
  constructor(flug) { this.flug = flug; this.neuStart(); }
  neuStart() { this.jagd = null; this.spreng = null; this.wieder = 0; this.frei = new Map(); }
  get raum() { return this.flug.raum; }

  // ---------- Bahn frei? ----------
  // Fahrzeuge auf dem Weg der Maschine; ab: erst ab dieser Zeit (s ab Anflugbeginn). Fahrende zählen nicht, die eigene Fracht (ohne) auch nicht
  imWeg(L, ab = 0, ohne = null) {
    const S = spur(L, this.flug.boden), aus = [], H = this.raum.welt.kollision?.hind?.liste ?? [];
    for (const f of this.raum.fahr?.liste ?? []) {
      if (f === ohne || !(f.x < 1e5) || (f.eb ?? 0) !== 0 || Math.abs(f.v ?? 0) > 0.5 || flach(f) || abst(f, L) > L.lang) continue;
      const hl = (f.kl ?? f.l ?? 4.5) / 2, r = (f.b ?? 1.8) / 2, ux = Math.sin(f.w), uz = Math.cos(f.w), kv = f.kv ?? 0, hoch = (H[f.k]?.h ?? f.h ?? 2) > BAHN.propHoch, P = [-1, -0.5, 0, 0.5, 1].map(u => [f.x + ux * (kv + u * (hl - r)), f.z + uz * (kv + u * (hl - r))]);
      const trifft = (q, breit, von, bis) => P.some(([x, z]) => { const dx = x - q.x, dz = z - q.z, a = dx * q.s + dz * q.c, b = Math.abs(dx * q.c - dz * q.s); return b < breit + r + BAHN.luft && a > von - r && a < bis + r; });
      if (S.some(q => q.t >= ab && (trifft(q, BAHN.rumpf, BAHN.zurueck, BAHN.vor) || (hoch && trifft(q, BAHN.prop, BAHN.propVon, BAHN.propBis)))) || (ab < S.halt.t && trifft(S.halt, BAHN.entladen[1], BAHN.entladen[0], -8))) aus.push(f);
    }
    return aus;
  }
  // Häuser, Zäune, Vorposten, frühere Paletten auf einer Ausweichspur (die eigentliche Bahn ist gebaut frei): null = nicht frei, sonst die Bäume, die dafür fallen müssen
  festFrei(L) {
    if (!L.spur) return []; const k = this.raum.welt.kollision; if (!k?.blockiert) return [];
    const S = spur(L, this.flug.boden), R = k.r, rand = KARTEN_RAND + 4, innen = (x, z) => !R || (x > R.xw + rand && x < R.xe - rand && z > R.zn + rand && z < R.zs - rand), B = this.flug.basis;
    for (const n of this.flug.palettenQ ?? []) { const A = versetzt(B, n); for (const p of palettenOrte(spur(A, this.flug.boden).lage, undefined, A)) if (S.some(o => { const dx = p.x - o.x, dz = p.z - o.z, a = dx * o.s + dz * o.c; return Math.abs(dx * o.c - dz * o.s) < BAHN.rumpf + 1.7 && a > BAHN.zurueck && a < BAHN.vor; })) return null; }
    const weg = [], H = k.hind?.liste ?? [], baeume = new Set(); for (const f of this.raum.fahr?.liste ?? []) { const a = H[f.k]; if (a && !a.weg && f.x < 1e5 && abst(f, L) < L.lang) { a.weg = true; weg.push(a); } }   // Fahrzeuge prüft imWeg genauer
    const opt = { fahrzeug: true, buescheFrei: true, baeumeFrei: true, ohne: -1 };
    try {
      for (const o of S) for (const [v, r] of [[0, BAHN.rumpf], [-13, 2.2], [-8, 2.2], [8, 2.2], [13, 2.2], [-18.5, 2], [18.5, 2]]) {
        const x = o.x + o.c * v, z = o.z - o.s * v; if (!innen(x, z)) continue; for (const b of k.baeumeBei?.(x, z, r) ?? []) if (!k.baumHasel?.[b]) baeume.add(b);
        if (Math.abs(v) > 15 ? (this.raum.welt.innen?.hausAn?.(x, z) ?? -1) >= 0 : k.blockiert(x, z, r, 0, opt)) return null;
      }
    } finally { for (const a of weg) a.weg = false; }
    return baeume.size > BAHN.baeume ? null : [...baeume];
  }
  // Nummer der nächsten freien Spur (SPUREN) oder null
  waehlen() {
    const B = this.flug.basis; for (let n = 0; n < SPUREN.length; n++) { const L = versetzt(B, n), b = this.imWeg(L).length ? null : this.festFrei(L); if (!b) continue; this.roden(L, b); return n; }
    return null;
  }
  roden(L, baeume) { const k = this.raum.welt.kollision, h = spur(L, this.flug.boden).halt; for (const b of baeume) { const q = k.baeume[b]; this.raum.zerst?.baumFaellen?.(b, Math.atan2(q[0] - h.x, q[1] - h.z)); } }

  // ---------- Pioniere räumen ----------
  gesehen(o) { const k = this.raum.welt.kollision; return [...this.raum.lauf?.values() ?? []].some(l => { if (l.bot || l.anBord) return false; const d = abst(l, o); return d < 60 || (d < 260 && !!k?.sichtfrei?.(l.x, l.z, o.x, o.z, 0)); }); }
  // Wracks und verlassene Fahrzeuge an den Rand; gleich: auch wenn jemand zusieht (sonst nach Vorwarnung mit Sprengung)
  raeumen(liste, gleich = false) {
    const tot = liste.filter(f => f.platt || !f.insassen?.length); if (!tot.length) return 0;
    if (!gleich && !this.spreng && tot.some(f => this.gesehen(f))) { funk(this.flug, 'Achtung, wir sprengen das Wrack auf der Landebahn! Abstand halten. Ende.'); this.spreng = { t: BAHN.sprengS, liste: tot }; return tot.length; }
    if (!this.spreng) for (const f of tot) this.beiseite(f); return tot.length;
  }
  beiseite(f) {
    const B = this.flug.basis, k = this.raum.welt.kollision, ux = Math.cos(B.winkel), uz = Math.sin(B.winkel), a = (f.x - B.x) * ux + (f.z - B.z) * uz, q0 = -(f.x - B.x) * uz + (f.z - B.z) * ux, sg = q0 < 0 ? -1 : 1, r = Math.max(f.b ?? 2, (f.kl ?? f.l ?? 4) * 0.55);
    for (let d = BAHN.rand[0]; d <= BAHN.rand[1]; d += 3) for (const s of [sg, -sg]) for (const da of [0, 6, -6, 12, -12]) {
      const x = B.x + ux * (a + da) - uz * d * s, z = B.z + uz * (a + da) + ux * d * s; if (k?.blockiert?.(x, z, r) || (this.raum.welt.innen?.hausAn?.(x, z) ?? -1) >= 0 || (k?.grenze && !k.grenze.innen(x, z))) continue;
      if (f.platt) this.raum.fahr.wrackSchieben(f, x, z, f.w); else this.raum.fahr.hinstellen(f, x, z, f.w); return true;
    }
    return false;
  }
  sprengen(dt) {
    const s = this.spreng; if (!s || (s.t -= dt) > 0) return; this.spreng = null;
    for (const f of s.liste) if (f.x < 1e5) { this.raum.einschlaege?.ausloesen?.(f.x, this.flug.boden(f.x, f.z) + 0.8, f.z, 3); this.beiseite(f); }
  }

  // ---------- Feindpanzer ----------
  feinde() {
    const h = spur(this.flug.bahn, this.flug.boden).halt, k = this.raum.welt.kollision, g = this.raum.welt.gelaende, V = this.raum.vorposten; if (!V?.hx2) return [];
    return (this.raum.fahr?.liste ?? []).filter(f => { if (!BAHN.arten.includes(f.art) || !V.hx2.feindFz(f)) return false; const d = abst(f, h); return d < BAHN.nah || (d < BAHN.sicht && !!k?.sichtfrei?.(f.x, f.z, h.x, h.z, 0) && !g.kuppeZwischen?.(f, 2.2, h, 2.5)); }).sort((a, b) => abst(a, h) - abst(b, h));
  }
  // Aufstellungsort des Trupps: BAHN.ab m vom Panzer, möglichst ohne Sicht zu ihm und auf der eigenen Seite, nicht vor den Augen der Spieler
  platz(f) {
    const r = this.raum, k = r.welt.kollision, rnd = this.flug.rnd, fr = r.gegner.front;
    for (let v = 0; v < 90; v++) {
      const w = rnd() * Math.PI * 2, e = BAHN.ab[0] + rnd() * (BAHN.ab[1] - BAHN.ab[0] + v * 0.4), o = { x: f.x + Math.sin(w) * e, z: f.z + Math.cos(w) * e };
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, 1.5) || (r.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      if (v < 60 && (k.sichtfrei(o.x, o.z, f.x, f.z, 0) || (fr && jenseits(fr, o) > 0)) || (v < 75 && [...r.lauf.values()].some(l => !l.bot && !l.anBord && abst(l, o) < BAHN.fern))) continue;
      return o;
    }
    return null;
  }
  // true: die Maschine darf kommen. Sonst läuft die Jagd auf den Feindpanzer, solange der Transportflug wartet (dt s seit dem letzten Aufruf)
  freigabe(dt) {
    const G = this.raum.gegner; if (!G?.trupp || !G.front) return true; const F = this.feinde(); let J = this.jagd;
    if (!F.length) { if (J) { this.jagdEnde(); if (J.n) funk(this.flug, 'Trupp Luchs: Der Feindpanzer ist zerstört, die Landebahn ist frei. Ende.'); } return true; }
    if (!J) { J = this.jagd = { t: 0, naechst: 6, n: 0, trupps: [], drohneT: 0 }; funk(this.flug, `Hier Atlas 5-4. Feindpanzer an der Landebahn beim ${pkt(this.flug, F[0])}, wir warten in der Luft. Räumt ihn weg. Ende.`); }
    if ((J.t += dt) > BAHN.geduld) { this.jagdEnde(); return true; }
    J.trupps = J.trupps.filter(e => G.soldaten(SEITE.BW).some(z => z.trupp === e.trupp && !z.tot));
    for (const e of J.trupps) { if (!F.includes(e.f)) e.f = F[0]; Object.assign(e.trupp.punkt ??= {}, { x: e.f.x, z: e.f.z }); Object.assign(e.trupp.ziel ??= {}, { x: e.f.x, z: e.f.z }); }
    if ((J.naechst -= dt) <= 0 && J.trupps.length < BAHN.trupps && J.n < BAHN.hoechstens) {
      const f = F[J.n % F.length], o = this.platz(f), vor = G.trupps.length; J.naechst = 5;
      if (o && G.trupp(G.spieler(SEITE.BW), BAHN.trupp.length, 0, false, false, SEITE.BW, { ...o, pflicht: true }, BAHN.trupp) && G.trupps.length > vor) {
        const trupp = G.trupps.at(-1); Object.assign(trupp, { art: 'angriff', punkt: { x: f.x, z: f.z }, ziel: { x: f.x, z: f.z }, jagt: true });   // jagt: sonst hielte ihn die Scheu vor Panzern an (server/gegner_ki.mjs)
        J.trupps.push({ trupp, f }); J.naechst = BAHN.wieder;
        if (!J.n++) funk(this.flug, `Trupp Luchs, Panzerabwehr: Feindpanzer beim ${pkt(this.flug, f)} erkannt, wir greifen an. Ende.`);
      }
    }
    if (J.t > BAHN.drohneAb && (J.drohneT -= dt) <= 0) {   // die Schützen kommen nicht heran: Panzerabwehrdrohne von hinten (server/hx2.mjs)
      J.drohneT = BAHN.drohne; const f = F[0], S = this.raum.welt.start?.[0] ?? this.flug.basis; if (!this.raum.vorposten.hx2.unterwegs(f)) this.raum.vorposten.hx2.start({ x: S.x, z: S.z, w: Math.atan2(f.x - S.x, f.z - S.z), vorrat: 1 }, f);
    }
    return false;
  }
  jagdEnde() { for (const e of this.jagd?.trupps ?? []) { e.trupp.punkt = null; e.trupp.jagt = false; } this.jagd = null; }

  // ---------- Anflug und Start ----------
  // im Anflug: null = weiter, sonst Grund zum Durchstarten
  anflug(f, Z) {
    if (f.t < 1 || f.t > Z.ausrollen - DURCH.spaetestens || f.einflug || this.spreng) return null; const darf = this.wieder < BAHN.durch;
    if (darf && this.feinde().length) return 'feind'; const w = this.imWeg(this.flug.bahn); if (!w.length) return null; if (darf) return 'wrack'; this.raeumen(w); return null;
  }
  // vor dem Wenden: Weg zum Abheben frei? Wracks räumen Pioniere, auf stehende eigene Fahrzeuge wartet sie
  start(Z, ohne = null) { const w = this.imWeg(this.flug.bahn, Z.wenden, ohne); if (w.length) this.raeumen(w); return w; }
}
