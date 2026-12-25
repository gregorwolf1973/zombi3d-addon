// 25.12.2026 Anbauteile, die aus dem „low-poly HK MR762“ (DU1701, CC BY 4.0) ein G28 der Bundeswehr machen: großes Zielfernrohr 3–20×50 mit Einblockmontage,
// Wangenauflage auf dem Schaft, eingeklapptes Zweibein unter dem Handschutz. Maße in Quelleinheiten (1 = 10,6 cm; Lauf +x auf y 0, oben +y), selbst gebaut.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const ACHSE = 0.76;   // Höhe der Zielfernrohr-Achse
// Drehkörper um die x-Achse: profil [[x, r], …] von hinten nach vorn
const dreh = (profil, y = ACHSE, z = 0, seg = 28) => new THREE.LatheGeometry(profil.map(([x, r]) => new THREE.Vector2(r, x)), seg).rotateZ(-Math.PI / 2).translate(0, y, z);
const walze = (r, h, x, y, z, achse = 'y', seg = 22, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, h, seg); if (achse === 'z') g.rotateX(Math.PI / 2); if (achse === 'x') g.rotateZ(-Math.PI / 2); return g.translate(x, y, z); };
const kasten = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
// Profil in z/y, entlang x gezogen, Kanten gebrochen
const zug = (punkte, x0, x1, fase = 0.025) => { const s = new THREE.Shape(punkte.map(([z, y]) => new THREE.Vector2(z, y))); return new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - 2 * fase, bevelEnabled: true, bevelThickness: fase, bevelSize: fase, bevelSegments: 2, steps: 1 }).rotateY(Math.PI / 2).translate(x0 + fase, 0, 0); };
export function g28Teile() {
  const t = [], neu = (mat, ...g) => t.push(...g.map(geo => [mat, geo]));
  // Zielfernrohr: Okular mit Verstellring, 34-mm-Rohr, Objektivglocke 50 mm
  neu('optik', dreh([[-2.02, 0.15], [-2.05, 0.17], [-2.05, 0.205], [-1.98, 0.215], [-1.66, 0.215], [-1.62, 0.2], [-1.58, 0.2]]), dreh([[-1.44, 0.2], [-1.36, 0.17], [-1.28, 0.16], [0.22, 0.16], [0.34, 0.172], [0.72, 0.262], [0.8, 0.272], [1.2, 0.272], [1.24, 0.262], [1.24, 0.235], [1.18, 0.23]]));
  neu('optik_dunkel', dreh([[-1.58, 0.2], [-1.575, 0.222], [-1.445, 0.222], [-1.44, 0.2]], ACHSE, 0, 20));   // Vergrößerungsring
  neu('optik', walze(0.15, 0.14, -0.55, ACHSE + 0.21, 0), walze(0.13, 0.12, -0.55, ACHSE, -0.2, 'z'), walze(0.15, 0.12, -0.55, ACHSE, 0.2, 'z'));
  neu('optik_dunkel', walze(0.165, 0.16, -0.55, ACHSE + 0.35, 0, 'y', 18), walze(0.15, 0.13, -0.55, ACHSE, -0.32, 'z', 18), walze(0.165, 0.1, -0.55, ACHSE, 0.31, 'z', 18));   // Höhe, Seite, Parallaxe
  neu('linse', dreh([[-1.99, 0.0001], [-1.99, 0.155]]), dreh([[1.17, 0.235], [1.2, 0.0001]]));
  // Einblockmontage: Fuß auf der Schiene (y 0,38), zwei Ringe mit Schrauben
  neu('optik_dunkel', kasten(-1.12, 0.12, 0.37, 0.47, -0.13, 0.13));
  for (const x of [-1.02, -0.12]) neu('optik_dunkel', kasten(x - 0.09, x + 0.09, 0.45, ACHSE - 0.1, -0.12, 0.12), walze(0.2, 0.18, x, ACHSE, 0, 'x', 20), kasten(x - 0.08, x + 0.08, ACHSE - 0.045, ACHSE + 0.045, -0.24, 0.24));
  // Wangenauflage: hoher, gerundeter Sattel auf dem Schaft
  neu('wange', zug([[-0.17, -0.02], [-0.185, 0.2], [-0.16, 0.38], [-0.1, 0.455], [0, 0.475], [0.1, 0.455], [0.16, 0.38], [0.185, 0.2], [0.17, -0.02]], -4.02, -2.96));
  for (const z of [-0.2, 0.2]) neu('stahl', walze(0.055, 0.05, -3.5, 0.08, z, 'z', 12));   // Klemmschrauben
  // Zweibein: Klemme bleibt am Handschutz; Beine nach hinten eingeklappt (eigenes Netz „zweibein“, klappt client/zweibein.mjs aus)
  neu('stahl', kasten(3.62, 3.98, -0.36, -0.24, -0.13, 0.13), walze(0.09, 0.34, 3.8, -0.4, 0, 'z', 14));
  for (const s of [-1, 1]) neu('zweibein', walze(0.062, 1.05, 3.28, -0.5, s * 0.115, 'x', 12), walze(0.045, 1.0, 2.35, -0.5, s * 0.115, 'x', 10), walze(0.075, 0.08, 2.76, -0.5, s * 0.115, 'x', 12), walze(0.07, 0.14, 1.83, -0.5, s * 0.115, 'x', 12, 0.055));
  return t;
}
// 25.12. Gregor: „Magazin 10 Schuss“ – das 20er-Magazin der Vorlage (Object_15) unterhalb des Schachts auf die Hälfte gestaucht
function magazinKurz(root) {
  const M = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const n of root.listNodes()) if (n.getName() === 'Object_15') for (const p of n.getMesh()?.listPrimitives() ?? []) {
    M.fromArray(n.getWorldMatrix()); const I = M.clone().invert(), a = p.getAttribute('POSITION'), l = []; for (let i = 0; i < a.getCount(); i++) l.push(v.fromArray(a.getElement(i, [])).applyMatrix4(M).clone());
    const y = l.map(q => q.y), u = Math.min(...y), o = Math.max(...y), ab = u + (o - u) * 0.7; l.forEach((q, i) => { if (q.y < ab) q.y = ab - (ab - q.y) * 0.5; a.setElement(i, q.applyMatrix4(I).toArray()); });
  }
}
export function g28Anbau(doc) {
  const root = doc.getRoot(), buf = root.listBuffers()[0], szene = root.listScenes()[0], mats = new Map();
  magazinKurz(root);
  for (const [name, roh] of g28Teile()) {
    let g = roh.index ? roh.toNonIndexed() : roh; g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5); g.computeVertexNormals();
    if (!mats.has(name)) mats.set(name, doc.createMaterial(name).setBaseColorFactor([0.5, 0.5, 0.5, 1]));
    const p = doc.createPrimitive().setMaterial(mats.get(name)).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)).setBuffer(buf));
    szene.addChild(doc.createNode('g28_' + name).setMesh(doc.createMesh('g28_' + name).addPrimitive(p)));
  }
}
