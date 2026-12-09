// 0.99.0 Fahrzeugwache (Gregor): „Verlassene, nicht zerstörte Fahrzeuge, wie Panzer der BW, werden von 4 N-Soldaten bewacht. Genauso umgekehrt.“
// Nur Krieg/Gefecht; Verwaltung „Fahrzeugwache“ (truppen.fahrzeugwache), Testmenü „Fahrzeugwache“.
// Ablauf: Ein Militärfahrzeug (Panzer, Schützenpanzer, Lkw, Boxer …; keine Zivilautos), das schon einmal besetzt war (Spieler, Bot oder Besatzung) und FW.leer s ohne Besatzung steht,
// bekommt Wachen der Gegenseite: 4 Soldaten entstehen außer Sicht aller Spieler der Fahrzeugseite (hinter Häusern, ≥ FW.weg[0] m, Richtung der eigenen Linien) und laufen hin.
// Am Fahrzeug sichern sie rundum (einer je Ecke, 6–15 m Abstand, wenn möglich in Deckung), knien oder liegen und feuern auf jeden Feind; sie steigen nicht ein.
// Sie bleiben, bis sie gefallen sind (dann ist das Fahrzeug wieder frei, FW.pause s Ruhe); fährt das Fahrzeug weg oder wird es zerstört, lösen sie sich auf (normale Trupp-KI).
// Technik: Soldaten haben z.sturm (Rückruf in server/gegner_ki.mjs denken, wie beim Häuserkampf) und z.s.wache; geprüft wird 1×/s, nicht je Takt.
import { ZOMBIE_RADIUS, ZA } from '../gemeinsam/regeln.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { SEITE, NORDOST } from '../gemeinsam/front.mjs';
import { FAHRZEUGE, FAHRNAME, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { vor, feuern, LAUF } from './gegner_ki.mjs';
import { deckungSuchen } from './gegner_deckung.mjs';
import { wegeVon } from './ki_weg.mjs';

export const FW = { leer: 45, takt: 1, max: 3, trupp: 4, weg: [120, 200], sichtBis: 300, nah: 90, abstand: [6, 15], weggefahren: 15, pause: 180, umkreis: 150, spieler: 400, ankunft: 1.2 };   // s, m, Mann
// Militärfahrzeuge, die bewacht werden (Zivilautos nie)
export const WACHART = new Set(['leopard', 'marder', 'puma', 'boxer', 'unimog', 'bwpkw', 'skyranger', 'lynx', 'pzh', 't80', 'btr82', 'kamaz']);
const BW_ART = new Set(['leopard', 'marder', 'puma', 'boxer', 'unimog', 'bwpkw', 'skyranger', 'lynx', 'pzh']);
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const andere = s => (s === SEITE.N ? SEITE.BW : SEITE.N);
// Seite des Fahrzeugs: zuletzt besetzt von …, sonst Ursprung
export const fahrzeugSeite = f => f.wSeite ?? (BW_ART.has(f.art) ? SEITE.BW : zielSeite(f.art));

export class FahrzeugwacheSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { for (const w of this.liste ?? []) this.loesen(w, false); this.liste = []; this.t = 0; this.zeit = 0; this.nr = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  // bewachte Fahrzeuge je Wachseite (für die Lage-Anzeige)
  zahl(seite) { return this.liste.filter(w => w.seite === seite).length; }

  schritt(dt) {
    const r = this.raum;
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    this.zeit += dt;
    for (const w of [...this.liste]) this.denken(w);
    if ((this.t -= dt) > 0) return; this.t = FW.takt;
    this.pruefen(!!r.einst.truppen?.fahrzeugwache);
  }
  // besetzt/verlassen: nur Fahrzeuge der Wachliste; höchstens eine neue Wache je Prüfung
  besatzung(f) {
    if (f.insassen?.length) { const l = this.raum.lauf.get(f.insassen[0]); f.wSeite = l?.seite ?? SEITE.BW; return true; }
    const K = f.kolonne?.K; if (K) { f.wSeite = K.seite; return !K.abgesessen; }
    return false;
  }
  pruefen(auto) {
    const r = this.raum; let gestartet = false;
    for (const f of r.fahr?.liste ?? []) {
      if (!WACHART.has(f.art) || f.platt || !(f.x < 1e5)) continue;
      if (this.besatzung(f)) { f.leerT = 0; f.war = true; continue; }
      if (!f.war) continue;
      f.leerT = (f.leerT ?? 0) + FW.takt;
      if (!auto || gestartet || f.wache || f.leerT < FW.leer || this.zeit < (f.wacheFrei ?? 0)) continue;
      if (this.liste.filter(w => w.seite === andere(fahrzeugSeite(f))).length >= FW.max) continue;
      if (![...r.lauf.values()].some(l => !l.bot && !l.unten && abst(l, f) < FW.spieler)) continue;   // sonst sieht es keiner
      if (this.starten(f)) gestartet = true;
    }
  }

  // ---- Start
  // Entstehungsort außer Sicht der Spieler der Fahrzeugseite, ≥ FW.weg[0] m vom Fahrzeug, Richtung der Linien der Wachseite
  startpunkt(f, seite, locker = false) {
    const r = this.raum, k = r.welt.kollision, innen = r.welt.innen, ang = andere(seite), sg = ang === SEITE.N ? 1 : -1, a0 = Math.atan2(sg * NORDOST.x, sg * NORDOST.z);
    const eigene = [...r.lauf.values()].filter(l => !l.unten && (l.seite ?? SEITE.BW) === seite);
    for (let v = 0; v < 120; v++) {
      const d = FW.weg[0] + this.rnd() * (FW.weg[1] - FW.weg[0]) * (v < 60 ? 1 : 1.6), a = a0 + (this.rnd() - 0.5) * Math.PI * (v < 60 ? 0.9 : 1.6), x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.4) || (innen?.hausAn(x, z) ?? -1) >= 0 || (k.grenze && !k.grenze.innen(x, z))) continue;
      if (eigene.some(l => { const e = abst(l, { x, z }); return e < FW.nah || (!locker && e < FW.sichtBis && k.sichtfrei(l.x, l.z, x, z, l.ebene ?? 0, 0)); })) continue;
      return { x, z };
    }
    return null;
  }
  // Rundumsicherung: ein Platz je Ecke, 6–15 m vom Fahrzeug, wenn möglich hinter Deckung gegen die Richtung nach außen
  posten(f, n, von = null) {
    const r = this.raum, k = r.welt.kollision, innen = r.welt.innen, F = FAHRZEUGE[f.art], aus = [];
    const frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) && (innen?.hausAn(x, z) ?? -1) < 0 && !(k.grenze && !k.grenze.innen(x, z));
    for (let i = 0; i < n; i++) {
      const b = f.w + Math.PI / 4 + i * (Math.PI * 2 / n), r0 = Math.max(FW.abstand[0], Math.min(FW.abstand[1], F.l / 2 + 4 + this.rnd() * 4));
      let p = null; const alt = [];
      for (const dr of [0, -2, 2, -3.5, 3.5, -5, 5]) for (const db of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
        const rr = Math.max(FW.abstand[0], Math.min(FW.abstand[1], r0 + dr)), x = f.x + Math.sin(b + db) * rr, z = f.z + Math.cos(b + db) * rr;
        if (frei(x, z)) { if (!p) p = { x, z }; else alt.push({ x, z, blick: b }); }
      }
      p ??= { x: f.x + Math.sin(b) * FW.abstand[1], z: f.z + Math.cos(b) * FW.abstand[1] };
      // nur Plätze nehmen, zu denen ein Weg vom Entstehungsort führt (hinter Zäunen, Hecken oder Wänden stünden sie vergeblich)
      let geht = !von;
      if (von) {
        const W = wegeVon(r.welt.wegfeld), pruef = q => { W.neuerTick(); return W.suche(von.x, von.z, q.x, q.z)?.art === 'da'; };
        geht = pruef(p);
        for (let j = 0, n = 0; !geht && j < alt.length && n < 14; j++, n++) if (pruef(alt[j])) { const q = alt.splice(j, 1)[0]; alt.push({ x: p.x, z: p.z, blick: b }); p = { x: q.x, z: q.z }; geht = true; }
      }
      const gefahr = { x: f.x + Math.sin(b) * 70, z: f.z + Math.cos(b) * 70, e: 0 };
      const D = deckungSuchen({ x: p.x, z: p.z, ebene: 0 }, gefahr, k, this.rnd, { min: 8, max: 120, wunsch: 60, radius: 4, belegt: aus });
      if (D && frei(D.x, D.z) && abst(D, f) >= FW.abstand[0] - 1 && abst(D, f) <= FW.abstand[1] + 2) p = { x: D.x, z: D.z, deckung: true };
      aus.push({ x: p.x, z: p.z, blick: b, deckung: !!p.deckung, alt, geht });   // alt: Ersatzplätze, falls der erste nicht erreichbar ist
    }
    return aus;
  }
  // Wache am Fahrzeug f; opt.sofort: ohne Höchstzahl, Entstehungsort auch in Sicht (Testmenü). Rückgabe: die Wache oder null
  starten(f, opt = {}) {
    const r = this.raum, G = r.gegner, seite = fahrzeugSeite(f), ang = andere(seite);
    if (!this.krieg || f.wache || f.platt || !WACHART.has(f.art)) return null;
    if (!opt.sofort && this.liste.filter(w => w.seite === ang).length >= FW.max) return null;
    let sp = opt.start ?? null, ps = null;
    for (let v = 0; v < 6 && !ps; v++) {   // Entstehungsort, von dem aus alle Plätze zu Fuß erreichbar sind (sonst bleiben sie hinter Zäunen hängen)
      sp = opt.start ?? this.startpunkt(f, seite, !!opt.sofort); if (!sp) return null;
      const q = this.posten(f, FW.trupp, sp); if (q.every(p => p.geht) || v === 5 || opt.start) ps = q;
    }
    const vorher = G.trupps.length, n = G.trupp(G.spieler(ang), FW.trupp, 0, false, false, ang, sp);
    if (!n || G.trupps.length <= vorher) return null;
    const t = G.trupps.at(-1), w = { nr: ++this.nr, f, seite: ang, fzSeite: seite, trupp: t, ort: { x: f.x, z: f.z }, posten: ps, t: 0 };
    t.art = 'angriff'; t.reihe = false; t.wache = w;
    const mit = this.mitglieder(w), frei = new Set(ps), W2 = wegeVon(r.welt.wegfeld);
    for (const z of mit) {   // jedem einen Platz, zu dem er von seinem Entstehungsplatz aus zu Fuß kommt (sonst bleibt er hinter einem Zaun hängen)
      const geht = q => { W2.neuerTick(); return W2.suche(z.x, z.z, q.x, q.z)?.art === 'da'; };
      const post = [...frei].find(geht) ?? [...frei][0] ?? ps[0]; frei.delete(post);
      z.sturm = (q, ziel, ctx, dt) => this.stehen(w, q, ziel, ctx, dt); z.s.wache = { post, wegT: 0, da: false };
    }
    f.wache = w; this.liste.push(w);
    G.funk(`📻 Funk: „Feindmeldung: Soldaten sichern euer verlassenes Fahrzeug (${FAHRNAME[f.art] ?? f.art})!“`, seite, f, 'eigen');
    return w;
  }
  // Testmenü: das nächste verlassene Militärfahrzeug im Umkreis von FW.umkreis m des Rufenden; Text bei Misserfolg, sonst null
  vonSpieler(l) {
    let best = null, bd = FW.umkreis;
    for (const f of this.raum.fahr?.liste ?? []) {
      if (!WACHART.has(f.art) || f.platt || !(f.x < 1e5) || f.wache || this.besatzung(f)) continue;
      const d = abst(f, l); if (d < bd) { bd = d; best = f; }
    }
    if (!best) return 'Kein verlassenes Militärfahrzeug im Umkreis von 150 m';
    return this.starten(best, { sofort: true }) ? null : 'Kein Platz für die Wache gefunden';
  }

  // ---- Ablauf
  mitglieder(w) { const aus = []; for (const z of this.raum.zombies.liste.values()) if (z.trupp === w.trupp && z.soldat && !z.tot && !z.gefangen) aus.push(z); return aus; }
  loesen(w, frei = true) {
    for (const z of this.raum.zombies.liste.values()) if (z.trupp === w.trupp && z.sturm) { z.sturm = null; if (z.s) z.s.wache = null; }
    if (w.trupp) w.trupp.wache = null;
    if (w.f?.wache === w) { w.f.wache = null; if (frei) w.f.wacheFrei = this.zeit + FW.pause; }
    const i = this.liste.indexOf(w); if (i >= 0) this.liste.splice(i, 1);
  }
  denken(w) {
    const f = w.f; w.t++;
    if (!this.mitglieder(w).length) { f.leerT = 0; this.loesen(w); return; }   // alle ausgeschaltet: das Fahrzeug ist frei
    if (f.platt || abst(f, w.ort) > FW.weggefahren) this.loesen(w);              // zerstört oder weggefahren: normale KI
  }
  // ein Soldat der Wache (Rückruf aus gegner_ki.mjs denken); true = er handelt hier
  stehen(w, z, ziel, ctx, dt) {
    const S = z.s, P = S.wache; if (!P || !this.liste.includes(w)) { z.sturm = null; return false; }
    const W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe], post = P.post, d = abst(z, post), sieht = !!ziel && S.sieht;
    if (P.da && d > 3) P.da = false;
    if (!P.da && d > FW.ankunft) {   // auf dem Weg zum Platz; ein Feind in Schussweite weit vor dem Ziel: erst kämpfen
      if (sieht && d > 20 && abst(ziel, z) <= W.reich) return false;
      if (S.deckung) { S.deckung = null; S.phase = 'frei'; }
      if (!(d < (P.best ?? 1e9) - 1)) P.wegT += dt; else { P.best = d; P.wegT = 0; }   // wegT: so lange ohne Fortschritt
      if ((P.gesamt = (P.gesamt ?? 0) + dt) > 120) { z.sturm = null; S.wache = null; return false; }   // kommt gar nicht an: normale Trupp-KI
      if (P.wegT > 14) {   // ohne Fortschritt: weit weg ein anderer Umweg, nah am Fahrzeug ein Ersatzplatz, zuletzt hier sichern
        P.wegT = 0; P.best = 1e9;
        if (d > 40) { P.vx = (ctx.rnd() - 0.5) * 70; P.vz = (ctx.rnd() - 0.5) * 70; z.haengtN = 0; }
        else { const n = post.alt?.shift(); P.vx = P.vz = 0; if (n) { P.post = n; n.alt = post.alt; } else { post.x = z.x; post.z = z.z; P.da = true; } }
        return true;
      }
      const F = w.f, ez = abst(z, F);
      let ziel2 = { x: post.x + (P.vx ?? 0), z: post.z + (P.vz ?? 0), e: 0 };
      if (ez < 22 && !ctx.kollision.sichtfrei(z.x, z.z, post.x, post.z, 0, 0)) {   // das Fahrzeug steht im Weg: im Bogen um die Wanne herum
        const az = Math.atan2(z.x - F.x, z.z - F.z), d = Math.atan2(Math.sin(Math.atan2(post.x - F.x, post.z - F.z) - az), Math.cos(Math.atan2(post.x - F.x, post.z - F.z) - az)), R = Math.max(12, ez), a = az + Math.sign(d || 1) * Math.min(Math.abs(d), 0.7);
        ziel2 = { x: F.x + Math.sin(a) * R, z: F.z + Math.cos(a) * R, e: 0 };
      }
      if (!vor(z, ziel2, LAUF, ctx, dt)) { P.vx = d > 15 ? (ctx.rnd() - 0.5) * 12 : 0; P.vz = d > 15 ? (ctx.rnd() - 0.5) * 12 : 0; z.haengtN = 0; }   // hängt fest: seitlich versetzt weiter
      return true;
    }
    P.da = true; P.wegT = 0;
    if (S.deckung) { S.deckung = null; S.phase = 'frei'; }
    if (sieht) { const e = abst(ziel, z); if (e <= W.reich) { feuern(z, ziel, e, W, ctx, dt); return true; } }
    z.anim = ZA.stehen; z.geduckt = true;
    z.blick = ziel && z.zuletzt ? Math.atan2(z.zuletzt.x - z.x, z.zuletzt.z - z.z) : post.blick;
    return true;
  }
}
