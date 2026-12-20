// 13.12. Paket C3: Koffer und Reisetaschen neben schräg abgestellten Autos (Lage: gemeinsam/strassenchaos.mjs koffer). Einfache Quader in Farbe,
// ein Netz für alle; rein sichtbar (kein Hindernis, nicht durchsuchbar).
import * as THREE from 'three';
import { Bau } from './strassenausstattung.mjs';
import { koffer } from '../gemeinsam/strassenchaos.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const FARBEN = [[0.12, 0.13, 0.15], [0.45, 0.08, 0.1], [0.1, 0.22, 0.42], [0.55, 0.42, 0.28], [0.2, 0.3, 0.18], [0.6, 0.6, 0.62]];
const GRIFF = [0.06, 0.06, 0.06];

export class KofferDarstellung {
  constructor({ scene, daten }) {
    this.netz = null; const liste = koffer(daten.autos); if (!liste.length) return;
    const bau = new Bau(true), y0 = (x, z) => daten.gelaende.hoeheAn(x, z, 0);
    for (const k of liste) {
      const f = FARBEN[k.f % FARBEN.length], y = y0(k.x, k.z), s = Math.sin(k.w), c = Math.cos(k.w);
      if (k.art === 0) {   // Rollkoffer stehend: 0,42 × 0,62 × 0,26, Teleskopgriff
        bau.quader(k.x, y + 0.33, k.z, k.w, 0.42, 0.62, 0.26, f);
        bau.quader(k.x, y + 0.72, k.z, k.w, 0.24, 0.03, 0.03, GRIFF); for (const e of [-1, 1]) bau.quader(k.x + c * e * 0.11, y + 0.68, k.z - s * e * 0.11, k.w, 0.02, 0.1, 0.02, GRIFF);
        for (const e of [-1, 1]) bau.quader(k.x + c * e * 0.17 - s * 0.1, y + 0.02, k.z - s * e * 0.17 - c * 0.1, k.w, 0.05, 0.05, 0.05, GRIFF);   // Rollen
      } else if (k.art === 1) {   // Koffer umgekippt
        bau.quader(k.x, y + 0.14, k.z, k.w, 0.42, 0.26, 0.62, f); bau.quader(k.x, y + 0.28, k.z, k.w, 0.14, 0.02, 0.04, GRIFF);
      } else {   // Reisetasche: weicher, flach, mit Riemen
        bau.quader(k.x, y + 0.14, k.z, k.w, 0.55, 0.27, 0.3, f); bau.quader(k.x, y + 0.29, k.z, k.w, 0.04, 0.03, 0.32, GRIFF);
        bau.quader(k.x + c * 0.15, y + 0.29, k.z - s * 0.15, k.w, 0.04, 0.03, 0.32, GRIFF);
      }
    }
    const mat = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), SP.auto, 0.6, 0.6);
    this.netz = new THREE.Mesh(bau.geometrie(), mat); this.netz.name = 'koffer'; this.netz.castShadow = true; this.netz.receiveShadow = true; scene.add(this.netz);
  }
}
