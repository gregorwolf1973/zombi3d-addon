// 0.99.152 Gregor 11.12. (Paket F): zerstörbare Hallen – Lagerhallen und Großhallen (gemeinsam/wandloch.mjs hallePlan; nie Läden, Märkte oder das Safehouse).
// Beschädigen können sie NUR die Panzerkanone (Leopard, T-80 … – server/fahren.mjs feuern, server/kolonne.mjs schuss → server/zerstoerung.mjs einschlag) und die
// Artillerie (Panzerhaubitze, Mörser/Salven, Zufallseinschläge – server/aufklaerung.mjs knall, server/einschlag.mjs zufall). Folgen je Treffer:
//  - Dachloch (Kreis, Radius HALLE.dach): der Client spart Dach und Hallendecke dort aus (Himmel und Licht fallen herein), Trümmer liegen darunter am Boden;
//  - Wandtreffer bis HALLE.hoch über dem Boden: herausgerissenes Wandstück = echtes Wandloch (begehbar, durchschießbar, Kollision weg; server/zerstoerung.mjs lochReissen);
//  - danach Rauch (HALLE.rauch s), bei schweren Treffern Feuer (HALLE.feuer s) – gezeichnet mit client/grossfeuer.mjs (client/hallenschaden.mjs);
//  - Besatzung in der Halle: Splitter und Trümmer verletzen/töten im Umkreis (HALLE.wirkung), auch oben auf der Galerie.
// Die Schäden sind dauerhaft wie alle seit 0.99.148 (server/weltstand.mjs; „Welt neu beginnen“ setzt zurück), für alle gleich; wer beitritt, bekommt sie mit 'wz' (d).
// Netz 'wz' d: [[Haus-Nr., x, z (cm), Radius (dm; 0 = Wandtreffer), schwer 0/1, Alter (s), Unterkante des Dachlochs (cm), Boden für Trümmer (cm), nx, nz (1/100)]]
import { flugRichtung } from '../gemeinsam/regeln.mjs';
import { wandBei, hallePlan } from '../gemeinsam/wandloch.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { imHof } from '../gemeinsam/grosshalle.mjs';

export const HALLE = Object.freeze({
  dach: { kanone: 2.4, art: [3.2, 4.4] }, dachMax: 7, wachsen: 0.9, jeHalle: 16, max: 220,   // m Radius der Dachlöcher (Kanone, Artillerie leicht/schwer), größer durch Folgetreffer
  wandK: 3.4, wandA: 3.8, hoch: 4.5, randNah: 3.2,   // m Breite der Wandlöcher (Kanone, Artillerie); bis so hoch über dem Boden ist es ein Wandtreffer; Artillerie so nah an der Wand reißt sie auf
  feuer: 240, rauch: 600, schwerK: 0.3, schwerA: 0.35,   // s Feuer, s Rauch; Anteil schwerer Treffer (Kanone, leichte Artillerie – schwere Artillerie immer)
  wirkung: { kanone: { radius: 6, soldat: 260, spieler: 70 }, art: { radius: 9, soldat: 600, spieler: 110 } },
});
const jetzt = () => Math.round(Date.now() / 1000);

export class HallenSchaden {
  constructor(zerst, rnd = Math.random) { this.zerst = zerst; this.rnd = rnd; this.liste = []; }
  get raum() { return this.zerst.raum; }
  get innen() { return this.raum.welt.innen; }
  leeren() { this.liste.length = 0; }
  halle(hk) { const h = hk >= 0 ? this.innen?.haeuser[hk] : null; return h && hallePlan(h.plan) ? h : null; }
  // Netzform (Alter statt Uhrzeit: die Uhren der Clients gehen anders)
  zeile(e, t = jetzt()) { return [e.nr, Math.round(e.x * 100), Math.round(e.z * 100), Math.round(e.r * 10), e.s, Math.max(0, t - e.t), Math.round(e.y * 100), Math.round(e.b * 100), Math.round(e.nx * 100), Math.round(e.nz * 100)]; }
  ausgabe() { const t = jetzt(); return this.liste.map(e => this.zeile(e, t)); }
  // dauerhafter Stand (server/weltstand.mjs) und zurück
  daten() { return this.liste.map(({ hk, ...e }) => e); }
  laden(l) { const nr = new Map((this.innen?.haeuser ?? []).map((h, i) => [h.nr, i])); this.liste = (l ?? []).filter(e => nr.has(e.nr)).map(e => ({ ...e, hk: nr.get(e.nr) })); }
  melden(d, loch = null) { if (d || loch) this.raum.broadcast('wz', { b: [], l: loch ? [loch] : [], ...(d ? { d: [this.zeile(d)] } : {}), neu: 1 }); }
  lochZeile(loch) { return loch ? [this.zerst.nr(loch.hk), loch.wi, Math.round(loch.u0 * 100), Math.round(loch.u1 * 100)] : null; }

