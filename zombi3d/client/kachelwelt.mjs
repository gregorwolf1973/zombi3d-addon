// Weltkacheln im Spiel (0.36.0): lädt um den Betrachter, was die Grafikstufe braucht (gemeinsam/kacheln.mjs KachelPlan), schaut beim Fahren voraus und baut je
// Bild nur kurz. Fehlt in der Nähe etwas (Start, Sprung an einen fernen Ort, sehr langsames Netz), wird ohne Zeitdeckel gebaut und kurz gemeldet.
import { luft } from './luft.mjs';
import { KachelPlan, kachelListe, kachelRadien } from '../gemeinsam/kacheln.mjs';

export const START_RADIUS = 300;                     // m: so weit wird vor „Spielen“ alles geladen, der Rest kommt danach
export const PFLICHT = 110;                          // m: so weit muss alles Sichtbare stehen, sonst Ladeanzeige und Bauen ohne Deckel
export const VORAUS_S = 2, VORAUS_MAX = 90;          // beim Fahren: so weit voraus mitladen (Sekunden, höchstens m)
const BAUZEIT = 4, BAUZEIT_EILIG = 40, MELDEN_NACH = 0.2, SPRUNG = 40;   // ms je Bild; s; m in einem Bild = Sprung
const BAUZEIT_NACH = 12, STAFFEL_NACH = 3, SPRUNG_FRISCH = 2;   // 0.51.0: beim Laufen zurückgefallen (kein Sprung): gedeckelt nachbauen (ms je Bild, Staffel-Vielfaches); s nach Start/Sprung ohne Deckel

export class KachelWelt {
  // meta: Weltmaße; stufe(): Grafikstufe (client/qualitaetsregler.mjs); anzeige(an): „Umgebung wird geladen“
  constructor({ meta, stufe, anzeige = () => {}, staffel = null }) {
    this.staffel = staffel;
    this.plan = new KachelPlan(kachelListe(meta)); this.radien = () => kachelRadien(stufe()); this.anzeige = anzeige;
    this.x = null; this.z = 0; this.vx = 0; this.vz = 0; this.t = 1; this.px = 0; this.pz = 0; this.fehltS = 0; this.laedt = 0; this.sprünge = 0; this.seitSprung = 0; this.eiligN = 0; this.nachN = 0;
  }
  // art: welcher Ladebereich (kachelRadien: boden | welt | fein)
  ebene(name, art, def) { return this.plan.ebene({ ...def, name, radius: () => this.radien()[art] }); }
  punkte(x, z) {
    const v = Math.hypot(this.vx, this.vz); if (v < 3) return [{ x, z }];
    const f = Math.min(VORAUS_S, VORAUS_MAX / v);
    return [{ x, z }, { x: x + this.vx * f, z: z + this.vz * f }];
  }
  // jedes Bild: dt = echte Bilddauer in s, (x, z) = Betrachter
  aktualisieren(dt, x, z) {
    if (this.laedt) return;
    let sofort = this.x === null;
    if (!sofort) {
      const dx = x - this.x, dz = z - this.z;
      if (Math.hypot(dx, dz) > SPRUNG) { this.vx = this.vz = 0; sofort = true; this.sprünge++; this.seitSprung = 0; }
      else if (dt > 0) { const f = Math.min(1, dt * 3); this.vx += (dx / dt - this.vx) * f; this.vz += (dz / dt - this.vz) * f; }
    }
    this.x = x; this.z = z; this.t += dt;
    if (sofort || this.t > 0.2 || Math.hypot(x - this.px, z - this.pz) > 4) { this.t = 0; this.px = x; this.pz = z; this.plan.planen(this.punkte(x, z)); }
    if (sofort && this.sprünge === 0) this.seitSprung = 0;   // Start zählt wie ein Sprung
    this.seitSprung += dt;
    const fehlt = this.plan.fehlt(x, z, PFLICHT), eilig = fehlt && this.seitSprung < SPRUNG_FRISCH, nach = fehlt && !eilig;   // nach: beim Laufen zurückgefallen (langsames Gerät) – zügig, aber ohne lange Hänger
    if (eilig) this.eiligN++; else if (nach) this.nachN++;
    this.plan.arbeiten(eilig ? BAUZEIT_EILIG : nach ? BAUZEIT_NACH : BAUZEIT);
    this.staffel?.schritt(eilig ? Infinity : nach ? this.staffel.budget * STAFFEL_NACH : undefined);   // gebaute Netze gestaffelt in die Szene (client/staffel.mjs)
    this.fehltS = fehlt ? this.fehltS + dt : 0;
    this.anzeige(this.fehltS > MELDEN_NACH);
  }
  fehlt() { return this.x !== null && this.plan.fehlt(this.x, this.z, PFLICHT); }
  // alles um (x, z) laden und bauen (Spielstart); beiStand({ da, soll })
  async vorladen(x, z, beiStand = null) {
    this.laedt++;
    try { this.x = x; this.z = z; this.px = x; this.pz = z; this.vx = this.vz = 0; return await this.plan.alles([{ x, z }], { beiStand, radius: START_RADIUS, warte: luft }); }
    finally { this.staffel?.alles(); this.laedt--; this.anzeige(false); }
  }
  stand() { return this.plan.stand(); }
}
