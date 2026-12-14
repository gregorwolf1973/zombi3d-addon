// Grabenkampf-Ausbildung am Übungsgraben (gemeinsam/grabenkampf.mjs, gemeinsam/graben.mjs), nur im Raum 'schiessstand'. Der Graben hat Platz für eine Übung
// zur Zeit: G1/G2 übt einer mit einem Bot als Hintermann, G3 („2 gegen 2“) bis zu vier Menschen, freie Plätze füllen Bots. Bots dieser Übung sind
// gewöhnliche Lauf+Spieler-Einträge mit l.gk = Platz; das Bot-System lässt sie aus (server/bots.mjs schritt), gesteuert werden sie hier über l.queue.
// Duellsimulator (G3): jeder Treffer auf einen Teilnehmer heißt „ausgeschieden“ statt Schaden (raum.spielerGetroffen umhüllt); Schüsse Ausgeschiedener zählen nicht.
// Client → Server: 'gkMenue' (an der Grabentafel), 'gkStart' Stufe, 'gkLos', 'gkBeitritt' Platz, 'gkZu'. Server → Client: 'gkMenue', 'gk' (gkAusgabe) oder null, 'gkEreignis'.
import { GK, gkNeu, gkFrei, gkAusgabe, GK_ANZAHL, G1_PLAETZE, g1Bilder, g1Winkel, ROUTE_HAUPT, routeLaenge, routePunkt, routeS, routeEcken, GK_START, GK_ROUTE, GK_PLAETZE, gkTeam, g1Pruefen, g2Pruefen, g3Lage, GRABEN_TAFEL } from '../gemeinsam/grabenkampf.mjs';
import { NISCHEN } from '../gemeinsam/graben.mjs';
import { HELDEN_BW, HELDEN_N, EINGABE_MAX_D } from '../gemeinsam/regeln.mjs';
import { WAFFEN, SCHUSS_AUGEN } from '../gemeinsam/waffen.mjs';
import { streuen } from '../gemeinsam/schuss.mjs';
import { abzeichenSetzen } from './lehrsaal.mjs';
import { waffeGeben } from './superuser.mjs';
import { schiessen } from './schiessen.mjs';
import { schussErlaubt } from './waffen.mjs';

const L_HAUPT = routeLaenge(ROUTE_HAUPT);
const DECKE_S = [3.5 + 12 + 0.8, 3.5 + 18 - 0.8];   // Abschnitt P2 → P3 (unter der Decke), Bogenlänge auf der Hauptroute
const NISCHE_S = NISCHEN.map(n => routeS(ROUTE_HAUPT, n.e, n.q).s);
const zufall = ([a, b], rnd = Math.random) => a + (b - a) * rnd();
const winkel = (dx, dz) => Math.atan2(dx, dz);

