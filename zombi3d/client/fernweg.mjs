// 16.12. Was im Bild nicht zu sehen ist, wird nicht gezeichnet (alle Stufen, gleiches Bild): Teile, die kleiner als WINZIG Bildpunkte sind (Ketten, Türgriffe, abgelegte Gewehre auf 500 m),
// und kleine Dinge, die ganz hinter dem Dunst liegen. Am Johannisplatz waren das rund 300 von 1.100 Zeichenaufträgen je Bild, jeder kostet den Hauptfaden fast so viel wie ein ganzes Haus.
// Die Frage stellt der Renderer selbst (lib/three.module.js projectObject, Zeile „Zombi3D 16.12.“), nachdem das Objekt die Sichtprüfung bestanden hat. ?fern=alt schaltet es ab (Vergleich).
export const WINZIG = 1.5;        // Bildpunkte (Durchmesser): darunter bleibt das Teil weg
export const IM_DUNST = 40;       // Bildpunkte: ganz im Dunst und kleiner als das → weg. Großes (Häuser, Wald) bleibt, sein Umriss hebt sich gegen den Himmel ab
const OFT = 12;                   // so oft darf sich eine Instanzgruppe ändern, danach gilt sie als beweglich und wird nie geprüft

// größter Maßstab der Stücke einer Instanzgruppe; nur bei Änderungen neu gerechnet. Infinity = nicht prüfen
export function stueckMass(o) {
  const z = o.z3dMass ??= { v: -1, n: -1, oft: 0, wert: Infinity }, v = o.instanceMatrix.version; if (z.oft > OFT) return Infinity;
  if (z.v !== v || z.n !== o.count) {
    z.v = v; z.n = o.count; z.oft++; const a = o.instanceMatrix.array; let m = 0;
    for (let i = 0, e = o.count * 16; i < e; i += 16) m = Math.max(m, a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2], a[i + 4] * a[i + 4] + a[i + 5] * a[i + 5] + a[i + 6] * a[i + 6], a[i + 8] * a[i + 8] + a[i + 9] * a[i + 9] + a[i + 10] * a[i + 10]);
    z.wert = z.oft > OFT ? Infinity : Math.sqrt(m);
  }
  return z.wert;
}
const mass = e => Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
export const leuchtet = m => m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial || (m.emissiveIntensity > 0 && !!m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.05);   // Feuer, Lampen, Leuchtspur: auch winzig zu sehen

// hoehe = Bildhöhe in Bildpunkten, fern = ab hier (Tiefe in m) deckt der Dunst ganz
export function unsichtbarFern(o, kamera, hoehe, fern) {
  if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.frustumCulled || !kamera.isPerspectiveCamera) return false;
  const inst = o.isInstancedMesh, g = o.geometry.boundingSphere, k = inst ? o.boundingSphere : g; if (!g || !k || !(g.radius > 0) || o.geometry.morphAttributes.position) return false;
  const e = o.matrixWorld.elements, c = k.center, x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
  const v = kamera.matrixWorldInverse.elements, vx = v[0] * x + v[4] * y + v[8] * z + v[12], vy = v[1] * x + v[5] * y + v[9] * z + v[13], vz = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
  const s = mass(e), weit = Math.sqrt(vx * vx + vy * vy + vz * vz) - k.radius * s; if (weit < 20) return false;   // der nächste mögliche Punkt ist nah
  const px = g.radius * s * (inst ? stueckMass(o) : 1) / weit * kamera.projectionMatrix.elements[5] * hoehe;   // Durchmesser im Bild
  if (px >= IM_DUNST || (px >= WINZIG && vz - k.radius * s < fern)) return false;
  return !(Array.isArray(o.material) ? o.material.some(leuchtet) : leuchtet(o.material));
}
