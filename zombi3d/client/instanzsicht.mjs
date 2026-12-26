// 0.99.144 Instanz-Netze über die ganze Karte (Schutt …) nur in Sichtweite zeichnen: Ein InstancedMesh zeichnet immer alle Instanzen, auch die hinter dem Nebel.
// `merken` hebt alle Lagen (und Farben) auf; `aktualisieren` schiebt die Instanzen in Reichweite nach vorn und setzt count. Für Netze, die nach dem Bau fest bleiben.
import * as THREE from 'three';
import { feldAn, feldNr, feldAbstand, feldStufe, feldMerken } from './schattenfeld.mjs';

export const sichtweite = scene => (scene.fog?.far ? scene.fog.far * 1.45 + 40 : Infinity);   // wie bei den Fahrzeugen (fahrzeugdarstellung.mjs): Nebelende mit Reserve

// 23.12. Je Instanz das Maß im Bild (m): Wurzel aus den zwei größten Kanten, samt Größe der Instanz. Ein Balken 3 × 0,2 m zählt also wie 0,8 m – lang, aber dünn.
export const WINZIG_PX = 2.2;   // Bildpunkte: kleiner sieht man das Stück nicht mehr
const NAH_IMMER = 25;           // m: darunter wird nie weggelassen
export function stueckMasse(netz) {
  let skala = 0; const g = netz.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, kx = b.max.x - b.min.x, ky = b.max.y - b.min.y, kz = b.max.z - b.min.z, m = netz.instanceMatrix.array, aus = new Float32Array(netz.count);
  for (let i = 0; i < aus.length; i++) {
    const o = i * 16, sx = Math.hypot(m[o], m[o + 1], m[o + 2]), sy = Math.hypot(m[o + 4], m[o + 5], m[o + 6]), sz = Math.hypot(m[o + 8], m[o + 9], m[o + 10]), x = kx * sx, y = ky * sy, z = kz * sz, klein = Math.min(x, y, z);
    aus[i] = Math.sqrt(klein > 0 ? x * y * z / klein : Math.max(x * y, y * z, x * z)); skala = Math.max(skala, sx, sy, sz);
  }
  netz.userData.skala = skala; return aus;
}
// Bildpunkte je Meter in 1 m Abstand (Zielfernrohr, Fernglas: entsprechend mehr); in Stufen von 25 % aufgerundet, damit Zoomfahrten nicht in jedem Bild neu sortieren
export const bildFaktor = (kamera, hoehe) => Math.pow(1.25, Math.ceil(Math.log(Math.max(1, kamera.projectionMatrix.elements[5] * hoehe / 2)) / Math.log(1.25)));
// Quadrat der Entfernung, ab der ein Stück mit Maß `mass` weniger als WINZIG_PX groß ist
export const reichweite2 = (mass, faktor) => { const d = Math.max(NAH_IMMER, mass * faktor / WINZIG_PX); return d * d; };

const FELD_LUFT = 15;   // m: neu geordnet wird nach 12 m Weg, bis dahin stimmen die Zahlen je Schattenkarte
const kugel = g => { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.center.length() + g.boundingSphere.radius; };

