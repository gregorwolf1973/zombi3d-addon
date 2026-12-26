// 24.12.2026 Auflauern (Gregor: „Das Gehen durch die feindliche Gegend muss öfter gestört werden, es sollen Feinde hinter Hecken, Nischen, Fenstern usw. auflauern, es soll einen zur
// Vorsicht zwingen, das Spiel aber nicht zu schwer machen“). Wer zu Fuß durchs Feindgebiet geht, trifft alle weg m (+ weit) auf ein oder zwei Mann, die ihm an einem echten Versteck
// auflauern: hinter Hecke, Busch, Mauer, Wrack oder Hausecke, in einer Nische oder an einem Fenster. Aufgestellt wird vor ihm, aber nur außer Sicht aller Spieler, nie zweimal am
// selben Platz, höchstens max wartende Posten zugleich.
// Vorsicht lohnt sich: Rennen hören sie weit (HOEREN), Schleichende bemerken sie erst ganz nah, von hinten kaum (SCHUSS, RUECKEN). Vorher verraten sie sich durch ein Zeichen – es raschelt,
// eine Waffe klickt, einer flüstert, einer lugt kurz hervor ('lz' [Art, x cm, z cm] → client/geraeusche.mjs lauerzeichen). Die ersten Schüsse gehen daneben (trupp.warn), danach ist
// pause s Ruhe, mit wenig Leben länger. Sie zählen zur Höchstzahl der Soldaten: gegner.mjs hält für sie Plätze frei (platzhalter).
// Verhalten beim Warten: trupp.lauert, aufgerufen aus server/gegner_ki.mjs denken; nach dem Losschlagen kämpfen sie wie alle anderen.
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN } from '../gemeinsam/gegner.mjs';
import { jenseits, SEITE } from '../gemeinsam/front.mjs';
import { ZA_HECKE, ZA_MAUER } from '../gemeinsam/zaeune.mjs';
import { deckungSuchen } from './gegner_deckung.mjs';
import { stellungsPosten } from './gegner_stellung.mjs';
import { siehtZiel, sichtweite, feind, hin, GEH } from './gegner_ki.mjs';
import { BLOCK, blockRahmen } from '../gemeinsam/wohnblock.mjs';

// weg: m zu Fuß im Feindgebiet bis zum nächsten Posten (er steht dann noch 30–70 m voraus), pause: s Ruhe nach einem Überfall
export const STUFEN = Object.freeze({ selten: { weg: [110, 200], pause: [110, 190] }, mittel: { weg: [45, 95], pause: [60, 120] }, oft: { weg: [20, 50], pause: [35, 70] } });
export const AUFLAUERN = Object.freeze({
  tief: 8, weit: [32, 70], winkel: 0.9, max: 3, abstand: 28, sicht: 130, alt: 25, leben: 240, ruhe: 110, versuche: 45, funde: 3,   // m jenseits der Linie, m voraus, rad um die Laufrichtung, Posten, m zu jedem Spieler, m, m zu früheren Plätzen, s, m (weiter weg: ziehen ab)
  zwei: { leicht: 0.15, normal: 0.35, schwer: 0.55 }, daneben: { leicht: 1.6, normal: 1, schwer: 0.5 },   // Anteil der Zweierposten; s, in denen die ersten Schüsse danebengehen
  wenig: 40, laenger: 1.8, mut: 8 });   // LP, darunter Pause × laenger; s, bevor ein Einzelner vor der Übermacht flieht
