// LVL2 Stufe 5 (Gregor 19./20.12.): Kampf um die gebaute Linie – nur Karten mit verteidigung.json (Königsdorf-Wiesen), nur Spielart Gefecht.
// (a) Gassen: die Lücken der Sperren (verteidigung.json `gassen`: Bogenlänge entlang `front`, 'weg' = Feldweg hindurch, 'gasse' = Lücke ohne Weg).
//     Der Großangriff (server/grossangriff.mjs) greift alle LINIE.alle s an LINIE.stellen Gassen zugleich an; Panzer nur durch Gassen mit Feldweg.
// (b) Feuervorbereitung: LINIE.vor s vorher Funk „Artillerie!“, Granaten auf Kampfstände und Gräben der Stützpunkte an den gewählten Gassen
//     (Anflug hörbar wie die Zufallseinschläge, server/einschlag.mjs anfliegen), LINIE.nebelAb s vor dem Angriff Nebel vor die Gassen; dann „Feuer verlegt“.
// (c) Besatzung: in den Kampfständen der Stützpunkte Bundeswehr-Soldaten (Schützenstand 1, MG-Stand MG + Schütze, Panzerabwehrstand Panzerfaust;
//     Wechselstellungen, Attrappen und zweite Linie leer; die Stände wie gebaut: erdwerke.staende). Nur solange ein Spieler (kein Bot) näher als LINIE.aktiv m ist. Bei „Artillerie!“ gehen die, deren Unterstand
//     Eingang höchstens LINIE.unterstandMax m entfernt ist, in den Unterstand (sie verschwinden darin, sicher), die anderen ducken sich im Stand
//     (Graben: ⅓ Schaden, server/einschlag.mjs). Die erste Granate fällt LINIE.erste s nach der Warnung. Nach „Feuer verlegt“ zurück in die Stände. Gefallene ersetzt nach LINIE.ersatz s, wenn kein Spieler daneben steht.
// (d) Gegenstoß: bis LINIE.gegenVor m ins Niemandsland vor die nächste Feldweg-Gasse, nach dem Angriff LINIE.gegenHalt s halten, dann zurück hinter die Linie.
import { SEITE, frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN, GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { GRANATEN_ARTEN } from '../gemeinsam/granaten.mjs';
import { vor, feuern, LAUF, KNIEN, STEHEN, WACH } from './gegner_ki.mjs';
import { gelaendeWeg } from './gelaendeweg.mjs';
import { nebelDeckel } from '../gemeinsam/nebel.mjs';

export const LINIE = Object.freeze({
  alle: 600, stellen: [3, 5], abstand: 80, tief: 180,                         // s zwischen Angriffen (±20 %), Gassen je Angriff, m zwischen zwei Gassen, m Bereitstellung jenseits der Linie
  vor: 45, erste: 8, schuss: 1.3, streu: 9, staerke3: 0.2, sp: 3,              // Feuervorbereitung: s, erste Granate nach s, s zwischen Granaten, m Streuung, Anteil schwerer Granaten, höchstens so viele Stützpunkte
  nebelAb: 20, nebelVor: 35, nebelBreite: 48, nebelToepfe: 5,                   // Nebel: s vor dem Angriff, m vor der Linie, m Breite, Töpfe je Gasse
  aktiv: 350, ruhe: 450, takt: 1, unterstandMax: 45, ersatz: 240, ersatzNah: 40, // Besatzung
  panzerTief: [380, 260], panzerDurch: 40,                                          // Panzer querfeldein: Start m jenseits der Linie, Ziel m dahinter
  gegenVor: 120, gegenHalt: 40, rueck: 50,                                     // Gegenstoß: m ins Niemandsland, s halten, m hinter die Linie zurück
});
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));

