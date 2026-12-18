// 16.12.2026 Gregor: Autos, deren Türen und Kofferraum aufgehen. Knoten tuer_vl/vr/hl/hr und kofferraum im Modell (tools/tuerautos_bauen.mjs), Ursprung am Scharnier, userData.auf = [Achse, Winkel].
// Drei Fälle: Beim Durchsuchen schwingt der Kofferraum auf und wieder zu, beim Ein- und Aussteigen die passende Tür (Nachricht 'at' des Servers: alle sehen dasselbe), und manche
// verlassenen Autos stehen von Anfang an offen da (a.offen, gemeinsam/zusatzautos_daten.mjs). Geparkte Autos sind Instanzen: wer gerade schwingt, bekommt für diese Zeit ein eigenes Objekt
// (FahrzeugDarstellung.tuer), danach steht wieder die Instanz. Offene Türen sind keine Deckung und kein Hindernis. Autoarten ohne diese Knoten bleiben, wie sie sind.
import { TUEREN } from '../gemeinsam/zusatzautos.mjs';
export const SCHWUNG_AUF = 0.55, SCHWUNG_ZU = 0.4, WEIT = 90;   // s; m: weiter weg lohnt die Bewegung nicht
const weich = t => t * t * (3 - 2 * t);
// Türknoten eines Modells: [{ n, bit, achse, winkel }] (leer: keine)
export const tuerKnoten = m => { const aus = []; m.traverse(n => { const i = TUEREN.indexOf(n.name); if (i >= 0 && Array.isArray(n.userData.auf)) aus.push({ n, bit: 1 << i, achse: n.userData.auf[0], winkel: n.userData.auf[1] }); }); return aus; };
export const tuerenStellen = (knoten, bits) => { for (const k of knoten) k.n.rotation[k.achse] = bits & k.bit ? k.winkel : 0; };

export class TuerSchwung {
  // modell: Klon; grund: dauerhaft offene Türen (Bits)
  constructor(modell, grund = 0) { this.knoten = tuerKnoten(modell).map(k => ({ ...k, t: grund & k.bit ? 1 : 0, bis: 0 })); this.grund = grund; this.stellen(); }
  get kann() { return this.knoten.length > 0; }
  auf(bits, dauer, jetzt) { for (const k of this.knoten) if (bits & k.bit) k.bis = Math.max(k.bis, jetzt + dauer); }
  stellen() { for (const k of this.knoten) k.n.rotation[k.achse] = k.winkel * weich(k.t); }
  // jetzt in s; → 0 ruht in der Grundstellung, 1 bewegt sich oder steht vorübergehend offen; ruft zu(bit) beim Zufallen
  schritt(dt, jetzt, zu = null) {
    let los = 0;
    for (const k of this.knoten) {
      const soll = jetzt < k.bis || this.grund & k.bit ? 1 : 0, vor = k.t; if (jetzt < k.bis) los = 1;
      if (k.t === soll) continue; los = 1;
      k.t = soll ? Math.min(1, k.t + dt / SCHWUNG_AUF) : Math.max(0, k.t - dt / SCHWUNG_ZU); k.n.rotation[k.achse] = k.winkel * weich(k.t);
      if (!soll && !k.t && vor) zu?.(k.bit);
    }
    return los;
  }
}
