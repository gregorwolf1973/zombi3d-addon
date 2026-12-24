// Taschenlampe: feste Zahl vorab angelegter Scheinwerfer (kein Neuübersetzen der Shader beim Ein-/Ausschalten).
// Slot 0 = eigener Spieler (bzw. Scheinwerfer des eigenen Fahrzeugs), 1..3 = die nächsten Mitspieler mit eingeschalteter Lampe (Flag Bit 2). Gerichtet nach `blick`, leicht nach unten geneigt.
// E13: ohne sichtbaren Lichtkegel (er störte, in der Ego-Sicht lag er als blasse Säule mitten im Bild) – man sieht nur, was die Lampe beleuchtet.
import * as THREE from 'three';

const SLOTS = 4;
// flacher Abfall mit der Entfernung: vor den Füßen nicht grell weiß (früher Stärke 220, Abfall 1,2 → in 3 m rund sechsfach überbelichtet), in 15–20 m noch gut sichtbar
export const LAMPE = { farbe: 0xfff0cc, staerke: 22, abfall: 0.5, reichweite: 34, winkel: 0.66, rand: 0.9, vor: 0.45 };   // vor: Lichtquelle so weit vor dem Körper, sonst strahlt sie die eigene Figur weiß an   // 0.40.0: breiterer Kegel (0,42 → 0,66 rad), weicherer Rand, Stärke 17 → 22 gegen das Abdunkeln der Mitte

export const IM_HAUS = 6;   // 23.12. Gregor: „nachts in den Häusern viel zu hell“ – im Zimmer (Wände in 2–5 m) nur diese Stärke, sonst alles weiß überstrahlt
export const ROT = { farbe: 0xff1a0a, staerke: 2.5, reichweite: 12, winkel: 0.6, vor: 0.8 };            // 13.12. Gregor: rote Taschenlampe des Truppführers „mit wenig Helligkeit“
export const ROT_INNEN = { farbe: 0xff1a0a, staerke: 6, reichweite: 9, winkel: 1.1, vor: 0 };      // rotes Innenlicht im Schützenpanzer bei offener Heckklappe (Absitzen)
export class Lampen {
  constructor(scene) {
    this.slots = [];
    for (let i = 0; i < SLOTS; i++) {
      const licht = new THREE.SpotLight(LAMPE.farbe, 0, LAMPE.reichweite, LAMPE.winkel, LAMPE.rand, LAMPE.abfall); licht.castShadow = false;
      scene.add(licht, licht.target); this.slots.push({ licht });
    }
  }
  // an = false → aus. pos {x, y, z} Handposition, blick = Blickwinkel (Vorwärts = (sin b, cos b)), neigung = Blick nach unten (rad)
  // innen: 0 = draußen … 1 = im Zimmer (große Hallen dazwischen)
  // 13.12. rot (Gefecht: Truppführer, Innenraum des Schützenpanzers): ROT statt LAMPE; Farbe und Reichweite ändern den Shader nicht
  setzen(i, an, pos, blick, neigung = 0.1, art = LAMPE, innen = 0) {
    const s = this.slots[i]; if (!s) return;
    s.licht.intensity = an ? (art === LAMPE ? art.staerke + (IM_HAUS - art.staerke) * innen : art.staerke) : 0; if (!an) return;
    if (s.art !== art) { s.art = art; s.licht.color.setHex(art.farbe); s.licht.distance = art.reichweite; s.licht.angle = art.winkel; }
    const dx = Math.sin(blick) * Math.cos(neigung), dy = -Math.sin(neigung), dz = Math.cos(blick) * Math.cos(neigung);
    const x = pos.x + Math.sin(blick) * (art.vor ?? LAMPE.vor), z = pos.z + Math.cos(blick) * (art.vor ?? LAMPE.vor);
    s.licht.position.set(x, pos.y, z); s.licht.target.position.set(x + dx * 10, pos.y + dy * 10, z + dz * 10); s.licht.target.updateMatrixWorld();
  }
}