// Gassen als Weltpunkte: Bogenlänge s entlang der Frontpolylinie (wie tools/lvl2_verteidigung.py)
export function gassenPunkte(vtg) {
  const P = vtg?.front; if (!P?.length || !vtg.gassen?.length) return [];
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return vtg.gassen.map(([a, art]) => {
    let i = 1; while (i < P.length - 1 && s[i] < a) i++;
    const u = Math.max(0, Math.min(1, (a - s[i - 1]) / ((s[i] - s[i - 1]) || 1)));
    return { s: a, art, weg: art === 'weg', x: P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, z: P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u };
  }).sort((a, b) => a.s - b.s);
}
// gebaute Stände (verteidigung.json erdwerke.staende, wie gezeichnet) je Stützpunkt: zum nächsten Stützpunkt bzw. zur zweiten Linie (die bleibt leer);
// Attrappen und Wechselstellungen bleiben leer
export function spStaende(vtg) {
  const gruppen = [...(vtg.stuetzpunkte ?? []).map((sp, i) => ({ i, sp })), ...(vtg.zweite_linie ?? []).map(z => ({ i: -1, sp: { staende: z.staende, graeben: [z.graben] } }))];
  const punkte = g => [...(g.sp.staende ?? []), ...(g.sp.graeben ?? []).flat().map(([x, z]) => ({ x, z }))], P = gruppen.map(punkte);
  const aus = (vtg.stuetzpunkte ?? []).map(() => []);
  for (const st of vtg.erdwerke?.staende ?? []) {
    if (!['kampf', 'mg', 'pzabw'].includes(st.art)) continue;
    let best = -1, bd = 1e9; gruppen.forEach((g, j) => { const d = Math.min(...P[j].map(q => abst(q, st))); if (d < bd) { bd = d; best = j; } });
    if (best >= 0 && gruppen[best].i >= 0) aus[gruppen[best].i].push(st);
  }
  return aus;
}
// Eingang des Unterstands (fester Erdhügel, gemeinsam/sperren.mjs): Stirnseite zu den Ständen, knapp vor dem Hügel
export function eingang(u, staende) {
  const ax = Math.sin(u.w ?? 0), az = Math.cos(u.w ?? 0), d = (u.l ?? 3) / 2 + 0.7 + 1.1;
  const mx = staende.length ? staende.reduce((a, s) => a + s.x, 0) / staende.length : u.x, mz = staende.length ? staende.reduce((a, s) => a + s.z, 0) / staende.length : u.z;
  const sg = (mx - u.x) * ax + (mz - u.z) * az >= 0 ? 1 : -1;
  return { x: u.x + ax * d * sg, z: u.z + az * d * sg };
}
// Plätze eines Stützpunkts: Stand → Posten (MG-Stand 2 Mann), Deckung = geduckt im Stand (er liegt tiefer als der Graben), Unterstand oder nicht
export function spPlaetze(sp, staende) {
  const U = sp.unterstand ?? [], aus = [];
  for (const st of staende) {
    const ux = Math.sin(st.blick), uz = Math.cos(st.blick), px = uz, pz = -ux;
    const u = U.length ? U.reduce((a, b) => (abst(b, st) < abst(a, st) ? b : a)) : null, e = u ? eingang(u, staende) : null, uNah = e && abst(e, st) <= LINIE.unterstandMax ? e : null;
    const waffen = st.art === 'mg' ? ['mg', 'schuetze'] : st.art === 'pzabw' ? ['pzabw'] : ['schuetze'];
    waffen.forEach((w, i) => {
      const x = st.x + (px * 0.35 - ux * 0.95) * i, z = st.z + (pz * 0.35 - uz * 0.95) * i;   // der zweite Mann am MG halb hinter dem Schützen im Graben
      aus.push({ x, z, blick: st.blick, waffe: w, art: st.art, deckung: { x, z }, unterstand: uNah, mann: null, ersatzT: 0 });
    });
  }
  return aus;
}

