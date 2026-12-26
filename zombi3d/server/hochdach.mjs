// 24.12.2026 LVL3 Kertsch: begehbare Hochhausdächer (gemeinsam/hochdach.mjs). Hier: der Weg durchs Treppenhaus (E an der Stahltür im 1. Obergeschoss bzw. oben am
// Treppenkopf, Aktion 'treppenhaus'), der Weg der Bots dorthin und Schützen der Seite N auf Dächern im Feindgebiet.
// Client → Server: 'hochdach' (E). Die Schützen stehen in einer Stellung wie Hausbesatzungen (server/gegner_ki.mjs stellungHalten), nur hinter der Brüstung.
import { HD_EB, HOCHDACH, istDach } from '../gemeinsam/hochdach.mjs';
import { aktionStarten, aktionAbbrechen } from './aktionen.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN } from '../gemeinsam/gegner.mjs';
import { jenseits, SEITE } from '../gemeinsam/front.mjs';

// max: besetzte Dächer zugleich; tief: m jenseits der Linie; nah/weit: m zum nächsten Menschen beim Aufstellen; ruhe: weiter weg ziehen sie ab; abstand: m zwischen zwei besetzten Dächern;
// feuer: m, ab denen sie das Feuer eröffnen (server/gegner_ki.mjs UEBERFALL, hier weiter: gute Sicht von oben); zwei: Anteil der Zweierposten; leer: s, bis ein geräumtes Dach wieder besetzt werden darf; warn: s, in denen die ersten Schüsse danebengehen
export const DACHPOSTEN = Object.freeze({ max: 3, tief: 15, nah: 70, weit: 190, ruhe: 270, abstand: 90, zwei: 0.5, leer: 300, warn: 1.6, takt: 4, scharf: 0.25, mg: 0.25, feuer: [90, 120] });
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class HochdachSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  get H() { return this.raum.welt.kollision.hoch ?? null; }
  neuStart() { this.t = 3; this.zeit = 0; this.posten = []; this.leer = new Map(); }

  // ---- Treppenhaus
  taste(sid) {
    const l = this.raum.lauf.get(sid), t = l && this.H?.tuerBei(l, (istDach(l.ebene) ? HOCHDACH.reichOben : HOCHDACH.reich) + 0.4); if (!t || l.unten || l.fz != null || l.anBord || l.versteckt || l.aktion) return false;
    return aktionStarten(this.raum, sid, 'treppenhaus', HOCHDACH.S, { nr: t.D.nr, was: t.was });
  }
  // Ende der Aktion (server/m3.mjs)
  fertig(sid, a) {
    const l = this.raum.lauf.get(sid), D = this.H?.nachNr.get(a.nr); if (!l || !D) return false;
    const auf = a.was === 'hinauf', p = auf ? D.oben : D.unten, eb = auf ? HD_EB : 1, o = this.platz(p, eb, sid);
    aktionAbbrechen(this.raum, sid); Object.assign(l, { x: o.x, z: o.z, ebene: eb, anim: 'stehen', hingelegt: false }); l.queue.length = 0; if (l.bot) { l.bot.wp = null; l.bot.pfad = null; l.bot.mess = null; }
    return true;
  }
  // freier Platz an der Tür: steht dort schon einer, ein Stück daneben
  platz(p, eb, sid) {
    const k = this.raum.welt.kollision, voll = q => [...this.raum.lauf].some(([s, l]) => s !== sid && (l.ebene ?? 0) === eb && abst(l, q) < 0.6);
    if (!voll(p)) return p;
    for (let i = 0; i < 16; i++) { const w = i * 2.4, r = 0.8 + i * 0.06, q = { x: p.x + Math.sin(w) * r, z: p.z + Math.cos(w) * r }; if (!k.blockiert(q.x, q.z, 0.35, eb) && k.sichtfrei(p.x, p.z, q.x, q.z, eb) && !voll(q)) return q; }
    return p;
  }
  // Bots: Weg zu einem Ziel auf einem Dach bzw. von einem Dach hinunter führt durch die Tür. null = nichts zu tun, sonst { ziel } (Zwischenziel) oder { da: true } (geht gerade durchs Treppenhaus)
  botWeg(sid, l, ziel) {
    const H = this.H; if (!H || (!istDach(ziel.ebene) && !istDach(l.ebene))) return null;
    if (l.aktion?.art === 'treppenhaus') return { da: true };
    const zd = istDach(ziel.ebene) ? H.an(ziel.x, ziel.z) : null, ld = istDach(l.ebene) ? H.an(l.x, l.z) : null; if (ld === zd) return null;
    const p = ld ? ld.oben : zd.unten, eb = ld ? HD_EB : 1;
    if ((l.ebene ?? 0) === eb && H.tuerBei(l, HOCHDACH.reich - 0.3)) { this.taste(sid); return { da: true }; }
    return { ziel: { x: p.x, z: p.z, ebene: eb } };
  }

  // ---- Schützen der Seite N auf den Dächern
  get an() { const r = this.raum, T = r.einst.truppen; return !!this.H && r.einst.spielart === 'gefecht' && !r.stand && !!T?.dachschuetzen && T.hoechstens > 0 && !!r.gegner?.front; }
  menschen() { return [...this.raum.lauf.values()].filter(l => !l.bot && !l.unten && !l.verwaist && !l.anBord && (l.seite ?? SEITE.BW) === SEITE.BW); }
  schritt(dt) {
    if (!this.an) { if (this.posten.length) { for (const P of [...this.posten]) this.abziehen(P); this.neuStart(); } return; }
    this.zeit += dt; if ((this.t -= dt) > 0) return; this.t = DACHPOSTEN.takt;
    const ps = this.menschen(), A = DACHPOSTEN; if (!ps.length) return;
    const da = new Map(); for (const z of this.raum.zombies.liste.values()) if (z.dachP && !z.tot) da.set(z.dachP, (da.get(z.dachP) ?? 0) + 1);
    const nah = D => { const m = mitte(D); return Math.min(...ps.map(p => abst(p, m))); };
    for (const P of [...this.posten]) {
      if (!da.get(P)) { this.posten.splice(this.posten.indexOf(P), 1); this.truppWeg(P.trupp); this.leer.set(P.D.nr, this.zeit + A.leer); } else if (nah(P.D) > A.ruhe) this.abziehen(P);
    }
    if (this.posten.length >= A.max || this.raum.grossangriff?.ruhtN?.()) return;
    const f = this.raum.gegner.front;
    const kand = this.H.liste.filter(D => this.heil(D) && jenseits(f, mitte(D)) > A.tief && !((this.leer.get(D.nr) ?? 0) > this.zeit) && !this.posten.some(P => P.D === D || abst(mitte(P.D), mitte(D)) < A.abstand) && !this.jemandNah(D))
      .map(D => [D, nah(D)]).filter(([, d]) => d >= A.nah && d <= A.weit).sort((a, b) => a[1] - b[1]).slice(0, 4);
    if (kand.length) this.besetzen(kand[Math.floor(this.rnd() * kand.length)][0], ps);
  }
  // 26.12. Gregor: „Kann es sein, dass ein Schütze von einem eingestürzten Dach aus schießt?“ – liegt ein Teil des Hauses, steht niemand mehr auf dem Rest (server/einsturz.mjs räumt das Dach)
  heil(D) { return !this.raum.welt.gelaende?.einsturz?.haeuser.has(D.nr); }
  jemandNah(D) { for (const l of this.raum.lauf.values()) if (istDach(l.ebene) && this.H.an(l.x, l.z) === D) return true; return false; }
  // ein oder zwei Mann hinter die Brüstung, mit Blick zum nächsten Spieler; Wechselstellungen am ganzen Dachrand
  besetzen(D, ps = this.menschen(), zahl = null) {
    const r = this.raum, zs = r.zombies, alle = this.H.posten(D), m = mitte(D), p0 = ps.length ? ps.reduce((a, b) => (abst(b, m) < abst(a, m) ? b : a)) : m; if (!alle.length) return null;
    const gut = q => { const dx = p0.x - q.fx, dz = p0.z - q.fz, L = Math.hypot(dx, dz) || 1; return (Math.sin(q.blick) * dx + Math.cos(q.blick) * dz) / L; };
    const vorn = alle.filter(q => gut(q) > 0.4).sort((a, b) => abst(a, p0) - abst(b, p0)), wahl = vorn.length ? vorn : alle, SW = SEITEN_WAFFEN[SEITE.N];
    const t = { ziel: null, art: 'stellung', seit: zs.zeit, seite: SEITE.N, dach: D.nr, ueAb: DACHPOSTEN.feuer[0] + this.rnd() * (DACHPOSTEN.feuer[1] - DACHPOSTEN.feuer[0]), warn: { dauer: DACHPOSTEN.warn, bis: null } }, P = { D, trupp: t, n: 0 }, n = zahl ?? (this.rnd() < DACHPOSTEN.zwei ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const j = Math.min(wahl.length - 1, i === 0 ? Math.floor(this.rnd() * Math.min(4, wahl.length)) : (P.j + 2) % wahl.length), q = wahl[j]; if (i === 0) P.j = j;
      const w = this.rnd(), waffe = i ? 'schuetze' : w < DACHPOSTEN.scharf ? 'scharf' : w < DACHPOSTEN.scharf + DACHPOSTEN.mg ? 'mg' : 'schuetze';
      const z = zs.spawn(q.x, q.z, ZOMBIE_TYPEN.indexOf(waehleArt(artenMit(SEITE.N, SW[waffe]), () => this.rnd())), HD_EB, {}, 0); if (!z) continue;
      Object.assign(z, { trupp: t, seite: SEITE.N, blick: q.blick, geduckt: true, dachP: P, stellung: { posten: [q, ...wahl.filter(a => a !== q)].slice(0, 3), alle, i: 0, stoesse: 0, wechselNach: 2 + Math.floor(this.rnd() * 2), deckung: true } }); P.n++;
    }
    if (!P.n) return null;
    r.gegner.trupps.push(t); this.posten.push(P); return P;
  }
  truppWeg(t) { const g = this.raum.gegner.trupps, i = g.indexOf(t); if (i >= 0) g.splice(i, 1); }
  abziehen(P) { const zs = this.raum.zombies; for (const z of [...zs.liste.values()]) if (z.dachP === P && !z.tot) zs.liste.delete(z.id); const i = this.posten.indexOf(P); if (i >= 0) this.posten.splice(i, 1); this.truppWeg(P.trupp); }
}
const mitte = D => ({ x: (D.bbox[0] + D.bbox[2]) / 2, z: (D.bbox[1] + D.bbox[3]) / 2 });