// m je Gangart des Spielers: so weit gehört (dreht sich hin) bzw. beschossen, wenn auch zu sehen. leise = schleichen oder liegen
export const HOEREN = Object.freeze({ rennen: 40, gehen: 22, steht: 8, leise: 5, bot: 18 }), SCHUSS = Object.freeze({ rennen: 42, gehen: 26, steht: 20, leise: 11, bot: 18 });
export const RUECKEN = Object.freeze({ winkel: 1.9, laut: 9, leise: 2.5 });   // rad neben der Blickrichtung; m, ab denen er jemanden im Rücken bemerkt
export const ZEICHEN = Object.freeze({ weit: 40, nah: 20, neu: 15, rascheln: 0, klicken: 1, fluestern: 2 });   // m erstes und zweites Zeichen; s: ging er vorbei, gibt es später wieder eins
// 25.12.2026 Hochhäuser in Kertsch (Gregor: „ab und zu ein Gegner auf der Treppe“): Wer im Feindgebiet eines betritt, trifft mit dieser Wahrscheinlichkeit auf einen Mann oben auf dem
// Absatz des 1. Stocks oder vor der Dachtür. Je Haus höchstens alle sperre s, nicht in besetzten Häusern und nicht in der Ruhe nach einem Überfall
export const TREPPE = Object.freeze({ anteil: { selten: 0.2, mittel: 0.4, oft: 0.6 }, sperre: 900, plaetze: [{ u: 0.15, t: 6.85, u1: BLOCK.t1, t1: 4 }, { u: 0.5, t: 1, u1: 0.3, t1: 6 }] });   // Platz und Blickpunkt im Rahmen des Aufgangs
const GEWICHT = { feld: 3, hecke: 3, busch: 2.5, nische: 3, fenster: 3, ecke: 2, mauer: 2, wrack: 2, baum: 1 };
const zuf = (rnd, [a, b]) => a + rnd() * (b - a), abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), winkelAb = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const gangart = p => p.bot || p.soldat ? 'bot' : p.hingelegt || p.schleicht ? 'leise' : p.anim === 'rennen' ? 'rennen' : p.anim === 'gehen' ? 'gehen' : 'steht';

