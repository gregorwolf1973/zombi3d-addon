// 24.12. Panzerabwehrdrohnen der Startrampe (server/vorposten.mjs, Vorbild HX-2): starten von der Schiene, steigen, fliegen das Fahrzeug selbst an und stürzen darauf.
// Ziele: von selbst aufgeklärte Feindfahrzeuge (server/lagebild.mjs), sonst das Fahrzeug, auf das ein Spieler blickt („Drohne auf Ziel“, Client → Server 'vpziel').
// Feindliche Soldaten schießen auf sie wie auf jede Drohne. Lage an alle mit 'drp' (server/drohne.mjs): [Kennung, x, y, z cm, HX2, s bis zum Einschlag × 10].
import { HX2 } from '../gemeinsam/drohne.mjs';
import { HX2_DATEN as H, rampenSpitze, KPZ } from '../gemeinsam/vorposten.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { ZIELARTEN, zielSeite, FAHRNAME } from '../gemeinsam/fahrzeuge.mjs';
import { PANZERUNG } from './kriegswaffen.mjs';

const cm = v => Math.round(v * 100), abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export class Hx2 {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.liste = []; this.nr = 0; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }
  feindFz(f) { return !!f && !f.platt && f.x < 1e5 && ZIELARTEN.includes(f.art) && (f.kolonne?.K?.seite ?? zielSeite(f.art)) === SEITE.N; }
  unterwegs(f) { return this.liste.filter(q => q.f === f).length; }
  genug(f) { return this.unterwegs(f) >= (KPZ(f.art) ? 2 : 1); }
  // Startet eine Drohne der Rampe vp auf das Fahrzeug f; sid: wer sie angefordert hat
  start(vp, f, sid = null) {
    if (!(vp.vorrat > 0) || !this.feindFz(f)) return null;
    const s = rampenSpitze(vp, vp.vorrat), c = Math.cos(s.steig); vp.vorrat--;
    const q = { sid: 'hx' + (++this.nr), f, von: sid, d: { x: s.x, y: this.boden(s.x, s.z) + s.hoch, z: s.z, v: H.tempo, r: [Math.sin(s.w) * c, Math.sin(s.steig), Math.cos(s.w) * c] }, t: 0 };
    this.liste.push(q); return q;
  }
  rest(q) { return abst(q.f, q.d) / H.tempo; }
  netz() { return this.liste.map(q => [q.sid, cm(q.d.x), cm(q.d.y), cm(q.d.z), HX2, Math.round(this.rest(q) * 10), 0]); }
  weg(q) { this.liste = this.liste.filter(e => e !== q); }
  schritt(dt) {
    const r = this.raum;
    for (const q of [...this.liste]) {
      const d = q.d, f = q.f; q.t += dt;
      if (!this.feindFz(f) || q.t > 90) { const g = this.boden(d.x, d.z); r.einschlaege.ausloesen(d.x, Math.max(g, d.y - 1), d.z, 1); this.weg(q); continue; }   // Ziel schon zerstört: sie zerlegt sich
      const flach = abst(f, d), zy = this.boden(f.x, f.z) + (flach > H.sturz ? H.hoch : 1.4), dx = f.x - d.x, dy = zy - d.y, dz = f.z - d.z, L = Math.hypot(dx, dy, dz) || 1;
      const soll = [dx / L, flach > H.sturz ? Math.max(-0.35, Math.min(0.45, dy / 25)) : dy / L, dz / L], eng = flach > H.sturz ? H.drehung : 4, a = Math.min(1, eng * dt);
      for (let i = 0; i < 3; i++) d.r[i] += (soll[i] - d.r[i]) * a; const n = Math.hypot(...d.r) || 1; for (let i = 0; i < 3; i++) d.r[i] /= n;
      d.v = flach > H.sturz ? H.tempo : H.sturzTempo; const weg = d.v * dt;
      if (Math.hypot(flach, dy) <= H.nah + weg && flach < 6) {
        r.einschlaege.ausloesen(f.x, this.boden(f.x, f.z) + 1.4, f.z, 2); r.einschlaege.sprengen(f.x, f.z, H.spreng, q.von, 'Panzerabwehrdrohne');
        r.kriegswaffen.panzerTreffer({ g: f, f }, (PANZERUNG[f.art]?.lp ?? 1) * (KPZ(f.art) ? H.wirkung.kpz : 1), [d.r[0], d.r[1], d.r[2]], q.von, true); this.weg(q); continue;
      }
      d.x += d.r[0] * weg; d.y = Math.max(this.boden(d.x, d.z) + 1, d.y + d.r[1] * weg); d.z += d.r[2] * weg;
      if (r.drohnen.abwehr(d, dt, SEITE.BW)) { r.einschlaege.ausloesen(d.x, d.y, d.z, 1); this.weg(q); }
    }
  }
  // aufgeklärtes Feindfahrzeug in Reichweite der Rampe, das noch keiner anfliegt; Ziele laufender Aufträge überlässt sie den Spielern
  zielSelbst(vp) {
    const r = this.raum, tabu = new Set((r.aufgaben?.offene?.() ?? []).map(a => a.d?.fz).filter(Boolean)), ps = [...r.lauf.values()].filter(l => !l.unten && !l.bot);
    let best = null, bd = Infinity; for (const [f, e] of r.lagebild?.seiten?.[SEITE.BW]?.fz ?? []) {
      if (!e.live || tabu.has(f) || !this.feindFz(f) || abst(f, vp.ort) > H.reich || this.genug(f)) continue;
      const d = ps.reduce((m, p) => Math.min(m, abst(p, f)), Infinity); if (d < bd || !best) { bd = d; best = f; }
    }
    return best;
  }
  // Feindfahrzeug, auf das der Spieler l blickt (Kegel H.blick), sonst null
  zielBlick(l) {
    let best = null, bw = Infinity; for (const f of this.raum.fahr?.liste ?? []) {
      if (!this.feindFz(f)) continue; const d = abst(f, l); if (d > H.blickWeit || d < 1) continue;
      const w = Math.atan2(f.x - l.x, f.z - l.z) - l.blick, a = Math.abs(Math.atan2(Math.sin(w), Math.cos(w))), breit = Math.max(H.blick, 5 / d); if (a > breit) continue;
      const wert = a / breit + d / H.blickWeit; if (wert < bw) { bw = wert; best = f; }
    }
    return best;
  }
  name(f) { return FAHRNAME[f.art] ?? 'Feindfahrzeug'; }
}
