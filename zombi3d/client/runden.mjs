// 11.12. Gregor: „PzF und RPG samt Geschoss abrunden“ – die Low-Poly-Modelle haben wenige Ecken je Ring. Beim Laden werden drehrunde Netze (um die Laufachse x)
// zweimal unterteilt; neue Punkte liegen auf dem Kreisbogen statt auf der Sehne, danach weiche Normalen (Kanten über 40° bleiben scharf).
import * as THREE from 'three';

const STUFEN = 2, KNICK = 40 * Math.PI / 180, WINKEL_MAX = 62 * Math.PI / 180, GLEICH = 0.15, ROHR_MAX = 0.1;

// Mitte zwischen a und b (je [x,y,z,u,v]); um die Achse (cy, cz) auf den Bogen gehoben
function mitte(a, b, cy, cz, streng) {
  const m = a.map((w, i) => (w + b[i]) / 2);
  const ra = Math.hypot(a[1] - cy, a[2] - cz), rb = Math.hypot(b[1] - cy, b[2] - cz), rm = Math.hypot(m[1] - cy, m[2] - cz);
  if (ra < 1e-4 || rb < 1e-4 || rm < 1e-4) return m;
  const w = Math.acos(Math.max(-1, Math.min(1, ((a[1] - cy) * (b[1] - cy) + (a[2] - cz) * (b[2] - cz)) / (ra * rb))));
  if (w > WINKEL_MAX || streng && (Math.abs(ra - rb) > 0.04 * Math.max(ra, rb) || Math.max(ra, rb) > ROHR_MAX)) return m;
  const f = (ra + rb) / 2 / rm; m[1] = cy + (m[1] - cy) * f; m[2] = cz + (m[2] - cz) * f; return m;
}
function teilen(dreiecke, cy, cz, streng) {
  const aus = [];
  for (const [a, b, c] of dreiecke) { const ab = mitte(a, b, cy, cz, streng), bc = mitte(b, c, cy, cz, streng), ca = mitte(c, a, cy, cz, streng); aus.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); }
  return aus;
}
// weiche Normalen ohne Index: je Ecke das Mittel der Flächen am selben Punkt, die höchstens KNICK gegen die eigene geneigt sind
function weich(geo) {
  geo.computeVertexNormals();   // ohne Index: Flächennormale je Ecke
  const P = geo.attributes.position, N = geo.attributes.normal, orte = new Map(), key = i => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i); (orte.get(k) ?? orte.set(k, []).get(k)).push(new THREE.Vector3().fromBufferAttribute(N, i)); }
  const aus = new Float32Array(P.count * 3), eigen = new THREE.Vector3(), summe = new THREE.Vector3(), grenze = Math.cos(KNICK);
  for (let i = 0; i < P.count; i++) {
    eigen.fromBufferAttribute(N, i); summe.set(0, 0, 0);
    for (const n of orte.get(key(i))) if (n.dot(eigen) >= grenze) summe.add(n);
    summe.normalize().toArray(aus, i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(aus, 3)); return geo;
}

// Netz o in Modellmaßen (relativ zu g): drehrund, wenn Breite ≈ Höhe. Sonst (Rohr mit Anbauten) mit `achse` [y, z] nur die Ringkanten:
// beide Enden gleich weit von der Rohrachse und höchstens ROHR_MAX
export function netzRunden(o, inv, achse = null) {
  const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = geo.attributes.position, U = geo.attributes.uv;
  const v = new THREE.Vector3(), box = new THREE.Box3(), punkte = [];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); box.expandByPoint(v); punkte.push([v.x, v.y, v.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0]); }
  const ey = box.max.y - box.min.y, ez = box.max.z - box.min.z;
  const streng = !(ey > 0.01) || Math.abs(ey - ez) > GLEICH * Math.max(ey, ez);
  if (streng && !achse) return false;
  const [cy, cz] = streng ? achse : [(box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2];
  let dreiecke = []; for (let i = 0; i + 2 < punkte.length; i += 3) dreiecke.push([punkte[i], punkte[i + 1], punkte[i + 2]]);
  for (let s = 0; s < STUFEN; s++) dreiecke = teilen(dreiecke, cy, cz, streng);
  const zurueck = M.clone().invert(), pos = [], uv = [];
  for (const d of dreiecke) for (const p of d) { v.set(p[0], p[1], p[2]).applyMatrix4(zurueck); pos.push(v.x, v.y, v.z); uv.push(p[3], p[4]); }
  const neu = new THREE.BufferGeometry(); neu.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (U) neu.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  o.geometry = weich(neu); return true;
}
