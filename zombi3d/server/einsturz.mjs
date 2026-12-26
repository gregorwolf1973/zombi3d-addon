// 25.12.2026 Gregor: „wenn X % der Grundmauern im EG und 1. OG zerstörte Wände haben, soll ein Teil oder das ganze Haus einstürzen“ (freigegeben mit X = 40 %, je Abschnitt).
// Nach jedem Loch in einer Außenwand (server/zerstoerung.mjs lochReissen: Panzerkanone, Bordkanone, Artillerie …) wird der getroffene Abschnitt neu gerechnet (gemeinsam/einsturz.mjs):
// ab 20 % und noch einmal ab 30 % warnt er (Risse, Staub, Knirschen), ab X stürzt er nach 4 s ein (es zählt das schwächere der beiden Stockwerke); liegt mehr als die Hälfte eines Hauses, folgt der Rest. Häuser ohne Innenräume: der getroffene Umfang zählt.
// Nie: Safehouse, Hallen, Rohbau; nicht: Häuser, die gerade gestürmt oder von einem Trupp gehalten werden. Netz: 'wz' { e: [[Haus, Abschnitt]], ew: [[Haus, Abschnitt, Zehntelsekunden oder −1]] }
import { EINSTURZ, wandStand, umrissStand, wandAnteil } from '../gemeinsam/einsturz.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { istDach } from '../gemeinsam/hochdach.mjs';

const VOLL = 1000;   // Schaden für Verschüttete
const NAH = 150;     // m: so nah muss ein Spieler sein, damit ein Haus fällt, das schon reif war (Speicherstand, Ende des Schutzes)

