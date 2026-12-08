// 0.83.0 Zerschossene Fensterscheiben: Die Clients rechnen selbst aus, welche Scheibe ein Schuss durchschlägt (client/scheibenbruch.mjs, Fensterliste der Häuser),
// und melden die Nummern ('fb'). Der Server merkt sie sich, verteilt Neues an die anderen und schickt Beitretenden alle ('fba'). Neustart: alle wieder heil.
export const SCHEIBEN_MAX = 50000, JE_MELDUNG = 40, GANZ = 1 << 24;   // Meldung i + GANZ: Glas ganz herausgefallen (client/scheibenbruch.mjs)

export class Scheiben {
  constructor(raum) { this.raum = raum; this.kaputt = new Map(); }   // Fensternummer → Meldung (mit GANZ)
  melden(client, l) {
    if (!Array.isArray(l)) return;
    const neu = [];
    for (const c of l.slice(0, JE_MELDUNG)) { const i = Number.isInteger(c) && c >= GANZ ? c - GANZ : c; if (Number.isInteger(i) && i >= 0 && i < 1e7 && this.kaputt.size < SCHEIBEN_MAX && !this.kaputt.has(i)) { this.kaputt.set(i, c); neu.push(c); } }
    if (neu.length) this.raum.broadcast('fb', neu, client ? { except: client } : undefined);
  }
  beitritt(client) { if (this.kaputt.size) client.send('fba', [...this.kaputt.values()]); }
  neuStart() { this.kaputt.clear(); this.raum.broadcast('fba', []); }
}
