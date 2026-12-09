// Vorfeldbeleuchtung (Gregor 8.12.): „Nachts … schießen die Soldaten bei Feindangriff auf BW-Stellungen ab und zu eine Vorfeldbeleuchtungsgranate aus einer P2A1,
// die fliegt ca. 80 m hoch und beleuchtet das Gebiet, in dem sich die Feinde befinden. Dadurch kann man die besser bekämpfen.“
// Server: wann und wohin (Stellung unter Angriff, nur nachts), wer im Lichtkreis steht (für die Sichtweite der Soldaten: server/gegner_ki.mjs sichtweite).
// Client (client/leuchtkugel.mjs): die Kugel am Himmel und das hellere Gelände. Nachricht 'lk' [nr, vonX, vonZ, x, z (cm), Steigzeit, Brenndauer (1/10 s)].
const zuCm = v => Math.round(v * 100);

export const LEUCHT = Object.freeze({ hoehe: 80, steig: 2.5, dauer: 26, radius: 90, pause: [40, 60], gleichzeitig: 2, streu: 15, nachtAb: 0.5 });

export class LeuchtSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.nr = 0; this.zeit = 0; }
  schritt(dt) { this.zeit += dt; if (this.liste.length) this.liste = this.liste.filter(k => this.zeit < k.bis); }
  // Eine Stellung (s.c = ihre Mitte) hat den Feind `ziel` vor sich: Leuchtkugel über ihm, wenn es Nacht ist und die Stelle noch nicht hell ist
  anfordern(s, ziel) {
    const r = this.raum;
    if (r.einst?.spielart !== 'gefecht' || !s?.c || !ziel || this.zeit < (s.leuchtAb ?? 0) || this.liste.length >= LEUCHT.gleichzeitig) return null;
    if ((r.zeit?.dunkel?.() ?? 0) < LEUCHT.nachtAb || this.beleuchtet(ziel, 0.6, true)) return null;
    const w = this.rnd() * Math.PI * 2, d = this.rnd() * LEUCHT.streu;
    const k = { nr: ++this.nr, vx: s.c.x, vz: s.c.z, x: ziel.x + Math.sin(w) * d, z: ziel.z + Math.cos(w) * d, ab: this.zeit + LEUCHT.steig, bis: this.zeit + LEUCHT.steig + LEUCHT.dauer };
    s.leuchtAb = this.zeit + LEUCHT.pause[0] + this.rnd() * (LEUCHT.pause[1] - LEUCHT.pause[0]);
    this.liste.push(k); r.broadcast?.('lk', this.nachricht(k)); return k;
  }
  nachricht(k) { return [k.nr, zuCm(k.vx), zuCm(k.vz), zuCm(k.x), zuCm(k.z), Math.round(Math.max(0, k.ab - this.zeit) * 10), Math.round((k.bis - Math.max(k.ab, this.zeit)) * 10)]; }
  // Steht p im Licht einer brennenden Kugel? (anteil: Bruchteil des Radius; auchSteigend: die gerade aufsteigende zählt mit)
  beleuchtet(p, anteil = 1, auchSteigend = false) {
    for (const k of this.liste) if ((auchSteigend || this.zeit >= k.ab) && Math.hypot(k.x - p.x, k.z - p.z) < LEUCHT.radius * anteil) return true;
    return false;
  }
  beitritt(client) { for (const k of this.liste) client.send('lk', this.nachricht(k)); }
  neuStart() { this.liste = []; }
}
