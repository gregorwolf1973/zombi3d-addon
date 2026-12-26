// 0.70.0 Gefecht: Nachschub an feindlichen Soldaten. Sie kommen in Trupps außer Sicht an, marschieren auf den nächsten Spieler zu und kämpfen dann selbständig
// (server/gegner_ki.mjs). Anzahl, Stärke und Takt: Verwaltung → „Feindliche Soldaten“ (einst.truppen).
import { ZOMBIE_TYPEN, ZOMBIE_RADIUS, flugRichtung } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN, waffenDerSeite } from '../gemeinsam/gegner.mjs';
import { fahrzeugSicht } from '../gemeinsam/sichtweite.mjs';
import { frontLage, frontQuer, frontPunkt, linieAn, jenseits, himmelsName, NORDOST, SEITE, kurveAusLinie } from '../gemeinsam/front.mjs';
import { frontKurve, wegeNetz } from './frontlinie.mjs';
import { hausWaehlen } from './gegner_stellung.mjs';
import { istSoldatZiel } from '../gemeinsam/menschen.mjs';
import { waffenHolenSchritt } from './waffeholen.mjs';
import { beschussMelden, UEBERFALL } from './botlage.mjs';
import { funkSenden } from './funksenden.mjs';
export const FUNK_PAUSE = 180;   // s

// 23.12. Testmenü „Unsichtbar“: auch das Fahrzeug zählt für den Feind nicht, solange nur Unsichtbare darin sitzen
const unsichtbarBemannt = (lauf, f) => f.insassen.length > 0 && f.insassen.every(sid => lauf.get(sid)?.suUnsichtbar);
const PANZER = new Set(['leopard', 'marder', 't80', 'boxer', 'puma', 'skyranger']);
const FRONT_SAAT = 1973, ERSTER_S = 10, BEFEHL_S = 5, SCHARF_CHANCE = 0.35, WEG_M = 600, WEG_S = 20;
export const RAUCH_ANTEIL = 0.2;   // 0.83.0 nur jeder fünfte Trupp hat eine Rauchgranate (Gregor: „die haben meistens keine“)
export const REIHE_ANTEIL = 0.4;   // 0.91.0 so viele Angriffstrupps rücken in der Reihe an (server/gegner_ki.mjs inReihe)
// 0.79.0 Moral: ein Trupp mit 40 % Verlust (übrig ≤ RUECKZUG_REST) zieht sich RUECKZUG_M m zurück, nebelt sich ein und lauert dann (Hinterhalt); spätestens nach RUECKZUG_S s
export const RUECKZUG_REST = 0.6, RUECKZUG_M = 90, RUECKZUG_S = 100;
export const PLATZ_AB = 190;   // m: so weit von jedem Spieler weg dürfen Soldaten verschwinden, wenn die Grenze erreicht ist
export const KI_KAMPF_M = 300;   // 0.81.0 so nah an einem Spieler kämpfen Soldaten gegeneinander

