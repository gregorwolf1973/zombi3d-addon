// 0.99.144 Instanz-Netze über die ganze Karte (Schutt …) nur in Sichtweite zeichnen: Ein InstancedMesh zeichnet immer alle Instanzen, auch die hinter dem Nebel.
// `merken` hebt alle Lagen (und Farben) auf; `aktualisieren` schiebt die Instanzen in Reichweite nach vorn und setzt count. Für Netze, die nach dem Bau fest bleiben.
import * as THREE from 'three';

export const sichtweite = scene => (scene.fog?.far ? scene.fog.far * 1.45 + 40 : Infinity);   // wie bei den Fahrzeugen (fahrzeugdarstellung.mjs): Nebelende mit Reserve

export class InstanzSicht {
  constructor() { this.netze = []; this.neu = false; this.auge = { x: 1e9, z: 1e9, w: -1 }; }
  // netz.userData.vonBis = [ab, bis]: nur in diesem Abstand zeichnen (nahe Form und einfache Form desselben Dings)
  merken(netz) {
    if (netz.userData.vonBis) this.stufen = true;
    netz.userData.voll = netz.instanceMatrix.array.slice(); netz.userData.farben = netz.instanceColor ? netz.instanceColor.array.slice() : null; netz.userData.zahl = netz.count;
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.netze.push(netz); this.neu = true;
  }
  leeren() { this.netze = []; }
  weg(menge) { this.netze = this.netze.filter(n => !menge.has(n)); }
  // x, z: Ort des Betrachters; weit: Reichweite in m (Infinity = alles). Rechnet nur neu nach 12 m Weg, bei anderer Reichweite oder neuen Netzen.
  aktualisieren(x, z, weit = Infinity) {
    const a = this.auge; if (!this.netze.length || (!this.neu && a.w === weit && ((weit === Infinity && !this.stufen) || (x - a.x) ** 2 + (z - a.z) ** 2 < 144))) return;
    a.x = x; a.z = z; a.w = weit; this.neu = false; const w2 = weit * weit;
    for (const netz of this.netze) {
      const vb = netz.userData.vonBis, ab2 = vb ? vb[0] * vb[0] : 0, bis2 = vb ? Math.min(w2, vb[1] * vb[1]) : w2, voll = netz.userData.voll, ziel = netz.instanceMatrix.array, f = netz.userData.farben, fz = netz.instanceColor?.array; let k = 0;
      for (let i = 0, n = netz.userData.zahl; i < n; i++) {
        const o = i * 16; if (weit !== Infinity || vb) { const d2 = (voll[o + 12] - x) ** 2 + (voll[o + 14] - z) ** 2; if (d2 > bis2 || d2 < ab2) continue; }
        for (let j = 0; j < 16; j++) ziel[k * 16 + j] = voll[o + j];
        if (f) { fz[k * 3] = f[i * 3]; fz[k * 3 + 1] = f[i * 3 + 1]; fz[k * 3 + 2] = f[i * 3 + 2]; }
        k++;
      }
      netz.count = k; netz.visible = k > 0; netz.instanceMatrix.needsUpdate = true; if (fz) netz.instanceColor.needsUpdate = true;
    }
  }
}
