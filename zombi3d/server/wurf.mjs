// Würfe der werfenden Zombies: server-autoritativ. Ein Geschoss fliegt auf der Parabel (gemeinsam/wurf.mjs), wird in kleinen Schritten gegen Wände (Sichtlinie),
// Boden und Spieler geprüft; Treffer = Schaden an den Spieler, Aufprall macht Lärm. Insassen von Fahrzeugen und Spieler am Boden sind nicht in `spieler` (siehe SpielRaum.schritt).
// ereignisse: Nachrichten für den Raum ('wf' Abwurf, 'wi' Aufprall), der sie an die Clients schickt.
import { WURF_HOEHE, WURF_ZIEL_HOEHE, WURF_TREFFER_R, WURF_SPIELER_HOEHE, wurfGeschwindigkeit, wurfSchritt } from '../gemeinsam/wurf.mjs';
import { laermHoeren } from './zombie_ki.mjs';

const SCHRITT = 0.02, MAX_FLUG = 5, AUFPRALL_LAERM = 12;   // s je Teilschritt (13 m/s → 0,26 m), s Höchstflugzeit, m Lärmradius
const cm = v => Math.round(v * 100);

export class WurfSystem {
  constructor({ welt, rnd = Math.random }) { this.welt = welt; this.rnd = rnd; this.liste = []; this.ereignisse = []; }

  // z wirft auf Lauf `ziel` (Position zum Zeitpunkt des Abwurfs); werte = { schaden, geschoss, genau (0–100) }; liefert das Geschoss
  abwerfen(z, ziel, werte) {
    const g = this.welt.gelaende, eb = z.ebene ?? 0;
    const x0 = z.x, z0 = z.z, y0 = g.hoeheAn(z.x, z.z, eb) + WURF_HOEHE;
    const d = Math.hypot(ziel.x - z.x, ziel.z - z.z), streu = (1 - werte.genau / 100) * (0.6 + d * 0.12);   // m Radius der Streuung um die Körpermitte
    const w = this.rnd() * Math.PI * 2, r = streu * Math.sqrt(this.rnd());
    const tx = ziel.x + Math.sin(w) * r, tz = ziel.z + Math.cos(w) * r, ty = g.hoeheAn(ziel.x, ziel.z, ziel.ebene ?? 0) + WURF_ZIEL_HOEHE + (this.rnd() - 0.5) * streu * 0.5;
    const v = wurfGeschwindigkeit(x0, y0, z0, tx, ty, tz);
    const art = werte.geschoss === 'stein' ? 0 : werte.geschoss === 'dose' ? 1 : this.rnd() < 0.5 ? 0 : 1;
    const o = { x: x0, y: y0, z: z0, vx: v.vx, vy: v.vy, vz: v.vz, ebene: eb, art, schaden: werte.schaden, t: 0, von: z.id };
    this.liste.push(o);
    this.ereignisse.push(['wf', [Number(z.id), art, cm(x0), cm(y0), cm(z0), cm(v.vx), cm(v.vy), cm(v.vz), eb]]);
    return o;
  }

  // dt Sekunden weiter; spieler = Map id → Lauf (lebende, nicht im Fahrzeug); schaden(id, menge); zombies = Liste (Lärm lockt)
  schritt(dt, spieler, schaden, zombies = []) {
    if (!this.liste.length) return;
    const k = this.welt.kollision, g = this.welt.gelaende;
    for (const o of [...this.liste]) {
      let rest = dt, ende = null;
      while (rest > 1e-6 && !ende) {
        const h = Math.min(SCHRITT, rest); rest -= h;
        const vx = o.x, vz = o.z, vy = o.y;
        wurfSchritt(o, h); o.t += h;
        if (!k.sichtfrei(vx, vz, o.x, o.z, o.ebene)) { o.x = vx; o.z = vz; o.y = vy; ende = { treffer: null }; break; }   // Wand: Aufprall davor
        const boden = g.hoeheAn(o.x, o.z, o.ebene);
        if (o.y <= boden) { o.y = boden; ende = { treffer: null }; break; }
        for (const [id, p] of spieler) {
          if ((p.ebene ?? 0) !== o.ebene) continue;
          const pb = g.hoeheAn(p.x, p.z, p.ebene ?? 0);
          if (Math.hypot(p.x - o.x, p.z - o.z) <= WURF_TREFFER_R && o.y >= pb && o.y <= pb + WURF_SPIELER_HOEHE && k.sichtfrei(o.x, o.z, p.x, p.z, o.ebene)) { ende = { treffer: id }; break; }   // dicht an dünnen Wänden reicht der Trefferkreis sonst hindurch
        }
        if (!ende && o.t > MAX_FLUG) ende = { treffer: null };
      }
      if (!ende) continue;
      this.liste.splice(this.liste.indexOf(o), 1);
      this.ereignisse.push(['wi', [cm(o.x), cm(o.y), cm(o.z), o.art, ende.treffer ? 1 : 0, o.ebene]]);
      if (ende.treffer) schaden(ende.treffer, o.schaden);
      laermHoeren(zombies, o.x, o.z, AUFPRALL_LAERM, this.rnd, null, false, o.ebene);   // der Aufprall lockt weitere Zombies an
    }
  }
}
