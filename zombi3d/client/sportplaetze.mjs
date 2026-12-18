// 16.12.2026 Sportplätze: Beläge und Linien (Lage: gemeinsam/sportplaetze.mjs, Muster: client/belag.mjs). Zäune, Netze, Tore, Bänke, Masten: client/zaeune.mjs → client/sportdinge.mjs
import { belagZeichnen } from './belag.mjs';
import { spDa, spDaten } from '../gemeinsam/sportplaetze.mjs';
export class Sportplaetze {
  constructor({ scene, daten }) {
    this.netze = []; if (!spDa(daten.hausInfo)) return;
    // Linien liegen höher als Flächen; Laufbahn und Hartplatz über dem Rasen
    for (const b of spDaten().boden) { const n = belagZeichnen(scene, { ...b, gelaende: daten.gelaende, meta: daten.meta, heben: b.art === 'linie' ? 0.03 : b.art === 'rasen' ? 0.012 : 0.02 }); n.material = n.material; n.renderOrder = b.art === 'linie' ? 2 : b.art === 'rasen' ? 0 : 1; this.netze.push(n); }
  }
}
