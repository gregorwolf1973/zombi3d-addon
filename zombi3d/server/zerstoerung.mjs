// Zerstörbare Welt (E6): Kanonentreffer fällen Bäume und reißen Löcher in Hauswände, Panzer walzen Bäume um. Der Server entscheidet und merkt sich alles
// (gefällte Bäume, Löcher in ihrer Reihenfolge); wer später beitritt, bekommt den ganzen Stand. Die Welt gehört dem Prozess: am Raumende wird alles zurückgestellt.
// Server → Client: 'wz' { b: [[Baum-Index, Fallrichtung in 1/100 rad]], l: [[Haus-Nummer (plan.nr, seit 0.37.0 – der Client lädt die Häuser nach, sein Index weicht ab), Wand, u0, u1, Höhe? in cm]], neu: 1 = eben passiert (Animation, Staub), 0 = Stand beim Beitritt }.
// Einstellungen (Verwaltung → Fahrzeuge): einst.fahr.zerst { baeume, loecher, lochBreite }; Leopard-Kanone sofort, Marder-Bordkanone erst nach mehreren Treffern.
import { BAUM_STOSS } from '../gemeinsam/baumstoss.mjs';
import { lochPlanen, lochSetzen, loecherSchliessen, LOCH_MIN } from '../gemeinsam/wandloch.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { HallenSchaden, HALLE } from './hallenschaden.mjs';
import { GASSE, DRAHT } from '../gemeinsam/draht.mjs';
import { EinsturzSystem } from './einsturz.mjs';
import { KAHL_AB } from '../gemeinsam/kriegsbaum.mjs';
import { LOCH, SPRENGWEITE } from '../gemeinsam/zaeune.mjs';

export const KANONE_BAUM_RADIUS = 2.5;   // m um den Einschlag der Leopard-Kanone: dort fallen alle Bäume
// 19.12. Gregor: „Bäume sollen nach mehrfachem Beschuss oder Granaten entlaubt sein“ – Laubverlust in Stufen 1–3 (gelichtet, stark gelichtet, fast kahl),
// Netz 'wz' a: [[Baum, Stufe]]; liegende Bäume zeigt der Client ohnehin mit wenig Laub (client/pflanzen.mjs laubAnteil)
export const LAUB_STUFEN = 3, LAUB_TREFFER = 6;   // so viele Gewehrtreffer am Stamm kosten eine Stufe
export const LAUB_SPRENG = 2.5, LAUB_GRANATE = 7;   // m: Explosionen entlauben bis zum 2,5-Fachen ihres Fällradius; Handgranate bis 7 m
export const MK_BAUM_TREFFER = 4;        // so viele Treffer der Bordkanone fällen einen Baum
export const MK_ZAUN_TREFFER = 5;       // 25.12. … und schießen ein Stück Betonzaun oder Mauer heraus
export const MK_WAND_TREFFER = 6;        // … und reißen ein (schmaleres) Loch in die Wand
const MK_WAND_NAH = 1.2;                 // m: Treffer in diesem Abstand zählen zusammen
const MK_LOCH_ANTEIL = 0.5;              // Loch der Bordkanone: Anteil der eingestellten Breite (24.12. Gregor: „nur nicht soooo große“, vorher 0,6 …
export const MK_LOCH_HOCH = 1.85;         // … und 2,2 m hoch): gerade so, dass man hindurchkommt

