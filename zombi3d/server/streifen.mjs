// 0.99.0 Streifen (Gregor): „Im Hinterland der BW mehrere Trupps, 2-Mann stark, gehen Streife. Selbiges bei N.“
// Nur Krieg/Gefecht; Verwaltung „Streifen im Hinterland“ (truppen.streifen), Testmenü „Streife hier“.
// Je Seite ST.jeSeite Zwei-Mann-Streifen, ST.tiefe m hinter der Linie auf der eigenen Seite (gemeinsam/front.mjs jenseits). Der Rundweg läuft über das Straßen- und
// Wegenetz (server/strassennetz.mjs fahrNetz, auch Zufahrten zu Höfen), am rechten Rand, nie durch Häuser: hinaus im Zufall, zurück auf einem anderen Weg, wo es einen gibt.
// Unterwegs 4–6 Haltepunkte (Kreuzungen bevorzugt), dort stehen beide ST.halt s und schauen sich um. Sie gehen im Schritt (ZA.gehen, nicht geduckt: der Client zeigt
// dann das Gehen mit gesenkter Waffe), der Zweite ST.abstand m hinter dem Ersten.
// Feindkontakt (Sicht, Beschuss, Geräusch): normale Soldaten-KI (server/gegner_ki.mjs), Funkspruch „Streife n: Feindkontakt!“ an die eigene Seite; der Kamerad sichert
// geduckt, bis auch er etwas sieht. Ist es ruhig, geht es am nächsten Punkt des Rundwegs weiter.
// Gefallen: nach ST.ersatz s eine neue Streife (neuer Rundweg), sie entsteht außer Sicht der Spieler der Gegenseite.
// Leistung: Soldaten gibt es nur, solange ein Spieler (kein Bot) näher als ST.ruhe m ist; sonst ruht die Streife (Ort und Rundweg bleiben, die Figuren werden entfernt)
// und wird erst wieder aufgestellt, wenn einer auf ST.aktiv m herankommt.
// Technik: z.sturm-Rückruf wie bei server/fahrzeugwache.mjs; geprüft wird 1×/s.
import { funkSenden } from './funksenden.mjs';
import { ZOMBIE_RADIUS, ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, waffenDerSeite } from '../gemeinsam/gegner.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { fahrNetz } from './strassennetz.mjs';
import { vor } from './gegner_ki.mjs';

export const ST = { jeSeite: 3, tiefe: [150, 700], punkte: [4, 6], hinaus: [180, 380], laenge: [250, 1100], tempo: 1.4, abstand: 4, halt: [5, 15], ersatz: [180, 300],
  aktiv: 500, ruhe: 560, sicht: 300, nah: 80, takt: 1, funk: 90, ruhig: 5, haengt: 15, abstandStart: 150, umkreis: 250 };   // m, s, m/s
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const zw = (rnd, [a, b]) => a + rnd() * (b - a);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));

// kleinster Weg im Netz (Dijkstra mit Halde); kosten(knoten) vervielfacht die Länge, null = gesperrt. Rückgabe: Knotenfolge oder null
function wegSuchen(netz, von, nach, kosten) {
  const dist = new Map([[von.i, 0]]), vorg = new Map(), halde = [[0, von.i]], fertig = new Set();
  const rauf = () => { let i = halde.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (halde[p][0] <= halde[i][0]) break; [halde[p], halde[i]] = [halde[i], halde[p]]; i = p; } };
  const runter = () => { let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < halde.length && halde[a][0] < halde[m][0]) m = a; if (b < halde.length && halde[b][0] < halde[m][0]) m = b; if (m === i) break; [halde[m], halde[i]] = [halde[i], halde[m]]; i = m; } };
  while (halde.length) {
    const [d, u] = halde[0], letzt = halde.pop(); if (halde.length) { halde[0] = letzt; runter(); }
    if (fertig.has(u)) continue; fertig.add(u); if (u === nach.i) break;
    for (const [v, l] of netz.knoten[u].nach) {
      const f = kosten(netz.knoten[v]); if (f === null) continue;
      const n = d + l * f; if (n < (dist.get(v) ?? Infinity)) { dist.set(v, n); vorg.set(v, u); halde.push([n, v]); rauf(); }
    }
  }
  if (!fertig.has(nach.i)) return null;
  const pfad = []; for (let u = nach.i; u !== undefined; u = vorg.get(u)) pfad.push(netz.knoten[u]);
  return pfad.reverse();
}

