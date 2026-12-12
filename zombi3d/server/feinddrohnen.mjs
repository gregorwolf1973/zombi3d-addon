// 0.99.114 FPV-Drohnen der Seite N, vom Rechner geflogen: sie fliegen ein Fahrzeug an und stürzen darauf. Für alle anderen sind sie normale FPV-Drohnen
// (Kennung 'kiN'): Skyranger (server/flak.mjs), Airburst der Bordkanone, Abfangdrohne, Soldaten, Bots und Gewehrfeuer holen sie herunter.
import { DROHNE } from '../gemeinsam/drohne.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

export const KI = { weit: 220, hoch: 25, tempo: 14, sturz: 45, nah: 2.5, schaden: 20, treffer: 2, groesse: 0.8, spreng: { radius: 3, soldat: 80, spieler: 20 } };
const cm = v => Math.round(v * 100);

export class FeindDrohnen {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.nr = 0; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }
  // Drohne auf das Fahrzeug f, KI.weit m entfernt, möglichst von der Feindseite; warte: s bis zum Auftauchen
  start(f, warte = 0) {
    const k = this.raum.welt.kollision; let x = f.x, z = f.z;
    for (let v = 0; v < 30; v++) {
      const w = this.rnd() * Math.PI * 2; x = f.x + Math.sin(w) * KI.weit; z = f.z + Math.cos(w) * KI.weit;
      if (!k.grenze || k.grenze.innen(x, z)) break;
    }
    const q = { sid: 'ki' + ++this.nr, f, warte, lp: KI.treffer, d: { x, y: this.boden(x, z) + KI.hoch, z, v: KI.tempo } };
    this.liste.push(q); return q;
  }
  fliegend() { return this.liste.filter(q => !(q.warte > 0)); }
  weg(sid) { this.liste = this.liste.filter(q => q.sid !== sid); }
  netz() { return this.fliegend().map(q => [q.sid, cm(q.d.x), cm(q.d.y), cm(q.d.z), 0]); }
  // Gewehrschuss (o, Richtung d) eines Spielers l: Rückgabe 0 daneben, 1 getroffen, 2 vom Himmel geholt
  beschuss(l, o, d, reichweite) {
    if ((l.seite ?? SEITE.BW) !== SEITE.BW) return 0;
    for (const q of this.fliegend()) {
      const vx = q.d.x - o[0], vy = q.d.y - o[1], vz = q.d.z - o[2], t = vx * d[0] + vy * d[1] + vz * d[2];
      if (t < 0 || t > reichweite || Math.hypot(vx - d[0] * t, vy - d[1] * t, vz - d[2] * t) > KI.groesse) continue;
      if (--q.lp > 0) return 1;
      this.raum.einschlaege.ausloesen(q.d.x, q.d.y, q.d.z, 1); this.weg(q.sid); return 2;
    }
    return 0;
  }
  schritt(dt) {
    const r = this.raum;
    for (const q of [...this.liste]) {
      if (q.warte > 0) { q.warte -= dt; continue; }
      const f = q.f, d = q.d;
      if (f.platt || f.x > 1e5) { this.weg(q.sid); continue; }
      const flach = Math.hypot(f.x - d.x, f.z - d.z), zy = this.boden(f.x, f.z) + (flach > KI.sturz ? KI.hoch : 1.6);
      const dx = f.x - d.x, dy = zy - d.y, dz = f.z - d.z, L = Math.hypot(dx, dy, dz), weg = KI.tempo * dt;
      if (flach <= KI.nah + weg) {
        r.einschlaege.ausloesen(f.x, zy, f.z, 2); r.einschlaege.sprengen(f.x, f.z, KI.spreng, null, 'Feinddrohne');
        r.kriegswaffen.panzerTreffer({ g: f, f }, KI.schaden, [dx / (L || 1), 0, dz / (L || 1)], null);
        this.weg(q.sid); continue;
      }
      d.x += dx / L * weg; d.y += dy / L * weg; d.z += dz / L * weg;
      const schuetze = r.drohnen.abwehr(d, dt, SEITE.N);
      if (schuetze) {
        if (!schuetze.bot) r.zombies.schuesse.push([Number(schuetze.id), cm(d.x), cm(d.z), 0]);
        r.einschlaege.ausloesen(d.x, d.y, d.z, 1); this.weg(q.sid);
      }
    }
  }
}
