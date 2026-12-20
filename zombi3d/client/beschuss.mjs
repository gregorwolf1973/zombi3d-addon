// 19.12. Paket A1 + A4 (Vorlage Squad/Arma „Suppression“, nur die Idee): Wer unter Beschuss liegt, spürt es.
// Druck (0…1) steigt, wenn eine Kugel nah vorbeizischt (client/ton.mjs zack), eine Kugel neben einem einschlägt oder etwas in der Nähe detoniert.
// Er hält DRUCK.halten s und klingt dann in rund 2–4 s ab. Wirkung (client/spiel.mjs): Bildrand dunkler und weich, Ton dumpfer (ton.druckSetzen),
// Zielen zittert stärker (client/schwanken.mjs e.druck). Gefecht (0…1) ist die langsame Lage daraus: hebt die Farbstimmung (client/nachbild.mjs).
// Kamera-Ruck: eigener Treffer reißt die Sicht kurz von der Trefferseite weg, eine Druckwelle schüttelt sie nach Entfernung. Nur Darstellung, dezent.
export const DRUCK = {
  zack: 0.3, zackNah: 0.25, zackR: 15, nahR: 3,          // Vorbeiflug: bis zackR m seitlich, unter nahR m zusätzlich zackNah
  einschlag: 0.25, einschlagR: 4,                        // Kugel schlägt bis 4 m neben einem ein
  detonation: 0.9, detonationR: 35,                      // Granate, Granatwerfer, Artillerie: voll direkt daneben, bis 35 m
  halten: 0.6, ab: 0.35,                                 // s voll halten, danach je Sekunde so viel weniger
  gefechtAnteil: 0.5, gefechtAb: 40,                     // Gefechtslage steigt mit jedem Stoß um den halben Stoß, fällt in 40 s von 1 auf 0
};
export const RUCK = { trefferGrund: 0.018, trefferJe: 0.0005, trefferMax: 0.055, trefferAn: 0.05, trefferAb: 7, wackelR: 30, wackel: 0.03, wackelAb: 5, wackelHz: [23, 29, 17] };

export class Beschuss {
  constructor() { this.wert = 0; this.haltT = 0; this.gefecht = 0; this.stoesse = []; this.t = 0; }
  stoss(x) {
    if (!(x > 0)) return;
    this.wert = Math.min(1, this.wert + x * (1 - this.wert * 0.5)); this.haltT = DRUCK.halten;
    this.gefecht = Math.min(1, this.gefecht + x * DRUCK.gefechtAnteil);
  }
  // r: m seitlicher Abstand der vorbeifliegenden Kugel (tonlogik.mjs vorbeiflug)
  zack(r) { if (r < DRUCK.zackR) this.stoss(DRUCK.zack * (1 - r / DRUCK.zackR) + (r < DRUCK.nahR ? DRUCK.zackNah : 0)); }
  einschlag(d) { if (d < DRUCK.einschlagR) this.stoss(DRUCK.einschlag * (1 - d / DRUCK.einschlagR)); }
  // d: m bis zur Detonation, s: Stärke (1 = Handgranate)
  detonation(d, s = 1) {
    if (d >= DRUCK.detonationR) return;
    const l = this.letzte; if (l && this.t - l.t < 0.15 && Math.abs(l.d - d) < 2) return;   // ein Einschlag spielt oft zwei Töne (Knall + tiefer Nachhall): nur einmal zählen
    this.letzte = { t: this.t, d };
    const n = (1 - d / DRUCK.detonationR) ** 1.5; this.stoss(DRUCK.detonation * n * Math.min(1.5, s));
    if (d < RUCK.wackelR) this.stoesse.push({ t: this.t, art: 'wackel', a: RUCK.wackel * (1 - d / RUCK.wackelR) ** 1.5 * Math.min(1.5, s), p: Math.random() * 6 });
  }
  // eigener Treffer: menge = Schaden, seite = Winkel zum Schützen in Grad (0 = vorn, 90 = rechts; trefferpfeil.mjs pfeilWinkel) oder null
  treffer(menge, seite = null) {
    const a = Math.min(RUCK.trefferMax, RUCK.trefferGrund + RUCK.trefferJe * menge), w = (seite ?? (Math.random() * 360 - 180)) * Math.PI / 180;
    // von der Trefferseite weg: Schuss von rechts dreht die Sicht nach links und kippt sie; von vorn reißt es den Kopf zurück (hoch)
    this.stoesse.push({ t: this.t, art: 'treffer', a, gier: -Math.sin(w), nick: Math.cos(w) * 0.8, roll: Math.sin(w) * 0.6 });
    this.stoss(0.35);
  }
  schritt(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1); this.t += dt;
    if (this.haltT > 0) this.haltT -= dt; else this.wert = Math.max(0, this.wert - dt * DRUCK.ab);
    this.gefecht = Math.max(0, this.gefecht - dt / DRUCK.gefechtAb);
    this.stoesse = this.stoesse.filter(s => this.t - s.t < 1.5);
  }
  // Versatz der Kamera jetzt (rad): { nick, gier, roll }
  ruck() {
    let nick = 0, gier = 0, roll = 0;
    for (const s of this.stoesse) {
      const t = this.t - s.t;
      if (s.art === 'treffer') { const f = s.a * (t < RUCK.trefferAn ? t / RUCK.trefferAn : Math.exp(-(t - RUCK.trefferAn) * RUCK.trefferAb)); nick += s.nick * f; gier += s.gier * f; roll += s.roll * f; }
      else { const f = s.a * Math.exp(-t * RUCK.wackelAb), H = RUCK.wackelHz; nick += f * Math.sin(t * H[0] + s.p); gier += f * 0.7 * Math.sin(t * H[1] + s.p * 2); roll += f * 0.8 * Math.sin(t * H[2] + s.p * 3); }
    }
    return { nick, gier, roll };
  }
}
