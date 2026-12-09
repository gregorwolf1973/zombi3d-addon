// 0.99.42 Paket A (Gregor): Schmerz- und Sterbelaute der Soldaten, Stöhnen der Verwundeten am Boden. Die Dateien wechseln reihum
// (gemeinsam/toene.mjs SCHMERZ: getroffen H2/H14, Tod S3/S5/T24, verwundet H54); Soldatinnen klingen etwas höher.
import { SCHMERZ } from '../gemeinsam/toene.mjs';

export const SCHMERZ_LAUT = { weite: 70, frau: 1.22, verletztPause: 2, verletztDauer: 2, verletztWeite: 40 };   // m; Tonhöhe; s Pause nach dem Stöhnen, Länge der Aufnahme; m

export class SchmerzLaute {
  // ton: () => Ton (oder null, solange er fehlt)
  constructor(ton) { this.ton = ton; this.nr = { treffer: 0, tod: 0 }; this.stoehnen = new Map(); }
  // reihum die nächste Datei einer Art
  naechste(art) { const l = SCHMERZ[art]; return l[this.nr[art]++ % l.length]; }
  // ein Soldat wechselt die Bewegung: von → nach ('treffer' getroffen, 'boden' gefallen); p = [x, y, z], ab = Abstand zur Kamera
  soldat(von, nach, p, ab, frau = false) {
    if (!von || von === nach || ab > SCHMERZ_LAUT.weite) return null;
    const art = nach === 'treffer' ? 'treffer' : nach === 'boden' && von !== 'boden' ? 'tod' : null; if (!art) return null;
    const datei = this.naechste(art), rate = (frau ? SCHMERZ_LAUT.frau : 1) * (0.95 + Math.random() * 0.1);
    this.ton()?.spiele(art === 'tod' ? 'soldatTod' : 'soldatTreffer', p, 1, rate, { datei });
    return datei;
  }
  // je Bild: Verwundete am Boden (Liste { id, x, y, z }) stöhnen, jeder für sich alle Aufnahmelänge + 2 s
  verletzte(liste, hoerer, dt) {
    const da = new Set();
    for (const f of liste) {
      da.add(f.id); if (Math.hypot(f.x - hoerer.x, f.z - hoerer.z) > SCHMERZ_LAUT.verletztWeite) continue;
      const t = (this.stoehnen.get(f.id) ?? Math.random() * 1.5) - dt;   // der erste Laut leicht versetzt (nicht alle gleichzeitig)
      if (t > 0) { this.stoehnen.set(f.id, t); continue; }
      this.ton()?.spiele('verletzt', [f.x, (f.y ?? 0) + 0.3, f.z], 1, 0.95 + Math.random() * 0.1, { datei: SCHMERZ.verletzt[0] });
      this.stoehnen.set(f.id, SCHMERZ_LAUT.verletztDauer + SCHMERZ_LAUT.verletztPause);
    }
    for (const id of this.stoehnen.keys()) if (!da.has(id)) this.stoehnen.delete(id);
  }
}