export class StreifenSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { for (const s of this.liste ?? []) this.loesen(s); this.liste = []; this.t = 0; this.zeit = 0; this.nr = 0; this.bauT = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht' && !!this.raum.gegner?.front; }
  zahl(seite) { return this.liste.filter(s => s.seite === seite).length; }

  schritt(dt) {
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    this.zeit += dt;
    if ((this.t -= dt) > 0) return; this.t = ST.takt;
    if (!this.raum.einst.truppen?.streifen) { if (this.liste.some(s => !s.extra)) for (const s of this.liste.filter(q => !q.extra)) this.loesen(s); for (const s of [...this.liste]) this.pruefen(s); return; }
    if ((this.bauT -= ST.takt) <= 0) {   // fehlende Streifen anlegen (ruhend; aufgestellt werden sie erst, wenn ein Spieler nah ist)
      let fehlt = false;
      for (const seite of [SEITE.BW, SEITE.N]) while (this.liste.filter(s => s.seite === seite && !s.extra).length < ST.jeSeite) { const s = this.anlegen(seite); if (!s) { fehlt = true; break; } }
      this.bauT = fehlt ? 30 : 0;
    }
    for (const s of [...this.liste]) this.pruefen(s);
  }

  // ---- Rundweg
  // opt.um: Mittelpunkt (Testmenü) statt der Tiefe hinter der Linie. Rückgabe: [{ x, z, halt, blick }] oder null
  rundweg(seite, opt = {}) {
    const r = this.raum, w = r.welt, k = w.kollision, innen = w.innen, netz = fahrNetz(w), f = r.gegner.front, sg = seite === SEITE.BW ? -1 : 1;
    if (!netz.knoten.length) return null;
    const tief = q => sg * jenseits(f, q), [t0, t1] = ST.tiefe;
    const drin = q => !(k.grenze && !k.grenze.innen(q.x, q.z));
    const passt = opt.um ? q => abst(q, opt.um) < ST.umkreis && drin(q) : q => { const t = tief(q); return t >= t0 - 30 && t <= t1 + 30 && drin(q); };
    const andere = this.liste.filter(s => s.seite === seite && s.weg).map(s => s.weg[0]);
    const kand = netz.knoten.filter(q => (opt.um ? abst(q, opt.um) >= 25 && abst(q, opt.um) <= 120 && drin(q) : tief(q) >= t0 && tief(q) <= t1 && drin(q)) && q.nach.size);
    if (!kand.length) return null;
    for (let v = 0; v < 40; v++) {
      const start = kand[Math.floor(this.rnd() * kand.length)];
      if (!opt.um && v < 30 && andere.some(p => abst(p, start) < ST.abstandStart)) continue;   // Streifen derselben Seite nicht auf einem Fleck
      // hinaus: Zufallsweg ohne Umkehr
      const pfad = [start], besucht = new Set([start.i]), ziel = zw(this.rnd, ST.hinaus); let l = 0, cur = start, vorher = null;
      while (l < ziel) {
        const nb = [...cur.nach.keys()].map(i => netz.knoten[i]).filter(q => q !== vorher && !besucht.has(q.i) && passt(q));
        if (!nb.length) break;
        const n = nb[Math.floor(this.rnd() * nb.length)];
        l += abst(cur, n); pfad.push(n); besucht.add(n.i); vorher = cur; cur = n;
      }
      if (l < ST.hinaus[0] * 0.6) continue;
      // zurück: kürzester Weg, Bekanntes ist viermal so teuer (so wird es ein Rundweg, wo das Netz es hergibt)
      const zurueck = wegSuchen(netz, cur, start, q => (passt(q) ? (besucht.has(q.i) ? 4 : 1) : null));
      if (!zurueck) continue;
      const alle = [...pfad, ...zurueck.slice(1, -1)];
      let lang = 0; for (let i = 0; i < alle.length; i++) lang += abst(alle[i], alle[(i + 1) % alle.length]);
      if (lang < ST.laenge[0] || lang > ST.laenge[1]) continue;
      const weg = this.punkteAus(alle, k, innen); if (weg.length < 8) continue;
      return weg;
    }
    return null;
  }
  // Knotenfolge → Punkte etwa alle 12 m (Kreuzungen immer), etwas rechts der Straßenmitte; dazu die Haltepunkte
  punkteAus(alle, k, innen) {
    const frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) && (innen?.hausAn(x, z) ?? -1) < 0 && !(k.grenze && !k.grenze.innen(x, z));
    const aus = []; let seit = 1e9;
    alle.forEach((q, i) => {
      const n = alle[(i + 1) % alle.length], p = alle[(i - 1 + alle.length) % alle.length]; seit += abst(q, p);
      if (seit < 12 && q.nach.size < 3) return;
      seit = 0;
      const w = Math.atan2(n.x - p.x, n.z - p.z), rx = -Math.cos(w), rz = Math.sin(w);   // rechts der Gehrichtung
      for (const v of [Math.min(3, (q.b ?? 4) / 2 + 0.5), 1.2, 0]) { const x = q.x + rx * v, z = q.z + rz * v; if (frei(x, z)) { aus.push({ x, z, halt: false, kreuzung: q.nach.size >= 3, blick: w }); break; } }
    });
    if (aus.length < 8) return aus;
    // Haltepunkte gleichmäßig über die Länge verteilt, Kreuzungen in der Nähe bevorzugt
    const n = Math.round(zw(this.rnd, [ST.punkte[0], ST.punkte[1] + 0.99]) - 0.49), L = []; let s = 0;
    aus.forEach((p, i) => { L.push(s); s += abst(p, aus[(i + 1) % aus.length]); });
    for (let j = 0; j < n; j++) {
      const soll = (j + 0.5) * s / n; let i = L.findIndex(v => v >= soll); if (i < 0) i = aus.length - 1;
      for (const d of [0, 1, -1, 2, -2, 3, -3]) { const q = aus[(i + d + aus.length) % aus.length]; if (q.kreuzung && !q.halt) { i = (i + d + aus.length) % aus.length; break; } }
      aus[i].halt = true;
    }
    return aus;
  }

  // ---- Anlegen, Aufstellen, Ruhen
  anlegen(seite, opt = {}) {
    const weg = this.rundweg(seite, opt); if (!weg) return null;
    const s = { nr: ++this.nr, seite, weg, i: 1, pos: { x: weg[0].x, z: weg[0].z }, zahl: 2, zustand: 'ruht', mann: [], trupp: null, haltT: 0, kampf: false, kampfT: -1e9, funkT: -1e9, extra: !!opt.extra, bestD: 1e9, wegT: 0 };
    this.liste.push(s);
    return s;
  }
  // Paket 4 (Gregor 7.12.): Sonderstreife mit vorgegebenem Rundweg (Sicherung der Panzerhaubitzen, server/stuetzpunkt.mjs); extra: zählt nicht mit, gefallen = aufgelöst
  sonder(seite, weg, zahl = 2, start = 0) {
    const i = ((start % weg.length) + weg.length) % weg.length;
    const s = { nr: ++this.nr, seite, weg, i: (i + 1) % weg.length, pos: { x: weg[i].x, z: weg[i].z }, zahl, zustand: 'ruht', mann: [], trupp: null, haltT: 0, kampf: false, kampfT: -1e9, funkT: -1e9, extra: true, sonder: true, bestD: 1e9, wegT: 0 };
    this.liste.push(s); return s;
  }
  // Sonderstreife weg (Figuren verschwinden – z. B. aufgesessen)
  entfernen(s) { if (!s) return; this.ruhen(s); this.loesen(s); }
  spielerNah(p, r) { for (const l of this.raum.lauf.values()) if (!l.bot && abst(l, p) < r) return true; return false; }
  // außer Sicht der Spieler der Gegenseite (≤ ST.sicht m) und keinem Spieler näher als ST.nah m
  versteckt(p, seite) {
    const k = this.raum.welt.kollision;
    for (const l of this.raum.lauf.values()) {
      if (l.unten) continue; const d = abst(l, p); if (d < ST.nah) return false;
      if ((l.seite ?? SEITE.BW) !== seite && d < ST.sicht && k.sichtfrei(l.x, l.z, p.x, p.z, l.ebene ?? 0, 0)) return false;
    }
    return true;
  }
  aufstellen(s, locker = false) {
    const r = this.raum, zs = r.zombies, k = r.welt.kollision, n = s.weg.length;
    let j = -1;
    if (locker || this.versteckt(s.pos, s.seite)) j = (s.i - 1 + n) % n;
    else for (let d = 0; d < n && j < 0; d++) { const q = s.weg[(s.i + d) % n]; if (this.versteckt(q, s.seite)) { j = (s.i + d) % n; s.pos = { x: q.x, z: q.z }; } }
    if (j < 0) return false;   // überall in Sicht: später noch einmal
    s.i = (j + 1) % n;
    const p = s.pos, nach = s.weg[s.i], w = Math.atan2(nach.x - p.x, nach.z - p.z);
    const arten = artenMit(s.seite, waffenDerSeite(s.seite, r.einst.level, () => this.rnd()).schuetze);
    const t = { ziel: null, art: 'angriff', seit: zs.zeit, seite: s.seite, reihe: false, start: s.zahl, nebel: 0, streife: s, punkt: { x: nach.x, z: nach.z } };
    s.mann = [];
    for (let m = 0; m < s.zahl; m++) {
      let x = p.x - Math.sin(w) * ST.abstand * m, z = p.z - Math.cos(w) * ST.abstand * m;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.1) || (r.welt.innen?.hausAn(x, z) ?? -1) >= 0) { x = p.x + Math.cos(w) * 0.9 * m; z = p.z - Math.sin(w) * 0.9 * m; }
      const o = zs.spawn(x, z, ZOMBIE_TYPEN.indexOf(waehleArt(arten, () => this.rnd())), 0, {}, 0); if (!o) continue;
      Object.assign(o, { trupp: t, seite: s.seite, streife: s, blick: w });
      o.s.st = { schauT: 0, blick: w, folgt: false };
      o.sturm = (q, ziel, ctx, dt) => this.gehen(s, q, ziel, ctx, dt);
      s.mann.push(o);
    }
    if (!s.mann.length) return false;
    r.gegner.trupps.push(t); s.trupp = t; s.zustand = 'aktiv'; s.kampf = false; s.haltT = 0; s.bestD = 1e9; s.wegT = 0;
    return true;
  }
  // Figuren entfernen, Ort und Rundweg bleiben
  ruhen(s) {
    const zs = this.raum.zombies;
    for (const z of s.mann) if (zs.liste.get(z.id) === z) zs.liste.delete(z.id);
    this.truppWeg(s); s.mann = []; s.zustand = 'ruht';
  }
  truppWeg(s) { const G = this.raum.gegner, i = G.trupps.indexOf(s.trupp); if (i >= 0) G.trupps.splice(i, 1); s.trupp = null; }
  // Streife auflösen (Schalter aus, Neustart): Überlebende kämpfen als normaler Trupp weiter
  loesen(s) {
    for (const z of s.mann) { z.sturm = null; z.streife = null; if (z.s) z.s.st = null; }
    if (s.trupp) { s.trupp.punkt = null; s.trupp.streife = null; }
    const i = this.liste.indexOf(s); if (i >= 0) this.liste.splice(i, 1);
  }
  lebende(s) { const L = this.raum.zombies.liste; return s.mann.filter(z => !z.tot && L.get(z.id) === z); }
  pruefen(s) {
    if (s.zustand === 'ersatz') {
      if ((s.ersatzT -= ST.takt) > 0) return;
      const weg = this.rundweg(s.seite); if (!weg) { s.ersatzT = 30; return; }
      Object.assign(s, { weg, i: 1, pos: { x: weg[0].x, z: weg[0].z }, zahl: 2, zustand: 'ruht', nr: ++this.nr });
    }
    if (s.zustand === 'ruht') { if (this.spielerNah(s.pos, ST.aktiv)) this.aufstellen(s, !!s.sonder); return; }   // Sonderstreifen (PzH-Sicherung) stehen fest dort: auch in Sicht
    // aktiv
    const da = this.lebende(s);
    if (!da.length) {
      const gefallen = s.mann.some(z => z.tot); this.truppWeg(s); s.mann = [];
      if (!gefallen) { s.zustand = 'ruht'; return; }   // ohne Kampf verschwunden (weit weg aufgeräumt): ruht
      if (s.extra) { this.loesen(s); return; }
      s.zustand = 'ersatz'; s.ersatzT = zw(this.rnd, ST.ersatz); return;
    }
    s.zahl = da.length; s.mann = da; s.pos = { x: da[0].x, z: da[0].z };
    if (s.kampf && this.zeit - s.kampfT > ST.ruhig) {   // wieder ruhig: am nächsten Punkt des Rundwegs weiter
      s.kampf = false; let bi = s.i, bd = 1e9; s.weg.forEach((q, i) => { const d = abst(q, s.pos); if (d < bd) { bd = d; bi = i; } }); this.ziel(s, bi);
    }
    if (!this.spielerNah(s.pos, ST.ruhe)) this.ruhen(s);
  }
  ziel(s, i) { s.i = (i + s.weg.length) % s.weg.length; s.bestD = 1e9; s.wegT = 0; const q = s.weg[s.i]; if (s.trupp) s.trupp.punkt = { x: q.x, z: q.z }; }
  // Feindkontakt melden (an die eigene Seite)
  kontakt(s) {
    s.kampfT = this.zeit; if (s.kampf) return; s.kampf = true; s.haltT = 0;
    if (this.zeit - s.funkT < ST.funk) return; s.funkT = this.zeit;
    const r = this.raum, text = `📻 Funk: „Streife ${s.nr}: Feindkontakt! Ende.“`;
    for (const c of r.clients ?? []) if ((r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === s.seite) funkSenden(c, text, s.pos, null, r);
    s.gefunkt = (s.gefunkt ?? 0) + 1;
  }

  // ---- ein Soldat der Streife (Rückruf aus gegner_ki.mjs denken); true = er handelt hier
  gehen(s, z, ziel, ctx, dt) {
    const S = z.s, P = S.st;
    if (!P || s.zustand !== 'aktiv' || !this.liste.includes(s)) { z.sturm = null; return false; }
    if (ziel) { this.kontakt(s); return false; }                                                   // Feind gesehen: normaler Kampf
    if (S.druck > 0) { this.kontakt(s); z.anim = ZA.stehen; z.geduckt = true; return true; }      // beschossen, Schütze unbekannt: runter
    if (z.punkt || S.seite || S.deckung) return false;   // Geräusch nachgehen, Ausweichschritt, Deckung aus dem Gefecht (die KI gibt sie frei)
    if (s.kampf) {   // der Kamerad kämpft: geduckt sichern, Blick zu ihm bzw. zum Feind
      const k = s.mann.find(q => q !== z && !q.tot && q.zuletzt), b = k?.zuletzt ?? k;
      z.anim = ZA.stehen; z.geduckt = true; if (b) z.blick = Math.atan2(b.x - z.x, b.z - z.z); return true;
    }
    const L = s.mann.find(q => !q.tot) ?? z;
    if (L === z) return this.fuehren(s, z, ctx, dt);
    return this.folgen(s, z, L, ctx, dt);
  }
  umschauen(z, P, dt, rnd) {
    z.anim = ZA.stehen; z.geduckt = false;
    if ((P.schauT -= dt) <= 0) { P.schauT = 1.5 + rnd() * 2.5; P.soll = P.blick + (rnd() - 0.5) * 3.6; }
    const d = norm((P.soll ?? z.blick) - z.blick); z.blick = norm(z.blick + Math.max(-1.5 * dt, Math.min(1.5 * dt, d)));
  }
  fuehren(s, z, ctx, dt) {
    const P = z.s.st, F = s.mann.find(q => q !== z && !q.tot);
    if (s.haltT > 0) { s.haltT -= dt; this.umschauen(z, P, dt, ctx.rnd); return true; }
    const p = s.weg[s.i], d = abst(z, p);
    if (d < 1.5) {
      if (p.halt) { s.haltT = zw(ctx.rnd, ST.halt); P.blick = z.blick; P.schauT = 0; if (F?.s.st) { F.s.st.blick = z.blick; F.s.st.schauT = 0.8; } }
      this.ziel(s, s.i + 1); z.anim = ZA.stehen; return true;
    }
    if (F && abst(F, z) > ST.abstand * 3) { z.anim = ZA.stehen; z.blick = Math.atan2(F.x - z.x, F.z - z.z); return true; }   // wartet auf den Kameraden
    if (d < s.bestD - 0.5) { s.bestD = d; s.wegT = 0; } else if ((s.wegT += dt) > ST.haengt) { this.ziel(s, s.i + 1); z.anim = ZA.stehen; return true; }   // kommt nicht hin: nächster Punkt
    if (!vor(z, { x: p.x + (P.vx ?? 0), z: p.z + (P.vz ?? 0), e: 0 }, ST.tempo, ctx, dt)) { P.vx = (ctx.rnd() - 0.5) * 6; P.vz = (ctx.rnd() - 0.5) * 6; z.haengtN = 0; }
    else if (d < 4) P.vx = P.vz = 0;
    return true;
  }
  // der Zweite: ST.abstand m hinter dem Ersten; geht los, wenn er zurückfällt, bleibt stehen, wenn er aufgeschlossen hat (keine Ruckelei Gehen/Stehen)
  folgen(s, z, L, ctx, dt) {
    const P = z.s.st, d = abst(z, L);
    if (P.folgt && (d < ST.abstand - 0.3 || (L.anim !== ZA.gehen && d < ST.abstand + 0.5))) P.folgt = false;
    else if (!P.folgt && d > ST.abstand + 0.8) P.folgt = true;
    if (!P.folgt) { if (s.haltT > 0) this.umschauen(z, P, dt, ctx.rnd); else { z.anim = ZA.stehen; z.blick = L.blick; } return true; }
    const v = ST.tempo * Math.max(0.7, Math.min(1.8, 0.85 + (d - ST.abstand) * 0.3));
    if (!vor(z, { x: L.x, z: L.z, e: L.ebene ?? 0 }, v, ctx, dt)) z.haengtN = 0;
    return true;
  }

  // Testmenü: eine Streife um den Rufenden (Seite des Gebiets, in dem er steht), sofort aufgestellt; Text
  vonSpieler(l) {
    const f = this.raum.gegner.front, seite = jenseits(f, l) > 0 ? SEITE.N : SEITE.BW;
    const s = this.anlegen(seite, { um: { x: l.x, z: l.z }, extra: true }); if (!s) return 'Kein Rundweg in der Nähe gefunden';
    if (!this.aufstellen(s, true)) { this.loesen(s); return 'Kein Platz für die Streife'; }
    let lang = 0; s.weg.forEach((p, i) => { lang += abst(p, s.weg[(i + 1) % s.weg.length]); });
    return `Streife ${s.nr} (${seite === SEITE.N ? 'Seite N' : 'Bundeswehr'}): ${s.mann.length} Mann, Rundweg ${Math.round(lang)} m`;
  }
}