export class GkSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.r = null; this.schuetze = null; this.rnd = Math.random;
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('gkMenue', sid => this.menue(sid));
    an('gkStart', (sid, s) => this.start(sid, s));
    an('gkLos', sid => this.los(sid));
    an('gkBeitritt', (sid, p) => this.beitritt(sid, p));
    an('gkZu', sid => this.zu(sid));
    // Duellsimulator: Treffer auf Teilnehmer abfangen; wer geschossen hat, merkt sich standSchuss (server/schiessen.mjs ruft es vor den Treffern)
    const sg = raum.spielerGetroffen.bind(raum);
    raum.spielerGetroffen = (id, ...rest) => { if (this.getroffen(id, rest[2])) return; return sg(id, ...rest); };
    const ss = raum.standSchuss; raum.standSchuss = (id, ...rest) => { this.schuetze = id; return ss?.(id, ...rest); };
    const D = raum.dummies;
    if (D) { const alt = D.treffer; D.treffer = (dm, id) => { alt?.(dm, id); if (dm.gruppe === 'gk') this.scheibe(dm, id); }; }
  }
  get G() { return this.raum.welt.gelaende.graben ?? null; }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  beste(sid) { return this.datei?.stufe?.(this.name(sid), 'gk') ?? 0; }
  tafel() { const G = this.G; if (!G) return null; const [x, z] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q); return { x, z }; }
  // 13.12. Gregor „der Knopf ‚Zurück zur Tafel‘ funktioniert nicht“: nach der eigenen Übung steht man selten 4 m vor der Tafel – dann reicht RUECKWEG m (hier GK.abbruch: so weit reicht die Übung)
  nahDran(l, sid = null) { const t = this.tafel(); if (!t) return false; const d = Math.hypot(l.x - t.x, l.z - t.z); return d <= GK.reichweite || (!!sid && !!this.platzVon(sid) && d <= GK.abbruch); }
  lokal(l) { return this.G.lokal(l.x, l.z); }
  menschen() { return this.r ? [...this.r.plaetze.entries()].filter(([, t]) => !t.bot).map(([p, t]) => [p, t.sid]) : []; }
  platzVon(sid) { if (!this.r) return null; for (const [p, t] of this.r.plaetze) if (t.sid === sid) return p; return null; }
  menue(sid) {
    const l = this.raum.lauf.get(sid); if (!l || !this.G) return;
    if (!this.nahDran(l, sid)) { this.raum.clientSenden(sid, 'meldung', 'Zur Grabentafel gehen.'); return; }
    if (this.r?.besitzer === sid && ['bestanden', 'nochmal'].includes(this.r.phase)) this.ende();   // Übung vorbei: zurück an die Tafel
    const b = this.beste(sid), r = this.r;
    const frei = r && r.stufe === 3 && r.phase === 'aufstellen' && !this.platzVon(sid) ? GK_PLAETZE.filter(p => !r.plaetze.has(p)) : null;
    this.raum.clientSenden(sid, 'gkMenue', {
      beste: b, stufen: Array.from({ length: GK_ANZAHL }, (_, i) => ({ stufe: i + 1, frei: gkFrei(i + 1, b) || !!l.su, fertig: b > i })),
      belegt: r && !this.platzVon(sid) ? this.name(r.besitzer) : null, beitritt: frei,
    });
  }
  start(sid, stufe) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.G || !this.nahDran(l, sid)) return;
    const s = Math.round(Number(stufe));
    if (!(gkFrei(s, this.beste(sid)) || l.su)) { this.raum.clientSenden(sid, 'meldung', 'Erst die vorige Stufe im Graben bestehen.'); return; }
    if (this.r && this.r.besitzer !== sid) { this.raum.clientSenden(sid, 'meldung', `Der Graben ist belegt (${this.name(this.r.besitzer)} übt).`); return; }
    const u = gkNeu(s); if (!u) return;
    if (this.raum.sl?.u.has(sid)) this.raum.sl.zu(sid); this.raum.abc?.zu(sid); this.raum.pza?.zu(sid);
    this.aufraeumen();
    this.r = { stufe: s, besitzer: sid, u, phase: 'erklaerung', plaetze: new Map([['a1', { sid, bot: false }]]), aus: {}, t: 0 };
    this.senden();
  }
  // nach der Erklärung bzw. „Nochmal“: Übung beginnen
  los(sid) {
    const r = this.r; if (!r || r.besitzer !== sid || !['erklaerung', 'nochmal', 'ende'].includes(r.phase)) return;
    const l = this.raum.lauf.get(sid); if (!l) return;
    this.botsWeg(); this.scheibenWeg();
    r.u = { ...gkNeu(r.stufe), phase: 'drill' }; r.t = 0; r.aus = {}; r.drohne = null;
    for (const p of [...r.plaetze.keys()]) if (p !== 'a1') r.plaetze.delete(p);
    if (r.stufe === 3) { r.phase = 'aufstellen'; r.u.phase = 'aufstellen'; this.raum.broadcast('meldung', `${this.name(sid)}: 2 gegen 2 im Übungsgraben – wer mitmachen will, zur Grabentafel (E).`); this.senden(); return; }
    r.phase = 'drill';
    this.botDazu('a2');
    if (r.stufe === 1) this.scheibenAuf();
    if (r.stufe === 2) r.drohneAb = zufall(GK.drohneAnfang, this.rnd);
    this.senden();
  }
  beitritt(sid, platz) {
    const r = this.r, l = this.raum.lauf.get(sid); if (!r || !l || r.phase !== 'aufstellen' || this.platzVon(sid) || !GK_PLAETZE.includes(platz) || r.plaetze.has(platz) || !this.nahDran(l)) return;
    this.raum.sl?.zu?.(sid); this.raum.abc?.zu(sid); this.raum.pza?.zu(sid);
    r.plaetze.set(platz, { sid, bot: false }); this.senden();
  }
  zu(sid) {
    const r = this.r; if (!r) return;
    const p = this.platzVon(sid); if (!p) return;
    if (sid === r.besitzer) { this.ende(); return; }
    const l = this.raum.lauf.get(sid); if (l) { this.seiteZurueck(l); l.gkAus = false; }
    r.plaetze.delete(p); r.aus[p] = true; this.raum.clientSenden(sid, 'gk', null); this.senden();
  }
  ende() {
    const r = this.r; if (!r) return;
    for (const [, sid] of this.menschen()) { const l = this.raum.lauf.get(sid); if (l) { this.seiteZurueck(l); l.gkAus = false; } this.raum.clientSenden(sid, 'gk', null); }
    this.aufraeumen(); this.r = null;
  }
  aufraeumen() { this.botsWeg(); this.scheibenWeg(); }
  senden() {
    const r = this.r; if (!r) return;
    const plaetze = Object.fromEntries([...r.plaetze].map(([p, t]) => [p, { name: this.name(t.sid), bot: t.bot, aus: !!r.aus[p] }]));
    for (const [p, sid] of this.menschen()) this.raum.clientSenden(sid, 'gk', { ...gkAusgabe({ ...r.u, phase: r.phase, team: gkTeam(p), plaetze }), platz: p, besitzer: sid === r.besitzer, rest: r.phase === 'aufstellen' ? Math.max(0, Math.ceil(GK.aufstellen - r.t)) : null });
  }
  ereignis(e, nur = null) { for (const [, sid] of this.menschen()) if (!nur || nur === sid) this.raum.clientSenden(sid, 'gkEreignis', e); }

  // ---------- Bots ----------
  botDazu(platz) {
    const raum = this.raum, G = this.G, r = this.r, sid = raum.bots.neu(), l = raum.lauf.get(sid), p = raum.state.spieler.get(sid);
    const team = gkTeam(platz), seiteA = raum.lauf.get(r.besitzer)?.seite ?? 'bw', seite = team === 'a' ? seiteA : seiteA === 'n' ? 'bw' : 'n';
    const [x, z] = G.welt(...GK_START[platz]); l.x = x; l.z = z; l.ebene = 0; l.seite = seite; l.gk = platz;
    const R = GK_ROUTE[platz], [e1, q1] = routePunkt(R, 1), [x1, z1] = G.welt(e1, q1); l.blick = winkel(x1 - x, z1 - z); l.bot.ein.b = l.blick;
    const belegt = new Set([...raum.state.spieler.values()].map(s => s.figur)), liste = (seite === 'n' ? HELDEN_N : HELDEN_BW).filter(f => !belegt.has(f));
    if (liste.length) { p.figur = liste[Math.floor(this.rnd() * liste.length)]; raum.staerkenNeu?.(sid); }
    waffeGeben(l, seite === 'n' ? 'ak' : 'gewehr'); l.w.aenderung = true;
    Object.assign(l.bot, { fehler: GK.fehler, gkS: 0, gkEcke: 0, gkHalt: 0, gkSicht: -1e9 });
    r.plaetze.set(platz, { sid, bot: true });
    return sid;
  }
  botsWeg() {
    const r = this.r; if (!r) return;
    for (const [p, t] of [...r.plaetze]) if (t.bot) { if (this.raum.lauf.has(t.sid)) this.raum.figurEntfernen(t.sid); r.plaetze.delete(p); }
  }
  // Eingabe eines Bots für diesen Takt (wie server/bots.mjs handeln)
  eingabe(l, dt, { dx = 0, dz = 0, s = 0, b = l.bot.ein.b, zielt = 0 } = {}) {
    l.bot.ein.b = b; l.blick = b;
    l.queue.push({ n: l.afkSeq ?? 0, dx, dz, s, z: zielt, d: Math.min(dt, EINGABE_MAX_D), b });
    l.letzte = performance.now();
  }
  // zum Punkt der Route bei Bogenlänge ziel (schrittweise entlang der Route): Eingabe
  routeGehen(l, R, ziel, dt, s = 0, blick = null) {
    const G = this.G, [e, q] = this.lokal(l), jetzt = routeS(R, e, q).s, d = ziel - jetzt;
    if (Math.abs(d) < 0.07) { this.eingabe(l, dt, { b: blick ?? l.bot.ein.b }); return true; }
    if (s === 0 && Math.abs(d) < 0.35) s = 3;   // die letzten Zentimeter langsam (schleichen)
    const [ce, cq] = routePunkt(R, jetzt + Math.sign(d) * Math.min(Math.abs(d), 0.6)), [cx, cz] = G.welt(ce, cq);
    const dx = cx - l.x, dz = cz - l.z, n = Math.hypot(dx, dz) || 1;
    this.eingabe(l, dt, { dx: dx / n, dz: dz / n, s, b: blick ?? winkel(dx, dz) });
    return false;
  }

  // ---------- Pappkameraden (G1) ----------
  scheibenAuf() {
    const D = this.raum.dummies, G = this.G; if (!D || !G) return;
    const bilder = g1Bilder(this.rnd), gel = this.raum.welt.gelaende;
    const plaetze = G1_PLAETZE.map((pl, i) => { const [x, z] = G.welt(pl.e, pl.q); return { x, z, y: gel.hoeheAn(x, z, 0), w: g1Winkel(G.welt, pl), art: 'scheibe', bild: bilder[i], gruppe: 'gk', bleibt: true }; });
    if (!D.liste.some(d => d.gruppe === 'gk')) D.dazu(plaetze); else D.versetzen('gk', plaetze);
    this.r.u.feinde = bilder.filter(b => b === 'feind').length;
  }
  scheibenWeg() { const D = this.raum.dummies; if (D?.liste.some(d => d.gruppe === 'gk' && !d.weg)) D.versetzen('gk', []); }
  // 13.12. Gregor „Brandl sagt, ich hätte einen Feind stehen lassen, aber ich sehe keinen mehr“: gezählt wurden nur eigene Kugeltreffer – wer einen
  // Pappkameraden mit der Handgranate umwarf (Treffer ohne Schützen), hatte ihn trotzdem „stehen lassen“. Jetzt zählt jeder liegende Feind.
  gkScheiben() { return (this.raum.dummies?.liste ?? []).filter(d => d.gruppe === 'gk' && !d.weg); }
  scheibe(dm, id) {
    const r = this.r; if (!r || r.stufe !== 1 || r.phase !== 'drill' || (id != null && id !== r.besitzer)) return;
    if (dm.bild === 'zivil') { r.u.zivil++; this.ereignis({ art: 'zivil' }); this.pruefen(); return; }
    r.u.treffer = this.gkScheiben().filter(d => d.bild === 'feind' && d.liegt != null).length; this.ereignis({ art: 'feind' }); this.senden();
  }

  // ---------- Duellsimulator ----------
  getroffen(id, quelle) {
    const r = this.r; if (!r || r.stufe !== 3 || r.phase !== 'kampf') return false;
    const p = this.platzVon(id); if (!p) return false;
    const sp = quelle === 'schuss' ? this.platzVon(this.schuetze) : null;
    if (sp && r.aus[sp]) return true;           // Schuss eines Ausgeschiedenen zählt nicht
    if (r.aus[p]) return true;
    if (sp && gkTeam(sp) === gkTeam(p)) return true;   // eigener Kamerad: der Simulator meldet nichts
    r.aus[p] = true; const l = this.raum.lauf.get(id); if (l) { l.gkAus = true; l.gkSchulter = false; }
    this.ereignis({ art: 'aus', platz: p, name: this.name(id), von: sp ? this.name(this.schuetze) : null });
    this.senden(); this.pruefen();
    return true;
  }

  // ---------- Takt ----------
  schritt(dt) {
    const r = this.r; if (!r) return;
    const besitzer = this.raum.lauf.get(r.besitzer), t = this.tafel();
    if (!besitzer || besitzer.unten || (t && Math.hypot(besitzer.x - t.x, besitzer.z - t.z) > GK.abbruch)) { this.ende(); return; }
    for (const [p, sid] of this.menschen()) { const l = this.raum.lauf.get(sid); if (!l || l.unten || (t && Math.hypot(l.x - t.x, l.z - t.z) > GK.abbruch)) { if (sid === r.besitzer) { this.ende(); return; } r.plaetze.delete(p); if (l) this.seiteZurueck(l); this.raum.clientSenden(sid, 'gk', null); this.senden(); } }
    for (const [p, tt] of r.plaetze) if (tt.bot && !this.raum.lauf.has(tt.sid)) r.plaetze.delete(p);
    if (r.phase === 'aufstellen') { r.t += dt; if ((this.sekunde = (this.sekunde ?? 0) + dt) >= 1) { this.sekunde = 0; this.senden(); } this.aufstellen(); return; }
    if (r.phase !== 'drill' && r.phase !== 'kampf') { for (const [, tt] of r.plaetze) if (tt.bot) { const l = this.raum.lauf.get(tt.sid); if (l) this.eingabe(l, dt); } return; }
    r.t += dt; r.u.t = r.t;
    if (r.stufe === 2) this.drohnenSchritt();
    for (const [p, tt] of r.plaetze) { if (!tt.bot) continue; const l = this.raum.lauf.get(tt.sid); if (l) this.botSchritt(p, tt.sid, l, dt); }
    if ((this.sekunde = (this.sekunde ?? 0) + dt) >= 1) { this.sekunde = 0; this.senden(); }
    this.pruefen();
  }
  aufstellen() {
    const r = this.r, G = this.G, menschen = this.menschen();
    const alleDa = menschen.every(([p, sid]) => { const l = this.raum.lauf.get(sid), [x, z] = G.welt(...GK_START[p]); return l && Math.hypot(l.x - x, l.z - z) <= GK.startNah; });
    if (r.t < GK.aufstellen || (!alleDa && r.t < GK.aufstellenMax)) return;
    for (const [p, sid] of menschen) if (gkTeam(p) === 'b') { const l = this.raum.lauf.get(sid); const sa = this.raum.lauf.get(r.besitzer)?.seite ?? 'bw'; if (l && l.gkSeite === undefined) { l.gkSeite = l.seite; l.seite = sa === 'n' ? 'bw' : 'n'; } }
    for (const p of GK_PLAETZE) if (!r.plaetze.has(p)) this.botDazu(p);
    r.phase = 'kampf'; r.u.phase = 'kampf'; r.t = 0; r.aus = {};
    this.ereignis({ art: 'los' }); this.senden();
  }
  seiteZurueck(l) { if (l.gkSeite !== undefined) { l.seite = l.gkSeite; delete l.gkSeite; } }
  pruefen() {
    const r = this.r; if (!r || (r.phase !== 'drill' && r.phase !== 'kampf')) return;
    const b = this.raum.lauf.get(r.besitzer); if (!b) return;
    const [e, q] = this.lokal(b), ort = routeS(ROUTE_HAUPT, e, q), amEnde = ort.d < 1.5 && ort.s >= L_HAUPT - 1.2;
    let erg = null;
    if (r.stufe === 1) erg = g1Pruefen(r.u, amEnde);
    else if (r.stufe === 2) erg = g2Pruefen(r.u, amEnde);
    else { const a = g3Lage(r.aus, 'a'); erg = a === 'sieg' ? 'bestanden' : a === 'niederlage' ? 'niederlage' : null; }
    if (!erg && r.t > GK.zeit[r.stufe]) erg = r.stufe === 3 ? 'unentschieden' : 'zeit';
    if (erg === 'feind') { const i = this.gkScheiben().findIndex(d => d.bild === 'feind' && d.liegt == null); r.u.ort = i >= 0 ? i : null; }   // Brandl sagt, wo er noch steht (lektionen.json graben.orte)
    if (!erg) return;
    r.u.ergebnis = erg; r.u.fehler = erg === 'bestanden' ? null : erg;
    if (r.stufe === 3) {   // jeder Mensch nach seinem Team
      const a = g3Lage(r.aus, 'a');
      for (const [p, sid] of this.menschen()) { const sieg = (gkTeam(p) === 'a' && a === 'sieg') || (gkTeam(p) === 'b' && a === 'niederlage'); if (sieg) this.bestanden(sid, 3); }
    } else if (erg === 'bestanden') this.bestanden(r.besitzer, r.stufe);
    r.phase = erg === 'bestanden' ? 'bestanden' : 'nochmal'; r.u.phase = r.phase;
    for (const [, sid] of this.menschen()) { const l = this.raum.lauf.get(sid); if (l) { this.seiteZurueck(l); l.gkAus = false; } }
    for (const [, tt] of r.plaetze) { const l = this.raum.lauf.get(tt.sid); if (l) { l.gkSchulter = false; l.gkAus = false; } }
    r.drohne = null; this.scheibenWeg();
    this.ereignis({ art: 'ende', ergebnis: erg }); this.senden();
  }
  bestanden(sid, stufe) { this.datei?.eintragen?.(this.name(sid), 'gk', stufe, { zeit: Math.round(this.r?.t ?? 0), fehler: 0 }); abzeichenSetzen(this.raum, sid); }

  // ---------- G2: Drohnen ----------
  drohnenSchritt() {
    const r = this.r, u = r.u, b = this.raum.lauf.get(r.besitzer), G = this.G; if (!b) return;
    if (r.drohne) {
      if (r.t < r.drohne.an) return;
      const ok = G.gedeckt(b.x, b.z); u.drohnen++; if (ok) u.gedeckt++;
      this.ereignis({ art: 'drohneEnde', ok, nr: r.drohne.nr }); r.drohne = null; r.drohneAb = r.t + zufall(GK.drohnePause, this.rnd); this.senden(); return;
    }
    if (u.drohnen >= GK.drohneN || r.t < (r.drohneAb ?? 0)) return;
    const [e, q] = this.lokal(b), ort = routeS(ROUTE_HAUPT, e, q); if (ort.d > 1.2 || ort.s < 1) return;   // nur im Graben
    if (this.deckungS(ort.s).d > GK.drohneNah) return;
    const nr = u.drohnen + 1, seite = this.rnd() < 0.5 ? -1 : 1, [x0, z0] = G.welt(e + seite * 25, q - 45);   // von der Feindseite her, schräg
    r.drohne = { nr, an: r.t + GK.drohneFlug };
    this.ereignis({ art: 'drohne', nr, ruf: nr === 1, x0, z0, x: b.x, z: b.z, flug: GK.drohneFlug });
  }
  // nächste Deckung entlang der Hauptroute: { s, d }
  deckungS(s) {
    const kand = [...NISCHE_S, Math.min(Math.max(s, DECKE_S[0]), DECKE_S[1])];
    return kand.reduce((m, c) => (Math.abs(c - s) < m.d ? { s: c, d: Math.abs(c - s) } : m), { s: kand[0], d: Infinity });
  }

  // ---------- Bots steuern ----------
  botSchritt(platz, sid, l, dt) {
    const r = this.r, b = l.bot, G = this.G, zeit = this.raum.bots.zeit;
    const a = l.w.plaetze[l.w.aktiv - 1]; if (a && a.mag < 2 && !(l.w.nachladenT > 0)) a.mag = WAFFEN[a.art]?.magazin ?? a.mag;   // Duellsimulator: Munition geht nicht aus
    if (r.aus[platz] || l.gkAus) { l.gkSchulter = false; this.eingabe(l, dt, { s: 2 }); return; }   // ausgeschieden: hinlegen und liegen bleiben
    const leiter = this.raum.lauf.get(r.besitzer), leiterAus = !!r.aus.a1;
    // G3: Gegner in Sicht? (alle 0,1 s prüfen)
    if (r.phase === 'kampf') {
      if ((b.gkSuchT = (b.gkSuchT ?? 0) - dt) <= 0) { b.gkSuchT = 0.1; b.gkZiel = this.sichtbar(platz, l); if (b.gkZiel) b.gkSicht = zeit; }
      const zp = b.gkZiel && r.plaetze.get(b.gkZiel.platz), z = zp && !r.aus[b.gkZiel.platz] ? this.raum.lauf.get(zp.sid) : null;
      if (z) {
        if (b.gkZielSid !== zp.sid) { b.gkZielSid = zp.sid; b.feuerAb = zeit + zufall(GK.reaktion, this.rnd); }
        const w = winkel(z.x - l.x, z.z - l.z); l.gkSchulter = false;
        this.eingabe(l, dt, { b: w, zielt: 1 });
        this.feuern(sid, l, b, z);
        return;
      }
      b.gkZielSid = null;
      if (zeit - b.gkSicht < GK.sichtWeg) { this.eingabe(l, dt, { zielt: 1 }); return; }   // eben noch gesehen: im Anschlag warten
    }
    // Hintermann: folgt dem Spieler mit der Hand auf der Schulter
    if (platz === 'a2' && leiter && !leiterAus) {
      const [e, q] = this.lokal(leiter), o = routeS(ROUTE_HAUPT, e, q), [me, mq] = this.lokal(l), ich = routeS(ROUTE_HAUPT, me, mq);
      let ziel = o.s - GK.abstand;
      if (r.drohne) { ziel = this.deckungS(ich.s).s; if (Math.abs(ziel - o.s) < 0.6) ziel = o.s - GK.abstand; }   // Drohne: selbst in Deckung (Nische nicht doppelt)
      if (o.d > 1.3 && !r.drohne) { l.gkSchulter = false; if (ich.s < 0.6) { this.eingabe(l, dt, { b: winkel(leiter.x - l.x, leiter.z - l.z) }); return; } ziel = ich.s; }   // Spieler noch draußen: am Eingang warten
      // 13.12. Gregor „die Soldatin … stört beim Einsteigen in den Graben“: stand der Spieler gerade auf der Rampe, lag ihr Ziel vor dem Grabenanfang –
      // geklemmt auf s 0, also genau dort, wo er stand. Jetzt wartet sie draußen, bis er gut 1,5 m drin ist.
      if (ich.s < 0.6 && o.s < GK.abstand + 1.5 && !r.drohne) { l.gkSchulter = false; this.eingabe(l, dt, { b: winkel(leiter.x - l.x, leiter.z - l.z) }); return; }
      const luecke = ziel - ich.s, [, , ue, uq] = routePunkt(ROUTE_HAUPT, ich.s + 0.3), [fx, fz] = G.welt(me + ue, mq + uq);
      this.routeGehen(l, ROUTE_HAUPT, ziel, dt, luecke > 2.5 ? 1 : 0, winkel(fx - l.x, fz - l.z));
      const dl = Math.hypot(leiter.x - l.x, leiter.z - l.z);
      l.gkSchulter = !r.drohne && o.d < 1.3 && dl < GK.schulter && o.s > ich.s && Math.abs(luecke) < 0.4;
      return;
    }
    l.gkSchulter = false;
    if (r.phase !== 'kampf') { this.eingabe(l, dt); return; }
    // G3 vorgehen: entlang der eigenen Route, an jeder Ecke kurz halten und sichern
    const R = platz === 'a2' ? ROUTE_HAUPT : GK_ROUTE[platz], [me, mq] = this.lokal(l), ich = routeS(R, me, mq), ecken = routeEcken(R);
    if (b.gkHalt > zeit) { this.eingabe(l, dt, { zielt: 1 }); return; }
    const naechste = ecken.find(s => s > ich.s + 0.2);
    if (naechste != null && naechste - ich.s < 0.35 && b.gkEcke < naechste) { b.gkEcke = naechste; b.gkHalt = zeit + zufall(GK.eckePause, this.rnd); const [, , ue, uq] = routePunkt(R, naechste + 0.5), [fx, fz] = G.welt(me + ue * 3, mq + uq * 3); this.eingabe(l, dt, { b: winkel(fx - l.x, fz - l.z), zielt: 1 }); return; }
    const ende = routeLaenge(R) - 0.5;
    this.routeGehen(l, R, Math.min(ende, ich.s + 1), dt, 0);
  }
  // Augen- und Zielpunkt (Brust; liegend tiefer)
  auge(l) { return { x: l.x, y: this.raum.welt.gelaende.hoeheAn(l.x, l.z, 0) + SCHUSS_AUGEN, z: l.z }; }
  brust(z) { return { x: z.x, y: this.raum.welt.gelaende.hoeheAn(z.x, z.z, 0) + (z.hingelegt ? 0.25 : z.geduckt ? 0.9 : 1.25), z: z.z }; }
  // freie Linie von l zu z: Graben und Gelände (G.verdeckt prüft die Grabenwände fein), kein stehender Kamerad dicht an der Linie
  // (Ausgeschiedene liegen am Boden: über sie hinweg darf geschossen werden – server/botkampf.mjs schussbahn würde sie als Mitspieler in der Bahn sehen)
  frei(platz, l, z) {
    const a = this.auge(l), b = this.brust(z), G = this.G, gel = this.raum.welt.gelaende;
    if (G.verdeckt(a, b) || gel.verdeckt(a, b)) return false;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, r = this.r;
    for (const [p, t] of r.plaetze) {
      if (p === platz || gkTeam(p) !== gkTeam(platz) || r.aus[p]) continue;
      const q = this.raum.lauf.get(t.sid); if (!q) continue;
      const rx = q.x - a.x, rz = q.z - a.z, s = (rx * dx + rz * dz) / L; if (s < 0.2 || s > L) continue;
      if (Math.abs(rx * dz - rz * dx) / L < 0.5) return false;
    }
    return true;
  }
  // ein Schuss mit Streuung über server/schiessen.mjs (wie Menschen und Bots), wenn Waffe bereit und Reaktionszeit um
  feuern(sid, l, b, z) {
    const zeit = this.raum.bots.zeit;
    if (zeit < (b.feuerAb ?? 0) || l.w.nachladenT > 0 || schussErlaubt(l, 0) === 'pause') return;
    const a = this.auge(l), p = this.brust(z); let d = [p.x - a.x, p.y - a.y, p.z - a.z]; const n = Math.hypot(...d) || 1; d = d.map(c => c / n);
    schiessen(this.raum, sid, [a.x, a.y, a.z, ...streuen(d, GK.fehler, this.rnd), 1, 0], this.rnd);
    b.feuerAb = zeit + 0.15 + this.rnd() * 0.3;
  }
  // sichtbarer Gegner mit freier Schussbahn (nächster): { platz } oder null
  sichtbar(platz, l) {
    const r = this.r, G = this.G; let best = null;
    if (r.t < 2 || !G.drin(l.x, l.z)) return null;   // gekämpft wird nur im Graben (vom Hang aus nicht hineinschießen), erst nach dem Anpfiff
    for (const [p, t] of r.plaetze) {
      if (gkTeam(p) === gkTeam(platz) || r.aus[p]) continue;
      const z = this.raum.lauf.get(t.sid); if (!z || !G.drin(z.x, z.z)) continue;
      const d = Math.hypot(z.x - l.x, z.z - l.z); if (best && d >= best.d) continue;
      if (this.frei(platz, l, z)) best = { platz: p, d };
    }
    return best;
  }
}
