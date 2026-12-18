// E13: Laufrollen der Panzer (Knoten `rolle_<l|r><nr>` aus tools/fahrzeuge_bauen.mjs, Drehpunkt = Achse). Einzeln wären das beim Leopard 18 Zeichenaufrufe mehr –
// deshalb je Seite ein Netz, dessen Punkte beim Fahren um ihre eigene Achse gedreht werden (wenige tausend Punkte, nur wenn die Kette läuft).
import * as THREE from 'three';

// Rollen im Modell `klon` durch je ein Netz pro Seite ersetzen → [{ seite: ±1, netz, rollen: [{ ab, n, y, z, r }], pos, nor (Ruhelage), weg }]
export function laufrollenBauen(klon) {
  const aus = [];
  for (const [kennung, seite] of [['l', 1], ['r', -1]]) {
    const knoten = klon.children.filter(n => n.name.startsWith('rolle_' + kennung)); if (!knoten.length) continue;
    const pos = [], nor = [], uv = [], pz = [], far = [], idx = [], rollen = []; let material = null;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(), kiste = new THREE.Box3();
    for (const k of knoten) {
      k.updateMatrixWorld(true);
      const ab = pos.length / 3, zurueck = new THREE.Matrix4().copy(klon.matrixWorld).invert(); kiste.makeEmpty();
      k.traverse(m => {
        if (!m.isMesh) return; material ??= m.material;
        const mw = new THREE.Matrix4().multiplyMatrices(zurueck, m.matrixWorld), p = m.geometry.attributes.position, n = m.geometry.attributes.normal, t = m.geometry.attributes.uv, z = m.geometry.attributes.aPz, f = m.geometry.attributes.color, start = pos.length / 3; nm.getNormalMatrix(mw);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(mw); kiste.expandByPoint(v); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
          uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); if (z) pz.push(z.getX(i), z.getY(i), z.getZ(i)); if (f) far.push(f.getX(i), f.getY(i), f.getZ(i));
        }
        const g = m.geometry.index; for (let i = 0; i < (g ? g.count : p.count); i++) idx.push(start + (g ? g.getX(i) : i));
      });
      rollen.push({ ab, n: pos.length / 3 - ab, y: k.position.y, z: k.position.z, r: Math.max(0.05, (kiste.max.y - kiste.min.y) / 2) });
      klon.remove(k);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (pz.length === pos.length) geo.setAttribute('aPz', new THREE.Float32BufferAttribute(pz, 3)); if (far.length === pos.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(far, 3)); geo.setIndex(idx); geo.computeBoundingSphere();
    const netz = new THREE.Mesh(geo, material); netz.name = 'rollen_' + kennung; netz.castShadow = netz.receiveShadow = true; klon.add(netz);
    aus.push({ seite, netz, rollen, pos: Float32Array.from(pos), nor: Float32Array.from(nor), weg: 0 });
  }
  return aus;
}
// Alle Rollen einer Seite auf den Fahrweg `weg` (Modelleinheiten) drehen: Winkel je Rolle = Weg / Radius, vorwärts = oben nach +z (wie die Räder)
export function laufrollenDrehen(s, weg) {
  s.weg = weg;
  const p = s.netz.geometry.attributes.position, n = s.netz.geometry.attributes.normal, P = p.array, N = n.array, P0 = s.pos, N0 = s.nor;
  for (const q of s.rollen) {
    const a = (weg / q.r) % (2 * Math.PI), c = Math.cos(a), si = Math.sin(a);
    for (let i = q.ab * 3, ende = (q.ab + q.n) * 3; i < ende; i += 3) {
      const y = P0[i + 1] - q.y, z = P0[i + 2] - q.z; P[i + 1] = q.y + y * c - z * si; P[i + 2] = q.z + y * si + z * c;
      N[i + 1] = N0[i + 1] * c - N0[i + 2] * si; N[i + 2] = N0[i + 1] * si + N0[i + 2] * c;
    }
  }
  p.needsUpdate = n.needsUpdate = true;
}
