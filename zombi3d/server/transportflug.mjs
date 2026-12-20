// 19.12. Gregor: A400M der Luftwaffe landet einmal pro Runde auf der Wiese (gemeinsam/transportflug.mjs LANDEBAHN), lädt Verstärkung und Nachschub aus
// und startet wieder. Der Feind schießt Fliegerfäuste, der A400M wirft Täuschkörper; Treffer zeigen Rauch, er stürzt nicht ab.
// Lage und Ablauf rechnet gemeinsam/transportflug.mjs flugLage aus der Zeit; der Server schickt nur die Uhr.
// Server → alle: 'a4' ['t', Zehntelsekunden seit Anflugbeginn, Level] · ['pal', Level] (Beitritt: Paletten liegen schon) · ['weg'] (vorbei) · ['neu'] (Neustart: Paletten weg)
//   · ['fk', Startpunkt x,y,z cm, Ziel x,y,z cm, Flugzeit ms, Treffer 0/1] (Fliegerfaust; das Geschoss selbst kommt als 'rk' wie alle Raketen)
import { A400, LANDEBAHN, zeitplan, flugLage, rampenFuss, palettenOrte } from '../gemeinsam/transportflug.mjs';
import { SEITE, NORDOST, frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { funk, pkt, NACHSCHUB } from './auftraege.mjs';

const SENDEN = 0.5, cm = v => Math.round(v * 100);
// Fliegerfaust: chance je Anflug/Abflug, zeit s im Abschnitt, tempo m/s, reich m, treffer Anteil, abstand m hinter der feindlichen Linie
export const FLIEGERFAUST = { chance: 0.7, anflug: [12, 32], abflug: [3, 18], tempo: 600, reich: 4500, treffer: 0.25, abstand: [120, 320] };
export const RUF = 'Atlas 5-4';

export class Transportflug {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.Z = zeitplan(); this.neuStart(); }
  neuStart() { const war = this.f; this.f = null; this.warte = A400.ankunft; this.runde = null; this.sendT = 0; if (war || this.paletten) this.raum.broadcast?.('a4', ['neu']); this.paletten = false; }
  get bahn() { return this.raum.einst.spielart === 'gefecht' ? LANDEBAHN[this.raum.einst.level] ?? null : null; }
  boden = (x, z) => this.raum.welt.gelaende.terrainAn(x, z);
  lage(t = this.f?.t) { return this.f ? flugLage(t, this.bahn, this.boden) : null; }

  // Testmenü oder Rundentakt: Anflug beginnen; false, wenn kein Level mit Bahn oder schon einer unterwegs ist
  starten() {
    const L = this.bahn; if (!L || this.f) return false;
    this.f = { t: 0, ereignis: new Set(), fk: [this.rnd() < FLIEGERFAUST.chance, this.rnd() < FLIEGERFAUST.chance], fkT: [this.zufall(FLIEGERFAUST.anflug), this.zufall(FLIEGERFAUST.abflug)] };
    const h = flugLage(this.Z.oeffnen, L, this.boden);
    this.f.pkt = pkt(this, h);
    funk(this, `Hier ${RUF}, A400M im Anflug auf die Wiese beim ${this.f.pkt}. Wir bringen Verstärkung und Nachschub. Haltet die Bahn frei. Ende.`);
    this.sendT = 0; return true;
  }
  zufall([a, b]) { return a + this.rnd() * (b - a); }
  einmal(name) { if (this.f.ereignis.has(name)) return false; this.f.ereignis.add(name); return true; }

  schritt(dt) {
    if (!this.bahn) return;
    const runde = this.raum.aufgaben?.runde ?? 1;
    if (this.runde !== runde) { this.runde = runde; this.warte = A400.ankunft; }   // einmal pro Runde, A400.ankunft s nach ihrem Beginn
    if (!this.f) { if (this.warte > 0 && (this.warte -= dt) <= 0) this.starten(); return; }
    const f = this.f, Z = this.Z; f.t += dt;
    if (f.t >= Z.ende) { this.f = null; this.warte = 0; this.raum.broadcast('a4', ['weg']); return; }
    const l = this.lage();
    for (let i = 0; i < 4; i++) if (f.t >= Z.entladen + 2 + i * 4 && this.einmal('soldaten' + i)) this.verstaerkung(l, Math.ceil(A400.soldaten / 4));   // in vier Gruppen die Rampe herunter
    if (f.t >= Z.entladen + 8 && this.einmal('paletten')) this.nachschub(l);
    if (f.t >= Z.entladen && this.einmal('gelandet')) funk(this, `${RUF}: Gelandet beim ${f.pkt}. Rampe ist unten – ${A400.soldaten} Mann Verstärkung und ${A400.paletten} Paletten Munition und Sanitätsmaterial. Ende.`);
    if (f.t >= Z.schliessen && this.einmal('zu')) funk(this, `${RUF}: Rampe zu, wir starten. Viel Glück da unten. Ende.`);
    if (f.fk[0] && f.t >= f.fkT[0] && this.einmal('fk0')) this.fliegerfaust(f.t);
    if (f.fk[1] && f.t >= Z.abflug + f.fkT[1] && this.einmal('fk1')) this.fliegerfaust(f.t);
    if (f.trefferMeldung && f.t >= f.trefferMeldung) { f.trefferMeldung = 0; funk(this, `${RUF}: Treffer am Triebwerk zwei, wir bleiben in der Luft. Ende.`); }
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.raum.broadcast('a4', ['t', Math.round(f.t * 10), this.raum.einst.level]); }
  }
  beitritt(client) { if (this.f) client.send('a4', ['t', Math.round(this.f.t * 10), this.raum.einst.level]); else if (this.paletten) client.send('a4', ['pal', this.raum.einst.level]); }

  // Verstärkung: ein Trupp BW-Soldaten hinter der Rampe; gegner.trupp gibt ihm das Ziel (nächster Feind)
  verstaerkung(l, n = A400.soldaten) {
    const p = rampenFuss(l, A400, 1), g = this.raum.gegner; if (!g) return 0;
    return g.trupp(g.spieler(SEITE.BW), n, 0, false, false, SEITE.BW, { x: p.x, z: p.z });
  }
  // Nachschub: je Palette einmal NACHSCHUB, nebeneinander hinter der Rampe (die Paletten selbst zeichnet client/a400mklient.mjs an denselben Stellen)
  nachschub(l) {
    const b = this.raum.boden; if (!b) return;
    for (const q of palettenOrte(l)) for (const [id, n] of NACHSCHUB) b.legeHin({ id, n }, q.x + (this.rnd() - 0.5) * 1.6, q.z + (this.rnd() - 0.5) * 1.6, 0);
    this.paletten = true;
  }

  // Fliegerfaust von jenseits der Linie auf den A400M: Täuschkörper lenken sie meist ab (Ziel hinter und unter der Maschine), sonst Treffer am Triebwerk
  fliegerfaust(t) {
    const g = this.raum.gegner, fr = g?.front; if (!fr) return;
    const jetzt = this.lage(t); if (!jetzt) return;
    const quer = frontQuer(fr, jetzt) + (this.rnd() - 0.5) * 300, s = frontPunkt(fr, linieAn(fr, quer) + this.zufall(FLIEGERFAUST.abstand), quer);
    const start = { x: s.x, y: this.boden(s.x, s.z) + 1.6, z: s.z };
    let flug = Math.hypot(jetzt.x - start.x, jetzt.y - start.y, jetzt.z - start.z) / FLIEGERFAUST.tempo;
    if (flug * FLIEGERFAUST.tempo > FLIEGERFAUST.reich) return;
    const dort = this.lage(t + flug) ?? jetzt; flug = Math.hypot(dort.x - start.x, dort.y - start.y, dort.z - start.z) / FLIEGERFAUST.tempo;
    const treffer = this.rnd() < FLIEGERFAUST.treffer, sx = Math.sin(dort.w), sz = Math.cos(dort.w);
    const ziel = treffer ? { x: dort.x + Math.cos(dort.w) * 6.8 + sx * 10.9, y: dort.y + 4.7, z: dort.z - Math.sin(dort.w) * 6.8 + sz * 10.9 }   // inneres rechtes Triebwerk (Propeller 1 im Modell)
      : { x: dort.x - sx * 45, y: dort.y - 18, z: dort.z - sz * 45 };   // bei den Täuschkörpern hinter der Maschine
    const ms = Math.round(flug * 1000);
    this.raum.broadcast('rk', [cm(start.x), cm(start.y), cm(start.z), cm(ziel.x), cm(ziel.y), cm(ziel.z), ms, 0]);
    this.raum.broadcast('a4', ['fk', cm(start.x), cm(start.y), cm(start.z), cm(ziel.x), cm(ziel.y), cm(ziel.z), ms, treffer ? 1 : 0]);
    funk(this, `${RUF}: Raketenstart! Täuschkörper raus!`);
    if (treffer) this.f.trefferMeldung = t + flug + 1.5;
  }
}