  // Eintrag anlegen: Dachloch (r > 0) bzw. Wandtreffer (r = 0, Rauch/Feuer aus dem Loch, Richtung nx/nz nach draußen)
  eintrag(h, o, r, schwer) {
    const p = h.plan, oben = p.raumH ? (p.ebH ?? 4.5) + 0.3 : 2.4;
    const e = { nr: h.nr, hk: h.k, x: o.x, z: o.z, r, s: schwer ? 1 : 0, t: jetzt(), y: p.yf + oben, b: p.yf + (r && p.galerie && !imHof(p, o.x, o.z) ? p.ebH : 0), nx: o.nx ?? 0, nz: o.nz ?? 0 };
    this.liste.push(e);
    while (this.liste.length > HALLE.max) { const i = this.liste.findIndex(q => !q.r); this.liste.splice(i >= 0 ? i : 0, 1); }   // zuerst alte Wandtreffer (ihr Loch bleibt)
    return e;
  }
  // Dachloch bei (x, z): nahe an einem vorhandenen → dieses wächst (und brennt wieder); höchstens HALLE.jeHalle je Halle
  dach(h, x, z, r, schwer) {
    const eigene = this.liste.filter(q => q.hk === h.k && q.r > 0);
    let alt = eigene.find(q => Math.hypot(q.x - x, q.z - z) < Math.max(q.r, r) * 0.7);
    if (!alt && eigene.length >= HALLE.jeHalle) alt = eigene.reduce((a, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(a.x - x, a.z - z) ? q : a));
    if (alt) { alt.r = Math.min(HALLE.dachMax, Math.max(alt.r, r) + HALLE.wachsen); alt.t = jetzt(); alt.s = alt.s || (schwer ? 1 : 0); return alt; }
    return this.eintrag(h, { x, z }, r, schwer);
  }
  // Wandloch an der Außenwand (Punkt auf der Wand) samt Rauch
  wand(h, x, z, breite, schwer, d = null) {
    const loch = this.zerst.lochReissen(x, h.plan.yf + 1, z, breite, { halle: true, r: 1 });
    const o = loch ? { x: loch.x, z: loch.z, nx: loch.nx, nz: loch.nz } : { x, z, nx: d ? -d[0] : 0, nz: d ? -d[2] : 0 };
    const nah = this.liste.find(q => q.hk === h.k && !q.r && Math.hypot(q.x - o.x, q.z - o.z) < 2);
    if (nah) { nah.t = jetzt(); nah.s = nah.s || (schwer ? 1 : 0); return { loch, e: nah }; }
    return { loch, e: this.eintrag(h, o, 0, schwer) };
  }
  // nächste Außenwand der Halle h zu (x, z) innerhalb von r m: Punkt darauf oder null
  aussenwand(h, x, z, r) {
    let best = null, bd = r;
    for (const w of h.plan.waende) {
      if (!w.aus) continue;
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - w.a[0]) * dx + (z - w.a[1]) * dz) / L2));
      const px = w.a[0] + dx * t, pz = w.a[1] + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz }; }
    }
    return best;
  }

  // Treffer der Panzerkanone (Einschlag am Haus, d = Flugrichtung): { loch, d } für die Meldung oder null (keine Halle)
  kanone(x, y, z, d) {
    const innen = this.innen; if (!innen) return null;
    const t = wandBei(innen, x, z, 1); let h = t ? this.halle(t.hk) : null;
    if (!h) h = this.halle(innen.hausAn(x + d[0] * 0.6, z + d[2] * 0.6));
    if (!h) return null;
    const schwer = this.rnd() < HALLE.schwerK;
    if (y - h.plan.yf <= HALLE.hoch && t && t.hk === h.k) { const w = this.wand(h, x, z, HALLE.wandK, schwer, d); return { loch: this.lochZeile(w.loch), d: this.zeile(w.e) }; }
    // hoch oben in der Wand oder aufs Dach: Loch im Dach am Rand (2,5 m hinter dem Einschlag)
    let px = x + d[0] * 2.5, pz = z + d[2] * 2.5; if (!imPolygon(h.plan.ring, px, pz)) { px = x; pz = z; }
    const e = this.dach(h, px, pz, HALLE.dach.kanone, schwer);
    this.wirkung(h.k, px, pz, HALLE.wirkung.kanone, false, 'Panzerkanone (Hallendach)');
    return { loch: null, d: this.zeile(e) };
  }
  // Artilleriegranate bei (x, z), Stärke s 1–3: Dachloch (in der Halle), Wandloch (nah an der Außenwand, drinnen oder draußen); meldet selbst
  artillerie(x, z, s = 1) {
    const innen = this.innen; if (!innen || !this.zerst.einst.loecher) return null;
    let h = this.halle(innen.hausAn(x, z)), d = null, w = null;
    const schwer = s >= 2 || this.rnd() < HALLE.schwerA;
    if (h) {
      d = this.dach(h, x, z, HALLE.dach.art[s >= 2 ? 1 : 0], schwer);
      this.wirkung(h.k, x, z, HALLE.wirkung.art, true, 'Artillerie (Hallendach)');   // unten trifft es schon server/einschlag.mjs sprengen; hier die Galerie
      const p = this.aussenwand(h, x, z, HALLE.randNah); if (p) w = this.wand(h, p.x, p.z, HALLE.wandA, schwer);
    } else {
      for (const k of new Set([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => innen.hausAn(x + a * HALLE.randNah, z + b * HALLE.randNah)))) {
        const hh = this.halle(k); if (!hh) continue;
        const p = this.aussenwand(hh, x, z, HALLE.randNah); if (p) { h = hh; w = this.wand(hh, p.x, p.z, HALLE.wandA, schwer); break; }
      }
    }
    if (!h) return null;
    const loch = this.lochZeile(w?.loch);
    this.raum.broadcast('wz', { b: [], l: loch ? [loch] : [], d: [d, w?.e].filter(Boolean).map(e => this.zeile(e)), neu: 1 });
    return { d, w };
  }
  // Splitter und Trümmer in der Halle hk: wer drin ist und im Umkreis steht (nurOben: nur auf der Galerie – unten wirkt schon die Granate selbst)
  wirkung(hk, x, z, W, nurOben, ursache) {
    const r = this.raum, innen = this.innen;
    const stark = (o, voll) => { if (nurOben && !((o.ebene ?? 0) > 0)) return 0; if (innen.hausAn(o.x, o.z) !== hk) return 0; const d = Math.hypot(o.x - x, o.z - z); return d <= W.radius ? voll * (1 - 0.6 * d / W.radius) : 0; };
    for (const y of [...r.zombies.liste.values()]) {
      if (y.tot || y.puppe) continue; const n = stark(y, W.soldat); if (!n) continue;
      const tot = r.zombies.treffer(y, n, x, z, null, { rueck: 1, taumel: 0.8 }); r.broadcast('zt', [Math.round(y.x * 100), Math.round(y.z * 100), tot ? 1 : 0, 100, 0, Number(y.id), flugRichtung(x, z, y.x, y.z)]);
    }
    for (const [id, l] of r.lauf) { const n = l.fz == null && !l.anBord && !l.unten ? stark(l, W.spieler) : 0; if (n) r.spielerGetroffen(id, n, false, 'splitter', 'rumpf', ursache); }
  }
}
