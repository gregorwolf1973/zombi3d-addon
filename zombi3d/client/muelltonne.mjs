// 0.63.0 Mülltonnen: Rolltonne mit schrägem Rumpf, Deckel, Griff und zwei Rädern, selbst gebaut. Die Farbe (Restmüll grau, Bio braun, Papier grün, Gelbe Tonne)
// kommt je Tonne über die Instanzfarbe: Rumpf und Deckel sind im Netz weiß, Räder und Griff fast schwarz und bleiben es.
import * as THREE from 'three';

export const TONNEN_FARBEN = [0x6e7276, 0x3f7a45, 0xd9b42a, 0x7a5236];
export function muelltonne() {
  const teile = [];
  const dazu = (g, ton) => { const n = g.index ? g.toNonIndexed() : g, c = new Float32Array(n.attributes.position.count * 3).fill(ton); n.setAttribute('color', new THREE.BufferAttribute(c, 3)); n.deleteAttribute('uv'); teile.push(n); };
  const rumpf = new THREE.BoxGeometry(0.6, 0.86, 0.68), p = rumpf.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * 0.8, p.getY(i), p.getZ(i) * 0.82);   // unten schmaler
  rumpf.computeVertexNormals(); dazu(rumpf.translate(0, 0.55, 0), 1);
  dazu(new THREE.BoxGeometry(0.66, 0.05, 0.74).translate(0, 0.985, 0), 0.62);            // Rand
  dazu(new THREE.BoxGeometry(0.63, 0.07, 0.72).translate(0, 1.04, 0.015), 0.88);          // Deckel
  dazu(new THREE.BoxGeometry(0.42, 0.025, 0.46).translate(0, 1.085, 0.03), 0.8);
  dazu(new THREE.BoxGeometry(0.5, 0.045, 0.06).translate(0, 1.03, -0.4), 0.05);           // Griff
  for (const x of [-0.245, 0.245]) { dazu(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 14).rotateZ(Math.PI / 2).translate(x, 0.105, -0.27), 0.11); dazu(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 8).rotateZ(Math.PI / 2).translate(x, 0.105, -0.27), 0.45); }   // Räder mit Nabe
  for (const x of [-0.17, 0.17]) dazu(new THREE.BoxGeometry(0.1, 0.12, 0.1).translate(x, 0.06, 0.22), 0.5);
  for (const x of [-0.18, 0, 0.18]) dazu(new THREE.BoxGeometry(0.035, 0.66, 0.02).translate(x, 0.57, 0.335), 0.78);   // Rippen vorn
  const n = teile.reduce((a, g) => a + g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) { const f = new Float32Array(n * 3); let v = 0; for (const g of teile) { f.set(g.attributes[name].array, v); v += g.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(f, 3)); }
  const netz = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }));
  const g = new THREE.Group(); g.add(netz); return g;
}
