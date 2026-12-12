// 10.12. Bergetrupp (Gregor, Variante A): ist es um einen gefallenen Soldaten von Seite N BERGUNG.ruhe s lang ruhig, gehen zwei Soldaten zu ihm, knien
// BERGUNG.dauer s neben ihm, dann verschwindet die Leiche und am nächsten Straßenrand liegt ein Leichensack (höchstens BERGUNG.max, Nachricht 'sack').
// Nur Gefecht; Verwaltung „Feind birgt seine Toten“ (truppen.bergen). Das Gehen und Knien selbst macht server/gegner_ki.mjs (z.bergen).
import { fahrNetz, naechsterKnoten } from './strassennetz.mjs';

export const BERGUNG = { takt: 2, ruhe: 60, feind: 60, helfer: 45, dauer: 6, frist: 60, max: 40, strasse: 60, abstand: 1.1 };
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class BergungSystem {
  constructor(raum) { this.raum = raum; this.saecke = []; this.auftraege = []; this.t = 0; this.zeit = 0; }
  get an() { return this.raum.einst.spielart === 'gefecht' && this.raum.einst.truppen?.bergen !== false; }
  neuStart() { for (const a of this.auftraege) this.freigeben(a); this.auftraege = []; this.saecke = []; this.senden(); }

  schritt(dt) {
    if (!this.an) return;
    this.zeit += dt;
    for (const a of [...this.auftraege]) this.arbeiten(a, dt);
    if ((this.t -= dt) > 0) return; this.t = BERGUNG.takt;
    const liste = [...this.raum.zombies.liste.values()], feinde = this.feinde(liste);
    for (const q of liste) {
      if (!q.tot || !q.soldat || q.seite !== 'n' || q.ebene || q.geborgen || this.raum.welt.innen?.hausAn?.(q.x, q.z) >= 0) continue;
      q.ruhig = feinde.some(f => abst(f, q) < BERGUNG.feind) ? 0 : (q.ruhig ?? 0) + BERGUNG.takt;
      if (q.ruhig < BERGUNG.ruhe) continue;
      const helfer = liste.filter(h => this.frei(h) && abst(h, q) < BERGUNG.helfer).sort((a, b) => abst(a, q) - abst(b, q)).slice(0, 2);
      if (helfer.length < 2) continue;
      q.geborgen = true; q.leicheT = Math.max(q.leicheT, BERGUNG.frist);   // die Leiche bleibt, bis der Trupp da war
      const a = { leiche: q, helfer, t: 0, bis: this.zeit + BERGUNG.frist };
      for (const h of helfer) h.bergen = q;
      this.auftraege.push(a);
    }
  }
  frei(h) { return h.soldat && !h.tot && !h.gefangen && h.seite === 'n' && !h.ebene && !h.bergen && !h.stellung && !h.streife && !h.reiter && !h.kletter && !h.hingelegt && !(h.s?.druck > 0); }
  // alles, was die Ruhe stört: Spieler und Bots der Bundeswehr, ihre Soldaten
  feinde(liste) {
    const aus = [...this.raum.lauf.values()].filter(p => !p.tot && (p.seite ?? 'bw') !== 'n');
    for (const q of liste) if (q.soldat && !q.tot && !q.gefangen && q.seite !== 'n') aus.push(q);
    return aus;
  }
  freigeben(a) { for (const h of a.helfer) if (h.bergen === a.leiche) h.bergen = null; }
  abbrechen(a) { this.freigeben(a); a.leiche.geborgen = false; a.leiche.ruhig = 0; this.auftraege.splice(this.auftraege.indexOf(a), 1); }
  arbeiten(a, dt) {
    const q = a.leiche, liste = this.raum.zombies.liste;
    if (liste.get(q.id) !== q) { this.freigeben(a); this.auftraege.splice(this.auftraege.indexOf(a), 1); return; }   // Leiche inzwischen weg
    const da = a.helfer.filter(h => !h.tot && liste.get(h.id) === h && h.bergen === q);
    if (!da.length || this.zeit > a.bis || da.some(h => h.s.druck > 0) || this.feinde([...liste.values()]).some(f => abst(f, q) < BERGUNG.feind)) return this.abbrechen(a);
    if (!da.some(h => abst(h, q) <= 1.4)) return;
    if ((a.t += dt) < BERGUNG.dauer) return;
    liste.delete(q.id); this.freigeben(a); this.auftraege.splice(this.auftraege.indexOf(a), 1);
    this.ablegen(q);
  }
  // nächster Straßenrand (auf der Seite des Toten), sonst am Fundort; nie zwei Säcke ineinander
  platz(q) {
    const k = this.raum.welt.kollision, netz = fahrNetz(this.raum.welt), n = naechsterKnoten(netz, q.x, q.z);
    const frei = p => !k.blockiert(p.x, p.z, 0.4) && !this.saecke.some(s => abst(s, p) < BERGUNG.abstand);
    if (n && n.nach.size && abst(n, q) <= BERGUNG.strasse) {
      const m = netz.knoten[n.nach.keys().next().value], l = abst(m, n) || 1, ux = (m.x - n.x) / l, uz = (m.z - n.z) / l;
      const s = (q.x - n.x) * -uz + (q.z - n.z) * ux >= 0 ? 1 : -1, r = n.b / 2 + 0.6;
      for (let i = 0; i < 12; i++) {
        const v = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * BERGUNG.abstand * 1.1;
        for (const seite of [s, -s]) { const p = { x: n.x - uz * r * seite + ux * v, z: n.z + ux * r * seite + uz * v, w: Math.atan2(ux, uz) }; if (frei(p)) return p; }
      }
    }
    return { x: q.x, z: q.z, w: q.blick ?? 0 };
  }
  ablegen(q) {
    this.saecke.push(this.platz(q));
    if (this.saecke.length > BERGUNG.max) this.saecke.shift();
    this.senden();
  }

  nachricht() { return this.saecke.map(s => [Math.round(s.x * 100), Math.round(s.z * 100), Math.round(s.w * 100)]); }
  senden() { this.raum.broadcast?.('sack', this.nachricht()); }
  beitritt(client) { if (this.saecke.length) client.send('sack', this.nachricht()); }
}