export class Linie {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.abbauen?.(); this.sps = null; this.gassen = null; this.vorb = null; this.alarm = false; this.rueckLauf = null; this.t = 0; this.zeit = 0; this.letzte = []; }
  get vtg() { return this.raum.welt?.vtg ?? null; }
  get an() { return this.raum.einst.spielart === 'gefecht' && !!this.raum.gegner?.front && !!this.vtg?.gassen?.length && !!this.vtg?.stuetzpunkte?.length; }
  alleS(alle) { return Math.min(alle, LINIE.alle); }

  // ---- Gassen und Feuervorbereitung
  gassenListe() { return (this.gassen ??= gassenPunkte(this.vtg)); }
  // n Gassen, bevorzugt nahe den Spielern der Bundeswehr, untereinander mindestens LINIE.abstand m entlang der Linie
  gassenWahl(n = LINIE.stellen[0] + Math.floor(this.rnd() * (LINIE.stellen[1] - LINIE.stellen[0] + 1))) {
    const r = this.raum, G = this.gassenListe(), bw = [...r.gegner.spieler(SEITE.N).values()];
    const nah = g => bw.length ? Math.min(...bw.map(p => abst(p, g))) : 0;
    const kand = G.map(g => ({ g, w: nah(g) * (0.6 + this.rnd() * 0.8) + (this.letzte.includes(g.s) ? 400 : 0) })).sort((a, b) => a.w - b.w), aus = [];
    for (const { g } of kand) { if (aus.length >= n) break; if (aus.every(o => Math.abs(o.s - g.s) >= LINIE.abstand)) aus.push(g); }
    return aus.sort((a, b) => a.s - b.s);
  }
  // Feuervorbereitung beginnen; liefert false, wenn keine Gasse da ist
  vorbereiten(gassen = null) {
    if (!this.an || this.vorb) return false;
    const r = this.raum, G = gassen ?? this.gassenWahl(); if (!G.length) return false;
    const SP = this.vtg.stuetzpunkte, naechster = g => SP.reduce((a, b) => (spAbst(b, g) < spAbst(a, g) ? b : a));
    const sps = [...new Set(G.map(naechster))].slice(0, LINIE.sp), ziele = sps.flatMap(sp => [...sp.staende.map(s => ({ x: s.x, z: s.z })), ...(sp.graeben ?? []).flatMap(l => l.map(([x, z]) => ({ x, z })))]);
    this.vorb = { t: 0, gassen: G, sps, ziele, naechst: LINIE.erste, nebel: false };
    this.letzte = G.map(g => g.s); this.alarm = true;
    r.gegner.funk('📻 Funk: „Achtung, Artillerie auf die Stützpunkte! Alle in Deckung, ab in die Unterstände!“', SEITE.N, null, 'auftrag');
    r.gegner.funk('📻 Funk: „Feuervorbereitung läuft. Angriff folgt nach dem Feuerschlag.“', SEITE.BW, null, 'auftrag');
    return true;
  }
  vorbSchritt(dt) {
    const V = this.vorb, r = this.raum; V.t += dt;
    while (V.naechst <= V.t && V.naechst < LINIE.vor - 3 && V.ziele.length) {
      const p = V.ziele[Math.floor(this.rnd() * V.ziele.length)], w = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * LINIE.streu;
      r.einschlaege?.anfliegen?.(p.x + Math.sin(w) * d, p.z + Math.cos(w) * d, this.rnd() < LINIE.staerke3 ? 3 : 2, SEITE.N, 'Artillerie (Feuervorbereitung)');
      V.naechst += LINIE.schuss * (0.6 + this.rnd() * 0.8);
    }
    if (!V.nebel && V.t >= LINIE.vor - LINIE.nebelAb) { V.nebel = true; for (const g of V.gassen) this.nebelLegen(g); }
    if (V.t < LINIE.vor) return;
    this.vorb = null; this.alarm = false;
    r.gegner.funk('📻 Funk: „Feuer verlegt! Stellungen besetzen, Feind greift an!“', SEITE.N, null, 'auftrag');
    r.grossangriff?.starten(null, { gassen: V.gassen });
  }
  // Nebeltöpfe quer vor der Gasse (wie Nebelgranaten: server/granaten.mjs nebel, Client 'ge' Art rauch)
  nebelLegen(g) {
    const r = this.raum, f = r.gegner.front, Gr = r.granaten; if (!Gr) return;
    const q = frontQuer(f, g), n = LINIE.nebelToepfe, art = GRANATEN_ARTEN.indexOf('rauch');
    for (let i = 0; i < n; i++) {
      const dq = (i / (n - 1) - 0.5) * LINIE.nebelBreite + (this.rnd() - 0.5) * 4, p = frontPunkt(f, linieAn(f, q + dq) + LINIE.nebelVor + (this.rnd() - 0.5) * 8, q + dq);
      const y = r.welt.gelaende.hoeheAn(p.x, p.z, 0) + 0.2, id = ++Gr.nr;
      Gr.nebel.push({ id, x: p.x, y, z: p.z, ebene: 0, t: 0, w: r.nebelWind?.() ?? nebelDeckel(Gr.windJetzt?.()) });
      r.broadcast('ge', [id, art, Math.round(p.x * 100), Math.round(y * 100), Math.round(p.z * 100), 0]);
    }
  }
  // Panzer querfeldein: aus LINIE.panzerTief m jenseits der Linie durch die Gasse bis LINIE.panzerDurch m dahinter (server/kolonne.mjs startenQuer)
  panzerQuer(q, gasse, arten) {
    const r = this.raum, f = r.gegner.front, k = r.welt.kollision;
    const hinter = [[LINIE.panzerDurch, 0], [25, 0], [LINIE.panzerDurch, 12], [LINIE.panzerDurch, -12], [60, 0], [15, 0]].map(([d, dq]) => frontPunkt(f, linieAn(f, q + dq) - d, q + dq));   // erstes erreichbares Ziel hinter der Gasse
    for (const tief of LINIE.panzerTief) for (const dq of [0, 30, -30, 60, -60]) {
      const von = frontPunkt(f, linieAn(f, q + dq) + tief, q + dq); if (k.grenze && !k.grenze.innen(von.x, von.z)) continue;
      const K = r.kolonnen?.startenQuer(SEITE.N, von, { x: gasse.x, z: gasse.z }, hinter, arten); if (K) return K;
    }
    return null;
  }
  // Gegenstoß: Ziel im Niemandsland vor der nächsten Feldweg-Gasse (null: keine Gasse)
  gegenZiel(q) {
    const f = this.raum.gegner.front, G = this.gassenListe().filter(g => g.weg); if (!G.length) return null;
    const g = G.reduce((a, b) => (Math.abs(frontQuer(f, b) - q) < Math.abs(frontQuer(f, a) - q) ? b : a)), qg = frontQuer(f, g);
    return { x: frontPunkt(f, linieAn(f, qg) + LINIE.gegenVor, qg).x, z: frontPunkt(f, linieAn(f, qg) + LINIE.gegenVor, qg).z, q: qg };
  }
  // nach dem Angriff: LINIE.gegenHalt s halten, dann zurück hinter die Linie
  rueckzugPlanen(L) { const s = L?.gegen?.s; if (s?.gegenZiel) this.rueckLauf = { t: LINIE.gegenHalt, q: s.gegenZiel.q, K: L.gegen.K }; }
  rueckzug(R) {
    const r = this.raum, f = r.gegner.front, z = frontPunkt(f, linieAn(f, R.q) - LINIE.rueck, R.q); let n = 0;
    for (const t of r.gegner.trupps) if (t.gegenstoss && t.seite === SEITE.BW) { t.ziel = { x: z.x, z: z.z }; t.gegenstoss = false; n++; }
    for (const g of R.K?.glieder ?? []) {
      if (g.platt || g.insassen?.length) continue;
      try {
        const weg = gelaendeWeg(r.welt, g.art, { x: g.x, z: g.z }, { x: z.x + (this.rnd() - 0.5) * 20, z: z.z + (this.rnd() - 0.5) * 20 }, { max: 4000 }); if (!weg) continue;
        const Ko = g.kolonne?.K ?? r.kolonnen?.bemannen(g, SEITE.BW); if (!Ko) continue;
        Object.assign(Ko, { bahn: weg, s: 0, v: 0, phase: 'fahrt', tempo: 4, bleibt: true, abgesessen: true, ziel: null, steht: 0, vorruecken: true, vorstoss: false }); n++;
      } catch { /* kein Weg: bleibt stehen */ }
    }
    if (n) r.gegner.funk('📻 Funk: „Gegenstoß beendet. Zurück hinter die Linie!“', SEITE.N, null, 'auftrag');
  }

  // ---- Besatzung der Kampfstände
  aufbauen() { const st = spStaende(this.vtg); this.sps = this.vtg.stuetzpunkte.map((sp, i) => ({ nr: i + 1, name: sp.name, plaetze: spPlaetze(sp, st[i]), zustand: 'ruht', trupp: null })); }
  abbauen() { for (const S of this.sps ?? []) this.ruhen(S); this.sps = null; }
  spielerNah(p, d) { for (const l of this.raum.lauf.values()) if (!l.bot && abst(l, p) < d) return true; return false; }
  spNah(S, d) { return S.plaetze.some(P => this.spielerNah(P, d)); }
  schritt(dt) {
    this.zeit += dt;
    if (!this.an) { if (this.sps) this.abbauen(); this.vorb = null; this.alarm = false; return; }
    if (this.vorb) this.vorbSchritt(dt);
    if (this.rueckLauf && (this.rueckLauf.t -= dt) <= 0) { const R = this.rueckLauf; this.rueckLauf = null; this.rueckzug(R); }
    if ((this.t -= dt) > 0) return; this.t = LINIE.takt;
    if (!this.sps) this.aufbauen();
    for (const S of this.sps) this.pruefen(S);
  }
  pruefen(S) {
    if (S.zustand === 'ruht') { if (this.spNah(S, LINIE.aktiv)) this.aufstellen(S); return; }
    const L = this.raum.zombies.liste;
    for (const P of S.plaetze) {
      if (P.mann && (P.mann.tot || L.get(P.mann.id) !== P.mann)) { P.mann = null; P.ersatzT = LINIE.ersatz; }
      if (!P.mann && P.ersatzT > 0) P.ersatzT -= LINIE.takt;
      if (!P.mann && P.drin && !this.alarm) this.besetzen(S, P);   // aus dem Unterstand zurück
      else if (!P.mann && !P.drin && P.ersatzT <= 0 && !this.alarm && !this.spielerNah(P, LINIE.ersatzNah)) this.besetzen(S, P);
    }
    if (!this.spNah(S, LINIE.ruhe) && !this.raum.grossangriff?.lauf) this.ruhen(S);
  }
  aufstellen(S) {
    const zs = this.raum.zombies;
    S.trupp = { ziel: null, art: 'angriff', seit: zs.zeit, seite: SEITE.BW, reihe: false, start: S.plaetze.length, nebel: 0, linieSP: S };
    this.raum.gegner.trupps.push(S.trupp); S.zustand = 'aktiv';
    for (const P of S.plaetze) if (!P.mann && P.ersatzT <= 0) this.besetzen(S, P);
  }
  besetzen(S, P) {
    const zs = this.raum.zombies, SW = SEITEN_WAFFEN[SEITE.BW];
    const art = waehleArt(artenMit(SEITE.BW, SW[P.waffe] ?? SW.schuetze), () => this.rnd()) ?? waehleArt(artenMit(SEITE.BW, SW.schuetze), () => this.rnd());
    const at = P.drin ? P.unterstand : P, o = zs.spawn(at.x, at.z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0); if (!o) return null;
    P.drin = false;
    Object.assign(o, { trupp: S.trupp, seite: SEITE.BW, linieSP: S, blick: P.blick });
    o.s.lk = { P, schau: P.blick, schauT: 0, uv: [(this.rnd() - 0.5) * 2.2, (this.rnd() - 0.5) * 1.4] };
    o.sturm = (q, ziel, ctx, dt) => this.halten(S, q, ziel, ctx, dt);
    P.mann = o; return o;
  }
  ruhen(S) {
    const zs = this.raum.zombies;
    for (const P of S.plaetze) { if (P.mann && zs.liste.get(P.mann.id) === P.mann) zs.liste.delete(P.mann.id); P.mann = null; P.drin = false; }
    const G = this.raum.gegner, i = G.trupps.indexOf(S.trupp); if (i >= 0) G.trupps.splice(i, 1);
    S.trupp = null; S.zustand = 'ruht';
  }
  // ein Soldat im Kampfstand (Rückruf aus gegner_ki.mjs); true = er handelt hier
  halten(S, z, ziel, ctx, dt) {
    const K = z.s.lk, P = K?.P; if (!P || S.zustand !== 'aktiv' || P.mann !== z) { z.sturm = null; return false; }
    if (z.s.deckung) { z.s.deckung = null; z.s.phase = 'frei'; }
    if (this.alarm) {   // Feuervorbereitung: Unterstand oder Grabensohle
      const u = P.unterstand, soll = u ?? P.deckung, d = abst(z, soll);
      if (u && d < 1.6) { this.raum.zombies.liste.delete(z.id); P.mann = null; P.drin = true; return true; }   // hinein: bis „Feuer verlegt“ nicht mehr auf der Karte
      if (d > 0.6) {
        if (d < (K.bestD ?? 1e9) - 0.4) { K.bestD = d; K.festT = 0; } else K.festT = (K.festT ?? 0) + dt;
        if (u && K.festT > 1.5) {   // die Wegsuche kommt nicht aus dem Graben: gerade hinüber zum Unterstand (geduckt rennen, über die Grabenkante)
          const w = Math.atan2(soll.x - z.x, soll.z - z.z), st = Math.min(d, LAUF * 0.8 * dt);
          z.x += Math.sin(w) * st; z.z += Math.cos(w) * st; z.blick = w; z.anim = ZA.rennen; z.geduckt = true; return true;
        }
        if (!vor(z, { x: soll.x, z: soll.z, e: 0 }, LAUF, ctx, dt)) z.haengtN = 0; z.geduckt = true; return true;
      }
      K.bestD = null; z.anim = ZA.stehen; z.geduckt = true; z.s.lage = KNIEN; z.aufgelegt = false; return true;
    }
    K.bestD = null; K.festT = 0;
    const W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe], d = abst(z, P), sieht = !!ziel && z.s.sieht, e = ziel ? abst(ziel, z) : 1e9;
    if (ziel) this.raum.leucht?.anfordern(S, ziel);
    z.s.lageBei = null; z.s.lage = !(sieht && e <= W.reich) && z.s.druck > 0 ? KNIEN : STEHEN;
    // 21.12. Gregor (MG-Schützen): im MG-Stand auf der Feuerstufe stehend das MG mit dem Zweibein auf die Brustwehr legen – ruhiger, trifft besser (gegner_ki AUFGELEGT)
    z.aufgelegt = P.art === 'mg' && /mg|pkm/.test(GEGNER[z.soldat].waffe ?? '') && d < 0.7 && z.s.lage === STEHEN;
    if (sieht && e <= W.reich && d < 2) { feuern(z, ziel, e, W, ctx, dt); return true; }
    if (d > 0.6) { if (!vor(z, { x: P.x, z: P.z, e: 0 }, LAUF, ctx, dt)) z.haengtN = 0; return true; }
    z.anim = ZA.stehen; z.geduckt = z.s.lage === KNIEN;
    let soll;
    if (ziel) { const o = sieht ? ziel : z.zuletzt ?? ziel; soll = Math.atan2(o.x - z.x, o.z - z.z); }
    else { if ((K.schauT -= dt) <= 0) { const wl = z.wachBis > this.zeit ? WACH.schauWach : WACH.schau; K.schauT = (wl[0] + this.rnd() * (wl[1] - wl[0])) * 0.5; K.schau = P.blick + (this.rnd() * 2 - 1) * 0.9; } soll = K.schau; }
    z.blick = norm(z.blick + Math.max(-3 * dt, Math.min(3 * dt, norm(soll - z.blick))));
    return true;
  }
  stand() { return { sps: (this.sps ?? []).map(S => ({ name: S.name, zustand: S.zustand, mann: S.plaetze.filter(P => P.mann && !P.mann.tot).length, drin: S.plaetze.filter(P => P.drin).length, plaetze: S.plaetze.length })), vorb: this.vorb ? Math.round(this.vorb.t) : null, alarm: this.alarm }; }
}
function spAbst(sp, p) { return Math.min(...sp.staende.map(s => abst(s, p))); }
