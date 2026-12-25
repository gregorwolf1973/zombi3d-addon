// 0.99.0 Häuserkampf (Gregor): Soldaten verteidigen Häuser nicht nur, sie stürmen sie auch – beide Seiten (Bundeswehr gegen von N besetzte Häuser, N gegen von der
// Bundeswehr oder von Spielern gehaltene). Nur Krieg/Gefecht; Verwaltung „Häuserkampf“ (truppen.haeuserkampf), Testmenü „Häuserkampf“.
// Ablauf (nach der Vorschrift für den Orts- und Häuserkampf: Annäherung im toten Winkel, Feuerschutz, Eintreten, Handgranate, Räumen Raum für Raum, Treppe zuletzt):
//  1. anmarsch: der Trupp geht wie jeder Angriffstrupp von Deckung zu Deckung auf einen Punkt vor dem Eingang (t.punkt).
//  2. wand: etwa vier Mann (nicht MG, nicht Panzerabwehr) stellen sich als „Stack“ in einer Reihe an der Hauswand neben der Tür an, im toten Winkel unter den Fenstern,
//     Hand auf der Schulter des Vordermanns; der Rest gibt Feuerschutz auf die Fenster (Leuchtspur, drückt die Verteidiger nieder: S.druck, schlechtere Treffer).
//  3. tritt: der Erste tritt die Tür ein (Schläge mit dem Mehrfachen der Zombie-Hämmerkraft, laut). 4. granate: der Zweite wirft eine Handgranate in den ersten Raum
//     (nie, wenn eigene Leute dort sind), nach dem Knall stürmen sie hinein.
//  5. sturm: Raum für Raum, nächster zuerst; ist der Raum frei: Ruf „Raum frei!“ (Textzeile ‘meldung’). Dann treppe: unten an der Treppe Granate ins Obergeschoss
//     (Paket 3a: der Werfer steigt zur Mitte der Treppe und wirft von dort, server/granaten.mjs wurfVon), rauf: Reihe die Treppe hinauf, og: Räume im Obergeschoss.
//  Die Verteidiger (server/gegner_ki.mjs stellungHalten) wechseln ab Eindringen nicht mehr ans Fenster, die oben halten das Treppenende, alle zielen auf den Eingang.
// Paket 3a (9.12.): Spieler-Bots der eigenen Seite in der Nähe stellen sich mit an (botAuftrag, aus server/bots.mjs denken); Wege im Haus über das Raster (innenVor),
// weil die Raumfolge an einer Treppe, die den Raum teilt, im Kreis führte (Haus 0); Granate ins Obergeschoss wirft der Werfer von der Treppe aus (treppenWurf).
// Technik: Soldaten des Trupps haben z.sturm (Rückruf, wie t.begleiter in server/vorruecken.mjs) und z.s.hk (Rolle). Wege in Häusern macht vor() aus server/gegner_ki.mjs
// (innen.lenken: Türen, Treppe); gedrosselt wird nur dort gerechnet, wo Soldaten dieses Sturms sind.
import { istDach } from '../gemeinsam/hochdach.mjs';
import { funkSenden } from './funksenden.mjs';
import { ZA, ZOMBIE_RADIUS, zuCm } from '../gemeinsam/regeln.mjs';
import { GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { GRANATE } from '../gemeinsam/granaten.mjs';
import { stellungsPosten } from './gegner_stellung.mjs';
import { vor, feuern, reiheFolgen, LAUF, GEH } from './gegner_ki.mjs';
import { gangFrei } from './ki_gang.mjs';

export const HK = { alle: 240, start: 100, trupp: 6, stack: 3, naehe: 24, anmarsch: 200, wand: 35, tritt: 8, trittMax: 45, knall: 1.5, raum: 18, treppe: 16, rauf: 45, ende: 800, sicht: 150, max: 2, halten: 12,
  wurf: [0.3, 0.45, 0.6, 0.8, 1], reihe: 0.55, kampf: 7, nahkampf: 6, bots: 3, botNah: 30, botLeine: 60, stufe: 0.45, haengt: 5 };   // s, m, Mann; Paket 3a: bots je Sturm, botNah/botLeine m, stufe: Wurfstelle auf der Treppe (0 unten … 1 oben), haengt: s ohne Fortschritt an der Wand; kampf: so lange schießt einer je Raum/Phase stehend, danach geht er weiter (ein nicht zu treffender Feind darf den Sturm nicht anhalten), außer ein Feind im selben Geschoss ist näher als nahkampf m (dann bis zu dreimal so lange); tritt: Schlagkraft in Vielfachen des Hämmerns; wurf: Wurfstärken im Raum; reihe: s Abstand beim Hineingehen
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const andere = seite => (seite === SEITE.N ? SEITE.BW : SEITE.N);

export class HaeuserkampfSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { for (const s of this.liste ?? []) this.loesen(s); this.liste = []; this.t = null; this.nr = 0; this.seiteN = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  get innen() { return this.raum.welt.innen; }

  schritt(dt) {
    const r = this.raum;
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    if (r.einst.truppen?.haeuserkampf) {
      this.t = (this.t ?? HK.start) - dt;
      if (this.t <= 0) { this.t = HK.alle * (0.8 + this.rnd() * 0.4); if (this.liste.length < HK.max) this.selbst(); }
    }
    for (const s of [...this.liste]) this.denken(s, dt);
  }

  // ---- Wer hält das Haus?
  // lebende Soldaten und Spieler im Haus h, die nicht zur Seite `seite` gehören (seite null: alle)
  insassen(h, seite = null) {
    const r = this.raum, innen = this.innen, aus = [];
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && (!seite || z.seite !== seite) && !istDach(z.ebene) && innen.hausAn(z.x, z.z) === h.k) aus.push(z);   // 24.12. wer auf dem Dach steht, hält nicht das Haus
    for (const l of r.lauf.values()) if (!l.unten && l.fz == null && !l.anBord && !(seite && l.suUnsichtbar) && (!seite || (l.seite ?? SEITE.BW) !== seite) && !istDach(l.ebene) && innen.hausAn(l.x, l.z) === h.k) aus.push(l);
    return aus;
  }
  // Seite, die das Haus hält (erster Insasse), sonst null
  besetzer(h) { const i = this.insassen(h)[0]; return i ? (i.seite ?? SEITE.BW) : null; }
  // Haustür (Eingang) des Hauses; null, wenn das Haus sich nicht stürmen lässt (Halle, Lager, Safehouse, kein Eingang)
  eingang(h) {
    const p = h.plan; if (!p || p.halle || p.lager || h.zugaenge || !h.haustuer || !(p.raeume?.length >= 2)) return null;
    return h.haustuer;
  }

  // ---- Start
  // freier Punkt draußen vor dem Eingang d (Abstand m, Winkelversatz zur Türnormalen), nicht im Haus
  draussen(d, abstand, versatz = 0) {
    const k = this.raum.welt.kollision, innen = this.innen, w = Math.atan2(d.nx, d.nz) + versatz, x = d.x + Math.sin(w) * abstand, z = d.z + Math.cos(w) * abstand;
    return !k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) && innen.hausAn(x, z) < 0 && !(k.grenze && !k.grenze.innen(x, z)) ? { x, z } : null;
  }
  punktWahl(d, abstaende, versaetze) { for (const a of abstaende) for (const v of versaetze) { const p = this.draussen(d, a, v); if (p) return p; } return null; }
  // Sturm der Seite `seite` auf das Haus h; null = nicht möglich. opt.start: Aufstellungsort des Trupps
  starten(seite, h, opt = {}) {
    const r = this.raum, G = r.gegner, d = this.eingang(h); if (!d || !this.krieg || this.liste.some(s => s.h === h)) return null;
    const ap = this.punktWahl(d, [14, 12, 17, 20, 10], [0, 0.5, -0.5, 1, -1]); if (!ap) return null;
    let t = opt.trupp ?? null;   // 24.12. ein Trupp, der schon da ist (server/vorposten.mjs)
    const sp = t || opt.start || this.punktWahl(d, [55, 45, 65, 38, 75], [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]); if (!sp) return null;
    const vorher = G.trupps.length, n = t ? 1 : G.trupp(G.spieler(seite), opt.n ?? HK.trupp, 0, false, false, seite, sp);
    if (!t) { if (!n || G.trupps.length <= vorher) return null; t = G.trupps.at(-1); }
    const s = { nr: ++this.nr, seite, h, tuer: d, trupp: t, phase: 'anmarsch', t: 0, phaseT: 0, ap, stack: [], feuer: [], q: [], fenster: [], raum: null, wurfN: 0, sichT: 0, alarmT: 0, def: andere(seite) };
    t.art = 'angriff'; t.reihe = false; t.punkt = { x: ap.x, z: ap.z }; t.ziel = { x: ap.x, z: ap.z }; t.sturm = s;
    s.fenster = [0, 1].flatMap(eb => (eb && !h.plan.og ? [] : stellungsPosten(this.innen, h, eb, r.welt.kollision, s.def)));
    this.liste.push(s);
    G.funk(seite === SEITE.BW ? '📻 Funk: „Feindmeldung: Bundeswehr-Trupp rückt auf ein Haus vor, es wird gestürmt!“' : '📻 Funk: „Feindmeldung: Ein Trupp rückt auf ein Haus vor, es wird gestürmt!“', seite, ap);
    return s;
  }
  // Testmenü: nächstes besetztes Haus in Sichtweite des Rufenden; angreifen lässt die Seite, die das Haus nicht hält. Meldet einen Text bei Misserfolg, sonst den Sturm.
  vonSpieler(l) {
    const innen = this.innen; if (!innen) return 'Keine Häuser in dieser Welt';
    let best = null, bd = HK.sicht;
    for (const h of innen.haeuser) {
      const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }, e = abst(c, l); if (e >= bd || h.einsturz || !this.eingang(h) || this.liste.some(s => s.h === h)) continue;
      if (this.besetzer(h)) { bd = e; best = h; }
    }
    if (!best) return 'Kein besetztes Haus in Sichtweite (Soldaten oder Spieler im Haus nötig)';
    const s = this.starten(andere(this.besetzer(best)), best);
    return s ? null : 'Kein Platz für den Sturmtrupp gefunden';
  }
  // von selbst: ein von Soldaten oder Spielern gehaltenes Haus nahe eines Spielers, abwechselnd von beiden Seiten gestürmt
  selbst() {
    const r = this.raum, innen = this.innen; if (!innen) return;
    const ps = [...r.lauf.values()].filter(l => !l.unten && !l.anBord); if (!ps.length) return;
    const seite = [SEITE.N, SEITE.BW][this.seiteN++ % 2], kand = new Map();
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.stellung && !istDach(z.ebene) && z.seite !== seite) { const h = innen.haeuser[innen.hausAn(z.x, z.z)]; if (h) kand.set(h.k, h); }
    for (const l of ps) if (!l.suUnsichtbar && (l.seite ?? SEITE.BW) !== seite) { const k = innen.hausAn(l.x, l.z); if (k >= 0) kand.set(k, innen.haeuser[k]); }
    let best = null, bd = 220;
    for (const h of kand.values()) {
      if (!this.eingang(h) || this.liste.some(s => s.h === h) || !this.insassen(h, seite).length) continue;
      const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 };
      for (const p of ps) { const e = abst(c, p); if (e < bd && e > 40) { bd = e; best = h; } }
    }
    if (best) this.starten(seite, best);
  }

  // ---- Ablauf
  zielVon(id) { const r = this.raum; if (typeof id === 'string' && id.startsWith('~s')) { const k = id.slice(2); return r.zombies.liste.get(k) ?? r.zombies.liste.get(Number(k)); } return r.lauf.get(id); }   // Ziel-Id der Soldaten-KI ('~s' + Id = Soldat)
  mitglieder(s) { const aus = []; for (const z of this.raum.zombies.liste.values()) if (z.trupp === s.trupp && z.soldat && !z.tot && !z.gefangen) aus.push(z); return aus; }
  phase(s, p) {
    s.phase = p; s.phaseT = 0;
    if (p === 'granate') this.alarm(s, true);   // ab hier wissen die Verteidiger Bescheid (Tür ist offen)
    if (p === 'sturm' || p === 'og') { s.folge = null; s.raum = null; }
    if (p !== 'tgranate') { s.werfer = null; s.werferAus = null; }   // Paket 3a: nach dem Wurf kämpft der Werfer wieder wie die anderen
    if (p === 'og') s.botWarte = null;
    if (p === 'rauf' && s.h.treppe) {   // Paket 3a: voraus geht, wer schon auf der Treppe steht (der Werfer), dann wer dem Treppenfuß am nächsten ist – sonst kam der Erste aus dem hintersten Raum und blieb im Gedränge hängen
      const T = s.h.treppe, B = this.treppenFuss(T), rang = z => (this.innen.fortschritt(T, z.x, z.z) !== null ? -100 : 0) + abst(z, B);
      s.stack.sort((a, b) => rang(a) - rang(b)); s.stack.forEach((z, i) => { if (z.s.hk) z.s.hk.i = i; });
    }
    for (const z of s.stack ?? []) if (z.s.hk) { z.s.hk.dort = false; z.s.hk.kampfT = 0; }
  }
  loesen(s) {
    for (const z of this.raum.zombies.liste.values()) if (z.trupp === s.trupp && z.sturm) { z.sturm = null; if (z.s) z.s.hk = null; }
    if (s.trupp) { s.trupp.punkt = null; s.trupp.sturm = null; }
    this.alarm(s, false);
  }
  ende(s, grund) {
    if (grund === 'gesichert') this.ruf(s, 'Haus gesichert!');
    s.phase = 'ende'; this.loesen(s); const i = this.liste.indexOf(s); if (i >= 0) this.liste.splice(i, 1);
  }
  // Textzeile an die Spieler: auf der eigenen Seite als Funk, bei den Gegnern in der Nähe (60 m) als Ruf aus dem Haus
  ruf(s, text) {
    const r = this.raum, d = s.tuer;
    for (const c of r.clients ?? []) {
      const l = r.lauf.get(c.sessionId); if (!l) continue;
      if ((l.seite ?? SEITE.BW) === s.seite) funkSenden(c, `📻 Funk: „${text}“`, d, null, r);
      else if (abst(l, d) < 60) c.send('meldung', `🗣 Ruf aus dem Haus: „${text}“`);
    }
  }

  // Aufstellung an der Wand neben der Tür (Stack): Liste { x, z, blick }; sonst eine Reihe senkrecht zur Wand
  warteplaetze(s, n = HK.stack) {
    const r = this.raum, k = r.welt.kollision, innen = this.innen, D = s.tuer, tx = -D.nz, tz = D.nx, bx = D.x + D.nx * 0.85, bz = D.z + D.nz * 0.85;
    const frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.1) && innen.hausAn(x, z) < 0;
    let best = [];
    for (const sg of [1, -1]) {
      const l = [];
      for (let i = 0; i < n; i++) { const o = 0.5 + 0.8 * i, x = bx + tx * sg * o, z = bz + tz * sg * o; if (!frei(x, z)) break; l.push({ x, z, blick: Math.atan2(-tx * sg, -tz * sg) }); }
      if (l.length > best.length) best = l;
    }
    if (best.length < 3) {
      const l = [];
      for (let i = 0; i < n; i++) { const x = bx + D.nx * 0.8 * i, z = bz + D.nz * 0.8 * i; if (!frei(x, z)) break; l.push({ x, z, blick: Math.atan2(-D.nx, -D.nz) }); }
      if (l.length > best.length) best = l;
    }
    return best;
  }
  // Rollen verteilen: der Stack aus den Nächsten an der Tür (ohne MG, Panzerabwehr, Scharfschützen, soweit es geht), der Rest gibt Feuerschutz
  rollen(s) {
    const m = this.mitglieder(s).sort((a, b) => abst(a, s.tuer) - abst(b, s.tuer)), q = s.q = this.warteplaetze(s);
    const schwer = z => ['pkm', 'rpg7', 'scharf'].includes(GEGNER[z.soldat]?.waffe);
    const stack = [...m.filter(z => !schwer(z)), ...m.filter(schwer)].slice(0, Math.min(HK.stack, q.length));
    s.stack = stack; s.feuer = m.filter(z => !stack.includes(z));
    stack.forEach((z, i) => { z.s.hk = { rolle: 'stack', i, t: 0 }; z.sturm = (a, b, c, e) => this.fuehre(s, a, b, c, e); });
    for (const z of s.feuer) { z.s.hk = { rolle: 'feuer', i: 0, t: 0, rest: 0 }; z.sturm = (a, b, c, e) => this.fuehre(s, a, b, c, e); }
  }
  umbesetzen(s) {   // gefallene Stack-Mitglieder: Feuerschutz rückt nach
    s.stack = s.stack.filter(z => !z.tot);
    while (s.stack.length < 2 && s.feuer.length) { const z = s.feuer.shift(); s.stack.push(z); z.s.hk = { rolle: 'stack', i: 0, t: 0 }; }
    s.feuer = s.feuer.filter(z => !z.tot);
    s.stack.forEach((z, i) => { if (z.s.hk) { z.s.hk.i = i; z.s.hk.rolle = 'stack'; } });
  }

  denken(s, dt) {
    const r = this.raum, innen = this.innen; s.t += dt; s.phaseT += dt;
    const m = this.mitglieder(s);
    if (m.length < 2 || s.t > HK.ende || s.trupp.art === 'rueckzug' || !this.liste.includes(s)) { this.ende(s, 'abgebrochen'); return; }
    if (s.phase === 'anmarsch') {
      const nah = m.filter(z => abst(z, s.tuer) < HK.naehe + (s.phaseT > 60 ? 20 : 0)).length;
      if (nah >= Math.max(2, Math.ceil(m.length / 2)) || (s.phaseT > HK.anmarsch && nah >= 2)) { this.phase(s, 'wand'); this.rollen(s); if (s.stack.length < 2) this.ende(s, 'abgebrochen'); }
      else if (s.phaseT > HK.anmarsch * 1.6) this.ende(s, 'abgebrochen');
      return;
    }
    this.umbesetzen(s); if (s.stack.length < 2) { this.ende(s, 'abgebrochen'); return; }
    const D = s.tuer, offen = (D.offen || D.kaputt) && !(D.barr > 0);
    if (s.phase === 'wand') {
      const da = s.stack.filter(z => abst(z, s.q[z.s.hk.i] ?? s.q.at(-1)) < 0.7), haengt = s.stack.filter(z => !da.includes(z) && (z.s.hk.stillT ?? 0) > HK.haengt && abst(z, s.q[z.s.hk.i] ?? s.q.at(-1)) > 1.5).length;
      const bereit = !s.feuer.length || (s.feuerN ?? 0) >= 4 || s.phaseT > HK.wand;   // erst, wenn der Feuerschutz auf die Fenster schießt
      // Paket 3a (Gregor: „Stack tritt auf der Stelle“): wer seit HK.haengt s nicht näher kommt, gibt Feuerschutz – die anderen warteten sonst bis HK.wand
      if (bereit && (da.length >= s.stack.length || (da.length >= 2 && da.length + haengt >= s.stack.length) || (s.phaseT > HK.wand && da.length >= 2))) {
        for (const z of s.stack.filter(q => !da.includes(q))) { z.s.hk = { rolle: 'feuer', i: 0, t: 0, rest: 0 }; s.feuer.push(z); }   // wer nicht rechtzeitig da ist, gibt Feuerschutz
        s.stack = da; this.phase(s, offen ? 'granate' : 'tritt');
      } else if (s.phaseT > HK.wand && da.length < 2 && !s.getauscht && s.stack.some(q => !da.includes(q) && (q.s.hk.stillT ?? 0) > HK.haengt)) {   // Paket 3a: zu wenige an der Tür (vorher wartete der Stack hier ohne Ende): Feuerschutz rückt für die Hängenden nach
        s.getauscht = true;
        for (const z of s.stack.filter(q => !da.includes(q) && (q.s.hk.stillT ?? 0) > HK.haengt)) {   // 24.12. nur wer hängt; wer noch unterwegs ist, kommt an
          const e = s.feuer.filter(q => !q.tot).sort((a, b) => abst(a, s.tuer) - abst(b, s.tuer))[0]; if (!e) break;
          const i = z.s.hk.i; s.feuer.splice(s.feuer.indexOf(e), 1, z); s.stack.splice(s.stack.indexOf(z), 1, e);
          z.s.hk = { rolle: 'feuer', i: 0, t: 0, rest: 0 }; e.s.hk = { rolle: 'stack', i, t: 0 };
        }
      } else if (s.phaseT > HK.wand * 3) this.ende(s, 'abgebrochen');
    } else if (s.phase === 'tritt') {
      if (offen) this.phase(s, 'granate'); else if (s.phaseT > HK.trittMax) this.ende(s, 'abgebrochen');
    } else if (s.phase === 'granate') {
      if (s.phaseT > 14) this.phase(s, 'sturm');
    } else if (s.phase === 'knall') {
      if (s.phaseT >= GRANATE.zuender + HK.knall) { this.phase(s, 'sturm'); }
    } else if (s.phase === 'treppe') {
      const T = s.h.treppe, B = this.treppenFuss(T), da = s.stack.filter(z => abst(z, B) < 2.6).length;
      if (da >= Math.min(2, s.stack.length) || s.phaseT > HK.treppe) this.phase(s, 'tgranate');
    } else if (s.phase === 'tgranate') {
      this.treppenWurf(s, dt);
    } else if (s.phase === 'tknall') {
      if (s.phaseT >= GRANATE.zuender + HK.knall) this.phase(s, 'rauf');
    } else if (s.phase === 'rauf') {
      const T = s.h.treppe, z0 = s.stack[0], O = this.treppenKopf(T, 1.0);
      if ((z0.ebene ?? 0) === 1 && abst(z0, O) < 2.2) this.phase(s, 'og'); else if (s.phaseT > HK.rauf) this.ende(s, 'abgebrochen');
    }
    if (s.phase === 'sturm' || s.phase === 'og') this.raeumen(s, dt);
    if (s.phase !== 'anmarsch' && s.phase !== 'ende') { if ((s.alarmT -= dt) <= 0) { s.alarmT = 1.5; if (s.alarmAn) this.alarm(s, true); } }
  }

  // ---- Räumen
  // Reihenfolge der Räume eines Geschosses: jeweils der nächste, den man über Türen erreicht (ab Raum von, Punkt pos)
  raumFolge(s, eb, pos) {
    const innen = this.innen, h = s.h, pl = h.plan, liste = eb === 1 ? pl.og?.raeume ?? [] : pl.raeume, off = eb === 1 ? 100 : 0;
    const von = innen.raumAn(h.k, pos.x, pos.z, eb), rest = liste.map((r, i) => ({ r, i: i + off })).filter(({ r }) => r.typ !== 'halle' && !r.zu && r.polys?.length);
    const aus = []; let p = pos;
    while (rest.length && aus.length < (pl.block ? 16 : 9)) {   // 25.12. Hochhaus: bis zu drei Wohnungen je Etage
      rest.sort((a, b) => abst(a.r, p) - abst(b.r, p));
      const j = rest.findIndex(({ i }) => i === von || innen.route(h.k, von, i)?.length), w = j < 0 ? -1 : j;
      if (w < 0) break;
      const [{ r, i }] = rest.splice(w, 1); aus.push({ idx: i, x: r.x, z: r.z }); p = r;
    }
    return aus;
  }
  raeumen(s, dt) {
    const k = this.raum.welt.kollision, st = s.stack;
    if (!s.folge) { s.eb = s.phase === 'og' ? 1 : 0; s.folge = this.raumFolge(s, s.eb, s.eb ? this.treppenKopf(s.h.treppe, 1.0) : { x: s.tuer.x - s.tuer.nx * 1.2, z: s.tuer.z - s.tuer.nz * 1.2 }); s.ri = 0; s.raum = null; }
    if (!s.raum) {
      const R = s.folge[s.ri++];
      if (!R) { s.folge = null; this.fertig(s); return; }
      s.raum = { ...R, t: 0, frei: 0, eb: s.eb, nr: s.ri - 1 };
      st.forEach((z, i) => {
        const a = i * 2.4, g = { x: R.x + Math.cos(a) * 0.9, z: R.z + Math.sin(a) * 0.9 };
        if (k.blockiert(g.x, g.z, 0.3, s.eb)) { g.x = R.x; g.z = R.z; }
        Object.assign(z.s.hk, { ziel: g, da: false, haengt: 0, kampfT: 0 });
      });
    }
    const r = s.raum; r.t += dt;
    const da = st.filter(z => { const R = z.s.hk; if (!R.da && (R.ziel && abst(z, R.ziel) < 1.8 || R.haengt > 3)) R.da = true; return R.da; }).length;
    // Paket 3a: wer einen Feind auf dem anderen Geschoss sieht (durch die Treppenöffnung), hält den Raum nicht mehr auf – bis HK.raum s „nicht frei“ blieb der Raum sonst
    const gegner = this.insassen(s.h, s.seite).some(v => (v.ebene ?? 0) === s.eb && this.innen.raumAn(s.h.k, v.x, v.z, s.eb) === r.idx), sieht = st.some(z => z.ziel && z.s.sieht && (this.zielVon(z.ziel)?.ebene ?? s.eb) === s.eb);
    if ((da >= Math.max(1, Math.ceil(st.length * 0.6)) && !gegner && !sieht) || r.t > HK.raum * (gegner ? 2 : 1)) {
      r.frei += dt;
      if (r.frei > 0.8 || r.t > HK.raum * (gegner ? 2 : 1)) { this.ruf(s, 'Raum frei!'); s.raum = null; }
    } else r.frei = 0;
  }
  // EG fertig: Treppe, falls es oben noch Verteidiger gibt oder ein Obergeschoss da ist; OG fertig: Ende
  fertig(s) {
    if (s.phase === 'sturm' && s.h.plan.og && s.h.treppe && this.insassen(s.h, s.seite).length) { this.phase(s, 'treppe'); return; }
    this.ende(s, 'gesichert');
  }
  treppenFuss(T) { return { x: T.x - T.ux * (T.L / 2 + 0.8), z: T.z - T.uz * (T.L / 2 + 0.8) }; }
  treppenKopf(T, mehr = 0) { return { x: T.x + T.ux * (T.L / 2 + mehr), z: T.z + T.uz * (T.L / 2 + mehr) }; }
  treppenStufe(T, p = HK.stufe) { const l = (p - 0.5) * T.L; return { x: T.x + T.ux * l, z: T.z + T.uz * l }; }   // Punkt auf der Treppe (p 0 unten … 1 oben; Ebene wechselt erst ab 0,7)

  // ---- Handgranaten
  // Sind eigene Leute im Wirkungskreis (gleiches Geschoss)? Soldaten im Haus und Spieler/Bots der eigenen Seite
  gefaehrdet(s, ort, eb) {
    const r = this.raum, innen = this.innen, rad = GRANATE.radius + 1;
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite === s.seite && (z.ebene ?? 0) === eb && innen.hausAn(z.x, z.z) === s.h.k && abst(z, ort) < rad) return true;
    // Spieler/Bots: im Haus oder mit freier Linie zum Wurfziel (Paket 3a: Bots, die draußen neben der Tür an der Wand stehen, sind hinter der Mauer sicher – sonst fiel die Granate aus)
    for (const l of r.lauf.values()) if (!l.unten && (l.seite ?? SEITE.BW) === s.seite && (l.ebene ?? 0) === eb && abst(l, ort) < rad + 0.5 && (innen.hausAn(l.x, l.z) === s.h.k || r.welt.kollision.sichtfrei(ort.x, ort.z, l.x, l.z, eb))) return true;
    return false;
  }
  // Wurfziele im Raum hinter der Tür: 2–3 m hinein, frei und im Haus
  tuerOrte(s) {
    const k = this.raum.welt.kollision, D = s.tuer, aus = [];
    for (const e of [2.6, 2.0, 3.4, 1.6]) { const x = D.x - D.nx * e, z = D.z - D.nz * e; if (this.innen.hausAn(x, z) === s.h.k && !k.blockiert(x, z, 0.2)) aus.push({ x, z }); }
    return aus;
  }
  // Wurf durch die offene Tür (aus dem Anlauf vor der Tür); true = geworfen
  tuerWurf(s, z) {
    const orte = this.tuerOrte(s); if (!orte.length) return 'keiner';
    const ort = orte[s.wurfN % orte.length];
    if (this.gefaehrdet(s, ort, 0)) return 'unsicher';
    z.blick = Math.atan2(ort.x - z.x, ort.z - z.z); z.anim = ZA.angreifen;
    if (this.raum.granaten.wurfVon(z, { x: z.x, z: z.z, eb: 0 }, ort, 'granate', HK.wurf)) { this.ruf(s, 'Granate!'); return 'ja'; }
    return ++s.wurfN >= orte.length * 2 ? 'keiner' : 'nochmal';
  }
  // Granate ins Obergeschoss (Wurf auf die Fläche hinter dem oberen Treppenende). Paket 3a (Gregor: „Granate erscheint am Treppenkopf“): der Werfer steigt bis etwa zur
  // Mitte der Treppe (HK.stufe, noch Erdgeschoss) und wirft von dort, wo er steht – vorher tauchte die Granate am oberen Treppenende auf, während er unten stand
  treppenWurf(s, dt) {
    const T = s.h.treppe, k = this.raum.welt.kollision;
    // Werfer: der Nächste am Treppenfuß mit freier Linie dorthin; kommt er 4 s lang der Wurfstelle nicht näher (verkeilt neben der Treppe), versucht es der Nächste
    const B = this.treppenFuss(T), W = this.treppenStufe(T), aus = (s.werferAus ??= new Set());
    if (s.werfer) {
      const e = abst(s.werfer, W);
      if (e < s.werferBest - 0.3) { s.werferBest = e; s.werferT = 0; } else if (e > 0.45 && (s.werferT += dt) > 4) { aus.add(s.werfer); s.werfer = null; }
    }
    if (!s.werfer || s.werfer.tot || !s.stack.includes(s.werfer)) {
      const kand = s.stack.filter(q => !aus.has(q)).sort((a, b) => abst(a, B) - abst(b, B));
      s.werfer = kand.find(q => k.sichtfrei(q.x, q.z, B.x, B.z, 0)) ?? kand[0] ?? s.stack[0]; s.werferBest = abst(s.werfer, W); s.werferT = 0;
    }
    const z = s.werfer;
    const orte = [3, 2.2, 3.8, 1.6].map(e => this.treppenKopf(T, e)).filter(p => this.innen.hausAn(p.x, p.z) === s.h.k && !k.blockiert(p.x, p.z, 0.2, 1));
    const ort = orte[s.wurfN % Math.max(1, orte.length)];
    if (!ort || !s.h.plan.og) { this.phase(s, 'rauf'); return; }
    if (this.gefaehrdet(s, ort, 1) && s.phaseT < 6) return;
    if (this.gefaehrdet(s, ort, 1)) { this.phase(s, 'rauf'); return; }
    if (abst(z, W) > 0.45 || (z.ebene ?? 0) !== 0) { if (s.phaseT > 12) this.phase(s, 'rauf'); return; }   // erst auf die Stufe (aufDieStufe); kommt er nicht hin: ohne Granate hinauf
    const start = { x: z.x, z: z.z, eb: 1 };   // Abwurf aus seiner Hand: Höhe der Treppe an dieser Stelle (innen.boden), fliegt über das Obergeschoss
    z.blick = Math.atan2(T.ux, T.uz); z.anim = ZA.angreifen;
    if (this.raum.granaten.wurfVon(z, start, ort, 'granate', HK.wurf)) { this.ruf(s, 'Granate!'); this.phase(s, 'tknall'); } else if (++s.wurfN >= orte.length * 2) this.phase(s, 'rauf');
  }

  // ---- Paket 3a (Gregor: „Spieler-Bots nehmen nicht am Stack teil“): Spieler-Bots der stürmenden Seite (ohne Befehl, nicht weiter als HK.botLeine m von ihrem
  // Menschen) nahe der Tür (er oder sein Mensch näher als HK.botNah) stellen sich an der Wand an (an der Wand schießen sie nicht), folgen nach dem Knall dem Stack
  // einen Raum dahinter und warten unten abseits der Treppe, bis das Obergeschoss dran ist. Aufruf aus server/bots.mjs denken; Rückgabe { ziel: { x, z, ebene }, halt, blick, still } oder null.
  botAuftrag(sid, l, b, mensch) {
    if (!this.krieg || !this.liste.length || (b.afk && !b.modus) || b.befehl) return null;
    const seite = l.seite ?? SEITE.BW, fern = mensch && mensch.d > HK.botLeine, WAND = ['wand', 'tritt', 'granate', 'knall'];
    let s = this.liste.find(q => q.bots?.includes(sid));
    if (s && (s.seite !== seite || fern)) { s.bots.splice(s.bots.indexOf(sid), 1); s = null; }
    if (!s) {
      if (fern || (l.ebene ?? 0) !== 0) return null;
      s = this.liste.find(q => q.seite === seite && WAND.includes(q.phase) && (q.bots ??= []).length < HK.bots && (abst(l, q.tuer) < HK.botNah || (mensch && abst(mensch.l, q.tuer) < HK.botNah)));
      if (!s) return null;
      s.bots.push(sid);
    }
    const n = s.bots.indexOf(sid), P = s.phase, r = s.raum;
    if (WAND.includes(P) || (P === 'sturm' && (!r || (r.nr === 0 && r.t < HK.reihe * (s.stack.length + n + 1))))) { const q = this.botPlatz(s, n); return { ziel: { x: q.x, z: q.z, ebene: 0 }, halt: 0.35, blick: q.blick, still: WAND.includes(P) }; }
    if ((P === 'sturm' || P === 'og') && r) {   // einen Raum hinter dem Stack (im kleinen Bad standen sie sonst den Soldaten im Weg)
      const R = (r.nr > 0 && s.folge?.[r.nr - 1]) || r, k = this.raum.welt.kollision, innen = this.innen, eb = s.eb;
      const tueren = [...innen.tueren.values()].filter(t => t.hk === s.h.k && (t.ebene ?? 0) === eb);
      let g = { x: R.x, z: R.z };
      suche: for (const e of [1.2, 0.6]) for (let i = 0; i < 8; i++) {   // nicht in einer Tür (sonst versperrte er dem Stack den Weg)
        const a = (n * 3 + i) * Math.PI / 4, p = { x: R.x + Math.cos(a) * e, z: R.z + Math.sin(a) * e };
        if (!k.blockiert(p.x, p.z, 0.4, eb) && innen.raumAn(s.h.k, p.x, p.z, eb) === R.idx && !tueren.some(t => abst(t, p) < 1.3)) { g = p; break suche; }
      }
      return { ziel: { ...g, ebene: eb }, halt: 0.8 };
    }
    if (s.h.treppe && ['treppe', 'tgranate', 'tknall', 'rauf'].includes(P)) { const p = (s.botWarte ??= new Map()).get(sid) ?? this.botAbseits(s, l, n); s.botWarte.set(sid, p); return { ziel: { ...p, ebene: 0 }, halt: 0.5 }; }
    return { ziel: { x: l.x, z: l.z, ebene: l.ebene ?? 0 }, halt: 1 };   // zwischen zwei Räumen: stehen bleiben
  }
  botDabei(sid) { return this.liste.some(q => q.bots?.includes(sid)); }
  // Warteplatz unten, solange der Stack die Treppe nimmt: Mitte eines anderen Raums als des Treppenraums (Flur zuletzt), nicht in einer Tür und weit genug vom
  // Treppenfuß – wer, wo er gerade stand, wartete, versperrte oft eine Engstelle zur Treppe (Haus 0 Tür, Haus 4 Nische neben der Treppe); n: Nummer des Bots
  botAbseits(s, l, n = 0) {
    const T = s.h.treppe, B = this.treppenFuss(T), innen = this.innen, k = this.raum.welt.kollision, h = s.h;
    const tueren = [...innen.tueren.values()].filter(t => t.hk === h.k && !(t.ebene ?? 0));
    const weg = p => abst(p, B) > 3 && innen.fortschritt(T, p.x, p.z) === null && !tueren.some(t => abst(t, p) < 1.3);
    const raeume = h.plan.raeume.map((q, i) => ({ q, i })).filter(({ q, i }) => i !== T.raum && q.typ !== 'halle' && !q.zu && innen.raumAn(h.k, q.x, q.z, 0) === i && weg(q) && !k.blockiert(q.x, q.z, 0.4, 0))
      .sort((a, b) => (a.q.typ === 'flur') - (b.q.typ === 'flur') || abst(a.q, l) - abst(b.q, l));
    const r = raeume[0]?.q; if (!r) return weg(l) ? { x: l.x, z: l.z } : { x: B.x, z: B.z };
    const a = n * 2.1; return { x: r.x + Math.cos(a) * 0.7 * Math.min(1, n), z: r.z + Math.sin(a) * 0.7 * Math.min(1, n) };
  }
  // Platz des n-ten Bots: auf der anderen Seite der Tür an der Wand (geteilter Stack, Spiegelbild der Reihe s.q; erst ab dem zweiten Platz, aus dem ersten sähe man
  // durch die Tür in den Raum der Granate), sonst in Verlängerung der Reihe, sonst schräg vor der Tür
  botPlatz(s, n) {
    const q = s.q, k = this.raum.welt.kollision, innen = this.innen, D = s.tuer, frei = (x, z) => !k.blockiert(x, z, ZOMBIE_RADIUS + 0.1) && innen.hausAn(x, z) < 0;
    if (q.length >= 2) {
      const tx = -D.nz, tz = D.nx, bx = D.x + D.nx * 0.85, bz = D.z + D.nz * 0.85, dx = q[1].x - q[0].x, dz = q[1].z - q[0].z, L = q.at(-1);
      const sp = p => { const e = (p.x - bx) * tx + (p.z - bz) * tz; return { x: p.x - 2 * e * tx, z: p.z - 2 * e * tz }; };
      let alle = Math.abs(dx * tx + dz * tz) > 0.4; for (let i = 1; alle && i <= n + 1; i++) { const m = sp({ x: q[0].x + dx * i, z: q[0].z + dz * i }); if (!frei(m.x, m.z)) { alle = false; break; } }
      if (alle) { const m = sp({ x: q[0].x + dx * (n + 1), z: q[0].z + dz * (n + 1) }); return { ...m, blick: Math.atan2(dx, dz) }; }   // Reihe an der Wand: Spiegelbild, Blick zur Tür
      for (let m = n + 1; m <= n + 3; m++) { const x = L.x + dx * m, z = L.z + dz * m; if (frei(x, z)) return { x, z, blick: L.blick }; }
    }
    const p = this.draussen(D, 3 + n * 0.9, 0.8) ?? this.draussen(D, 3 + n * 0.9, -0.8) ?? { x: D.x + D.nx * (3 + n), z: D.z + D.nz * (3 + n) };
    return { ...p, blick: Math.atan2(D.x - p.x, D.z - p.z) };
  }

  // ---- Verteidiger: ab Eindringen nicht mehr wechseln, Eingang bzw. Treppenende im Blick
  alarm(s, an) {
    s.alarmAn = an;
    const innen = this.innen, T = s.h.treppe;
    let n = 0;
    for (const v of this.raum.zombies.liste.values()) {
      const P = v.stellung; if (!P || v.tot || v.trupp?.haus !== s.h.nr) continue;
      if (!an) { delete P.alarm; delete P.halt; continue; }
      if ((v.ebene ?? 0) === 1 && T) {
        const kopf = this.treppenKopf(T, 0);
        P.alarm = { x: kopf.x, z: kopf.z };
        if (!P.halt) { const h = this.haltePunkt(s, n++); if (h) P.halt = h; }
      } else P.alarm = { x: s.tuer.x, z: s.tuer.z };
    }
    void innen;
  }
  // Halteplatz im Obergeschoss vor dem oberen Treppenende (2–3 m zurück, seitlich versetzt), mit freier Sicht zum Treppenende
  haltePunkt(s, n) {
    const T = s.h.treppe, k = this.raum.welt.kollision, kopf = this.treppenKopf(T, 0), qx = -T.uz, qz = T.ux, seite = [0, 1, -1][n % 3] * 0.9;
    for (const e of [2.4, 2.0, 3.0, 1.7]) for (const sg of [1, -1]) {
      const x = kopf.x + T.ux * e + qx * seite * sg, z = kopf.z + T.uz * e + qz * seite * sg;
      if (this.innen.hausAn(x, z) === s.h.k && !k.blockiert(x, z, 0.35, 1) && k.sichtfrei(x, z, kopf.x, kopf.z, 1)) return { x, z, blick: Math.atan2(kopf.x - x, kopf.z - z) };
    }
    return null;
  }

  // ---- Verhalten eines Soldaten des Sturms (Rückruf aus server/gegner_ki.mjs); true = hier entschieden
  fuehre(s, z, ziel, ctx, dt) {
    const R = z.s.hk; if (!R || s.phase === 'ende' || s.phase === 'anmarsch') return false;
    if (R.rolle === 'feuer') return this.feuerschutz(s, z, R, ziel, ctx, dt);
    const S = z.s, W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe], P = s.phase;
    const kickt = P === 'tritt' && R.i === 0, wirft = (P === 'granate' && R.i === 1) || s.werfer === z, warten = ['wand', 'tritt', 'granate', 'knall', 'tknall'].includes(P);
    if (!kickt && !wirft && !warten && ziel && S.sieht) {   // Feind in Sicht: im Haus und auf der Treppe stehen bleiben und schießen (nur auf kurze Entfernung); an der Wand bleibt die Reihe still, das Feuer geben die anderen
      const d = abst(ziel, z);
      if (d <= W.reich && d < 14 && ((R.kampfT ?? 0) < HK.kampf || (d < HK.nahkampf && (ziel.ebene ?? 0) === (z.ebene ?? 0) && (R.kampfT ?? 0) < HK.kampf * 3))) { z.geduckt = true; R.kampfT = (R.kampfT ?? 0) + dt; feuern(z, ziel, d, W, ctx, dt); return true; }
    }
    z.geduckt = true;
    if (P === 'wand' || P === 'knall' || P === 'tknall') return this.anstellen(s, z, R, ctx, dt);
    if (P === 'tritt') return kickt ? this.treten(s, z, ctx, dt) : this.anstellen(s, z, R, ctx, dt);
    if (P === 'granate') return wirft ? this.werfen(s, z, R, ctx, dt) : this.anstellen(s, z, R, ctx, dt);
    if (P === 'sturm' || P === 'og') return this.hinein(s, z, R, ctx, dt);
    if (P === 'treppe') return this.zu(s, z, R, this.treppenFuss(s.h.treppe), 0, ctx, dt, R.i * 0.7);
    if (P === 'tgranate') return s.werfer === z ? this.aufDieStufe(s, z, ctx, dt) : this.anstellenAm(s, z, ctx, dt);
    if (P === 'rauf') return this.hinauf(s, z, R, ctx, dt);
    return false;
  }
  // Warteplatz an der Wand: gehend (Hand auf der Schulter des Vordermanns zeigt der Client bei „geht“ hintereinander)
  anstellen(s, z, R, ctx, dt) {
    const q = s.q[Math.min(R.i, s.q.length - 1)]; if (!q) return false;
    const d = abst(z, q);
    if (d > 0.35) {
      if (d < (R.best ?? 1e9) - 0.3) { R.best = d; R.stillT = 0; } else R.stillT = (R.stillT ?? 0) + dt;   // Paket 3a: kommt er nicht näher (lief auf der Stelle), hängt er
      // 24.12. wer außen ums Haus herum muss, entfernt sich erst vom Platz und hängt trotzdem nicht: gezählt wird nur, wer in 2,5 s keine 1,5 m vom Fleck kommt
      if ((R.fleckT = (R.fleckT ?? 0) + dt) >= 2.5 || !R.fleck) { if (R.fleck && Math.hypot(z.x - R.fleck.x, z.z - R.fleck.z) > 1.5) R.stillT = 0; R.fleck = { x: z.x, z: z.z }; R.fleckT = 0; }
      R.umwegNicht = (R.umwegNicht ?? 0) - dt;
      if (R.umweg && ((R.umwegT -= dt) <= 0 || abst(z, R.umweg) < 0.5)) R.umweg = null;
      else if (!R.umweg && R.stillT > 2 && R.umwegNicht <= 0) { R.umweg = this.umweg(z, q); R.umwegT = 4; if (!R.umweg) R.umwegNicht = 3; }
      const p = R.umweg ?? q; vor(z, { x: p.x, z: p.z, e: 0 }, d > 6 ? LAUF : GEH, ctx, dt); return true;   // 24.12. weit weg: im Laufschritt heran (vorher ging der Trupp den ganzen Weg ums Haus)
    }
    R.dort = true; z.blick = q.blick; z.anim = ZA.gehen; return true;
  }
  // Paket 3a: Umweg für einen, der hängt – das Wegfeld kennt Wracks (Kriegsschaden) nicht und führt geradewegs hinein (Gregor: „Stack tritt auf der Stelle“).
  // Ein freier Punkt 2–5 m schräg voraus bzw. seitlich, den er geradewegs erreicht und von dem aus der Gang zum Platz q frei ist; sonst null
  umweg(z, q) {
    const k = this.raum.welt.kollision, w0 = Math.atan2(q.x - z.x, q.z - z.z);
    for (const r of [2, 3.5, 5]) for (const da of [0.6, -0.6, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) {
      const w = w0 + da, p = { x: z.x + Math.sin(w) * r, z: z.z + Math.cos(w) * r };
      if (!k.blockiert(p.x, p.z, ZOMBIE_RADIUS + 0.15) && gangFrei(k, z.x, z.z, p.x, p.z, 0, 0) && gangFrei(k, p.x, p.z, q.x, q.z, 0)) return p;
    }
    return null;
  }
  anstellenAm(s, z, ctx, dt) { z.anim = ZA.stehen; return true; }
  // Paket 3a: der Werfer steigt bis zur Wurfstelle auf der Treppe und hält dort an (treppenWurf wirft, sobald er steht)
  aufDieStufe(s, z, ctx, dt) {
    const T = s.h.treppe, W = this.treppenStufe(T), d = abst(z, W);
    if (d > 0.3) { this.innenVor(s, z, { x: W.x, z: W.z, e: 0 }, GEH, ctx, dt); return true; }
    z.blick = Math.atan2(T.ux, T.uz); z.anim = ZA.angreifen; return true;
  }
  // der Erste tritt die Tür ein
  treten(s, z, ctx, dt) {
    const D = s.tuer, px = D.x + D.nx * 0.85, pz = D.z + D.nz * 0.85, d = Math.hypot(px - z.x, pz - z.z);
    if (d > 0.3) { vor(z, { x: px, z: pz, e: 0 }, GEH, ctx, dt); return true; }
    z.blick = Math.atan2(-D.nx, -D.nz); z.anim = ZA.angreifen;
    if (ctx.tueren) ctx.tueren.schlag(D.id, dt * HK.tritt, z, dt); else if ((s.kick = (s.kick ?? 0) + dt) > 3) this.innen.setzeTuer(D.id, 2);
    return true;
  }
  // der Zweite wirft die Granate in den ersten Raum
  werfen(s, z, R, ctx, dt) {
    const D = s.tuer, px = D.x + D.nx * 2.0, pz = D.z + D.nz * 2.0, d = Math.hypot(px - z.x, pz - z.z);
    if (d > 0.4) { vor(z, { x: px, z: pz, e: 0 }, GEH * 1.4, ctx, dt); return true; }
    z.blick = Math.atan2(-D.nx, -D.nz); z.anim = ZA.angreifen;
    if ((R.t += dt) < 0.7) return true;
    const e = this.tuerWurf(s, z);
    if (e === 'ja') this.phase(s, 'knall'); else if (e === 'keiner') this.phase(s, 'sturm'); else if (e === 'unsicher' && (s.sichT += dt) > 8) this.phase(s, 'sturm');
    return true;
  }
  zu(s, z, R, p, e, ctx, dt, versatz = 0) {
    const g = { x: p.x, z: p.z, e }, d = abst(z, g);
    if (d > 0.5 + versatz || (z.ebene ?? 0) !== e) { if (!this.innenVor(s, z, g, GEH * 1.4, ctx, dt)) R.haengt = (R.haengt ?? 0) + dt; } else z.anim = ZA.stehen;
    return true;
  }
  // Paket 3a: Weg im gestürmten Haus. Auf demselben Geschoss über das Raster (innen.pfad) – die Raumfolge (innen.lenken) führte im Kreis, wenn eine Treppe den Raum teilt
  // (Haus 0: hinter der Tür zum Wohnzimmer steht das hohe Treppenende, der Treppenfuß ist nur über die Küche erreichbar; lenken schickte wieder durch die Tür, das Raster
  // durch die Küche). Hinauf ins Obergeschoss: erst über das Raster in die Spur vor dem Treppenfuß, dann wie gewohnt die Treppe hinauf (vor → innen.anlauf).
  innenVor(s, z, g, v, ctx, dt) {
    const innen = this.innen, h = s.h, eb = z.ebene ?? 0, ge = g.e ?? 0, T = h.treppe;
    if (innen.hausAn(z.x, z.z) === h.k && innen.hausAn(g.x, g.z) === h.k) {
      if (eb === ge) { const w = innen.pfad(h.k, eb, z.x, z.z, g.x, g.z); if (w) return vor(z, { x: w.x, z: w.z, e: eb }, v, ctx, dt); }
      else if (eb === 0 && T && innen.fortschritt(T, z.x, z.z) === null) {
        const dx = z.x - T.x, dz = z.z - T.z, l = dx * T.ux + dz * T.uz, q = Math.abs(dx * T.uz - dz * T.ux);
        if (!(l < -T.L / 2 - 0.1 && l >= -T.L / 2 - 1.5 && q <= 0.3)) {   // nicht in der Spur: zum Treppenfuß
          const B = this.treppenFuss(T), w = innen.pfad(h.k, 0, z.x, z.z, B.x, B.z);
          if (w && abst(z, B) > 0.3) return vor(z, { x: w.x, z: w.z, e: 0 }, v, ctx, dt);
        }
      }
    }
    return vor(z, g, v, ctx, dt);
  }
  // Raum stürmen: einer nach dem anderen hinein (Abstand HK.reihe s), dann in den Raum verteilen
  hinein(s, z, R, ctx, dt) {
    const r = s.raum; if (!r || !R.ziel) return this.anstellen(s, z, R, ctx, dt);
    if (r.nr === 0 && s.phase === 'sturm' && r.t < HK.reihe * R.i) return this.anstellen(s, z, R, ctx, dt);
    if (R.da) { z.anim = ZA.stehen; return true; }
    const g = { x: R.ziel.x, z: R.ziel.z, e: s.eb };
    if (!this.innenVor(s, z, g, GEH * 1.5, ctx, dt)) R.haengt += dt;
    return true;
  }
  // Treppe hinauf: der Erste voraus, die anderen in der Reihe hinterher
  hinauf(s, z, R, ctx, dt) {
    const O = this.treppenKopf(s.h.treppe, 1.0);
    if (R.i === 0) { this.innenVor(s, z, { x: O.x, z: O.z, e: 1 }, GEH * 1.4, ctx, dt); return true; }
    const vorn = s.stack[R.i - 1]; if (!vorn || vorn.tot) return false;
    if ((vorn.ebene ?? 0) === 0 && this.innen.fortschritt(s.h.treppe, vorn.x, vorn.z) === null) return this.zu(s, z, R, this.treppenFuss(s.h.treppe), 0, ctx, dt, R.i * 0.7);   // Paket 3a: erst unten an der Treppe sammeln, nicht dem Vordermann ins Gedränge nach
    if (abst(z, vorn) > 2.5 || (z.ebene ?? 0) !== (vorn.ebene ?? 0)) { this.innenVor(s, z, { x: vorn.x, z: vorn.z, e: vorn.ebene ?? 0 }, GEH * 1.4, ctx, dt); return true; }   // Paket 3a: abgerissen – erst aufschließen (Raster, Treppe)
    return reiheFolgen(z, vorn, ctx, dt);
  }
  // Feuerschutz auf die Fenster: aus Deckung, solange jemand sie sehen kann; sonst wie gewohnt (false)
  // 24.12. kein Fenster in Sicht (Hecke, Nachbarhaus, falsche Hausseite): im Laufschritt an die nächste freie Stelle, von der aus eines zu sehen ist – vorher blieb er stehen,
  // und der Sturmtrupp wartete an der Wand bis HK.wand auf den ersten Schuss
  feuerplatz(s, z, R, ctx, dt) {
    if (!R.platz || (R.platzT = (R.platzT ?? 0) - dt) <= 0) {
      const k = this.raum.welt.kollision; let bd = 1e9; R.platz = null; R.platzT = 6;
      for (const w of s.fenster) for (const r of [12, 18, 24]) for (const da of [0, 0.5, -0.5]) {
        const a = w.blick + da, p = { x: w.fx + Math.sin(a) * r, z: w.fz + Math.cos(a) * r }, e = abst(z, p); if (e >= bd || e < 1) continue;
        if (this.innen.hausAn(p.x, p.z) >= 0 || k.blockiert(p.x, p.z, ZOMBIE_RADIUS + 0.15) || !k.sichtfrei(p.x, p.z, w.fx + Math.sin(w.blick) * 0.4, w.fz + Math.cos(w.blick) * 0.4, 0)) continue;
        bd = e; R.platz = p;
      }
    }
    if (!R.platz) return false;
    if (abst(z, R.platz) < 0.6) { R.fensterT = 0; R.platz = null; return true; }
    vor(z, { x: R.platz.x, z: R.platz.z, e: 0 }, LAUF, ctx, dt); return true;
  }
  feuerschutz(s, z, R, ziel, ctx, dt) {
    // Feuerschutz läuft dem Sturmtrupp nicht voraus ins Obergeschoss (sonst entfällt die Granate die Treppe hinauf: eigene Leute oben): im Haus unten bleiben und schießen
    if (!['rauf', 'og', 'ende'].includes(s.phase) && s.h.treppe && ziel && (ziel.ebene ?? 0) === 1 && (z.ebene ?? 0) === 0 && this.innen.hausAn(z.x, z.z) === s.h.k) {
      const d = abst(ziel, z), W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe]; z.geduckt = true;
      if (z.s.sieht && d <= W.reich) feuern(z, ziel, d, W, ctx, dt); else { z.anim = ZA.stehen; z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z); }
      return true;
    }
    if (s.phase === 'sturm' || s.phase === 'og' || s.phase === 'ende' || s.alarmAn) return false;
    if (ziel && z.s.sieht) return false;
    if (z.s.deckung && z.s.phase === 'hin') return false;
    const D = s.tuer; if (abst(z, D) > 55) return false;
    let f = R.fenster; if (!f || R.fensterT <= 0) {
      f = null; let bd = 1e9; const k = this.raum.welt.kollision;
      for (const w of s.fenster) {
        const nx = Math.sin(w.blick), nz = Math.cos(w.blick), e = abst(z, { x: w.fx, z: w.fz });
        if ((z.x - w.fx) * nx + (z.z - w.fz) * nz > 0.3 && e < bd && e > 6 && k.sichtfrei(z.x, z.z, w.fx + nx * 0.4, w.fz + nz * 0.4, 0)) { bd = e; f = w; }
      }
      R.fenster = f; R.fensterT = 4;
    }
    R.fensterT -= dt; if (!f) return ['wand', 'tritt'].includes(s.phase) && this.feuerplatz(s, z, R, ctx, dt);
    z.blick = Math.atan2(f.fx - z.x, f.fz - z.z); z.anim = ZA.angreifen; z.geduckt = true;
    if ((R.t -= dt) > 0) return true;
    if (R.rest <= 0) { R.rest = 4 + Math.floor(this.rnd() * 4); R.pause = 2.5 + this.rnd() * 2; }
    R.t = 0.22; R.rest--;
    if (R.rest <= 0) R.t = R.pause;
    const w = f, quer = (this.rnd() - 0.5) * 1.2;
    this.raum.zombies.schuesse.push([Number(z.id), zuCm(w.fx + quer), zuCm(w.fz + quer), 0, zuCm(z.x), zuCm(z.z)]);
    s.feuerN = (s.feuerN ?? 0) + 1;
    for (const v of this.raum.zombies.liste.values()) if (v.stellung && !v.tot && v.trupp?.haus === s.h.nr) { v.s.druck = Math.max(v.s.druck, 0.7); }
    return true;
  }
}
