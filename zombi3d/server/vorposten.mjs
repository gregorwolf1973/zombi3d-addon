// 24.12. Gregor: Jede Maschine (A400M, server/transportflug.mjs) setzt einen Trupp mit eigenem Auftrag ab (Regeln: gemeinsam/vorposten.mjs):
//  haus: ein Haus nahe der Linie freikämpfen (server/haeuserkampf.mjs) und an den Fenstern halten · stuetzpunkt: Munition, Wasser und Essen · verband: Verbandsplatz ·
//  rampe: Startrampe für Panzerabwehrdrohnen (server/hx2.mjs). Der Trupp läuft hin (t.punkt), baut auf, hält; er kann fallen, der Ort kann verloren gehen – die nächste
//  Maschine übernimmt dann wieder, was fehlt. Steht alles, nimmt sie das nächste Haus.
// Server → Client: 'vp' [[Nummer, Art (Index VP.arten), 0 unterwegs | 1 im Bau | 2 steht, x cm, z cm, Blick mrad, Baufortschritt %, Drohnen bereit], …] bei Änderung und Beitritt.
// Client → Server: 'vpziel' (Drohne auf das Fahrzeug, auf das man blickt).
import { VP, PLAN, HX2_DATEN as H, vpWelt, vpPunkte, vpHindernisse } from '../gemeinsam/vorposten.mjs';
import { SEITE, NORDOST, frontLage, frontQuer, frontPunkt, linieAn, jenseits } from '../gemeinsam/front.mjs';
import { aufFlugfeld } from '../gemeinsam/transportflug.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { SPIELER_LP } from '../gemeinsam/regeln.mjs';
import { funk } from './auftraege.mjs';
import { aufstehenLassen } from './leben.mjs';
import { postenWahl } from './gegner_stellung.mjs';
import { Hx2 } from './hx2.mjs';

const cm = v => Math.round(v * 100), abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), TAKT = 0.5, bw = l => (l.seite ?? SEITE.BW) === SEITE.BW;
// Rufname, Meldung nach der Landung, Meldung wenn es steht, Meldung bei Verlust (… = Planquadrat)
const TEXT = {
  haus: ['Adler', p => `Wir kämpfen das Haus bei ${p} frei und halten es.`, p => `Haus bei ${p} ist in unserer Hand, wir halten die Fenster.`, p => `Das Haus bei ${p} ist verloren.`],
  stuetzpunkt: ['Biber', p => `Wir richten bei ${p} einen Stützpunkt ein.`, p => `Der Stützpunkt bei ${p} steht. Munition, Wasser und Essen liegen bereit.`, p => `Der Stützpunkt bei ${p} ist verloren.`],
  verband: ['Dachs', p => `Wir bauen bei ${p} einen Verbandsplatz auf.`, p => `Der Verbandsplatz bei ${p} steht. Bringt uns eure Verwundeten.`, p => `Der Verbandsplatz bei ${p} ist verloren.`],
  rampe: ['Falke', p => `Wir bauen bei ${p} die Startrampe für die Panzerabwehrdrohnen auf.`, p => `Die Drohnenrampe bei ${p} ist einsatzbereit. Seht einen Panzer an und ruft „Drohne auf Ziel“.`, p => `Die Drohnenrampe bei ${p} ist verloren.`],
};
const NAME = { haus: 'Haus', stuetzpunkt: 'Stützpunkt', verband: 'Verbandsplatz', rampe: 'Drohnenrampe' };
const WAFFEN = [['schuetze', 'mg', 'pzabw', 'schuetze'], ['schuetze', 'schuetze', 'schuetze', 'schuetze'], ['schuetze', 'mg', 'scharf', 'schuetze'], ['schuetze', 'schuetze', 'pzabw', 'schuetze']];