export class InstanzSicht {
  constructor() { this.netze = []; this.neu = false; this.auge = { x: 1e9, z: 1e9, w: -1 }; }
  // netz.userData.attribute = ['aVar', …]: weitere Werte je Instanz, die beim Umsortieren mitwandern (24.12.: vorher blieben sie stehen, die Zeitungen wechselten beim Laufen das Motiv)
  // netz.userData.vonBis = [ab, bis]: nur in diesem Abstand zeichnen (nahe Form und einfache Form desselben Dings)
  merken(netz) {
    if (netz.userData.vonBis) this.stufen = true;
    netz.userData.voll = netz.instanceMatrix.array.slice(); netz.userData.farben = netz.instanceColor ? netz.instanceColor.array.slice() : null; netz.userData.zahl = netz.count; netz.userData.mass = stueckMasse(netz);
    netz.userData.mit = (netz.userData.attribute ?? []).map(name => { const a = netz.geometry.getAttribute(name); a.setUsage(THREE.DynamicDrawUsage); return { a, voll: a.array.slice(), n: a.itemSize, name }; });
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.netze.push(netz); this.neu = true;
  }
  // 26.12. Instanzen dauerhaft weglassen oder wieder zeigen: aus(x, z) → true = weg (Bordsteine über einem Trichter, client/krim.mjs)
  aussortieren(aus) { for (const n of this.netze) { const v = n.userData.voll, w = n.userData.weg ??= new Uint8Array(n.userData.zahl); for (let i = 0; i < w.length; i++) { const a = aus(v[i * 16 + 12], v[i * 16 + 14]) ? 1 : 0; if (a !== w[i]) { w[i] = a; this.neu = true; } } } }
  leeren() { this.netze = []; }
  weg(menge) { this.netze = this.netze.filter(n => !menge.has(n)); }
  // x, z: Ort des Betrachters; weit: Reichweite in m (Infinity = alles); faktor: bildFaktor (0 = Kleines nicht weglassen). Rechnet nur neu nach 12 m Weg, bei anderer Reichweite, anderem Zoom oder neuen Netzen.
  aktualisieren(x, z, weit = Infinity, faktor = 0) {
    if (this.feldNr !== feldNr()) { this.feldNr = feldNr(); this.neu ||= this.netze.some(n => n.castShadow); }
    const a = this.auge; if (!this.netze.length || (!this.neu && a.w === weit && a.f === faktor && ((weit === Infinity && !this.stufen && !faktor) || (x - a.x) ** 2 + (z - a.z) ** 2 < 144))) return;
    a.x = x; a.z = z; a.w = weit; a.f = faktor; this.neu = false; const w2 = weit * weit;
    for (const netz of this.netze) {
      const vb = netz.userData.vonBis, ab2 = vb ? vb[0] * vb[0] : 0, bis2 = vb ? Math.min(w2, vb[1] * vb[1]) : w2, voll = netz.userData.voll, ziel = netz.instanceMatrix.array, f = netz.userData.farben, fz = netz.instanceColor?.array, mass = faktor ? netz.userData.mass : null, fort = netz.userData.weg; let k = 0;
      const feld = netz.castShadow && feldAn(), rk = feld ? kugel(netz.geometry) : 0, eimer = feld ? [[], [], [], []] : null;   // 26.12. nach Schattenkarten geordnet: die nächsten vorn (client/schattenfeld.mjs)
      const dazu = i => {
        const o = i * 16; for (let j = 0; j < 16; j++) ziel[k * 16 + j] = voll[o + j];
        if (f) { fz[k * 3] = f[i * 3]; fz[k * 3 + 1] = f[i * 3 + 1]; fz[k * 3 + 2] = f[i * 3 + 2]; }
        for (const { a, voll: q, n: z } of netz.userData.mit) for (let j = 0; j < z; j++) a.array[k * z + j] = q[i * z + j];
        k++;
      };
      for (let i = 0, n = netz.userData.zahl; i < n; i++) {
        if (fort?.[i]) continue; const o = i * 16; if (weit !== Infinity || vb || mass) { const d2 = (voll[o + 12] - x) ** 2 + (voll[o + 14] - z) ** 2; if (d2 > bis2 || d2 < ab2 || (mass && d2 > reichweite2(mass[i], faktor))) continue; }
        if (feld) eimer[Math.min(3, feldStufe(feldAbstand(voll[o + 12], voll[o + 13], voll[o + 14], rk * (netz.userData.skala ?? 1)), FELD_LUFT))].push(i); else dazu(i);
      }
      if (feld) { const zahlen = []; for (const e of eimer) { for (const i of e) dazu(i); zahlen.push(k); } feldMerken(netz, zahlen, FELD_LUFT); }
      netz.count = k; netz.visible = k > 0; netz.instanceMatrix.needsUpdate = true; if (fz) netz.instanceColor.needsUpdate = true; for (const m of netz.userData.mit) m.a.needsUpdate = true;
    }
  }
}
