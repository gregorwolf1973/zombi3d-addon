// 0.83.0 Zerschossene Fensterscheiben: Die Clients rechnen selbst aus, welche Scheibe ein Schuss durchschlägt (client/scheibenbruch.mjs, Fensterliste der Häuser),
// und melden die Nummern ('fb'). Der Server merkt sie sich, verteilt Neues an die anderen und schickt Beitretenden alle ('fba'). Neustart: alle wieder heil.
export const SCHEIBEN_MAX = 50000, JE_MELDUNG = 40, GANZ = 1 << 24;   // Meldung i + GANZ × Zustand (client/scheibenbruch.mjs zustandCode): Art (0 Einschüsse, 1 ganz heraus, 2 eingestürzt, 3 frei) + Löcher

export class Scheiben {
  constructor(raum) { this.raum = raum; this.kaputt = new Map(); }   // Fensternummer → letzte Meldung (ganzer Zustand der Scheibe)
  // 0.99.251: Einschüsse dürfen nachkommen (bis die Scheibe offen ist), jede Meldung trägt den ganzen Zustand
  melden(client, l) {
    if (!Array.isArray(l)) return;
    const neu = [];
    for (const c of l.slice(0, JE_MELDUNG)) {
      if (!Number.isSafeInteger(c) || c < 0 || c >= GANZ * 2 ** 26) continue;
      const i = c % GANZ, alt = this.kaputt.get(i); if (i >= 1e7) continue;
      const art = Math.floor(c / GANZ) % 4, altArt = Math.floor((alt ?? 0) / GANZ) % 4;
      if (alt === undefined ? this.kaputt.size >= SCHEIBEN_MAX : alt === c || (altArt !== 0 && !(art === 3 && altArt !== 3))) continue;   // offen bleibt offen; 24.12. Art 3 (Zeitung/Bretter davor auch weg) darf noch dazukommen
      this.kaputt.set(i, c); neu.push(c);
    }
    if (neu.length) this.raum.broadcast('fb', neu, client ? { except: client } : undefined);
  }
  beitritt(client) { if (this.kaputt.size) client.send('fba', [...this.kaputt.values()]); }
  neuStart() { this.kaputt.clear(); this.raum.broadcast('fba', []); }
}
