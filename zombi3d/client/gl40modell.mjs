// 21.12. Granatwerfer Steyr GL40: eigenes Modell aus einfachen Formen (kein fremdes Asset). Waffenrahmen wie alle Modelle (client/waffenmodelle.mjs):
// +x = Laufrichtung, +y = oben, +z = rechts vom Schützen, Ursprung nahe dem Pistolengriff, Maße in Metern.
// Marker-Knoten: `muendung`, `vorder` (Stützhand am Vorderschaft), `griff`.
import * as THREE from 'three';

const FARBE = { oliv: 0x3d4430, schwarz: 0x1b1c1a, stahl: 0x2c2f31, gummi: 0x101110 };
const stoff = (farbe, rau, metall = 0) => new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall });

// Zylinder entlang x von x0 bis x1 (Achse bei y, z)
function rohr(mat, r, x0, x1, y, z = 0, r2 = r, n = 16) {
  const g = new THREE.CylinderGeometry(r2, r, x1 - x0, n).rotateZ(-Math.PI / 2), m = new THREE.Mesh(g, mat);
  m.position.set((x0 + x1) / 2, y, z); return m;
}
const block = (mat, x0, x1, y0, y1, z0, z1) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return m;
};

export function gl40Bauen() {
  const g = new THREE.Group(); g.name = 'gl40';
  const oliv = stoff(FARBE.oliv, 0.75, 0.05), schwarz = stoff(FARBE.schwarz, 0.6, 0.35), stahl = stoff(FARBE.stahl, 0.4, 0.7), gummi = stoff(FARBE.gummi, 0.95);
  const lauf = new THREE.Group(); lauf.name = 'lauf';
  lauf.add(rohr(stahl, 0.021, 0.06, 0.40, 0.05), rohr(stahl, 0.0265, 0.385, 0.41, 0.05), rohr(schwarz, 0.0235, 0.06, 0.11, 0.05));
  const kimme = block(schwarz, -0.07, -0.06, 0.085, 0.125, -0.009, 0.009), korn = block(schwarz, 0.355, 0.365, 0.07, 0.088, -0.003, 0.003);
  const gehaeuse = block(oliv, -0.10, 0.08, 0.012, 0.085, -0.027, 0.027), hebel = block(schwarz, -0.045, 0.0, 0.085, 0.097, -0.012, 0.012);
  const griff = block(gummi, -0.03, 0.005, -0.1, 0.012, -0.017, 0.017); griff.rotation.z = 0.2; griff.position.x -= 0.014; griff.position.y -= 0.002;
  const buegel = block(schwarz, 0.0, 0.07, -0.012, -0.004, -0.014, 0.014), buegelV = block(schwarz, 0.065, 0.073, -0.04, 0.012, -0.014, 0.014);
  const schaft = block(oliv, 0.16, 0.30, -0.012, 0.032, -0.022, 0.022), schaftGummi = block(gummi, 0.17, 0.29, -0.0125, -0.008, -0.023, 0.023);
  const stuetze = [-0.012, 0.012].map(z => rohr(stahl, 0.008, -0.31, -0.10, 0.058, z * 1.4));
  const polster = block(gummi, -0.325, -0.30, -0.025, 0.1, -0.022, 0.022);
  const strebe = block(schwarz, -0.30, -0.10, 0.0, 0.008, -0.004, 0.004);
  g.add(lauf, kimme, korn, gehaeuse, hebel, griff, buegel, buegelV, schaft, schaftGummi, ...stuetze, polster, strebe);
  const muendung = new THREE.Object3D(); muendung.name = 'muendung'; muendung.position.set(0.42, 0.05, 0);
  const vorder = new THREE.Object3D(); vorder.name = 'vorder'; vorder.position.set(0.23, 0.0, 0);
  const hand = new THREE.Object3D(); hand.name = 'griff'; hand.position.set(-0.01, -0.02, 0.02);
  g.add(muendung, vorder, hand);
  g.userData.zombi3d = { hintenX: -0.325, vorneX: 0.41 };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return g;
}