export class ZerstoerSystem {
  constructor(raum) { this.raum = raum; this.baeume = new Map(); this.mkZaun = new Map(); this.platt = new Set(); this.stumpfPlatt = new Set(); this.verhauPlatt = new Set(); this.baumZeit = new Map(); this.kahl = new Set(); this.laub = new Map(); this.laubTreffer = new Map(); this.loecher = []; this.mkBaum = new Map(); this.mkWand = []; this.hallen = new HallenSchaden(this); this.einsturz = new EinsturzSystem(this); this.zurueck(); }
  get einst() { return this.raum.einst.fahr?.zerst ?? { baeume: false, loecher: false, lochBreite: 2.5 }; }
  lochZeile(loch) { return [this.nr(loch.hk), loch.wi, Math.round(loch.u0 * 100), Math.round(loch.u1 * 100), ...(loch.hoch ? [Math.round(loch.hoch * 100)] : [])]; }
  nr(hk) { return this.raum.welt.innen.haeuser[hk].nr; }   // Haus-Nummer zum Index (Netz: Nummer, nicht Index)
  stand() { return { z: this.zaunWeg(), zl: this.zaunLoecher(), m: this.moebelWeg().filter(id => id < this.nMoebel()), s: this.kleinWeg(), g: this.gartenWeg().map(id => this.gartenLage(id)), pl: this.plakateWeg(), b: [...this.baeume], p: [...this.platt], u: [...this.stumpfPlatt], v: [...this.verhauPlatt], k: [...this.kahl], a: [...this.laub], l: this.loecher.map(l => this.lochZeile(l)), d: this.hallen.ausgabe(), e: this.einsturz.ausgabe(), neu: 0 }; }   // 0.99.152 d: Hallenschäden (server/hallenschaden.mjs)
  // 20.12. Gregor: Panzer fahren den Stacheldraht platt, Explosionen sprengen Gassen (gemeinsam/draht.mjs GASSE); Liste an alle als 'dg'
  drahtGassenSenden() { this.raum.broadcast('dg', this.raum.welt.kollision.draht.lueckenNetz()); }
  drahtWalzen(cx, cz, ux, uz, hl, hb) {
    const D = this.raum.welt.kollision.draht; if (!D?.zahl) return; let neu = false;
    for (const s of [-1, -0.5, 0, 0.5, 1]) { const x = cx + ux * hl * s, z = cz + uz * hl * s; if (D.imBand(x, z)) neu = D.gasse(x, z, Math.max(GASSE.platt, hb + 0.5), 0) || neu; }
    if (neu) this.drahtGassenSenden();
  }
  drahtSprengen(x, z, r) {
    const D = this.raum.welt.kollision.draht; if (!D?.zahl || !(r > 0.5)) return false;
    if (D.gasse(x, z, Math.min(GASSE.spreng, r), 1, Math.min(r, GASSE.spreng) + DRAHT.halb)) { this.drahtGassenSenden(); return true; }
    return false;
  }
  beitritt(client) { if (this.raum.welt.kollision.draht?.luecken.length) client.send('dg', this.raum.welt.kollision.draht.lueckenNetz()); if (this.baeume.size || this.platt.size || this.stumpfPlatt.size || this.verhauPlatt.size || this.kahl.size || this.laub.size || this.loecher.length || this.hallen.liste.length || this.zaunWeg().length || this.moebelWeg().length || this.gartenWeg().length || this.plakateWeg().length || this.einsturz.E?.n) client.send('wz', this.stand()); }
  // 0.99.150 plattgewalzte Gartendinge (kollision.gartenBruch, server/welt.mjs): Ids nur im Server, gemeldet mit Lage in cm (der Client rechnet seine Liste selbst)
  gartenWeg() { return this.raum.welt.kollision.gartenBruch?.wegListe() ?? []; }
  plakateWeg() { return this.raum.welt.kollision.plakatBruch?.seitenListe() ?? []; }   // 25.12. umgefahrene Plakatwände in Kertsch: ±(Id + 1)
  gartenLage(id) { const t = this.raum.welt.kollision.gartenBruch.teile[id]; return [Math.round(t.x * 100), Math.round(t.z * 100)]; }
  nMoebel() { return this.raum.welt.kollision.moebelBruch?.nM ?? 0; }
  kleinWeg() { const mb = this.raum.welt.kollision.moebelBruch; return mb ? this.moebelWeg().filter(id => id >= mb.nM).map(id => [Math.round(mb.teile[id].x * 100), Math.round(mb.teile[id].z * 100)]) : []; }
  moebelWeg() { return this.raum.welt.kollision.moebelBruch?.wegListe() ?? []; }
  zaunLoecher(l = null) { const w = this.raum.welt.kollision.zaeune?.weg; return w ? (l ?? this.zaunWeg()).filter(k => w[k] === LOCH) : []; }   // 25.12. davon aufgesprengt (gemeinsam/zaeune.mjs LOCH)
  zaunWeg() { const w = this.raum.welt.kollision.zaeune?.weg, aus = []; if (w) for (let k = 0; k < w.length; k++) if (w[k]) aus.push(k); return aus; }
  // 25.12. Explosion am Zaun, an der Mauer: Loch (gemeinsam/zaeune.mjs aufsprengen). weite: SPRENGWEITE, stark: auch Masten → Anzahl Stücke
  zaunLoch(x, y, z, [reich, breit], stark = false) {
    const w = this.raum.welt, zn = w.kollision.zaeune, n = zn ? zn.aufsprengen(x, z, reich, breit, { ueber: Number.isFinite(y) ? y - w.gelaende.terrainAn(x, z) : 0, stark }) : 0; if (n) this.zaeuneMelden(); return n;
  }
  // von Fahrzeugen umgefahrene Zäune (gemeinsam/fahren.mjs merkt sie sich): allen melden, Wegfeld freigeben
  zaeuneMelden() {
    const zn = this.raum.welt.kollision.zaeune; if (!zn?.neu.length) return;
    const z = zn.neu.splice(0); for (const k of z) { const s = zn.seg[k]; if (!s.kletter) this.wegfeldStamm({ x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, L: Math.hypot(s.dx, s.dz), r: s.halb }); }
    const zl = this.zaunLoecher(z); this.raum.broadcast('wz', { b: [], l: [], z, ...(zl.length ? { zl } : {}), neu: 1 });
  }
  // 9.12. von Panzern/Lkw umgefahrene Straßenmöbel (gemeinsam/moebelbruch.mjs): allen melden (m = Möbel-Ids), Wegfeld der Zombies freigeben
  moebelMelden() {
    const gb = this.raum.welt.kollision.gartenBruch; if (gb?.neu.length) this.raum.broadcast('wz', { b: [], l: [], g: gb.neu.splice(0).map(id => this.gartenLage(id)), neu: 1 });   // 0.99.150 Gartendinge plattgewalzt
    const pb = this.raum.welt.kollision.plakatBruch; if (pb?.neu.length) { const p = pb.neu.splice(0); for (const id of p) { const t = pb.teile[id]; this.raum.welt.wegfeld?.neuBerechnen?.(t.x, t.z, t.r + 1.5); } this.raum.broadcast('wz', { b: [], l: [], pl: pb.seitenListe(p), neu: 1 }); }
    const mb = this.raum.welt.kollision.moebelBruch; if (!mb?.neu.length) return;
    const m = mb.neu.splice(0); for (const id of m) { const t = mb.teile[id]; this.raum.welt.wegfeld?.neuBerechnen?.(t.x, t.z, t.r + 1.5); }
    this.raum.broadcast('wz', { b: [], l: [], m: m.filter(id => id < mb.nM), s: m.filter(id => id >= mb.nM).map(id => [Math.round(mb.teile[id].x * 100), Math.round(mb.teile[id].z * 100)]), neu: 1 });
  }
  moebelStellen() {
    const pb = this.raum.welt.kollision.plakatBruch, pw = pb?.wegListe() ?? []; pb?.stellen(); for (const id of pw) { const t = pb.teile[id]; this.raum.welt.wegfeld?.neuBerechnen?.(t.x, t.z, t.r + 1.5); }
    this.raum.welt.kollision.gartenBruch?.stellen();   // 0.99.150 „Welt neu beginnen“: Gartendinge stehen wieder
    const mb = this.raum.welt.kollision.moebelBruch; if (!mb) return;
    const alt = mb.wegListe(); mb.stellen(); for (const id of alt) { const t = mb.teile[id]; this.raum.welt.wegfeld?.neuBerechnen?.(t.x, t.z, t.r + 1.5); }
  }
  zaeuneStellen() {
    const zn = this.raum.welt.kollision.zaeune; if (!zn) return;
    const hoch = this.zaunWeg().map(k => zn.seg[k]).filter(s => !s.kletter); zn.stellen();
    for (const s of hoch) this.wegfeldStamm({ x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, L: Math.hypot(s.dx, s.dz), r: s.halb });
  }

