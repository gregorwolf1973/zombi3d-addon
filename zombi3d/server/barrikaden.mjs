// Barrikaden am Safehouse (P3, Vorbild 2D-Spiel: server/raum.mjs tuerSchlag/Barrikade – ein Brett +35, 2 Punkte je Zombie und Sekunde). Nur die Zugänge des
// Safehouse (gemeinsam/barrikade.mjs): Haustür, Seitentüren, Fenster. Durch offene oder zerbrochene Fenster klettert man auch ohne Bretter. Bauen/Reparieren: von innen, mit Brettern im Inventar (Aktion mit Fortschrittsbalken); die Tür bleibt dabei offen,
// durch die Lücken sieht und schießt man. Genagelt werden darf auch, während ein Zombie außen an der geschlossenen oder schon vernagelten Öffnung steht (0.35.0);
// steht jemand in der offenen Öffnung oder steigt hindurch, geht es nicht – niemand wird eingemauert. Verbarrikadiert kommt niemand hindurch – Spieler und Bots klettern hinüber (Aktion 'klettern', von beiden Seiten,
// Treffer unterbrechen sie nicht: das Safehouse ist nie unrettbar versperrt). Zombies schlagen die Bretter ab (der Brecher schneller).
// Client → Server: 'barrikade' (bauen), 'klettern'. Server → Client: 'bar' [[Tür-Id, Haltbarkeit 0–100]] bei Änderung und beim Beitritt.
import { barrikadeTueren, naechsteBarrikade, barrSeite, zugangName, inOeffnung, KLETTER_DAUER, KLETTER_WEG } from '../gemeinsam/barrikade.mjs';
import { aktionStarten } from './aktionen.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { ROLLE, KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';
import { TUER_HP, TUER_LAERM, TUER_BRUCH_LAERM } from '../gemeinsam/innenwelt.mjs';

export const SCHLAG_REICH = 1.9;   // m: so nah muss ein Zombie an der Tür sein, um an die Bretter zu kommen
const SENDE_TAKT = 0.25, ZOMBIE_IM_WEG = 0.6;
const DRAUSSEN_AB = 0.3;   // m vor der Wandebene: ab hier steht ein Zombie außen vor dem geschlossenen Zugang (näher kommt er nicht heran: sein Körper hat 0,35 m)

export class BarrikadenSystem {
  constructor(raum) {
    this.raum = raum; this.innen = raum.welt.innen; this.tueren = barrikadeTueren(this.innen);
    this.zahl = new Map(); this.laermT = new Map(); this.gesendet = new Map(); this.t = 0; this.beiBau = null;   // beiBau(sid): Haken für Punkte
    this.zuruecksetzen();
    raum.onMessage('barrikade', c => this.bauen(c.sessionId));
    raum.onMessage('klettern', c => this.klettern(c.sessionId));
  }
  get einst() { return this.raum.einst.barrikaden ?? { an: false }; }
  wert(t) { return t.barr ?? 0; }
  setzen(t, w) { this.innen.setzeBarrikade(t.id, w); }
  zuruecksetzen() { for (const t of this.tueren) this.setzen(t, 0); this.t = 0; }
  aufraeumen() {   // die Welt gehört allen Räumen: auch Seitentüren und Fenster wieder heil und zu
    for (const t of this.tueren) { this.setzen(t, 0); if (t.zugang) { this.innen.setzeTuer(t.id, 0); t.hp = TUER_HP; } }
  }
  einstellungenGeaendert() { if (!this.einst.an) for (const t of this.tueren) this.setzen(t, 0); this.senden(true); }
  stand() { return this.tueren.map(t => [t.id, this.einst.an ? Math.ceil(this.wert(t)) : -1]); }   // −1 = abgeschaltet
  beitritt(client) { client.send('bar', this.stand()); }
  senden(alle = false) {
    const neu = this.stand().filter(([id, w]) => alle || (this.gesendet.get(id) ?? 0) !== w);
    for (const [id, w] of neu) this.gesendet.set(id, w);
    if (neu.length) this.raum.broadcast('bar', neu);
  }
  melde(sid, text) { this.raum.clientSenden(sid, 'meldung', text); }
  nahe(l) { return naechsteBarrikade(this.tueren, l.x, l.z, l.ebene ?? 0); }

