// Kleines Ortsraster (0.36.0): Dinge je Zelle merken, damit Suchen nicht mit der Kartenfläche teurer werden. Ohne three.js.
const LEER = Object.freeze([]);
export const zellSchluessel = (i, j) => (i + 32768) * 65536 + (j + 32768);   // Zahl statt Text: schnell im heißen Pfad

export class Raster {
  constructor(zelle = 32) { this.zelle = zelle; this.m = new Map(); }
  // Wert w in alle Zellen, die das Rechteck berührt
  setze(x0, z0, x1, z1, w) {
    const Z = this.zelle;
    for (let i = Math.floor(x0 / Z); i <= Math.floor(x1 / Z); i++) for (let j = Math.floor(z0 / Z); j <= Math.floor(z1 / Z); j++) {
      const s = zellSchluessel(i, j), l = this.m.get(s); if (l) l.push(w); else this.m.set(s, [w]);
    }
    return this;
  }
  punkt(x, z, w) { return this.setze(x, z, x, z, w); }
  // Werte der Zelle bei (x, z)
  bei(x, z) { return this.m.get(zellSchluessel(Math.floor(x / this.zelle), Math.floor(z / this.zelle))) ?? LEER; }
  // Werte aller Zellen, die das Rechteck berührt – jeder höchstens einmal (Reihenfolge: Zellen von West nach Ost, darin wie eingefügt)
  bereich(x0, z0, x1, z1) {
    const Z = this.zelle, aus = new Set();
    for (let i = Math.floor(x0 / Z); i <= Math.floor(x1 / Z); i++) for (let j = Math.floor(z0 / Z); j <= Math.floor(z1 / Z); j++) { const l = this.m.get(zellSchluessel(i, j)); if (l) for (const w of l) aus.add(w); }
    return [...aus];
  }
  // aus Punkten: ort(e) → [x, z]
  static vonPunkten(liste, ort, zelle = 32) { const r = new Raster(zelle); for (const e of liste) { const [x, z] = ort(e); r.punkt(x, z, e); } return r; }
  // aus Ringen [[x, z], …]: jeder in den Zellen seines Hüllrechtecks (mit rand)
  static vonRingen(ringe, rand = 0, zelle = 32) {
    const r = new Raster(zelle);
    for (const ring of ringe) { const [x0, z0, x1, z1] = huelle(ring); r.setze(x0 - rand, z0 - rand, x1 + rand, z1 + rand, ring); }
    return r;
  }
}
export function huelle(ring) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return [x0, z0, x1, z1];
}