export class Auflauern {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.zeit = 0; this.t = 1; this.wege = new Map(); this.posten = []; this.alt = []; this.suche = null; this.letzte = null; this.gestellt = 0; this.ausgeloest = 0; this.treppen = new Map(); }
  get stufe() { return STUFEN[this.raum.einst.truppen?.auflauern] ?? null; }
  get an() { const r = this.raum; return r.einst.spielart === 'gefecht' && !r.stand && !!this.stufe && r.einst.truppen.hoechstens > 0 && !!r.gegner?.front; }
  get schwer() { return this.raum.einst.truppen?.stufe ?? 'normal'; }
  // Menschen der Bundeswehr zu Fuß
  *spieler() { for (const [sid, l] of this.raum.lauf) if (!l.bot && !l.unten && !l.anBord && !l.suUnsichtbar && !l.verwaist && l.fz == null && (l.seite ?? SEITE.BW) === SEITE.BW) yield [sid, l]; }
  draussen(l) { return !(l.ebene ?? 0) && (this.raum.welt.innen?.hausAn(l.x, l.z) ?? -1) < 0; }
  // so viele Soldaten hält gegner.mjs frei, solange jemand im Feindgebiet ist
  platzhalter() { return this.an && this.imFeindgebiet ? Math.max(0, AUFLAUERN.max - this.posten.reduce((n, t) => n + t.zahl, 0)) : 0; }

  schritt(dt) {
    if (!this.an) { if (this.posten.length || this.wege.size) { for (const t of [...this.posten]) this.abziehen(t); this.neuStart(); } return; }
    this.zeit += dt;
    if (this.suche) { this.suchen(); return; }   // ein Versuch je Takt: verteilt die Rechenzeit
    if ((this.t -= dt) > 0) return; this.t = 0.5;
    this.pflegen();
    const f = this.raum.gegner.front, A = AUFLAUERN; this.imFeindgebiet = false;
    for (const [sid, l] of this.spieler()) {
      const M = this.wegVon(sid, l), ds = Math.hypot(l.x - M.x, l.z - M.z), sprung = ds > 12; M.x = l.x; M.z = l.z;
      if (sprung) { M.spur = []; continue; }   // versetzt (Neustart, ausgestiegen)
      if (jenseits(f, l) < A.tief) continue;
      this.imFeindgebiet = true;
      if (!M.hinweis && jenseits(f, l) > 15) { M.hinweis = true; this.raum.clientSenden?.(sid, 'meldung', '📻 Funk: „Ihr seid im Feindgebiet. Der Feind lauert hinter Hecken, in Nischen und an Fenstern. Langsam gehen, auf Geräusche achten. Ende.“'); }
      if (!this.draussen(l)) { this.treppenhaus(l, M); continue; }
      M.haus = -1;
      M.weg += ds; const e = M.spur.at(-1); if (!e || abst(e, l) > 3) { M.spur.push({ x: l.x, z: l.z }); if (M.spur.length > 6) M.spur.shift(); }
      if (M.weg < M.soll || this.zeit < M.pauseBis || this.posten.length >= A.max || M.spur.length < 3 || this.imKampf(sid, l)) continue;
      this.suche = { sid, v: 0, funde: [], not: [], w: Math.atan2(l.x - M.spur[0].x, l.z - M.spur[0].z), haeuser: null }; return;
    }
  }
  wegVon(sid, l) { let M = this.wege.get(sid); if (!M) this.wege.set(sid, M = { x: l.x, z: l.z, weg: 0, soll: zuf(this.rnd, (this.stufe ?? STUFEN.mittel).weg), pauseBis: 0, spur: [], hinweis: false, haus: -1 }); return M; }
  // er kämpft gerade: jetzt nicht auch noch einen Posten
  imKampf(sid, l) { const zs = this.raum.zombies; if ((l.mfBis ?? -1) > zs.zeit - 8) return true; for (const z of zs.liste.values()) if (z.soldat && !z.tot && z.ziel === sid && z.s?.sieht) return true; return false; }

  // ---- Platz suchen ----
  ctx() { const r = this.raum; return this._ctx ??= { kollision: r.welt.kollision, gelaende: r.welt.gelaende, innen: r.welt.innen }; }
  // sieht einer der Bundeswehr diese Stelle (geduckter Mann)?
  gesehen(p) {
    const c = this.ctx(), q = { x: p.x, z: p.z, ebene: p.e ?? 0, geduckt: true };
    for (const l of this.raum.lauf.values()) { if ((l.seite ?? SEITE.BW) !== SEITE.BW || l.anBord) continue; const d = abst(l, p); if (d < AUFLAUERN.abstand || (d < AUFLAUERN.sicht && siehtZiel({ x: l.x, z: l.z, ebene: l.ebene ?? 0 }, q, c))) return true; }
    return false;
  }
  frei(p) { return jenseits(this.raum.gegner.front, p) >= AUFLAUERN.tief && !this.alt.some(a => abst(a, p) < AUFLAUERN.alt) && !(this.raum.welt.kollision.grenze && !this.raum.welt.kollision.grenze.innen(p.x, p.z)); }
  suchen() {
    const Q = this.suche, A = AUFLAUERN, l = this.raum.lauf.get(Q.sid); if (!l || l.unten || l.fz != null) { this.suche = null; return; }
    if (Q.v++ < A.versuche && Q.funde.length < A.funde) { const f = Q.v % 3 === 0 ? this.fenster(l, Q) : this.freiluft(l, Q); if (f) (f.art === 'baum' ? Q.not : Q.funde).push(f); return; }   // ein Baumstamm nur, wenn sonst nichts da ist
    this.suche = null; const M = this.wege.get(Q.sid);
    const wahl = (Q.funde.length ? Q.funde : Q.not).map(f => [f, GEWICHT[f.art] * (0.4 + this.rnd()) * (f.art === this.letzte ? 0.3 : 1)]).sort((a, b) => b[1] - a[1]).map(e => e[0]).find(f => !this.gesehen(f.p) && this.aufstellen(f));
    if (M) { if (wahl) { M.weg = 0; M.soll = zuf(this.rnd, this.stufe.weg); } else M.weg = M.soll - 12; }   // nichts gefunden: ein paar Schritte weiter noch einmal
  }
  freiluft(l, Q) {
    const { rnd } = this, k = this.raum.welt.kollision, innen = this.raum.welt.innen, w = Q.w + (rnd() - 0.5) * 2 * AUFLAUERN.winkel, r = zuf(rnd, AUFLAUERN.weit), an = s => ({ x: l.x + Math.sin(w) * s, z: l.z + Math.cos(w) * s, e: 0 });
    const c = an(r), g = an(r - 18); if (k.blockiert(c.x, c.z, 0.45) || (innen?.hausAn(c.x, c.z) ?? -1) >= 0 || !this.frei(c)) return null;   // g: dort soll der Spieler ins Schussfeld kommen
    if ((this.raum.welt.tarnfelder ?? this.raum.welt.felder)?.fruchtAn(c.x, c.z) && !this.gesehen(c)) return { p: c, g, art: 'feld' };   // 24.12. im Weizen oder Raps (gemeinsam/felder.mjs)
    const p = deckungSuchen({ x: c.x, z: c.z, ebene: 0 }, g, k, rnd, { min: 9, max: 42, wunsch: 18, radius: 11 });
    if (!p || (innen?.hausAn(p.x, p.z) ?? -1) >= 0 || !this.frei(p) || this.gesehen(p)) return null;
    return { p, g, art: this.artVon(p, g) };
  }
  // Hecke, Mauer, Nische (Haus auf mehreren Seiten), Ecke, Wrack/Auto, Busch oder Baum?
  artVon(p, g) {
    const k = this.raum.welt.kollision, innen = this.raum.welt.innen, Z = k.zaeune;
    if (p.busch) return 'busch';
    for (const i of Z?.bei?.(p.x, p.z) ?? []) { const s = Z.seg[i]; if (Z.weg[i] || (s.art !== ZA_HECKE && s.art !== ZA_MAUER)) continue; const t = Math.max(0, Math.min(1, ((p.x - s.x0) * s.dx + (p.z - s.z0) * s.dz) / s.l2)); if (Math.hypot(p.x - s.x0 - t * s.dx, p.z - s.z0 - t * s.dz) < 2.2) return s.art === ZA_HECKE ? 'hecke' : 'mauer'; }
    let n = 0; if (innen) for (let i = 0; i < 8; i++) if (innen.hausAn(p.x + Math.sin(i * Math.PI / 4) * 2.2, p.z + Math.cos(i * Math.PI / 4) * 2.2) >= 0) n++;
    if (n) return n >= 4 ? 'nische' : 'ecke';
    const d = abst(p, g) || 1; return k.hind?.strahl(p.x, p.z, p.x + (g.x - p.x) / d * 2.5, p.z + (g.z - p.z) / d * 2.5) < 1 ? 'wrack' : 'baum';
  }
  // Hochhaus betreten: einmal würfeln, ob oben einer wartet
  treppenhaus(l, M) {
    const r = this.raum, innen = r.welt.innen, i = innen?.hausAn(l.x, l.z) ?? -1, h = innen?.haeuser[i]; if (i === M.haus) return; M.haus = i;
    if (!h?.plan.block || (l.ebene ?? 0) !== 0 || this.zeit < (this.treppen.get(h.nr) ?? 0) || this.zeit < M.pauseBis || this.posten.length >= AUFLAUERN.max) return;
    this.treppen.set(h.nr, this.zeit + TREPPE.sperre); if (this.rnd() >= (TREPPE.anteil[r.einst.truppen.auflauern] ?? 0)) return;
    if (r.gegner.besetzt?.has(h.nr) || r.bewohner?.besetzt?.()?.has(h.nr)) return;
    for (const q of r.lauf.values()) if ((q.ebene ?? 0) > 0 && innen.hausAn(q.x, q.z) === i) return;   // oben ist schon jemand
    const R = blockRahmen(h.plan), o = TREPPE.plaetze[this.rnd() < 0.5 ? 0 : 1], [x, z] = R.p(o.u, o.t), [gx, gz] = R.p(o.u1, o.t1), c = this.ctx(), mann = { x, z, ebene: 1, geduckt: true };
    for (const q of r.lauf.values()) if ((q.seite ?? SEITE.BW) === SEITE.BW && !q.anBord && abst(q, mann) < AUFLAUERN.sicht && siehtZiel({ x: q.x, z: q.z, ebene: q.ebene ?? 0 }, mann, c)) return;
    this.aufstellen({ p: { x, z, e: 1 }, g: { x: gx, z: gz }, art: 'treppe' });
  }
  fenster(l, Q) {
    const r = this.raum, innen = r.welt.innen, k = r.welt.kollision, rnd = this.rnd; if (!innen) return null;
    if (!Q.haeuser) {   // Häuser vor ihm, in denen niemand ist
      const voll = r.bewohner?.besetzt?.() ?? new Set(r.gegner.besetzt ?? []);
      Q.haeuser = innen.haeuser.filter(h => {
        const p = h.plan; if (!p || p.halle || p.lager || p.rohbau || h.einsturz || p.zustand === 'ausgebrannt' || voll.has(h.nr) || r.bewohner?.hat?.(h.nr)) return false;
        const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }, d = abst(c, l); return d > 24 && d < 75 && winkelAb(Math.atan2(c.x - l.x, c.z - l.z), Q.w) < 1.2 && this.frei(c);
      }).sort(() => rnd() - 0.5);
    }
    const h = Q.haeuser.pop(); if (!h) return null;
    const c = this.ctx(), g = zuf(rnd, [12, 34]), G = { x: l.x + Math.sin(Q.w) * g, z: l.z + Math.cos(Q.w) * g, ebene: 0 };
    for (const eb of h.plan.og && rnd() < 0.6 ? [1, 0] : h.plan.og ? [0, 1] : [0]) {
      const alle = stellungsPosten(innen, h, eb, k, SEITE.N);
      for (const q of alle) {
        const dx = G.x - q.fx, dz = G.z - q.fz, d = Math.hypot(dx, dz); if (d < 10 || d > 42 || (Math.sin(q.blick) * dx + Math.cos(q.blick) * dz) / d < 0.5) continue;
        if (!siehtZiel({ ebene: eb, stellung: true }, G, c, q) || this.gesehen({ x: q.x, z: q.z, e: eb })) continue;
        return { p: { x: q.x, z: q.z, e: eb }, g: G, art: 'fenster', h, q, alle };
      }
    }
    return null;
  }
  // ein oder zwei Mann an den gefundenen Platz stellen
  aufstellen({ p, g, art, h = null, q = null, alle = null }) {
    const r = this.raum, zs = r.zombies, rnd = this.rnd, SW = SEITEN_WAFFEN[SEITE.N], eb = p.e ?? 0, zwei = art !== 'treppe' && rnd() < (AUFLAUERN.zwei[this.schwer] ?? 0.35);
    const t = { ziel: null, art: 'auflauern', seit: zs.zeit, seite: SEITE.N, lauerposten: true, platz: art, zahl: 0, zeichen: 0, ...(h ? { haus: h.nr } : {}) }; t.lauert = (z, ctx, dt) => this.lauern(z, t, ctx, dt);
    const stelle = (o, post) => {
      const z = zs.spawn(o.x, o.z, ZOMBIE_TYPEN.indexOf(waehleArt(artenMit(SEITE.N, SW.schuetze), () => rnd())), eb, {}, 0); if (!z) return;
      const blick = post ? post.blick : Math.atan2(g.x - o.x, g.z - o.z);
      Object.assign(z, { trupp: t, seite: SEITE.N, blick, geduckt: true, lauer: { blick, t: rnd() * 0.2, lugt: null } }); t.zahl++;
      if (post) z.stellung = { posten: [post, ...alle.filter(a => a !== post)].slice(0, 3), alle, i: 0, stoesse: 0, wechselNach: 2 + Math.floor(rnd() * 2), deckung: true };
      else if (art !== 'treppe') { z.s.deckung = { ...o, e: 0 }; z.s.phase = 'ducken'; z.s.phaseT = 0; }
    };
    stelle(p, q);
    if (zwei) {
      if (q) { const n = alle.find(a => a !== q && abst(a, q) > 1.2 && (Math.sin(a.blick) * (g.x - a.fx) + Math.cos(a.blick) * (g.z - a.fz)) > 0); if (n) stelle(n, n); }
      else { const n = deckungSuchen({ x: p.x, z: p.z, ebene: 0 }, g, r.welt.kollision, rnd, { min: 9, max: 45, wunsch: 18, radius: 8, belegt: [p], neben: 2 }); if (n && !this.gesehen(n) && (r.welt.innen?.hausAn(n.x, n.z) ?? -1) < 0) stelle(n, null); }
    }
    if (!t.zahl) return false;
    t.start = t.zahl; r.gegner.trupps.push(t); if (h) r.gegner.besetzt?.add(h.nr);
    this.posten.push(t); this.alt.push({ x: p.x, z: p.z }); if (this.alt.length > 300) this.alt.shift(); this.letzte = art; this.gestellt++; t.ort = { x: p.x, z: p.z };
    return true;
  }

  // ---- Warten (aus gegner_ki.mjs denken); true = dieser Takt ist erledigt ----
  lauern(z, t, ctx, dt) {
    const S = z.s, L = z.lauer; if (!L) return false; z.ziel = null; S.sieht = false;
    if (S.feuerT > 0 || S.druck > 0) return this.losschlagen(t, ctx);   // beschossen
    if ((L.t -= dt) <= 0) { L.t = 0.2; if (this.bemerkt(z, t, ctx)) return this.losschlagen(t, ctx); }
    z.anim = ZA.stehen; z.geduckt = true;
    const G = L.lugt, D = S.deckung;   // lugt kurz hervor: am Guckpunkt neben der Ecke, sonst richtet er sich auf
    if (G) {
      if (D?.guck && G.p !== 'da') { if (hin(z, G.p === 'raus' ? D.guck : D, GEH, ctx, dt) || S.klemmt > 1) { S.klemmt = 0; if (G.p === 'raus') G.p = 'da'; else { L.lugt = null; z.blick = L.blick; } } return true; }
      z.geduckt = false; z.blick = L.blick; if ((G.t -= dt) <= 0) { if (D?.guck) G.p = 'zurueck'; else L.lugt = null; }
    }
    return true;
  }
  // hören, Zeichen geben, sehen → der, auf den sie losschlagen
  bemerkt(z, t, ctx) {
    const auge = z.s.deckung?.guck ?? z; if (t.zeichen && ctx.zeit > t.zeichenAb + ZEICHEN.neu) t.zeichen = 0;
    for (const [id, p] of ctx.spieler) {
      if (!feind(z, id, p)) continue; const d = abst(p, z); if (d > SCHUSS.rennen) continue;
      const g = gangart(p), zu = Math.atan2(p.x - z.x, p.z - z.z);
      if (g !== 'bot' && d < ZEICHEN.weit && (t.zeichen === 0 || (t.zeichen === 1 && d < ZEICHEN.nah && g !== 'rennen')) && ctx.zeit > (t.zeichenAb ?? 0)) this.zeichen(z, t, ctx);
      if (d < HOEREN[g] && !z.stellung) z.blick = zu;   // gehört: er dreht sich hin
      if (d > Math.min(SCHUSS[g], sichtweite(p, ctx, z))) continue;
      if (winkelAb(zu, z.blick) > RUECKEN.winkel && d > (g === 'leise' ? RUECKEN.leise : RUECKEN.laut)) continue;
      if (siehtZiel(z, p, ctx, auge)) return p;
    }
    return null;
  }
  // er verrät sich: Rascheln an Hecke und Busch, sonst klickt die Waffe; ein Zweierposten flüstert beim zweiten Mal
  zeichen(z, t, ctx) {
    const nr = t.zeichen === 1 && t.zahl > 1 ? ZEICHEN.fluestern : t.platz === 'hecke' || t.platz === 'busch' || t.platz === 'baum' ? ZEICHEN.rascheln : ZEICHEN.klicken;
    t.zeichen++; t.zeichenAb = ctx.zeit + 4; z.lauer.lugt ??= { p: 'raus', t: 0.9 };
    const m = [nr, Math.round(z.x * 100), Math.round(z.z * 100)]; for (const [sid, l] of this.spieler()) if (abst(l, z) < ZEICHEN.weit * 1.2) this.raum.clientSenden?.(sid, 'lz', m);
  }
  losschlagen(t, ctx) {
    for (const z of this.raum.zombies.liste.values()) if (z.trupp === t && !z.tot) { z.lauer = null; Object.assign(z.s, { suchT: 0, suchPause: 0, reak: 0.25, mutBis: ctx.zeit + AUFLAUERN.mut }); }
    t.lauert = null; t.art = t.haus != null ? 'stellung' : 'angriff'; t.seit = ctx.zeit; t.warn = { dauer: AUFLAUERN.daneben[this.schwer] ?? 1, bis: null }; this.erledigt(t, true); return false;
  }
  // Posten hat losgeschlagen oder ist ausgeschaltet: Ruhe für die Spieler ringsum
  erledigt(t, ueberfall = false) {
    const i = this.posten.indexOf(t); if (i < 0) return; this.posten.splice(i, 1); if (ueberfall) this.ausgeloest++;
    for (const [sid, l] of this.spieler()) { if (abst(l, t.ort) > 120) continue; const M = this.wegVon(sid, l); M.pauseBis = this.zeit + zuf(this.rnd, this.stufe?.pause ?? [60, 120]) * ((l.lp ?? 100) < AUFLAUERN.wenig ? AUFLAUERN.laenger : 1); M.weg = 0; }
  }
  // Tote austragen; wer umsonst wartet, zieht außer Sicht ab
  pflegen() {
    const zs = this.raum.zombies, da = new Map(); for (const z of zs.liste.values()) if (z.trupp?.lauerposten && !z.tot) da.set(z.trupp, (da.get(z.trupp) ?? 0) + 1);
    for (const t of [...this.posten]) {
      t.zahl = da.get(t) ?? 0; if (!t.zahl) { this.erledigt(t); continue; }
      let d = Infinity; for (const [, l] of this.spieler()) d = Math.min(d, abst(l, t.ort));
      if (d > AUFLAUERN.ruhe || (zs.zeit - t.seit > AUFLAUERN.leben && d > 45)) { if (!this.gesehen(t.ort)) this.abziehen(t); }
    }
    for (const sid of this.wege.keys()) if (!this.raum.lauf.has(sid)) this.wege.delete(sid);
  }
  abziehen(t) {
    const zs = this.raum.zombies, g = this.raum.gegner; for (const z of [...zs.liste.values()]) if (z.trupp === t && !z.tot) zs.liste.delete(z.id);
    let i = this.posten.indexOf(t); if (i >= 0) this.posten.splice(i, 1); i = g.trupps.indexOf(t); if (i >= 0) g.trupps.splice(i, 1);
  }
}