export class EinsturzSystem {
  constructor(zerst) { this.zerst = zerst; this.leeren(); }
  leeren() { this.treffer = new Map(); this.laeuft = new Map(); this.gewarnt = new Map(); this.reif = new Map(); this.reifT = 0; }
  get raum() { return this.zerst.raum; }
  get E() { return this.raum.welt.gelaende?.einsturz ?? null; }
  get ab() { return (this.zerst.einst.einsturz ?? 0) / 100; }   // Anteil, ab dem ein Abschnitt fällt; 0 = aus
  haus(nr) { const innen = this.raum.welt.innen; return innen?.haeuser[innen.nachNr.get(nr) ?? -1] ?? null; }
  kann(nr) {
    const E = this.E, i = E?.info[nr], p = this.haus(nr)?.plan; if (!E?.ringe[nr] || nr === this.raum.welt.lager?.nr) return false; if (p) return !p.lager && !p.halle && !p.gross && !p.rohbau && !p.kirche && !p.thema;
    return !!i && i.kl === 'wohn' && !this.raum.welt.kollision.polys[nr]?.tot;
  }
  geschuetzt(nr) { const r = this.raum; return (r.vorposten?.liste ?? []).some(v => v.h?.nr === nr) || (r.haeuserkampf?.liste ?? []).some(s => s.h?.nr === nr); }
  anteil(nr, i) { const E = this.E, T = E.T(nr), h = this.haus(nr), s = h ? wandStand(h.plan, T, i) : umrissStand(E.ringe[nr], T, i, this.treffer.get(nr) ?? [], E.geschosse(nr)); return wandAnteil(s); }
  // ein Loch ist entstanden (Haus nr bei x, z) → Abschnitt prüfen
  getroffen(nr, x, z) {
    if (!(this.ab > 0) || !this.kann(nr)) return; const T = this.E.T(nr), i = T.bei(x, z), key = nr + ':' + i; if (this.E.weg(nr, i) || this.laeuft.has(key)) return;
    const a = this.anteil(nr, i); if (a >= this.ab) { if (!this.geschuetzt(nr)) this.ansetzen(nr, i, EINSTURZ.frist); else this.reif.set(key, [nr, i]); return; }
    const stufe = Math.floor(a / this.ab * 4) - 1; if (stufe > (this.gewarnt.get(key) ?? 0)) { this.gewarnt.set(key, stufe); this.raum.broadcast('wz', { b: [], l: [], ew: [[nr, i, -1]], neu: 1 }); }
  }
  // Einschlag an einem Haus ohne Innenräume: getroffenes Stück der Außenwand merken (EG und 1. OG, nicht doppelt)
  wandTreffer(x, y, z, breite) {
    const E = this.E, k = this.raum.welt.kollision; if (!(this.ab > 0) || !E) return false; let best = null;
    for (const nr of k.polysBei?.(x, z, 0.8) ?? []) { if (this.haus(nr) || !E.ringe[nr]) continue; E.ringe[nr].forEach((a, i, r) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L, d = Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / L; if (u > -0.3 && u < L + 0.3 && d < 0.8 && (!best || d < best.d)) best = { d, nr, i, u: Math.max(0, Math.min(L, u)), L }; }); }
    if (!best || !this.kann(best.nr)) return false; const g = Math.floor((y - (E.info[best.nr]?.zg ?? this.raum.welt.gelaende.terrainAn(x, z))) / 2.8); if (g < 0 || g > 1) return false;
    const l = this.treffer.get(best.nr) ?? this.treffer.set(best.nr, []).get(best.nr); let u0 = Math.max(0, best.u - breite / 2), u1 = Math.min(best.L, best.u + breite / 2);
    for (let i = l.length - 1; i >= 0; i--) if (l[i][0] === best.i && l[i][1] === g && l[i][3] >= u0 && l[i][2] <= u1) { u0 = Math.min(u0, l[i][2]); u1 = Math.max(u1, l[i][3]); l.splice(i, 1); }
    l.push([best.i, g, Math.round(u0 * 100) / 100, Math.round(u1 * 100) / 100]); this.getroffen(best.nr, x, z); return true;
  }
  ansetzen(nr, i, t) { const key = nr + ':' + i; if (this.laeuft.has(key) || this.E.weg(nr, i)) return; this.laeuft.set(key, { nr, i, t }); this.raum.broadcast('wz', { b: [], l: [], ew: [[nr, i, Math.round(t * 10)]], neu: 1 }); }
  // Abschnitte, denen schon genug Wand fehlt, die aber noch stehen: nach dem Laden eines Speicherstands und nach dem Schutz durch einen Auftrag. Sie fallen, sobald ein Spieler in der Nähe ist
  reifPruefen(dt) {
    if (!this.reif.size || (this.reifT -= dt) > 0) return; this.reifT = 1; if (!(this.ab > 0)) return;
    for (const [key, [nr, i]] of this.reif) {
      if (this.E.weg(nr, i) || !this.kann(nr)) { this.reif.delete(key); continue; } if (this.geschuetzt(nr)) continue; const p = this.E.ringe[nr][0];
      for (const l of this.raum.lauf?.values() ?? []) if (!l.bot && Math.hypot(l.x - p[0], l.z - p[1]) < NAH) { this.reif.delete(key); this.ansetzen(nr, i, EINSTURZ.frist); break; }
    }
  }
  schritt(dt) { this.reifPruefen(dt); if (!this.laeuft.size) return; const l = []; for (const [k, e] of this.laeuft) if ((e.t -= dt) <= 0) { this.laeuft.delete(k); l.push([e.nr, e.i]); } if (l.length) this.stuerzen(l); }
  // Abschnitte [[Haus, Nummer], …] stürzen ein. still: Stand von früher (server/weltstand.mjs), ohne Opfer und Meldung
  stuerzen(liste, still = false) {
    const E = this.E, w = this.raum.welt, fertig = [];
    for (const [nr, i] of liste) {
      if (!E?.ringe[nr] || E.weg(nr, i)) continue; if (!still) this.verschuetten(nr, i); const e = E.setzen(nr, i); if (!e) continue; fertig.push([nr, i]);
      const h = this.haus(nr); if (h) for (const [id, b] of [...(this.raum.behaelter?.liste ?? [])]) if (inTeil(e, i, b.x, b.z)) this.raum.behaelter.liste.delete(id);
      const T = e.T, u = (T.von(i) + T.bis(i)) / 2, v = (T.A.v0 + T.A.v1) / 2; w.wegfeld?.hausNeu?.(E.ringe[nr], h?.ring ?? null); w.wegfeld?.neuBerechnen?.(u * T.A.ux - v * T.A.uz, u * T.A.uz + v * T.A.ux, Math.hypot(T.bis(i) - T.von(i), T.A.v1 - T.A.v0) / 2 + e.weit + 2);
      if (!still) this.raum.kriegsschaden?.baeume.einsturz(u * T.A.ux - v * T.A.uz, u * T.A.uz + v * T.A.ux, Math.hypot(T.bis(i) - T.von(i), T.A.v1 - T.A.v0) / 2 + e.weit);   // 26.12.
      if (!still && e.weg.size > T.n * EINSTURZ.rest) for (let j = 0, k = 0; j < T.n; j++) if (!e.weg.has(j)) this.ansetzen(nr, j, EINSTURZ.folge * ++k + 1);   // mehr als die Hälfte liegt: der Rest folgt
    }
    if (fertig.length && !still) this.raum.broadcast('wz', { b: [], l: [], e: fertig, neu: 1 }); return fertig;
  }
  verschuetten(nr, i) {
    const r = this.raum, E = this.E, T = E.T(nr), ring = E.ringe[nr], drin = o => T.bei(o.x, o.z) === i && imPolygon(ring, o.x, o.z), imHaus = o => drin(o) && ((o.ebene ?? 0) <= 1 || istDach(o.ebene));
    for (const [id, l] of r.lauf ?? []) if (!l.unten && !l.anBord && l.fz == null && imHaus(l)) { l.ebene = 0; l.vomDach = false; r.spielerGetroffen?.(id, VOLL, false, undefined, 'rumpf', 'Verschüttet'); r.clientSenden?.(id, 'meldung', 'Das Haus ist über dir eingestürzt!'); }
    for (const z of [...(r.zombies?.liste.values() ?? [])]) if (!z.tot && (imHaus(z) || z.dachP?.D.nr === nr)) {   // 26.12. dachP: auch die Schützen auf dem Dach der Teile, die noch stehen
      if (imHaus(z)) z.ebene = 0; r.zombies.treffer(z, z.lp + 1, z.x, z.z); }
    for (const [id, m] of [...(r.menschen?.liste ?? [])]) if (imHaus(m)) r.menschen.liste.delete(id);
    r.bewohner?.weg(nr, drin);
  }
  // Netz beim Beitritt und dauerhafter Stand
  ausgabe() { return [...(this.E?.haeuser.values() ?? [])].flatMap(e => [...e.weg].map(i => [e.nr, i])); }
  daten() { const e = this.ausgabe(), t = [...this.treffer]; return e.length || t.length ? { e, t } : undefined; }
  laden(d) {   // nach den Löchern (server/weltstand.mjs)
    if (!this.E) return; for (const [nr, l] of d?.t ?? []) this.treffer.set(nr, l); this.stuerzen((d?.e ?? []).filter(([nr, i]) => this.kann(nr) && i < this.E.T(nr).n), true); if (!(this.ab > 0)) return;
    for (const nr of new Set([...this.treffer.keys(), ...(this.zerst.loecher ?? []).filter(l => l.aus).map(l => this.raum.welt.innen?.haeuser[l.hk]?.nr)])) if (this.kann(nr)) for (let i = 0; i < this.E.T(nr).n; i++) if (!this.E.weg(nr, i) && this.anteil(nr, i) >= this.ab) this.reif.set(nr + ':' + i, [nr, i]);
  }
  zurueck() {
    const E = this.E, w = this.raum.welt; this.leeren(); if (!E?.n) return;
    for (const e of E.leeren()) { const { A } = e.T, u = (A.u0 + A.u1) / 2, v = (A.v0 + A.v1) / 2; w.wegfeld?.hausNeu?.(e.ring, this.haus(e.nr)?.ring ?? null); w.wegfeld?.neuBerechnen?.(u * A.ux - v * A.uz, u * A.uz + v * A.ux, Math.hypot(A.u1 - A.u0, A.v1 - A.v0) / 2 + e.weit + 2); }
  }
}
const inTeil = (e, i, x, z) => e.T.bei(x, z) === i && imPolygon(e.ring, x, z);