  // Darf diese Figur jetzt an der Tür bauen? → { t } oder { grund }
  pruefen(l) {
    if (!this.einst.an) return { grund: '' };
    const t = this.nahe(l); if (!t) return { grund: '' };
    if (barrSeite(t, l.x, l.z) > 0) return { grund: 'Verbarrikadieren geht nur von innen' };
    if (this.wert(t) >= 100) return { grund: 'Die Barrikade ist schon vollständig' };
    if (!l.inv.zaehle('bretter')) return { grund: 'Du hast keine Bretter' };
    // Im Weg: ein ANDERER, der in der Öffnung steht (er steckte sonst in den Brettern), und Zombies in der Öffnung. Wer selbst nagelt, darf so dicht stehen, wie er will.
    const spieler = [...this.raum.lauf.values()].some(q => q !== l && !(q.ebene > 0) && inOeffnung(t, q.x, q.z));
    // Ist der Zugang zu (Tür oder Fenster geschlossen oder schon vernagelt), stört ein Zombie davor nicht: er ist draußen und bleibt es (0.35.0)
    const dicht = this.wert(t) > 0 || (!t.offen && !t.kaputt), draussen = z => (z.x - t.x) * t.nx + (z.z - t.z) * t.nz >= DRAUSSEN_AB;
    const zombie = z => !z.tot && (z.kletter?.id === t.id || (!(z.ebene > 0) && Math.hypot(z.x - t.x, z.z - t.z) < ZOMBIE_IM_WEG && !(dicht && draussen(z))));
    if (spieler || [...this.raum.zombies.liste.values()].some(zombie)) return { grund: t.fenster ? 'Es steht jemand im Fenster' : 'Es steht jemand in der Tür' };
    return { t };
  }
  // Wer selbst halb in der Öffnung steht, tritt beim Annageln einen kleinen Schritt nach innen: nächster freier Platz vor den Brettern oder null
  zuruecktreten(l, t) {
    const k = this.raum.welt.kollision, quer = (l.x - t.x) * -t.nz + (l.z - t.z) * t.nx;
    for (const tief of [KOERPER_RADIUS + 0.08, 0.55, 0.7]) for (const q of [quer, quer * 0.6, quer * 0.3, 0]) {
      const x = t.x - t.nx * tief - t.nz * q, z = t.z - t.nz * tief + t.nx * q;
      if (!inOeffnung(t, x, z) && !k.blockiert(x, z, KOERPER_RADIUS, 0)) return { x, z };
    }
    return null;
  }
  bauen(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.aufT > 0 || l.aktion || l.fz != null) return false;
    const p = this.pruefen(l); if (!p.t) { if (p.grund) this.melde(sid, p.grund); return false; }
    return aktionStarten(this.raum, sid, 'barrikade', this.einst.dauer, { tuer: p.t.id });
  }
  // Aktion fertig: ein Brett verbrauchen
  gebaut(sid, id) {
    const l = this.raum.lauf.get(sid), p = l && this.pruefen(l);
    if (!p?.t || p.t.id !== id) { if (p?.grund) this.melde(sid, p.grund); return false; }
    const weg = inOeffnung(p.t, l.x, l.z) ? this.zuruecktreten(l, p.t) : undefined;
    if (weg === null) { this.melde(sid, 'Hier ist kein Platz zum Nageln – tritt etwas zur Seite'); return false; }
    if (!l.inv.entferne('bretter', 1)) return false;
    if (weg) { l.x = weg.x; l.z = weg.z; l.queue.length = 0; }
    const t = p.t, vorher = this.wert(t);
    if (!t.offen && !t.kaputt) { this.innen.setzeTuer(t.id, 1); this.raum.tueren.t = 0; }
    this.setzen(t, vorher + this.einst.brett); this.senden();
    this.melde(sid, `Barrikade ${Math.ceil(this.wert(t))} %${vorher ? '' : ' – durch die Lücken kann man schießen'}`);
    laermHoeren([...this.raum.zombies.liste.values()], t.x, t.z, TUER_LAERM, this.raum.zombies.rnd, this.raum.welt.kollision, true, 0, this.raum.zombies);   // Hämmern lockt an
    this.beiBau?.(sid, Math.min(this.einst.brett, 100 - vorher));
    return true;
  }

  klettern(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.aufT > 0 || l.aktion || l.fz != null) return false;
    const t = this.nahe(l); if (!t || !(this.wert(t) > 0 || this.innen.fensterFrei(t))) return false;
    return aktionStarten(this.raum, sid, 'klettern', KLETTER_DAUER, { tuer: t.id, nach: this.ziel(l, t) });
  }
  // Ankunftsort auf der anderen Seite (frei von Wänden und Möbeln) oder null
  ziel(l, t) {
    const s = barrSeite(t, l.x, l.z), k = this.raum.welt.kollision;
    for (const weg of [KLETTER_WEG, 1.4, 0.85, 1.8, 0.65]) for (const quer of [0, 0.35, -0.35, 0.7, -0.7]) {
      const x = t.x - s * t.nx * weg - t.nz * quer, z = t.z - s * t.nz * weg + t.nx * quer;
      if (!k.blockiert(x, z, 0.4, 0)) return { x, z };
    }
    return null;
  }
  drueber(sid, id) {
    const l = this.raum.lauf.get(sid), t = this.tueren.find(q => q.id === id); if (!l || !t || this.nahe(l) !== t) return false;
    const p = this.ziel(l, t); if (!p) return false;
    l.x = p.x; l.z = p.z; l.queue.length = 0;
    return true;
  }

  // Darf dieser Zombie in diesem Tick noch an den Zugang t? Je Zugang richten nur so viele zugleich Schaden an (Fenster weniger); der Brecher kommt immer dran
  platzAn(t, z) {
    const n = this.zahl.get(t.id) ?? 0;
    if (z.rolle !== ROLLE.brecher && n >= (t.fenster ? this.einst.fensterZugleich : this.einst.zugleich)) return false;
    this.zahl.set(t.id, n + 1); return true;
  }
  // Ein Zombie schlägt gegen die Bretter vor dem Zugang t (dt = Länge des Ticks)
  schlag(t, dt, z) {
    if (!this.einst.an || !(this.wert(t) > 0) || Math.hypot(z.x - t.x, z.z - t.z) > SCHLAG_REICH || !this.platzAn(t, z)) return;
    const brecher = z.rolle === ROLLE.brecher;
    const w = Math.max(0, this.wert(t) - dt * this.einst.schaden * (brecher ? this.einst.brecher : 1));
    this.setzen(t, w);
    const u = (this.laermT.get(t.id) ?? 0) - dt;
    if (u <= 0) { this.laermT.set(t.id, 1); this.raum.tueren.schlagTon(t); this.laerm(z, TUER_LAERM); } else this.laermT.set(t.id, u);
    if (!(w > 0)) {
      this.laerm(z, TUER_BRUCH_LAERM); this.senden();
      this.raum.broadcast('meldung', `Die Barrikade am Safehouse ist durchbrochen (${zugangName(t)})!`);
    }
  }
  laerm(z, weite) { laermHoeren([...this.raum.zombies.liste.values()], z.x, z.z, weite, this.raum.zombies.rnd, this.raum.welt.kollision, true, z.ebene ?? 0); }

  schritt(dt) {
    this.zahl.clear();   // gezählt wird je Tick
    if ((this.t -= dt) <= 0) { this.t = SENDE_TAKT; this.senden(); }
  }
}
