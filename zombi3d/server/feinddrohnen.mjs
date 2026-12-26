// 0.99.114 Drohnen der Seite N, vom Rechner geflogen: sie fliegen ein Fahrzeug an und stürzen darauf. Für alle anderen sind sie normale FPV-Drohnen
// (Kennung 'kiN'): Skyranger (server/flak.mjs), Airburst der Bordkanone, Abfangdrohne, Soldaten, Bots und Gewehrfeuer holen sie herunter.
// 24.12. Gregor: „viel zu schwer, man hört und sieht die Drohnen nicht und schon knallt es … Richtung anzeigen, höher und langsamer – Lancet“: Lancet-artige Drohne
// (client/drohnenmodell.mjs), von weiter weg, höher und langsamer; Lage, Restzeit und die Richtung noch nicht aufgetauchter gehen an die Anzeige (client/drohnenwarner.mjs)
import { DROHNE, LANCET } from '../gemeinsam/drohne.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { spurMerken, spurTreffer } from './drohnenspur.mjs';

// 24.12. abends Gregor: „mach die Drohnen 50 % schneller“ (vorher 10 und 15 m/s)
export const KI = { weit: 320, hoch: 55, tempo: 15, sturzTempo: 22.5, sturz: 60, warnung: 15, nah: 2.5, schaden: 20, treffer: 2, groesse: 1.6, spreng: { radius: 3, soldat: 80, spieler: 20 } };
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
    const q = { sid: 'ki' + ++this.nr, f, warte, lp: KI.treffer, d: { x, y: this.boden(x, z) + KI.hoch, z, v: KI.tempo, lancet: true } };
    this.liste.push(q); return q;
  }
  fliegend() { return this.liste.filter(q => !(q.warte > 0)); }
  weg(sid) { this.liste = this.liste.filter(q => q.sid !== sid); }
  // Sekunden bis zum Einschlag (Anflug in der Höhe, dann Sturz)
  rest(q) {
    const flach = Math.hypot(q.f.x - q.d.x, q.f.z - q.d.z), hoch = Math.max(0, q.d.y - this.boden(q.f.x, q.f.z) - 1.6);
    return Math.max(0, q.warte) + Math.max(0, flach - KI.sturz) / KI.tempo + Math.hypot(Math.min(flach, KI.sturz), hoch) / KI.sturzTempo;
  }
  netz() { return this.liste.filter(q => !(q.warte > KI.warnung)).map(q => [q.sid, cm(q.d.x), cm(q.d.y), cm(q.d.z), LANCET, Math.round(this.rest(q) * 10), q.warte > 0 ? 1 : 0]); }
  // Gewehrschuss (o, Richtung d) eines Spielers l: Rückgabe 0 daneben, 1 getroffen, 2 vom Himmel geholt
  beschuss(l, o, d, reichweite) {
    if ((l.seite ?? SEITE.BW) !== SEITE.BW) return 0;
    for (const q of this.fliegend()) {
      if (!spurTreffer(q, q.d, o, d, reichweite, KI.groesse)) continue;   // 23.12. auch dort, wo der Schütze sie noch sieht
      if (--q.lp > 0) return 1;
      this.raum.einschlaege.ausloesen(q.d.x, q.d.y, q.d.z, 1); this.weg(q.sid); return 2;
    }
    return 0;
  }
  schritt(dt) {
    const r = this.raum;
    for (const q of [...this.liste]) {
      if (q.warte > 0) { if (!r.zeit?.stuermt?.()) q.warte -= dt; continue; }   // 26.12. im Schneesturm starten keine
      const f = q.f, d = q.d;
      if (f.platt || f.x > 1e5) { this.weg(q.sid); continue; }
      const flach = Math.hypot(f.x - d.x, f.z - d.z), zy = this.boden(f.x, f.z) + (flach > KI.sturz ? KI.hoch : 1.6);
      const dx = f.x - d.x, dy = zy - d.y, dz = f.z - d.z, L = Math.hypot(dx, dy, dz), weg = (d.v = flach > KI.sturz ? KI.tempo : KI.sturzTempo) * dt;
      if (flach <= KI.nah + weg) {
        r.einschlaege.ausloesen(f.x, zy, f.z, 2); r.einschlaege.sprengen(f.x, f.z, KI.spreng, null, 'Feinddrohne');
        r.kriegswaffen.panzerTreffer({ g: f, f }, KI.schaden, [dx / (L || 1), 0, dz / (L || 1)], null);
        q.getroffen = true; this.weg(q.sid); continue;   // 22.12. Treffer zählen beim Auftrag nicht als Abschuss
      }
      d.x += dx / L * weg; d.y += dy / L * weg; d.z += dz / L * weg; spurMerken(q, d, dt);
      const schuetze = r.drohnen.abwehr(d, dt, SEITE.N);
      if (schuetze) {
        if (!schuetze.bot) r.zombies.schuesse.push([Number(schuetze.id), cm(d.x), cm(d.z), 0]);
        r.einschlaege.ausloesen(d.x, d.y, d.z, 1); this.weg(q.sid);
      }
    }
  }
}
