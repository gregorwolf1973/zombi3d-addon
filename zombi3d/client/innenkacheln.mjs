// Pläne der begehbaren Häuser je Weltkachel nachladen (0.37.0): welt/innen/index.json (alle Häuser: [Nr, Kachel, Haustür x, z, Safehouse]) kommt beim Start,
// die Pläne selbst (welt/innen/k<Nr>.json, bis 1,4 MB) holt der KachelPlan als Ebene `innen` für die Umgebung der Figur (Innen.ergaenze). Geladene Häuser bleiben
// im Speicher (Türen, Wandlöcher, Barrikaden); bis ein Plan da ist, ist das Haus ein massiver Block (Kollision.polys) und die Haus-Behälter liegen draußen an der Tür.

export class InnenKacheln {
  constructor({ innen, index, basis, behaelterNeu = () => {} }) {
    this.innen = innen; this.index = index; this.basis = basis; this.geladen = new Set(); this.beiNeu = behaelterNeu;
    this.jeKachel = new Map(); for (const h of index.haeuser) this.jeKachel.set(h[1], (this.jeKachel.get(h[1]) ?? 0) + 1);
    this.nrs = new Set(index.haeuser.map(h => h[0]));
    this.lagerKachel = index.haeuser.find(h => h[4])?.[1] ?? null;
  }
  async hole(k) {
    if (!this.jeKachel.has(k) || this.geladen.has(k)) return null;
    const r = await fetch(`${this.basis}innen/k${k}.json`); if (!r.ok) throw new Error(`innen/k${k}.json: HTTP ${r.status}`);
    return r.json();
  }
  einbauen(k, daten) { if (!daten || this.geladen.has(k)) return 0; this.geladen.add(k); return this.innen.ergaenze(daten).length; }
  // Ebene für den KachelPlan (client/spiel.mjs)
  *schritte(k, daten) { if (!daten || this.geladen.has(k)) return true; yield* this.innen.ergaenzeSchritte(daten); this.geladen.add(k); return true; }   // (wird die Kachel mittendrin freigegeben, holt der nächste Lauf nur die fehlenden Häuser)
  get ebene() { return { weich: false, luft: 80, holen: t => this.hole(t.k), bauen: (t, daten) => this.schritte(t.k, daten) }; }
}
