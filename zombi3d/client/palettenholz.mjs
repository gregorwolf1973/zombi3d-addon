// 0.96.1 Gregor: Holzpaletten wirkten wie neu und orange. Jetzt helles, leicht graues, gealtertes Kiefernholz mit Maserung, Astflecken und Schmutz.
// Das Modell (client/modelle/palette.glb) hat eine Atlas-Farbfläche: hier bekommt es eine gerechnete Holztextur und UV aus der Form (Maserung längs der Bretter).
import * as THREE from 'three';

let tex = null;
export function palettenTextur(G = 128) {
  if (tex) return tex;
  let s = 11; const zufall = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const bahn = Array.from({ length: G }, () => zufall()), px = new Uint8Array(G * G * 4);
  const asten = Array.from({ length: 5 }, () => ({ x: zufall() * G, y: zufall() * G, r: 3 + zufall() * 4 }));
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const welle = Math.round(2 * Math.sin(x / G * Math.PI * 4 + bahn[(y >> 3) * 8 % G] * 6));
    let v = 0.74 + (bahn[(y + welle + G) % G] - 0.5) * 0.2 + (zufall() - 0.5) * 0.06 + 0.07 * Math.sin(y * 0.35 + bahn[(y >> 4) % G] * 9) * Math.sin(x * 0.02);   // Jahresringe, Fleckung
    for (const a of asten) { const d = Math.hypot((x - a.x) * 0.6, y - a.y); if (d < a.r) v -= 0.18 * (1 - d / a.r); }   // Astflecken
    v *= 0.9 + 0.1 * Math.sin(x * 0.05 + y * 0.013);   // Schmutz in Streifen
    const o = (y * G + x) * 4; px[o] = Math.min(255, v * 218); px[o + 1] = Math.min(255, v * 205); px[o + 2] = Math.min(255, v * 182); px[o + 3] = 255;   // grau-beige statt orange
  }
  tex = new THREE.DataTexture(px, G, G); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
// Paletten-Szene umbauen: UV nach der Fläche (oben/unten: Maserung entlang x, Seiten: entlang x bzw. z), Material mit Holztextur
export function palettenAlt(szene) {
  const mat = new THREE.MeshStandardMaterial({ map: palettenTextur(), roughness: 0.95, metalness: 0 });
  szene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      if (ny >= nx && ny >= nz) { uv[i * 2] = x * 1.4; uv[i * 2 + 1] = z * 3.1; }
      else if (nz >= nx) { uv[i * 2] = x * 1.4; uv[i * 2 + 1] = y * 3.1; }
      else { uv[i * 2] = z * 1.4; uv[i * 2 + 1] = y * 3.1; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry = g; o.material = mat;
  });
  return szene;
}
