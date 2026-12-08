// Taschenlampe: feste Zahl vorab angelegter Scheinwerfer (kein Neuübersetzen der Shader beim Ein-/Ausschalten).
// Slot 0 = eigener Spieler (bzw. Scheinwerfer des eigenen Fahrzeugs), 1..3 = die nächsten Mitspieler mit eingeschalteter Lampe (Flag Bit 2). Gerichtet nach `blick`, leicht nach unten geneigt.
// E13: ohne sichtbaren Lichtkegel (er störte, in der Ego-Sicht lag er als blasse Säule mitten im Bild) – man sieht nur, was die Lampe beleuchtet.
import * as THREE from 'three';

const SLOTS = 4;
// flacher Abfall mit der Entfernung: vor den Füßen nicht grell weiß (früher Stärke 220, Abfall 1,2 → in 3 m rund sechsfach überbelichtet), in 15–20 m noch gut sichtbar
export const LAMPE = { farbe: 0xfff0cc, staerke: 22, abfall: 0.5, reichweite: 34, winkel: 0.66, rand: 0.9, vor: 0.45 };   // vor: Lichtquelle so weit vor dem Körper, sonst strahlt sie die eigene Figur weiß an   // 0.40.0: breiterer Kegel (0,42 → 0,66 rad), weicherer Rand, Stärke 17 → 22 gegen das Abdunkeln der Mitte

export class Lampen {
  constructor(scene) {
    this.slots = [];
    for (let i = 0; i < SLOTS; i++) {
      const licht = new THREE.SpotLight(LAMPE.farbe, 0, LAMPE.reichweite, LAMPE.winkel, LAMPE.rand, LAMPE.abfall); licht.castShadow = false;
      scene.add(licht, licht.target); this.slots.push({ licht });
    }
  }
  // an = false → aus. pos {x, y, z} Handposition, blick = Blickwinkel (Vorwärts = (sin b, cos b)), neigung = Blick nach unten (rad)
  setzen(i, an, pos, blick, neigung = 0.1) {
    const s = this.slots[i]; if (!s) return;
    s.licht.intensity = an ? LAMPE.staerke : 0; if (!an) return;
    const dx = Math.sin(blick) * Math.cos(neigung), dy = -Math.sin(neigung), dz = Math.cos(blick) * Math.cos(neigung);
    const x = pos.x + Math.sin(blick) * LAMPE.vor, z = pos.z + Math.cos(blick) * LAMPE.vor;
    s.licht.position.set(x, pos.y, z); s.licht.target.position.set(x + dx * 10, pos.y + dy * 10, z + dz * 10); s.licht.target.updateMatrixWorld();
  }
}