export class GegnerSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.t = ERSTER_S; this.befehlT = 0; this.trupps = []; this.zeit = 0; this.funkZeit = new Map(); this.besetzt = new Set(); this.besatzT = 6; }
  get an() { return this.raum.einst.spielart === 'gefecht'; }
  soldaten(seite = null) { return [...this.raum.zombies.liste.values()].filter(z => z.soldat && !z.tot && !z.gefangen && (!seite || z.seite === seite)); }   // 0.94.0 Gefangene (Aufträge) sind keine Kämpfer
  // 0.77.0 Seitenwahl: Trupps einer Seite gehen auf die Spieler der anderen los (seite = Seite der Trupps)
  spieler(seite = SEITE.N) { return new Map([...this.raum.lauf].filter(([, l]) => !l.unten && !l.anBord && !l.suUnsichtbar && (l.seite ?? SEITE.BW) !== seite)); }
  // 24.12. Gregor: „Das Level ist sehr schwer, weil man von überall beschossen wird“ – „höchstens gleichzeitig“ galt nur für die Grundbesetzung, Großangriff, Kolonnen und Aufträge kamen obendrauf
  // (gemessen in Kertsch: bis 96 Mann statt 50). Jetzt zählt die Grenze für alle lebenden Soldaten der Seite N zusammen (0 = keine Grenze). Häuser, Dächer, Streifen und Wachen von Aufträgen stehen immer,
  // zählen aber mit: Angriffstrupps bekommen, was übrig ist. Ist alles voll, ziehen zuerst Trupps ab, die weit weg sind und niemanden im Blick haben (platzMachen).
  frei(seite = SEITE.N) { const g = this.raum.einst.truppen?.hoechstens; return seite !== SEITE.N || !(g > 0) || this.ohneGrenze ? Infinity : g - this.soldaten(SEITE.N).length; }
  platzMachen(n) {
    const ps = [...this.raum.lauf.values()].filter(l => !l.unten && (l.seite ?? SEITE.BW) !== SEITE.N), weit = z => ps.reduce((m, p) => Math.min(m, Math.hypot(p.x - z.x, p.z - z.z)), Infinity);
    const w = this.soldaten(SEITE.N).filter(z => !z.ziel && !z.stellung && !z.streife && !z.dachP && z.trupp && !z.trupp.punkt && !z.trupp.pflicht && ['angriff', 'hinterhalt', 'rueckzug'].includes(z.trupp.art)).map(z => [weit(z), z]).filter(([d]) => d > PLATZ_AB && d < Infinity).sort((a, b) => b[0] - a[0]);
    let k = 0; for (const [, z] of w) { if (k >= n) break; this.raum.zombies.liste.delete(z.id); k++; } return k;
  }
  soll(spieler) { const T = this.raum.einst.truppen; return Math.min(T.hoechstens, Math.round(T.grund + T.jeSpieler * this.raum.zombies.zahl(spieler))); }
  // 0.72.2 Bezugspunkt und Abstand der Demarkationslinie
  // 0.74.0 mit Kurve entlang der Straßen (server/frontlinie.mjs); je Abstand einmal berechnet, Saat fest je Welt
  get front() {
    const s = this.raum.welt.start[0], d = this.raum.einst.truppen.linie;
    if (this.frontSpeicher?.d !== d) {
      const f = { x: s.x, z: s.z, d, saat: FRONT_SAAT };
      const fest = this.raum.welt.vtg?.front;   // LVL2 Stufe 5: Level mit gebauter Verteidigungslinie – die Front ist fest (Option linie gilt dort nicht)
      if (fest?.length > 1) f.k = kurveAusLinie(f, fest);
      else { let netz = null; try { netz = wegeNetz(this.raum.welt.strassen ?? []); } catch (e) { console.warn('[front] Wegenetz:', e.message); }
        f.k = netz ? frontKurve(netz, f, d, FRONT_SAAT) : null; }
      this.frontSpeicher = f;
    }
    return this.frontSpeicher;
  }
  beitritt(client) { if (this.an) client.send('front', this.front); }
  // 0.77.0 Sammelpunkt der Seite N: 140–220 m jenseits der Linie gegenüber dem Safehouse, frei, draußen, nahe einer Straße; je Linienabstand fest.
  // platz verteilt die Spieler im Kreis darum (Neustart wie Beitritt)
  startN(platz = 0) {
    const f = this.front, welt = this.raum.welt, k = welt.kollision;
    if (this.startSpeicher?.d !== f.d) {
      let best = null;
      for (let v = 0; v < 400 && !best; v++) {
        const t = (v % 2 ? 1 : -1) * Math.floor(v / 2) * 6, n = linieAn(f, t) + 140 + (v % 5) * 20, o = frontPunkt(f, n, t);
        if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, 2.5) || (welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
        best = o;
      }
      best ??= frontPunkt(f, linieAn(f, 0) + 160, 0);
      this.startSpeicher = { d: f.d, x: best.x, z: best.z, blick: Math.atan2(-NORDOST.x, -NORDOST.z) };
    }
    const S = this.startSpeicher;
    if (!platz) return { x: S.x, z: S.z, blick: S.blick };
    for (let r = 1.6; r < 12; r += 1.2) {   // freier Platz im Kreis
      const w = platz * 2.39996 + r, x = S.x + Math.sin(w) * r, z = S.z + Math.cos(w) * r;
      if (!k.blockiert(x, z, 0.5) && (welt.innen?.hausAn(x, z) ?? -1) < 0) return { x, z, blick: S.blick };
    }
    return { x: S.x, z: S.z, blick: S.blick };
  }
  amStartN(l, r = 12) { const S = this.startSpeicher; return !!S && Math.hypot(l.x - S.x, l.z - S.z) < r; }
  // Aufstellungsort eines Trupps: immer nordöstlich eines Spielers, mit `linie` außerdem jenseits der Demarkationslinie; möglichst außer Sicht
  anmarsch(spieler, abstand, linie = false, seite = SEITE.N) {   // Seite N: nordöstlich der Spieler, Bundeswehr: südwestlich
    const ps = [...spieler.values()]; if (!ps.length) return null;
    const welt = this.raum.welt, k = welt.kollision, f = this.front;
    for (let v = 0; v < 150; v++) {
      const p = ps[Math.floor(this.rnd() * ps.length)];
      const sg = seite === SEITE.BW ? -1 : 1, t = frontQuer(f, p) + (this.rnd() - 0.5) * (abstand + v * 2), n = sg * (Math.max(linie ? sg * linieAn(f, t) + 15 : -1e9, sg * frontLage(f, p) + abstand) + this.rnd() * (v < 70 ? 60 : 160));
      const o = frontPunkt(f, n, t);
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, ZOMBIE_RADIUS + 0.3) || (welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      if (ps.some(q => { const d = Math.hypot(q.x - o.x, q.z - o.z); return d < abstand * 0.8 || (v < 70 && d < 150 && k.sichtfrei(q.x, q.z, o.x, o.z)); })) continue;
      return o;
    }
    return null;
  }
  // Trupp aufstellen; Rückgabe = Zahl der Soldaten
  trupp(spieler = this.spieler(), anzahl = this.raum.einst.truppen.trupp, abstand = 80, hinterhalt = false, linie = false, seite = SEITE.N, fest = null, waffen = null) {   // waffen: feste Besetzung (server/gegenwehr.mjs)
    const zs = this.raum.zombies, mitte = fest ?? this.anmarsch(spieler, abstand, linie, seite); if (!mitte) return 0;
    if (!fest?.pflicht) {   // Grenze für alle Soldaten der Seite N; ein halber Trupp lohnt erst ab zwei Mann
      let platz = this.frei(seite); if (platz < anzahl) platz += this.platzMachen(anzahl - platz);
      if (platz < Math.min(2, anzahl)) return 0; anzahl = Math.min(anzahl, platz);
    }
    const k = this.raum.welt.kollision, SW = waffen ? SEITEN_WAFFEN[seite] : waffenDerSeite(seite, this.raum.einst.level, () => this.rnd()), mit = w => artenMit(seite, SW[w === 'scharf' ? 'dm' : w]), schuetzen = mit('schuetze'), scharf = this.rnd() < SCHARF_CHANCE;
    const t = { ziel: null, art: hinterhalt ? 'hinterhalt' : 'angriff', seit: zs.zeit, seite, reihe: !hinterhalt && this.rnd() < REIHE_ANTEIL, ...(fest?.pflicht ? { pflicht: true } : {}) }; let n = 0;   // 0.91.0 Anmarsch in der Reihe
    for (let v = 0; v < anzahl * 8 && n < anzahl; v++) {
      const w = this.rnd() * Math.PI * 2, d = n ? 1 + this.rnd() * 5 : 0, x = mitte.x + Math.sin(w) * d, z = mitte.z + Math.cos(w) * d;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.1) || (this.raum.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
      const wahl = waffen ? mit(waffen[n]) : n === 1 ? mit('mg') : n === 2 && anzahl >= 4 ? mit('pzabw') : n === 3 && scharf ? mit('scharf') : schuetzen, art = waehleArt(wahl, () => this.rnd());   // je Trupp ein MG
      Object.assign(zs.spawn(x, z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0), { trupp: t, seite }); n++;
    }
    if (n) { t.start = n; t.nebel = this.rnd() < RAUCH_ANTEIL ? 1 : 0; this.trupps.push(t); this.befehl(t, this.spieler(seite)); }
    return n;
  }
  // 0.81.0 Verstärkung (Testmenü): Trupp der Seite `seite` 20–40 m hinter dem Spieler l (auf der eigenen Seite der Linie)
  verstaerkung(l, seite, anzahl) {
    const f = this.front, k = this.raum.welt.kollision, sg = seite === SEITE.BW ? -1 : 1;
    for (let v = 0; v < 60; v++) {
      const o = frontPunkt(f, frontLage(f, l) + sg * (20 + this.rnd() * 20), frontQuer(f, l) + (this.rnd() - 0.5) * (10 + v));
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, ZOMBIE_RADIUS + 0.3) || (this.raum.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      return this.trupp(this.spieler(seite), anzahl, 0, false, false, seite, o);
    }
    return 0;
  }
  // 0.75.0 Häuser jenseits der Linie besetzen (server/gegner_stellung.mjs): höchstens einst.truppen.haeuser zugleich, je Haus jeHaus Mann (MG oft dabei)
  besatzung(spieler, seite = SEITE.N, wahl = null) {   // 0.99.0 wahl: ein bestimmtes Haus { h, posten, eb } (Häuserkampf, Testmenü)
    const T = this.raum.einst.truppen, soll = T.haeuser ?? 0; if (!wahl && (!(soll > 0) || (seite === SEITE.N && this.raum.feindhaeuser?.an))) return 0;   // Paket 4: feste Feindhäuser statt zufälliger (server/feindhaeuser.mjs)
    const aktiv = new Set(this.soldaten(seite).filter(z => z.stellung).map(z => z.trupp)); if (!wahl && aktiv.size >= soll) return 0;
    const w = wahl ?? hausWaehlen(this.raum, spieler, this.besetzt, this.rnd, { seite }); if (!w) return 0;
    this.besetzt.add(w.h.nr);
    const zs = this.raum.zombies, SW = waffenDerSeite(seite, this.raum.einst.level, () => this.rnd()), mit = a => artenMit(seite, SW[a]), t = { ziel: null, art: 'stellung', seit: zs.zeit, haus: w.h.nr, seite };
    const n = Math.min(T.jeHaus ?? 3, w.posten.length + 1); let k = 0;
    for (let i = 0; i < n; i++) {
      const waffe = i === 1 ? 'mg' : i === 2 && this.rnd() < 0.5 ? (this.rnd() < 0.5 ? 'scharf' : 'pzabw') : 'schuetze', l = mit(waffe), art = waehleArt(l, () => this.rnd());
      const posten = w.posten.map((_, j) => w.posten[(i + j) % w.posten.length]).slice(0, 3), p = posten[0];
      const z = zs.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf(art), w.eb, {}, 0); if (!z) continue;
      Object.assign(z, { trupp: t, seite, stellung: { posten, alle: w.posten, i: 0, stoesse: 0, wechselNach: 2 + Math.floor(this.rnd() * 2) }, blick: p.blick }); k++;
    }
    if (k) this.trupps.push(t);
    return k;
  }
  befehl(t, spieler) {
    const m = this.soldaten().filter(z => z.trupp === t); if (!m.length) return false;
    if (t.art === 'rueckzug') {   // 0.79.0 angekommen (oder zu lange unterwegs): dort lauern sie
      if (this.raum.zombies.zeit - t.seit < RUECKZUG_S && m.some(z => Math.hypot(z.x - t.ziel.x, z.z - t.ziel.z) > 16)) return true;
      Object.assign(t, { art: 'hinterhalt', seit: this.raum.zombies.zeit, start: m.length });
    }
    if (t.punkt) { t.ziel = { x: t.punkt.x, z: t.punkt.z, e: t.punkt.e ?? 0 }; return true; }   // e: Geschoss (13.12. Tiefgarage)   // 0.94.0 Auftrag „Punkt halten“: der Trupp greift den Punkt an
    if (t.begleit) {   // 0.94.0 befreiter Gefangener: folgt dem Befreier (sonst dem nächsten Spieler der Bundeswehr)
      const l = this.raum.lauf.get(t.begleit), q = l && !l.unten ? l : [...this.raum.lauf.values()].find(p => !p.unten && !p.bot && (p.seite ?? SEITE.BW) === SEITE.BW);
      if (q) { t.ziel = { x: q.x, z: q.z }; return true; }
    }
    const x = m.reduce((s, z) => s + z.x, 0) / m.length, z = m.reduce((s, q) => s + q.z, 0) / m.length;
    let best = null, bd = Infinity; for (const p of spieler.values()) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    if (!best) for (const q of this.soldaten()) if (q.seite !== (t.seite ?? SEITE.N)) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = q; } }   // 0.81.0 ohne Spieler der Gegenseite: auf deren Soldaten
    t.ziel = best ? { x: best.x, z: best.z } : null; return true;
  }
  // Panzer, vor denen sich die Soldaten verstecken: bemannte Spielerpanzer und die Panzer der Bundeswehrposten
  panzer() {
    if (!this.an) return [];
    const aus = [];
    for (const f of this.raum.fahr?.liste ?? []) if (PANZER.has(f.art) && f.insassen.length && !f.platt && !unsichtbarBemannt(this.raum.lauf, f)) aus.push({ x: f.x, z: f.z, seite: this.raum.lauf.get(f.insassen[0])?.seite ?? SEITE.BW, geraetSicht: fahrzeugSicht(this.raum.lauf, f), w: f.w, v: f.v, l: f.kl ?? f.l, b: f.b });   // 0.77.0 Seite des Fahrers; 9.12. Lage und Tempo fürs Ausweichen eigener Soldaten
    const m = this.raum.militaer;
    if (m && this.raum.einst.militaer?.panzer) for (const l of [m.panzer, m.marder]) for (const [p, f] of l.entries()) if (f && !f.zerstoert && !m.gefallen.has(p)) aus.push({ x: f.x, z: f.z, seite: SEITE.BW });
    aus.push(...(this.raum.kolonnen?.panzer() ?? []));   // 0.82.0 Panzerkolonnen
    return aus;
  }
  // je Trupp: wie viele leben, wie viele sind gerade im Sprung (damit die anderen Feuerschutz geben)
  zaehlen() {
    for (const t of this.trupps) { t.staerke = 0; t.laeuft = 0; (t.glieder ??= []).length = 0; }
    for (const z of this.raum.zombies.liste.values()) if (z.soldat && !z.tot && z.trupp) { z.trupp.staerke = (z.trupp.staerke ?? 0) + 1; z.trupp.glieder?.push(z); if (z.s.deckung && z.s.phase === 'hin') z.trupp.laeuft = (z.trupp.laeuft ?? 0) + 1; }
    for (const t of this.trupps) if ((t.art === 'angriff' || t.art === 'hinterhalt') && !t.landung && t.start >= 3 && t.staerke > 0 && t.staerke <= t.start * RUECKZUG_REST) this.rueckzug(t);
  }
  // 0.79.0 Rückzug: Sammelpunkt RUECKZUG_M m tiefer auf der eigenen Seite; der Trupp nebelt sich ein (je Trupp eine Rauchgranate, server/gegner_ki.mjs)
  rueckzug(t) {
    const m = this.soldaten().filter(z => z.trupp === t); if (!m.length) return false;
    const f = this.front, k = this.raum.welt.kollision, sg = t.seite === SEITE.BW ? -1 : 1, c = { x: m.reduce((s, z) => s + z.x, 0) / m.length, z: m.reduce((s, z) => s + z.z, 0) / m.length };
    let ziel = null;
    for (let v = 0; v < 30 && !ziel; v++) {
      const o = frontPunkt(f, frontLage(f, c) + sg * (RUECKZUG_M + v * 4), frontQuer(f, c) + (this.rnd() - 0.5) * v * 6);
      if (!(k.grenze && !k.grenze.innen(o.x, o.z)) && !k.blockiert(o.x, o.z, ZOMBIE_RADIUS + 0.3) && (this.raum.welt.innen?.hausAn(o.x, o.z) ?? -1) < 0) ziel = o;
    }
    Object.assign(t, { art: 'rueckzug', seit: this.raum.zombies.zeit, ziel: ziel ?? c, rauch: t.nebel ?? 0 }); t.nebel = 0;
    this.funk('📻 Funk: „Feind weicht aus. Stellung halten. Ende.“', t.seite, this.truppOrt(t));
    return true;
  }
  schritt(dt) {
    if (!this.an) return;
    this.zaehlen();
    this.zeit += dt;
    waffenHolenSchritt(this.raum, dt);   // 0.98.8 befreite Gefangene holen sich eine Waffe (server/waffeholen.mjs)
    if (!this.spieler(null).size) return;
    if ((this.befehlT -= dt) <= 0) {
      this.befehlT = BEFEHL_S; this.trupps = this.trupps.filter(t => this.befehl(t, this.spieler(t.seite ?? SEITE.N)));
      const bleibt = this.raum.aufgaben?.auftragsTrupps?.();
      for (const z of this.soldaten()) {   // abgehängt: weit weg von allen
        if (bleibt?.has(z.trupp)) { z.fernT = 0; continue; }   // 26.12. gehört zu einem laufenden Auftrag
        if (z.trupp?.landung) continue;   // 24.12. Trupps des A400M haben ihren eigenen Auftrag (server/vorposten.mjs)
        if (this.raum.zombies.abstand(z, this.raum.lauf) > WEG_M) { if ((z.fernT = (z.fernT ?? 0) + BEFEHL_S) >= WEG_S) this.raum.zombies.liste.delete(z.id); } else z.fernT = 0;
      }
    }
    // 0.77.0 je Seite: Trupps nur, wenn es Spieler der anderen Seite gibt (Seite N gegen die Bundeswehr wie bisher, Bundeswehr gegen Spieler der Seite N)
    const T = this.raum.einst.truppen;
    if ((this.besatzT -= dt) <= 0) { this.besatzT = 4; for (const seite of [SEITE.N, SEITE.BW]) { const sp = this.spieler(seite); if (sp.size) this.besatzung(sp, seite); } }
    if ((this.t -= dt) > 0) return;
    let gestellt = false;
    for (const seite of [SEITE.N, SEITE.BW]) {
      const sp = this.spieler(seite); if (!sp.size) continue;
      if (seite === SEITE.N && this.raum.grossangriff?.ruhtN()) continue;   // 0.99.85 Ruhephase: keine neuen Trupps der Seite N
      const fehlt = this.soll(sp) - (seite === SEITE.N ? this.raum.auflauern?.platzhalter() ?? 0 : 0) - this.soldaten(seite).filter(z => (!z.stellung || z.trupp?.lauerposten) && !z.streife).length;   // 24.12. Lauerposten zählen mit, für sie bleiben Plätze frei   // 0.99.0 Streifen (server/streifen.mjs) zählen nicht zu den Trupps
      if (fehlt <= 0 || fehlt < Math.min(3, T.trupp, this.soll(sp))) continue;   // erst wieder ein ganzer Trupp, keine einzelnen Nachzügler
      const lauer = this.rnd() * 100 < T.hinterhalt, n = this.trupp(sp, Math.min(T.trupp, fehlt), lauer ? 45 : 80, lauer, true, seite);
      if (!n) { this.t = 3; continue; }
      gestellt = true;
      if (!lauer) this.funk(`📻 Funk: „Feindmeldung: Infanterie greift aus ${himmelsName(seite)} an. Ende.“`, seite, this.truppOrt(this.trupps.at(-1)));   // ein Hinterhalt kündigt sich nicht an
    }
    this.t = gestellt ? T.abstand : Math.max(this.t, 5);
  }
  // 0.81.0 KI gegen KI: stehen Soldaten beider Seiten auf der Karte, sind sie füreinander Ziele ('~s' + Id, server/gegner_ki.mjs feind());
  // es ist der Soldat selbst (Ort, Haltung, Seite). Wer nah an einem Spieler ist, zählt; ganz weit weg kämpfen sie nicht (spart Sichtstrahlen)
  ziele(m) {
    if (!this.an) return m;
    let n = 0, b = 0; for (const z of this.raum.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen) { if (z.seite === SEITE.BW) b++; else n++; }
    if (!n || !b) return m;
    for (const z of this.raum.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && !z.verwundet && this.raum.zombies.abstand(z, this.raum.lauf) < KI_KAMPF_M) m.set('~s' + z.id, z);
    return m;
  }
  // Treffer eines Soldaten auf einen Soldaten der anderen Seite; true = galt einem Soldaten
  treffer(id, menge, von = null) {
    if (!istSoldatZiel(id)) return false;
    const z = this.raum.zombies.liste.get(id.slice(2)); if (!z || z.tot) return true;
    const tot = this.raum.zombies.treffer(z, menge, z.x, z.z, null, { rueck: 0.2, taumel: 0.3, schuss: true, von });
    this.raum.broadcast('zt', [Math.round(z.x * 100), Math.round(z.z * 100), tot ? 1 : 0, 120, 0, Number(z.id), ...(von ? [flugRichtung(von.x, von.z, z.x, z.z)] : [])]);
    return true;
  }
  // Funkspruch an die Spieler, auf die dieser Trupp zugeht (die andere Seite)
  // 0.85.0 derselbe Spruch je Seite höchstens alle FUNK_PAUSE s (Trupps kommen viel öfter)
  // 0.99.23 ort = { x, z } des Geschehens (optional): dann als 'funk' [Text, x, z] – der Client filtert nach Einstellung und Umkreis (gemeinsam/funkfilter.mjs)
  funk(text, seite, ort = null, art = null) {
    const k = seite + text, z = this.funkZeit ??= new Map(); if (this.zeit - (z.get(k) ?? -1e9) < FUNK_PAUSE) return; z.set(k, this.zeit);
    for (const c of this.raum.clients ?? []) if ((this.raum.lauf.get(c.sessionId)?.seite ?? SEITE.BW) !== seite) funkSenden(c, text, ort, art, this.raum);
  }
  // Ort eines Trupps: erstes lebendes Mitglied
  truppOrt(t) { for (const z of this.raum.zombies.liste.values()) if (z.trupp === t && !z.tot) return { x: z.x, z: z.z }; return null; }
  // Schüsse dieses Takts an die Clients; die Zivilisten in der Nähe fliehen
  senden() {
    const s = this.raum.zombies.schuesse; if (!s.length) return;
    for (const nr of new Set(s.map(e => e[0]))) { const z = this.raum.zombies.liste.get(String(nr)); if (z) this.raum.menschen?.schuss(z.x, z.z, 80); }
    // 0.99.18 Feuerüberfall: liegt ein Schuss bei einem Menschen oder Bot der anderen Seite (Treffer oder knapp vorbei), weiß dessen Bot-Team, woher geschossen wird
    for (const e of s) {
      const z = this.raum.zombies.liste.get(String(e[0])), tx = e[1] / 100, tz = e[2] / 100; if (!z) continue;
      for (const l of this.raum.lauf.values()) if (!l.unten && (l.seite ?? SEITE.BW) !== z.seite && Math.hypot(l.x - tx, l.z - tz) < UEBERFALL.nah) { beschussMelden(this.raum, l.seite ?? SEITE.BW, { x: z.x, z: z.z, e: z.ebene ?? 0, bei: { x: l.x, z: l.z } }); break; }
    }
    this.raum.broadcast('gs', s.splice(0));
  }
}