export class Vorposten {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.hx2 = new Hx2(raum, rnd); this.neuStart(); raum.onMessage?.('vpziel', c => this.anfordern(c.sessionId)); }
  neuStart() { this.liste = []; this.vergeben = new Map(); this.nr = 0; this.t = 0; this.stand = '[]'; this.hx2.neuStart(); this.raum.welt?.kollision?.setzeVp?.([]); if (this.gesendet) this.raum.broadcast('vp', []); this.gesendet = false; }
  pkt(o) { return pktText(o.x, o.z, rahmen(this.raum.welt.meta)); }
  sag(sid, text) { const l = this.raum.lauf.get(sid); if (l && !l.bot) this.raum.clientSenden(sid, 'meldung', text); }

  // ---------- Auftrag und Ort ----------
  // l: Lage der Maschine; Rückgabe der neue Vorposten oder null (kein Ort gefunden → gewöhnliche Verstärkung)
  zuteilen(l) {
    if (!this.raum.gegner?.front) return null;
    const n = a => this.vergeben.get(a) ?? 0, da = a => this.liste.some(v => v.art === a), offen = VP.arten.filter(a => a === 'haus' || !da(a)).sort((a, b) => n(a) - n(b) || da(a) - da(b));   // jeder Auftrag kommt einmal dran, erst danach gescheiterte noch einmal
    for (const art of offen) {
      const o = art === 'haus' ? this.hausOrt(l) : this.platz(art, l); if (!o) continue;
      const v = { nr: ++this.nr, art, name: TEXT[art][0], ort: { x: o.x, z: o.z }, x: o.x, z: o.z, w: o.w, h: o.h ?? null, phase: 'anmarsch', seit: 0, bau: 0, trupps: [], versuche: 0, vorrat: 0, nachT: 0, selbstT: H.selbst[0], leerT: 0, kiste: null, heilT: new Map() };
      this.vergeben.set(art, n(art) + 1); this.liste.push(v); this.senden(); return v;
    }
    return null;
  }
  frei(o) { return !this.liste.some(v => abst(v, o) < VP.abstand); }
  // Haus mit Eingang nahe der Linie, möglichst vom Feind besetzt und auf Höhe der Spieler
  hausOrt(l) {
    const r = this.raum, innen = r.welt.innen, HK = r.haeuserkampf, f = r.gegner.front, S = r.welt.start?.[0]; if (!innen || !HK) return null;
    const ps = [...r.lauf.values()].filter(p => bw(p) && !p.unten && !p.anBord), q0 = frontQuer(f, ps.length ? ps[0] : S ?? l), start = S ? innen.hausAn(S.x, S.z) : -1, kand = [];
    for (const h of innen.haeuser) {
      const p = h.plan; if (!p || h.k === start || p.halle || p.lager || h.einsturz || !HK.eingang(h)) continue; const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }, j = jenseits(f, c), q = Math.abs(frontQuer(f, c) - q0);
      if (j < -35 || j > 90 || q > 320 || !this.frei(HK.eingang(h))) continue; kand.push({ h, wert: Math.abs(j - 20) + q * 0.35 });
    }
    kand.sort((a, b) => a.wert - b.wert); const nah = kand.slice(0, 14); for (const k of nah) if (HK.besetzer(k.h) === SEITE.N) k.wert -= 60; nah.sort((a, b) => a.wert - b.wert);
    for (const { h } of nah) { const d = HK.eingang(h), ap = HK.punktWahl(d, [14, 12, 17, 20, 10], [0, 0.5, -0.5, 1, -1]); if (!ap || !postenWahl(r, h, this.rnd, SEITE.BW)) continue; return { x: ap.x, z: ap.z, w: Math.atan2(-d.nx, -d.nz), h }; }
    return null;
  }
  // ebener freier Platz hinter der eigenen Linie, Blick zum Feind
  platz(art, l) {
    const r = this.raum, f = r.gegner.front, N = r.nachschub, g = r.welt.gelaende, w = Math.atan2(NORDOST.x, NORDOST.z), L = r.transportflug?.bahn, punkte = vpPunkte(art), [t0, t1] = VP.tiefe[art];
    const ps = [...r.lauf.values()].filter(p => bw(p) && !p.unten && !p.anBord), q0 = frontQuer(f, ps.length ? ps[0] : l);
    let best = null, bw0 = Infinity;
    for (let v = 0; v < 700; v++) {
      const q = q0 + (this.rnd() - 0.5) * (80 + v * 0.7), tief = t0 + this.rnd() * (t1 - t0), o = { ...frontPunkt(f, linieAn(f, q) - tief, q), w: w + (this.rnd() - 0.5) * 1.2 };
      const wert = Math.abs(q - q0) + tief * 0.2; if (wert >= bw0 || !this.frei(o)) continue;
      const y0 = g.terrainAn(o.x, o.z); if (g.meer != null && y0 < g.meer + 0.6) continue;
      if (punkte.every(([u, vv, rad]) => { const p = vpWelt(o, u, vv); return !aufFlugfeld(L, p.x, p.z, rad) && N.frei(p.x, p.z, rad) && Math.abs(g.terrainAn(p.x, p.z) - y0) < 0.9; })) { best = o; bw0 = wert; if (v > 350) break; }
    }
    return best;
  }

  // ---------- Trupp ----------
  // setzt eine Vierergruppe an der Rampe ab (p: Fuß der Rampe)
  absetzen(v, p, i, n = 4) {
    const G = this.raum.gegner, vor = G.trupps.length, k = G.trupp(G.spieler(SEITE.BW), n, 0, false, false, SEITE.BW, { x: p.x, z: p.z }, WAFFEN[i % 4]); if (!k || G.trupps.length <= vor) return 0;
    const t = G.trupps.at(-1), a = i * Math.PI / 2 + 0.6, z = { x: v.x + Math.sin(a) * 6, z: v.z + Math.cos(a) * 6 }, frei = !this.raum.welt.kollision.blockiert(z.x, z.z, 0.6) && (this.raum.welt.innen?.hausAn(z.x, z.z) ?? -1) < 0;
    Object.assign(t, { art: 'angriff', reihe: true, punkt: frei ? z : { x: v.x, z: v.z }, landung: v.nr, eil: true, bau: v.art !== 'haus' && i === 1 }); t.ziel = { ...t.punkt }; v.trupps.push(t); for (const z of this.leute(v)) if (z.trupp === t) z.lp = z.lpMax = Math.round(z.lpMax * VP.lpF); return k;
  }
  gelandet(v) { const p = this.pkt(v); funk(this, `Trupp ${v.name}, ${this.leute(v).length || VP.gruppen * 4} Mann und ein Puma sind gelandet. ${TEXT[v.art][1](p)} Ende.`); }
  leute(v) { const aus = []; for (const z of this.raum.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.trupp && v.trupps.includes(z.trupp)) aus.push(z); return aus; }
  aus(v, text) {
    this.liste = this.liste.filter(q => q !== v); if (v.kiste) { const N = this.raum.nachschub; N.punkte = N.punkte.filter(p => p !== v.kiste); N.senden(); }
    for (const z of this.leute(v)) z.baut = null; for (const t of v.trupps) { t.landung = null; t.punkt = null; t.eil = false; } if (text) funk(this, text); this.kollision(); this.senden();
  }

  schritt(dt) {
    if (this.raum.einst.spielart !== 'gefecht') { if (this.liste.length) this.neuStart(); return; }
    if (this.hx2.liste.length) this.hx2.schritt(dt);
    if (!this.liste.length || (this.t += dt) < TAKT) return; const d = this.t; this.t = 0;
    for (const v of [...this.liste]) this[v.phase === 'steht' ? 'halten' : 'kommen'](v, d);
    this.senden();
  }
  kommen(v, dt) {
    v.seit += dt; const lauf = v.sturm ? v.sturm.phase === 'anmarsch' : v.phase === 'anmarsch'; for (const t of v.trupps) t.eil = lauf; if (v.trupps.length < 1) { if (v.seit > 180) this.aus(v); return; }
    const m = this.leute(v), P = this.pkt(v); if (v.trupps.length >= VP.gruppen && m.length < 2) { this.aus(v, `Trupp ${v.name} meldet sich nicht mehr. ${NAME[v.art]} bei ${P} kommt nicht zustande. Ende.`); return; }
    if (v.art === 'haus') { this.stuermen(v, m); return; }
    this.bautrupp(v, m); const da = m.filter(z => z.baut && abst(z, v) < VP.da);
    if (v.phase === 'anmarsch') { if (da.length >= Math.min(VP.braucht, m.length)) { v.phase = 'bau'; funk(this, `Trupp ${v.name}: Sind bei ${P}, wir bauen auf. Wer hilft, macht es schneller. Ende.`); } else if (v.seit > VP.frist) this.aus(v, `Trupp ${v.name}: Kommen nicht durch nach ${P}. Brechen ab. Ende.`); return; }
    const hilft = [...this.raum.lauf.values()].some(l => bw(l) && !l.unten && l.fz == null && !(l.ebene > 0) && abst(l, v) < VP.hilfe);
    if (!da.length && !hilft) return;   // niemand am Platz: der Bau ruht
    v.bau += dt / VP.bau[v.art] * Math.max(hilft ? 0.5 : 0, Math.min(1, da.length / VP.braucht)) * (hilft ? VP.hilfeMal : 1); if (v.bau >= 1) this.fertig(v);
  }
  // vier Mann bauen (jeder an seiner Stelle), der Rest sichert; fallen welche, rücken andere nach
  bautrupp(v, m) {
    const frei = [0, 1, 2, 3].filter(i => !m.some(z => z.baut?.i === i)); if (!frei.length) return;
    for (const z of [...m].filter(q => !q.baut).sort((a, b) => (b.trupp.bau ? 1 : 0) - (a.trupp.bau ? 1 : 0) || abst(a, v) - abst(b, v))) {
      if (!frei.length) break; if (!z.trupp.bau && v.trupps.length < VP.gruppen) continue; const i = frei.shift(), P = VP.bauplatz[i], o = vpWelt(v, P[0], P[1]); z.baut = { i, x: o.x, z: o.z, blick: Math.atan2(v.x - o.x, v.z - o.z) };
    }
  }
  fertig(v) {
    v.bau = 1; v.phase = 'steht'; for (const t of v.trupps) t.eil = false; for (const z of this.leute(v)) z.baut = null; funk(this, `Trupp ${v.name}: ${TEXT[v.art][2](this.pkt(v))} Ende.`);
    if (v.art === 'stuetzpunkt') { const o = vpWelt(v, ...PLAN.stuetzpunkt.fuellen), N = this.raum.nachschub; v.kiste = N.kiste(o.x, o.z, SEITE.BW, 2); Object.assign(v.kiste, { bis: Infinity, dauer: VP.fuellPause, x: o.x, z: o.z }); N.senden(); }
    if (v.art === 'rampe') { v.vorrat = H.vorrat; v.nachT = H.nach; }
    this.kollision(true);
  }
  // Hindernisse aller fertigen Plätze; wer gerade darin steht, wird zur Seite gestellt
  kollision(schieben = false) {
    const k = this.raum.welt.kollision, T = this.raum.transportflug; k.setzeVp?.(this.liste.filter(v => v.phase === 'steht').flatMap(vpHindernisse)); if (!schieben || !k.vp) return;
    for (const o of [...this.raum.lauf.values(), ...this.raum.zombies.liste.values()]) if (!(o.ebene > 0) && !o.tot && k.vp.trifft(o.x, o.z, 0.4)) { const p = T?.frei(o.x, o.z); if (p) { o.x = p.x; o.z = p.z; if (o.queue) o.queue.length = 0; } }
  }

  // ---------- Haus ----------
  stuermen(v, m) {
    const HK = this.raum.haeuserkampf, P = this.pkt(v);
    if (v.sturm) {
      if (HK.liste.includes(v.sturm)) return; v.sturm = null; for (const t of v.trupps) if (!t.punkt) t.punkt = { x: v.x, z: v.z };
      const drin = HK.insassen(v.h, SEITE.N).length, feind = HK.insassen(v.h, SEITE.BW).filter(z => z.soldat || !bw(z)).length;
      if (!feind && drin) { this.besetzen(v, m); return; }
      v.phase = 'anmarsch'; if (v.versuche >= VP.versuche) this.aus(v, `Trupp ${v.name}: Der Sturm auf das Haus bei ${P} ist gescheitert. Wir ziehen uns zurück. Ende.`); return;
    }
    const nah = m.filter(z => abst(z, v) < VP.sturmAb);
    if (nah.length >= Math.min(VP.sturmMann, m.length)) {
      v.versuche++; const t = v.trupps.find(q => m.some(z => z.trupp === q)); for (const z of nah.sort((a, b) => abst(a, v) - abst(b, v)).slice(0, 8)) z.trupp = t;   // Stoßtrupp, die anderen sichern draußen
      v.sturm = HK.starten(SEITE.BW, v.h, { trupp: t }); if (v.sturm) v.phase = 'bau'; if (!v.sturm && v.versuche >= VP.versuche) this.aus(v, `Trupp ${v.name}: Am Haus bei ${P} ist kein Durchkommen. Ende.`);
    } else if (v.seit > VP.frist) this.aus(v, `Trupp ${v.name}: Kommen nicht durch nach ${P}. Brechen ab. Ende.`);
  }
  // Der Stoßtrupp geht an die Fenster: je Mann eine Stellung in dem Geschoss, in dem er steht
  besetzen(v, m) {
    const r = this.raum, innen = r.welt.innen; let n = 0;
    for (const z of m) {
      if (innen.hausAn(z.x, z.z) !== v.h.k) continue; const eb = z.ebene ?? 0, W = postenWahl(r, v.h, () => (eb ? 0 : 1), SEITE.BW); if (!W || W.eb !== eb) continue;
      const posten = W.posten.map((_, j) => W.posten[(n + j) % W.posten.length]).slice(0, 3); z.stellung = { posten, alle: W.posten, i: 0, stoesse: 0, wechselNach: 3 }; z.blick = posten[0].blick; n++;
    }
    v.phase = 'steht'; v.bau = 1; r.gegner.besetzt.add(v.h.nr); funk(this, `Trupp ${v.name}: ${TEXT.haus[2](this.pkt(v))} Ende.`);
  }

  // ---------- fertig: Wirkung und Verlust ----------
  // Gruppen, die sich im Gefecht zu weit entfernt haben, rücken wieder ein (Männer an den Fenstern bleiben dort)
  sammeln(v, m) {
    for (const t of v.trupps) { const g = m.filter(z => z.trupp === t && !z.stellung); if (!g.length) continue; const d = g.reduce((s, z) => s + abst(z, v), 0) / g.length; if (d > VP.sammeln[0]) t.eil = true; else if (d < VP.sammeln[1]) t.eil = false; }
  }
  halten(v, dt) {
    const r = this.raum, m = this.leute(v), feind = r.gegner.soldaten(SEITE.N); this.sammeln(v, m);
    if (v.art === 'haus') { const drin = r.haeuserkampf.insassen(v.h, SEITE.N).length; v.leerT = m.length && drin ? 0 : v.leerT + dt; if (v.leerT > VP.verlust.s) this.aus(v, `Trupp ${v.name}: ${TEXT.haus[3](this.pkt(v))} Ende.`); return; }
    const eigen = m.some(z => abst(z, v) < VP.verlust.eigene) || [...r.lauf.values()].some(l => bw(l) && !l.unten && abst(l, v) < VP.verlust.eigene);
    v.leerT = !eigen && feind.filter(z => abst(z, v) < VP.verlust.feind).length >= VP.verlust.mann ? v.leerT + dt : 0;
    if (v.leerT > VP.verlust.s) { this.aus(v, `${TEXT[v.art][3](this.pkt(v))} Der Feind hat den Platz überrannt. Ende.`); return; }
    if (v.art === 'stuetzpunkt') { const o = vpWelt(v, 0, -3); for (const l of r.lauf.values()) if (bw(l) && !l.unten && l.fz == null && !(l.ebene > 0) && abst(l, o) < VP.essenR) { l.durst = Math.min(100, (l.durst ?? 100) + 6 * dt); l.hunger = Math.min(100, (l.hunger ?? 100) + 6 * dt); } }
    else if (v.art === 'verband') this.heilen(v, dt);
    else { if (v.vorrat < H.max && (v.nachT -= dt) <= 0) { v.nachT = H.nach; v.vorrat++; } if ((v.selbstT -= dt) <= 0) { const f = v.vorrat > 0 && this.hx2.zielSelbst(v); v.selbstT = f ? H.selbst[0] + this.rnd() * (H.selbst[1] - H.selbst[0]) : 3; if (f) this.hx2.start(v, f); } }
  }
  heilen(v, dt) {
    for (const [sid, l] of this.raum.lauf) {
      if (!bw(l) || l.fz != null || l.ebene > 0 || abst(l, v) > VP.heilR) { v.heilT.delete(sid); continue; }
      if (l.unten) { const t = (v.heilT.get(sid) ?? 0) + dt; v.heilT.set(sid, t); if (t >= VP.aufhelfen) { v.heilT.delete(sid); aufstehenLassen(l, SPIELER_LP / 2); if (!l.bot) this.raum.clientSenden(sid, 'belebt'); this.sag(sid, 'Die Sanitäter haben dich wieder auf die Beine gebracht'); } continue; }
      if (l.lp < SPIELER_LP) { l.lp = Math.min(SPIELER_LP, l.lp + VP.heilLp * dt); if (l.lp >= SPIELER_LP) this.sag(sid, 'Versorgt – du bist wieder einsatzbereit'); }
    }
  }
  // „Drohne auf Ziel“ eines Spielers
  anfordern(sid) {
    const l = this.raum.lauf.get(sid); if (!l || !bw(l) || l.unten || l.bot) return false; const nein = t => { this.sag(sid, t); return false; }, R = this.liste.filter(v => v.art === 'rampe' && v.phase === 'steht');
    if (this.raum.zeit?.stuermt?.()) return nein('Im Schneesturm hebt keine Drohne ab');
    if (!R.length) { const b = this.liste.find(v => v.art === 'rampe'); if (!b && !this.raum.transportflug?.bahn?.vorposten) return nein('In diesem Gebiet gibt es keine Drohnenrampe'); return nein(b ? `Die Drohnenrampe wird gerade aufgebaut (${this.pkt(b)})` : 'Keine Drohnenrampe – sie kommt mit einer Maschine der zweiten Welle'); }
    const f = this.hx2.zielBlick(l); if (!f) return nein('Kein feindliches Fahrzeug in Blickrichtung');
    const v = R.filter(q => abst(q, f) < H.reich).sort((a, b) => b.vorrat - a.vorrat)[0]; if (!v) return nein('Das Ziel ist zu weit von der Drohnenrampe entfernt');
    if (!(v.vorrat > 0)) return nein(`Keine Drohne bereit – die nächste in ${Math.ceil(v.nachT)} s`);
    if (this.hx2.genug(f)) return nein('Dieses Ziel wird schon angeflogen');
    const q = this.hx2.start(v, f, sid); if (!q) return false;
    this.sag(sid, `Panzerabwehrdrohne gestartet: ${this.hx2.name(f)} bei ${this.pkt(f)}, etwa ${Math.max(1, Math.round(this.hx2.rest(q)))} s · noch ${v.vorrat} bereit`); this.senden(); return true;
  }

  // ---------- Übertragung ----------
  netz() { return this.liste.map(v => [v.nr, VP.arten.indexOf(v.art), v.phase === 'steht' ? 2 : v.phase === 'bau' ? 1 : 0, cm(v.x), cm(v.z), Math.round(v.w * 1000), Math.round(v.bau * 20) * 5, v.vorrat]); }
  senden() { const n = this.netz(), s = JSON.stringify(n); if (s === this.stand) return; this.stand = s; this.gesendet = true; this.raum.broadcast('vp', n); }
  beitritt(client) { if (this.liste.length) client.send('vp', this.netz()); }
}