  // Baum k fällt in Richtung w (rad, wie `blick`): kein Hindernis mehr für Figuren, Fahrzeuge, Schüsse; das Wegfeld der Zombies wird frei
  baumFaellen(k, w, melden = true) {
    const welt = this.raum.welt, kol = welt.kollision; if (!kol.baumFaellen(k, w)) return false;
    const b = kol.baeume[k], w100 = Math.round(w * 100); this.baeume.set(k, w100); this.mkBaum.delete(k);
    if (kol.baumHasel?.[k]) {   // 12.12. Haselstrauch umgedrückt: liegt flach und plattgewalzt (kein Stamm am Boden), der Weg ist frei
      this.platt.add(k); welt.wegfeld?.neuBerechnen?.(b[0], b[1], kol.baumR[k] + 1.5);
      if (melden) this.raum.broadcast('wz', { b: [[k, w100]], l: [], p: [k], neu: 1 });
      return true;
    }
    this.wegfeldStamm(kol.staemme.at(-1) ?? { x0: b[0], z0: b[1], x1: b[0], z1: b[1], L: 0, r: kol.baumR[k] });   // der liegende Stamm sperrt das Wegfeld
    if (melden) this.raum.broadcast('wz', { b: [[k, w100]], l: [], neu: 1 });
    return true;
  }
  // 12.12. Haselstrauch von einer Explosion getroffen: das Laub fällt, die Ruten bleiben als Gerippe stehen (weiter Hindernis für Fußgänger)
  haselKahl(k, melden = true) {
    const kol = this.raum.welt.kollision; if (!kol.baumHasel?.[k] || kol.baumWeg[k] || this.kahl.has(k)) return false;
    this.kahl.add(k); kol.baumKahl[k] = 1; if (melden) this.raum.broadcast('wz', { b: [], l: [], k: [k], neu: 1 }); return true;
  }
  // 19.12. Baum k verliert n Laubstufen (höchstens LAUB_STUFEN); in aus.a eingetragen (ohne aus: gleich gemeldet). Haselsträucher haben ihr eigenes „kahl“
  laubVerlieren(k, n = 1, aus = null) {
    const kol = this.raum.welt.kollision; if (!this.einst.baeume || !kol.baeume[k] || kol.baumHasel?.[k]) return false;
    const alt = this.laub.get(k) ?? 0; return this.baumStufe(k, Math.min(LAUB_STUFEN, alt + n), aus);
  }
  // 26.12. Baum k auf eine Stufe setzen (1–3 gelichtet, 4 kahl, 5 verkohlt: gemeinsam/kriegsbaum.mjs); sie steigt nur
  baumStufe(k, neu, aus = null) {
    const kol = this.raum.welt.kollision; if (!kol.baeume[k] || kol.baumHasel?.[k] || neu <= (this.laub.get(k) ?? 0)) return false;
    this.laub.set(k, neu); if (neu >= KAHL_AB) kol.baumKahl[k] = 1;   // 26.12. stark gelichtet: kein Sichtschutz mehr
    if (aus) (aus.a ??= []).push([k, neu]); else this.raum.broadcast('wz', { b: [], l: [], a: [[k, neu]], neu: 1 });
    return true;
  }
  // 19.12. Gewehrkugel trifft einen Stamm bei (x, z): alle LAUB_TREFFER Treffer eine Stufe
  baumBeschuss(x, z) {
    const k = this.raum.welt.kollision.baeumeBei(x, z, 0.6)[0]; if (k === undefined) return false;
    const n = (this.laubTreffer.get(k) ?? 0) + 1; this.laubTreffer.set(k, n);
    return n % LAUB_TREFFER === 0 && this.laubVerlieren(k, 1);
  }
  // Explosion bei (x, z): Bäume im Radius r fallen weg vom Punkt, Haselsträucher bis r · 1,5 werden kahl (in wz eingetragen; ohne wz wird gleich gemeldet)
  // (haselR: eigener Radius für die Sträucher, z. B. Handgranate ohne Baumwirkung)
  sprengen(x, z, r, wz = null, w0 = null, haselR = r * 1.5) {
    this.drahtSprengen(x, z, Math.max(r, haselR * 0.8));   // 20.12. Stacheldraht: Gasse (gemeinsam/draht.mjs)
    if (!this.einst.baeume) return wz; const kol = this.raum.welt.kollision, aus = wz ?? { b: [], l: [], neu: 1 }, laubR = r > 0 ? r * LAUB_SPRENG : LAUB_GRANATE;
    for (const k of kol.baeumeBei(x, z, Math.max(r, haselR, laubR))) {
      const b = kol.baeume[k], d = Math.hypot(b[0] - x, b[1] - z);
      if (kol.baumHasel?.[k]) { if (d <= haselR + kol.baumR[k] && this.haselKahl(k, false)) (aus.k ??= []).push(k); continue; }
      if (d > r + kol.baumR[k]) { if (d <= laubR + kol.baumR[k]) this.laubVerlieren(k, d < laubR * 0.5 ? 2 : 1, aus); continue; }   // 19.12. nah: zwei Stufen, weiter weg eine
      const w = w0 !== null && d <= Math.max(0.8, kol.baumR[k] + 0.2) ? w0 : Math.atan2(b[0] - x, b[1] - z); if (this.baumFaellen(k, w, false)) aus.b.push([k, Math.round(w * 100)]);
    }
    if (!wz && (aus.b.length || aus.k?.length || aus.a?.length)) this.raum.broadcast('wz', aus);
    return aus;
  }
  // 12.12. Fahrzeug (Wanne/Karosserie: Mitte cx/cz, Achse ux/uz, halbe Länge/Breite) drückt Haselsträucher unter sich um – jedes Fahrzeug, nicht nur Panzer
  haselWalzen(cx, cz, ux, uz, hl, hb, w) {
    const kol = this.raum.welt.kollision; if (!kol.baumHasel || !this.einst.baeume) return 0; let n = 0;
    for (const k of kol.baeumeBei(cx, cz, Math.hypot(hl, hb))) {
      if (!kol.baumHasel[k]) continue; const b = kol.baeume[k], dx = b[0] - cx, dz = b[1] - cz;
      if (Math.abs(dx * ux + dz * uz) <= hl + kol.baumR[k] * 0.5 && Math.abs(dx * uz - dz * ux) <= hb + kol.baumR[k] * 0.5 && this.baumFaellen(k, w)) n++;
    }
    return n;
  }
  wegfeldStamm(s) { this.raum.welt.wegfeld?.neuBerechnen?.((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.L / 2 + s.r + 1.5); }
  // Einschlag einer Turmwaffe ('kanone' | 'mk'): bahn aus gemeinsam/kanone.mjs schussBahn, d = Flugrichtung
  einschlag(bahn, waffe, d, m = null) {   // m: Mündung
    const e = this.einst, welt = this.raum.welt, kol = welt.kollision, [ix, iy, iz] = bahn.punkt, w = Math.atan2(d[0], d[2]), neu = { b: [], l: [], neu: 1 };
    if (waffe === 'kanone' && m && kol.zaeune) {   // 25.12. die Granate schlägt durch Latten- und Blechzäune hindurch und hinterlässt eine Lücke
      const [ex, ey, ez] = bahn.punkt, l = []; kol.zaeune.strahlSpreng(m[0], m[2], ex, ez, t => m[1] + (ey - m[1]) * t - welt.gelaende.terrainAn(m[0] + (ex - m[0]) * t, m[2] + (ez - m[2]) * t), true, 0, l); let n = 0;
      for (const [, k] of l.sort((a, b) => a[0] - b[0]).slice(0, 4)) if (kol.zaeune.fallen(k, LOCH)) { kol.zaeune.neu.push(k); n++; } if (n) this.zaeuneMelden();
    }
    if (bahn.art === 'luft') return neu;
    if (waffe === 'kanone') this.zaunLoch(ix, iy, iz, SPRENGWEITE[1], true);
    else if (bahn.zaun !== undefined) { const n = (this.mkZaun.get(bahn.zaun) ?? 0) + 1; this.mkZaun.set(bahn.zaun, n); if (n >= MK_ZAUN_TREFFER) { this.mkZaun.delete(bahn.zaun); this.zaunLoch(ix, iy, iz, [0.6, 0.2], true); } }
    if (e.baeume) {
      let faellen = [];
      if (waffe === 'kanone') faellen = kol.baeumeBei(ix, iz, KANONE_BAUM_RADIUS).filter(k => { const b = kol.baeume[k]; return iy < welt.gelaende.terrainAn(b[0], b[1]) + (b[2] ?? 6) + 1; });
      else if (bahn.art === 'baum') {
        const k = kol.baeumeBei(ix, iz, 0.3)[0];
        if (k !== undefined) { const n = (this.mkBaum.get(k) ?? 0) + 1; this.mkBaum.set(k, n); if (n >= MK_BAUM_TREFFER) faellen = [k]; else this.laubVerlieren(k, 1, neu); }   // 19.12. jeder Bordkanonentreffer kostet Laub
      }
      for (const k of faellen) { if (kol.baumHasel?.[k]) { if (this.haselKahl(k, false)) (neu.k ??= []).push(k); continue; } const b = kol.baeume[k], aus = Math.hypot(b[0] - ix, b[1] - iz) > Math.max(0.8, kol.baumR[k] + 0.2) ? Math.atan2(b[0] - ix, b[1] - iz) : w; if (this.baumFaellen(k, aus, false)) neu.b.push([k, this.baeume.get(k)]); }   // weg vom Einschlag, sonst in Schussrichtung
    }
    const h = e.loecher && waffe === 'kanone' && bahn.art === 'haus' && welt.innen ? this.hallen.kanone(ix, iy, iz, d) : null;   // 0.99.152 Paket F: Treffer auf eine Halle (Wand, Dach)
    if (h) { if (h.loch) neu.l.push(h.loch); if (h.d) neu.d = [h.d]; this.raum.broadcast('wz', neu); return neu; }
    if (e.loecher && bahn.art === 'haus' && welt.innen) {
      let breite = e.lochBreite, ok = waffe === 'kanone';
      if (!ok) {   // Bordkanone: Treffer nahe beieinander sammeln
        let s = this.mkWand.find(q => Math.hypot(q.x - ix, q.z - iz) < MK_WAND_NAH && Math.abs(q.y - iy) < MK_WAND_NAH); if (!s) { s = { x: ix, y: iy, z: iz, n: 0 }; this.mkWand.push(s); if (this.mkWand.length > 40) this.mkWand.shift(); }
        if (++s.n >= MK_WAND_TREFFER) { ok = true; breite = Math.max(LOCH_MIN + 0.1, breite * MK_LOCH_ANTEIL); this.mkWand.splice(this.mkWand.indexOf(s), 1); }
      }
      const loch = ok ? this.lochReissen(ix, iy, iz, breite, waffe === 'kanone' ? {} : { hoch: MK_LOCH_HOCH }) : null; if (loch) neu.l.push(this.lochZeile(loch)); else if (ok) this.einsturz.wandTreffer(ix, iy, iz, breite);
    }
    if (neu.b.length || neu.l.length || neu.k?.length || neu.a?.length) this.raum.broadcast('wz', neu);
    return neu;
  }
  // Loch am Einschlagpunkt (Erd- und Obergeschoss, nie am Safehouse); eine getroffene Haustür zerbricht stattdessen
  lochReissen(x, y, z, breite, opt = {}) {   // 24.12. trifft y das Obergeschoss, entsteht dort eine Bresche (gemeinsam/wandloch.mjs OG_WAND)   // opt.halle: auch in Hallen (0.99.152, server/hallenschaden.mjs; dort bis HALLE.hoch über dem Boden)
    const r = this.raum, welt = r.welt, innen = welt.innen, bebaut = (px, pz, nr) => welt.kollision.hausBlock(px, pz, nr), p = lochPlanen(innen, x, z, breite, Number.isFinite(y) ? { ...opt, y, bebaut } : { ...opt, bebaut }); if (!p) return null;
    const h = innen.haeuser[p.hk]; if (!p.oben && y > h.plan.yf + (opt.halle ? HALLE.hoch : GESCHOSS_H) + 0.3) return null;
    if (p.tuer) { if (innen.tuerZustand(p.tuer) !== 2) { innen.setzeTuer(p.tuer, 2); if (r.tueren) r.tueren.t = 0; } return null; }
    const loch = lochSetzen(innen, p.hk, p.wi, p.u0, p.u1, opt.hoch); if (!loch) return null;
    this.loecher.push(loch); if (!opt.still && loch.aus) this.einsturz.getroffen(h.nr, loch.x, loch.z);   // 25.12. genug tragende Wand weg: der Abschnitt stürzt ein (server/einsturz.mjs)
    if (loch.ebene) return loch;   // Obergeschoss: Wege am Boden bleiben
    welt.wegfeld?.neuBerechnen?.(loch.x, loch.z, loch.b / 2 + 2);
    for (const id of loch.behaelter) r.behaelter?.liste.delete(id);   // der Schrank im Durchgang ist Schutt
    return loch;
  }
  // Panzer (Wanne mit Mitte cx/cz, Achse ux/uz, halbe Länge/Breite) walzt die Bäume unter sich um, Fallrichtung = Fahrtrichtung w
  // 21.12. aus: { r } bekommt den dicksten Stamm (Radius), den die Wanne eben umgeworfen hat, { rl } den dicksten liegenden, über den sie eben rollt (gemeinsam/baumstoss.mjs)
  walzen(cx, cz, ux, uz, hl, hb, w, aus = null, kette = true) {
    this.drahtWalzen(cx, cz, ux, uz, hl, hb);   // 20.12. Stacheldraht unter Kette/Rädern liegt danach flach
    if (!this.einst.baeume) return 0;
    const kol = this.raum.welt.kollision; let n = 0;
    for (const k of kol.baeumeBei(cx, cz, Math.hypot(hl, hb))) {
      const b = kol.baeume[k], dx = b[0] - cx, dz = b[1] - cz;
      if (Math.abs(dx * ux + dz * uz) <= hl + kol.baumR[k] && Math.abs(dx * uz - dz * ux) <= hb + kol.baumR[k] && this.baumFaellen(k, w)) { n++; this.baumZeit.set(k, performance.now()); if (aus && !kol.baumHasel?.[k]) aus.r = Math.max(aus.r ?? 0, kol.baumR[k]); }
    }
    // 0.99.44 Gregor: „Wenn Panzer über die umgefallenen Bäume fahren, sollen die Äste dabei ganz zusammengedrückt werden oder brechen“ – liegende Stämme unter der Wanne
    const neu = [];
    for (const s of kol.staemme) {
      if (this.platt.has(s.k) || Math.hypot((s.x0 + s.x1) / 2 - cx, (s.z0 + s.z1) / 2 - cz) > s.L / 2 + hl + hb) continue;
      for (let t = 0; t <= s.L; t += 1) { const dx = s.x0 + s.ux * t - cx, dz = s.z0 + s.uz * t - cz; if (Math.abs(dx * ux + dz * uz) <= hl + s.r && Math.abs(dx * uz - dz * ux) <= hb + s.r) { this.platt.add(s.k); neu.push(s.k); if (aus && !(performance.now() - (this.baumZeit.get(s.k) ?? -1e9) < BAUM_STOSS.frisch * 1000)) aus.rl = Math.max(aus.rl ?? 0, s.r); break; } }
    }
    // 20.12. Gregor: Stümpfe unter der Wanne auf höchstens 0,5 m stauchen (gemeinsam/baeume.mjs stumpfHoehe, Kollision und Bild folgen)
    const st = [];
    for (const k of kol.stuempfeBei(cx, cz, Math.hypot(hl, hb))) {
      const b = kol.baeume[k], dx = b[0] - cx, dz = b[1] - cz;
      if (Math.abs(dx * ux + dz * uz) <= hl + kol.baumR[k] && Math.abs(dx * uz - dz * ux) <= hb + kol.baumR[k] && kol.stumpfStauchen(k)) { this.stumpfPlatt.add(k); st.push(k); }
    }
    // 21.12. Gregor: „ich kann nicht über die Bäume fahren, die dort liegen“ – Baumverhau (gemeinsam/sperren.mjs): Ketten rollen darüber, der Stamm bricht und liegt danach flach
    const vh = []; if (kette) for (const a of kol.hind?.verhauUnter?.(cx, cz, ux, uz, hl, hb) ?? []) if (!this.verhauPlatt.has(a.vi)) { this.verhauPlatt.add(a.vi); vh.push(a.vi); if (aus) aus.rl = Math.max(aus.rl ?? 0, a.hb); }
    if (neu.length || st.length || vh.length) this.raum.broadcast('wz', { b: [], l: [], p: neu, ...(st.length ? { u: st } : {}), ...(vh.length ? { v: vh } : {}), neu: 1 });
    return n;
  }
  // Welt in den Ausgangszustand (Raumanfang und -ende)
  zurueck() {
    const welt = this.raum.welt, kol = welt.kollision;
    if (kol.baumWeg?.some(v => v)) { const stm = kol.staemme.slice(); kol.baeumeStellen(); for (const s of stm) this.wegfeldStamm(s); }   // Stämme zuerst merken, dann alle Bäume aufstellen und das Wegfeld dort neu rechnen
    this.zaeuneStellen(); this.moebelStellen();
    for (const l of loecherSchliessen(welt.innen)) welt.wegfeld?.neuBerechnen?.(l.x, l.z, l.b / 2 + 2);
    kol.baumKahl?.fill(0); this.baeume.clear(); this.platt.clear(); this.stumpfPlatt.clear(); this.verhauPlatt.clear(); this.baumZeit.clear(); this.kahl.clear(); this.laub.clear(); this.laubTreffer.clear(); this.loecher.length = 0; this.mkBaum.clear(); this.mkZaun.clear(); this.mkWand.length = 0; this.hallen?.leeren(); this.einsturz.zurueck();
  }
}
