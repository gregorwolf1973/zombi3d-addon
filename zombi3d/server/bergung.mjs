// 10.12. Bergetrupp (Gregor, Variante A): ist es um einen gefallenen Soldaten von Seite N BERGUNG.ruhe s lang ruhig, gehen zwei Soldaten zu ihm, knien
// BERGUNG.dauer s neben ihm, dann verschwindet die Leiche und am nächsten Straßenrand liegt ein Leichensack (höchstens BERGUNG.max, Nachricht 'sack').
// Nur Gefecht; Verwaltung „Feind birgt seine Toten“ (truppen.bergen). Das Gehen und Knien selbst macht server/gegner_ki.mjs (z.bergen).
// 13.12. Gregor: „Das mit den Leichensäcken möchte ich auch bei der BW“ – ebenso für gefallene Soldaten der Bundeswehr (Helfer: Soldaten der Bundeswehr,
// Ruhe: kein Feind von Seite N in der Nähe). Spieler, die einen Trupp führen lassen (begleit), bleiben bei ihm.
import { fahrNetz, naechsterKnoten } from './strassennetz.mjs';
import { leichenBleiben, LEICHEN_DAUER } from './leichen.mjs';

export const BERGUNG = { takt: 2, ruhe: 30, feind: 40, helfer: 80, dauer: 6, frist: 60, max: 40, strasse: 60, abstand: 1.1, stapelNah: 25 };   // 13.12. Gregor: früher bergen (vorher Ruhe 60 s, Feind 60 m, Helfer 45 m)
// 13.12. Gregor: Säcke werden gestapelt – unten 3, darauf 2, oben 1 (Platz im Stapel: quer zur Sacklänge versetzt, Lage)
export const STAPEL = [[-0.84, 0], [0, 0], [0.84, 0], [-0.42, 1], [0.42, 1], [0, 2]];   // Sack 0,88 m breit, 2 m lang (client/modelle/leichensack.glb)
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
    const liste = [...this.raum.zombies.liste.values()], feinde = { n: this.feinde(liste, true), bw: this.feinde(liste, false) };
    for (const q of liste) {
      if (!q.tot || !q.soldat || q.gefangen || q.ebene || q.geborgen || this.raum.welt.innen?.hausAn?.(q.x, q.z) >= 0) continue;
      const n = q.seite === 'n';
      q.ruhig = feinde[n ? 'n' : 'bw'].some(f => abst(f, q) < BERGUNG.feind) ? 0 : (q.ruhig ?? 0) + BERGUNG.takt;
      if (q.ruhig < BERGUNG.ruhe) continue;
      const helfer = liste.filter(h => this.frei(h, n) && abst(h, q) < BERGUNG.helfer).sort((a, b) => abst(a, q) - abst(b, q)).slice(0, 2);
      if (helfer.length < 2) continue;
      q.geborgen = true; q.leicheT = Math.max(q.leicheT, BERGUNG.frist);   // die Leiche bleibt, bis der Trupp da war
      const a = { leiche: q, helfer, t: 0, bis: this.zeit + BERGUNG.frist };
      for (const h of helfer) h.bergen = q;
      this.auftraege.push(a);
    }
  }
  frei(h, n = true) { return h.soldat && !h.tot && !h.gefangen && (h.seite === 'n') === n && !(h.trupp?.begleit) && !h.ebene && !h.bergen && !h.stellung && !h.streife && !h.reiter && !h.kletter && !h.hingelegt && !(h.s?.druck > 0); }
  // alles, was die Ruhe stört: für Tote von Seite N (n = true) Spieler, Bots und Soldaten der Bundeswehr, für Tote der Bundeswehr die von Seite N
  feinde(liste, n = true) {
    const aus = [...this.raum.lauf.values()].filter(p => !p.tot && ((p.seite ?? 'bw') !== 'n') === n);
    for (const q of liste) if (q.soldat && !q.tot && !q.gefangen && (q.seite !== 'n') === n) aus.push(q);
    return aus;
  }
  freigeben(a) { for (const h of a.helfer) if (h.bergen === a.leiche) h.bergen = null; }
  abbrechen(a) { this.freigeben(a); a.leiche.geborgen = false; a.leiche.ruhig = 0; this.auftraege.splice(this.auftraege.indexOf(a), 1); }
  arbeiten(a, dt) {
    const q = a.leiche, liste = this.raum.zombies.liste;
    if (liste.get(q.id) !== q) { this.freigeben(a); this.auftraege.splice(this.auftraege.indexOf(a), 1); return; }   // Leiche inzwischen weg
    const da = a.helfer.filter(h => !h.tot && liste.get(h.id) === h && h.bergen === q);
    if (!da.length || this.zeit > a.bis || da.some(h => h.s.druck > 0) || this.feinde([...liste.values()], q.seite === 'n').some(f => abst(f, q) < BERGUNG.feind)) return this.abbrechen(a);
    if (!da.some(h => abst(h, q) <= 1.4)) return;
    if ((a.t += dt) < BERGUNG.dauer) return;
    liste.delete(q.id); this.freigeben(a); this.auftraege.splice(this.auftraege.indexOf(a), 1);
    this.ablegen(q);
  }
  // Stapel: ein angefangener in der Nähe (BERGUNG.stapelNah m; 13.12. nur Säcke derselben Seite, s.bw), sonst ein neuer am nächsten Straßenrand (auf der Seite des Toten), sonst am Fundort
  stapel(q) {
    const zahl = new Map(); for (const s of this.saecke) zahl.set(s.st, (zahl.get(s.st) ?? 0) + 1);
    let best = null; for (const s of this.saecke) { const m = { x: s.mx, z: s.mz }; if (zahl.get(s.st) < STAPEL.length && (s.bw ?? false) === (q.seite === 'bw') && abst(m, q) < BERGUNG.stapelNah && (!best || abst(m, q) < abst({ x: best.mx, z: best.mz }, q))) best = s; }
    return best;
  }
  platz(q) {
    const b = this.stapel(q);
    if (b) { const belegt = new Set(this.saecke.filter(s => s.st === b.st).map(s => s.n)); return this.fach({ x: b.mx, z: b.mz, w: b.w }, b.st, STAPEL.findIndex((_, i) => !belegt.has(i))); }
    this.stNr = (this.stNr ?? 0) + 1; return this.fach(this.grund(q), this.stNr, 0);
  }
  // Sack Nummer n im Stapel st mit der Mitte c (Sacklänge in Richtung w, quer dazu versetzt)
  fach(c, st, n) { const [quer, lage] = STAPEL[n], px = Math.cos(c.w), pz = -Math.sin(c.w); return { x: c.x + px * quer, z: c.z + pz * quer, w: c.w, st, n, lage, mx: c.x, mz: c.z }; }
  // Grundplatz eines neuen Stapels (Mitte): nächster Straßenrand, 2,6 m breit frei, nicht in einem anderen Stapel
  grund(q) {
    const k = this.raum.welt.kollision, netz = fahrNetz(this.raum.welt), n = naechsterKnoten(netz, q.x, q.z);
    const frei = p => { const cx = Math.cos(p.w), cz = -Math.sin(p.w); return [-0.9, 0, 0.9].every(o => !k.blockiert(p.x + cx * o, p.z + cz * o, 0.5)) && !this.saecke.some(s => abst({ x: s.mx, z: s.mz }, p) < 3.2); };
    if (n && n.nach.size && abst(n, q) <= BERGUNG.strasse) {
      const m = netz.knoten[n.nach.keys().next().value], l = abst(m, n) || 1, ux = (m.x - n.x) / l, uz = (m.z - n.z) / l;
      const s = (q.x - n.x) * -uz + (q.z - n.z) * ux >= 0 ? 1 : -1, r = n.b / 2 + 1.5;   // Stapelmitte 1,5 m neben der Fahrbahn (der Stapel ist 2,6 m breit)
      for (let i = 0; i < 12; i++) {
        const v = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 2.4;   // entlang der Straße (Sacklänge 2 m)
        for (const seite of [s, -s]) { const p = { x: n.x - uz * r * seite + ux * v, z: n.z + ux * r * seite + uz * v, w: Math.atan2(ux, uz) }; if (frei(p)) return p; }
      }
    }
    return { x: q.x, z: q.z, w: q.blick ?? 0 };
  }
  ablegen(q) {
    const s = this.platz(q); if (q.seite === 'bw') s.bw = true; this.saecke.push(s);
    if (this.saecke.length > (leichenBleiben(this.raum.einst) ? LEICHEN_DAUER.saecke : BERGUNG.max)) {   // 20.12. Geretsried/Königsdorf: bis 300 Säcke, dauerhaft   // zu viele: der oberste Sack des ältesten Stapels verschwindet (nie einer, auf dem noch einer liegt)
      const st = Math.min(...this.saecke.map(s => s.st)), alt = this.saecke.filter(s => s.st === st).sort((a, b) => b.n - a.n)[0];
      this.saecke.splice(this.saecke.indexOf(alt), 1);
    }
    this.senden();
  }

  nachricht() { return this.saecke.map(s => [Math.round(s.x * 100), Math.round(s.z * 100), Math.round(s.w * 100), s.lage ?? 0]); }   // 4. Wert: Lage im Stapel (0 unten)
  senden() { this.raum.broadcast?.('sack', this.nachricht()); }
  beitritt(client) { if (this.saecke.length) client.send('sack', this.nachricht()); }
}
