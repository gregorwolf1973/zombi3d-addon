// 0.59.0 Abgelegte Gegenstände (Gregor: sahen schlecht aus): Waffen als ihre echten Modelle flach am Boden, alles andere als kleine eigene Formen (je Gegenstand EIN Netz mit
// Eckenfarben, einmal gebaut), darunter ein dezenter Schein; in der Nähe schwebt das Inventarbild darüber.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';

const GROSS = 1.35;          // etwas größer als echt, damit man sie findet
const WAFFEN_LIEGEN = ['pistole', 'gewehr', 'schrot', 'armbrust', 'messer', 'schlaeger', 'ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust'];

// Bausteine: [Geometrie, Farbe, Ort, Drehung]
function teil(g, farbe, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  g = g.index ? g.toNonIndexed() : g;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); g.deleteAttribute('uv'); return g;
}
const Q = (b, h, t) => new THREE.BoxGeometry(b, h, t), Z = (r, h, n = 12, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n), K = (r, n = 10) => new THREE.SphereGeometry(r, n, 8);
const T = (r, d, bogen = Math.PI * 2) => new THREE.TorusGeometry(r, d, 6, 18, bogen), LIEGT = [Math.PI / 2, 0, 0], QUER = [0, 0, Math.PI / 2];

// Munitionsschachtel mit Deckelstreifen und davor liegenden Patronen
function schachtel(karton, streifen, patrone, r, l) {
  const a = [teil(Q(0.2, 0.09, 0.13), karton, [0, 0.045, 0]), teil(Q(0.202, 0.03, 0.132), streifen, [0, 0.06, 0]), teil(Q(0.07, 0.004, 0.08), 0xe8e2d0, [0, 0.092, 0])];
  for (let i = 0; i < 3; i++) {
    const x = -0.06 + i * 0.055, z = 0.11 + (i % 2) * 0.015;
    a.push(teil(Z(r, l, 8), patrone, [x, r, z], [Math.PI / 2, 0, 0.3 * (i - 1)]), teil(Z(0.001, r * 2.2, 8, r), 0xb87a48, [x - Math.sin(0.3 * (i - 1)) * 0.002, r, z + l / 2 + r], [Math.PI / 2, 0, 0.3 * (i - 1)]));
  }
  return a;
}
const FORMEN = {
  mun_pistole: () => schachtel(0xb98a3c, 0x6a4a1c, 0xd9ad4e, 0.011, 0.035),
  mun_gewehr: () => schachtel(0x55663a, 0x2f3a20, 0xcaa24a, 0.01, 0.075),
  mun_schrot: () => schachtel(0xa83a30, 0x5e1c18, 0xc4342a, 0.018, 0.065),
  mun_rakete: () => [-0.07, 0.07].flatMap(z => [teil(Z(0.035, 0.36, 8), 0x4a5636, [0.03, 0.036, z], QUER), teil(Z(0.001, 0.16, 8, 0.05), 0x55663a, [-0.23, 0.05, z], QUER), teil(Z(0.037, 0.05, 8), 0xb8903a, [0.1, 0.036, z], QUER)]),
  mun_armbrust: () => [0, 1, 2].flatMap(i => { const z = (i - 1) * 0.05; return [teil(Z(0.007, 0.42, 6), 0x7a5a34, [0, 0.012 + i * 0.004, z], QUER), teil(Z(0.001, 0.05, 6, 0.016), 0xb8bec4, [-0.235, 0.012 + i * 0.004, z], QUER), teil(Q(0.07, 0.035, 0.003), 0xd0452c, [0.18, 0.022, z]), teil(Q(0.07, 0.003, 0.035), 0xd0452c, [0.18, 0.012, z])]; }),
  medikit: () => [teil(Q(0.3, 0.12, 0.22), 0xe9ebec, [0, 0.06, 0]), teil(Q(0.304, 0.012, 0.224), 0x9aa0a4, [0, 0.075, 0]), teil(Q(0.12, 0.004, 0.038), 0xc81e1e, [0, 0.123, 0]), teil(Q(0.038, 0.005, 0.12), 0xc81e1e, [0, 0.123, 0]), teil(T(0.045, 0.01, Math.PI), 0x33383c, [0, 0.06, 0.11], [Math.PI / 2, 0, 0])],
  verband: () => [teil(Z(0.065, 0.09, 16), 0xece6d6, [0, 0.065, 0], LIEGT), teil(Z(0.022, 0.094, 12), 0x8d8776, [0, 0.065, 0], LIEGT), teil(Q(0.17, 0.006, 0.088), 0xe2dccb, [0.085, 0.004, 0]), teil(Q(0.02, 0.008, 0.09), 0xc81e1e, [0.15, 0.006, 0])],
  spritze: () => [teil(Z(0.022, 0.15, 12), 0xcfe4ec, [0, 0.025, 0], QUER), teil(Z(0.017, 0.07, 10), 0x45c46a, [-0.03, 0.025, 0], QUER), teil(Z(0.003, 0.09, 6), 0xc8ccd0, [-0.12, 0.025, 0], QUER), teil(Z(0.008, 0.07, 8), 0x8a9096, [0.11, 0.025, 0], QUER), teil(Z(0.028, 0.012, 12), 0x3a4248, [0.15, 0.025, 0], QUER), teil(Q(0.012, 0.012, 0.09), 0x3a4248, [0.075, 0.025, 0])],
  wasser: () => [teil(Z(0.055, 0.2, 14), 0x8fc9ee, [0, 0.1, 0]), teil(Z(0.057, 0.07, 14), 0x1f6fc2, [0, 0.105, 0]), teil(Z(0.02, 0.05, 12, 0.055), 0x8fc9ee, [0, 0.225, 0]), teil(Z(0.022, 0.03, 10), 0x16457e, [0, 0.265, 0])],
  konserve: () => [teil(Z(0.065, 0.13, 18), 0xb9bec4, [0, 0.065, 0]), teil(Z(0.067, 0.085, 18), 0x9c3d22, [0, 0.065, 0]), teil(Z(0.068, 0.022, 18), 0xe7c35a, [0, 0.065, 0]), teil(T(0.056, 0.005), 0x8a9096, [0, 0.131, 0], LIEGT), teil(T(0.018, 0.004), 0x70767c, [0.012, 0.134, 0], LIEGT)],
  riegel: () => [teil(Q(0.19, 0.035, 0.07), 0x6a2f86, [0, 0.019, 0]), teil(Q(0.08, 0.037, 0.072), 0xf0b429, [0.015, 0.019, 0]), teil(Q(0.02, 0.008, 0.075), 0xb9a9c6, [-0.105, 0.019, 0]), teil(Q(0.02, 0.008, 0.075), 0xb9a9c6, [0.105, 0.019, 0])],
  bretter: () => [0, 1, 2].map(i => teil(Q(0.7, 0.035, 0.1), [0xa9743c, 0x94632f, 0xb88348][i], [(i - 1) * 0.03, 0.02 + i * 0.036, (i - 1) * 0.015], [0, (i - 1) * 0.18, 0])),
  rucksack: () => [teil(Q(0.3, 0.34, 0.17), 0x3f5a3a, [0, 0.17, 0]), teil(Z(0.15, 0.17, 14), 0x3f5a3a, [0, 0.34, 0], LIEGT), teil(Q(0.22, 0.16, 0.07), 0x2f4430, [0, 0.12, 0.11]), teil(Q(0.23, 0.02, 0.075), 0x1c241a, [0, 0.19, 0.11]), teil(T(0.09, 0.016, Math.PI), 0x22261f, [-0.07, 0.25, -0.09], [0, Math.PI / 2, -Math.PI / 2]), teil(T(0.09, 0.016, Math.PI), 0x22261f, [0.07, 0.25, -0.09], [0, Math.PI / 2, -Math.PI / 2])],
  helm: () => [teil(K(0.15, 14), 0x55603f, [0, 0.03, 0]), teil(Z(0.17, 0.02, 16), 0x4a5436, [0, 0.03, 0])],   // 0.93.0 Gefechtshelm (Halbkugel im Boden versenkt, Krempe)
  // 0.75 Westen: flach hingelegt (Körper, Schulterteile, Taschen bzw. Platte der Klasse IV)
  splitterweste: () => [teil(Q(0.36, 0.05, 0.3), 0x5d6b4a, [0, 0.03, 0]), teil(Q(0.1, 0.03, 0.1), 0x5d6b4a, [-0.12, 0.065, -0.14]), teil(Q(0.1, 0.03, 0.1), 0x5d6b4a, [0.12, 0.065, -0.14]), teil(Q(0.1, 0.03, 0.08), 0x3a452e, [-0.1, 0.065, 0.06]), teil(Q(0.1, 0.03, 0.08), 0x3a452e, [0.1, 0.065, 0.06])],
  schutzweste: () => [teil(Q(0.36, 0.06, 0.3), 0x2f3438, [0, 0.035, 0]), teil(Q(0.1, 0.03, 0.1), 0x2f3438, [-0.12, 0.08, -0.14]), teil(Q(0.1, 0.03, 0.1), 0x2f3438, [0.12, 0.08, -0.14]), teil(Q(0.24, 0.03, 0.2), 0x4a5258, [0, 0.08, 0.03])],
  taschenlampe: () => [teil(Z(0.025, 0.17, 14), 0x23262a, [0, 0.045, 0], QUER), teil(Z(0.042, 0.06, 16, 0.027), 0x34383d, [-0.11, 0.045, 0], QUER), teil(Z(0.036, 0.006, 16), 0xfff4c0, [-0.142, 0.045, 0], QUER), teil(Q(0.03, 0.012, 0.015), 0xd0452c, [-0.02, 0.072, 0]), teil(Z(0.027, 0.012, 14), 0x8a9096, [0.088, 0.045, 0], QUER)],
  fernglas: () => [-1, 1].flatMap(s => [teil(Z(0.026, 0.12, 14), 0x23262a, [0, 0.03, s * 0.033], QUER), teil(Z(0.03, 0.035, 14), 0x15171a, [0.06, 0.03, s * 0.033], QUER)]).concat([teil(Q(0.06, 0.02, 0.03), 0x23262a, [-0.01, 0.03, 0])]),   // 12.12. Fernglas: zwei Rohre, dicke Objektive, Brücke
  funkgeraet: () => [teil(Q(0.1, 0.19, 0.05), 0x2c3a2a, [0, 0.095, 0]), teil(Z(0.007, 0.13, 8), 0x15171a, [-0.03, 0.255, 0]), teil(Z(0.014, 0.025, 10), 0x15171a, [0.025, 0.2, 0]), teil(Q(0.07, 0.04, 0.004), 0x9fe08a, [0, 0.14, 0.027]), ...[0, 1, 2, 3].map(i => teil(Q(0.07, 0.008, 0.004), 0x10140f, [0, 0.04 + i * 0.018, 0.027]))],
  autoschluessel: () => [teil(Q(0.07, 0.025, 0.045), 0x17191d, [0.03, 0.014, 0]), teil(Q(0.085, 0.008, 0.014), 0xd5d9de, [-0.045, 0.014, 0]), teil(Q(0.012, 0.008, 0.01), 0xd5d9de, [-0.07, 0.014, 0.01]), teil(T(0.03, 0.004), 0xc9ced4, [0.09, 0.008, 0], LIEGT), teil(Q(0.012, 0.004, 0.012), 0x3aa0ff, [0.03, 0.029, 0])],
  benzin: () => [teil(Q(0.26, 0.3, 0.13), 0xc0261c, [0, 0.15, 0]), teil(Q(0.21, 0.025, 0.137), 0x8e1a13, [0, 0.15, 0], [0, 0, 0.85]), teil(Q(0.21, 0.025, 0.136), 0x8e1a13, [0, 0.15, 0], [0, 0, -0.85]), teil(T(0.055, 0.016, Math.PI), 0xc0261c, [-0.03, 0.3, 0]), teil(Z(0.025, 0.07, 10), 0x2a2d30, [0.09, 0.325, 0], [0, 0, -0.5])],
  granate: () => [teil(K(0.065, 12), 0x3f4d2c, [0, 0.07, 0]), teil(T(0.066, 0.004), 0x2a331d, [0, 0.07, 0], LIEGT), teil(T(0.064, 0.004), 0x2a331d, [0, 0.07, 0]), teil(Z(0.025, 0.035, 10), 0x6d7378, [0, 0.145, 0]), teil(Q(0.018, 0.1, 0.012), 0x8a9096, [0.045, 0.115, 0], [0, 0, 0.5]), teil(T(0.022, 0.004), 0xd9ad4e, [-0.035, 0.165, 0])],
  molotow: () => [teil(Z(0.052, 0.17, 14), 0x4f7a3c, [0, 0.085, 0]), teil(Z(0.054, 0.065, 14), 0xd8cfae, [0, 0.085, 0]), teil(Z(0.019, 0.07, 12, 0.052), 0x4f7a3c, [0, 0.205, 0]), teil(Z(0.019, 0.05, 10), 0x4f7a3c, [0, 0.265, 0]), teil(Q(0.045, 0.05, 0.03), 0xd9cdb4, [0.008, 0.31, 0], [0.2, 0.4, -0.35]), teil(Q(0.02, 0.09, 0.012), 0xbfae8e, [0.036, 0.265, 0], [0, 0, 0.45])],
  schalldaempfer: () => [teil(Z(0.028, 0.2, 14), 0x33373c, [0, 0.03, 0], QUER), teil(Z(0.019, 0.03, 12), 0x5a6067, [0.115, 0.03, 0], QUER), ...[-0.06, -0.035, -0.01].map(x => teil(Z(0.0295, 0.006, 14), 0x14161a, [x, 0.03, 0], QUER))],
};
const beutel = () => [teil(K(0.15), 0x7a6040, [0, 0.11, 0]), teil(Z(0.001, 0.1, 8, 0.05), 0x6a5236, [0, 0.27, 0]), teil(T(0.035, 0.008), 0x3a2c1c, [0, 0.225, 0], LIEGT)];
const netze = new Map();
export function dingGeometrie(id) {
  let g = netze.get(id);
  if (!g) { g = mergeGeometries((FORMEN[id] ?? beutel)()); g.computeVertexNormals(); g.computeBoundingBox(); netze.set(id, g); }
  return g;
}
export const hatForm = id => !!FORMEN[id];

export const BODEN_SCHEIN = 60;   // s: so lange leuchten Schein und Ring eines Fundstücks
let gemeinsam = null;
function teileHolen() {
  if (gemeinsam) return gemeinsam;
  const G = 64, px = new Uint8Array(G * G * 4);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 1.4 + 0.5 * Math.max(0, 1 - Math.abs(r - 0.72) / 0.08); px.set([255, 226, 150, Math.round(255 * Math.min(1, a))], (y * G + x) * 4); }
  const t = new THREE.DataTexture(px, G, G); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return (gemeinsam = {
    mat: new THREE.MeshLambertMaterial({ vertexColors: true }),
    scheibe: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    schein: new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  });
}
// Objekt am Boden; modelle = waffenmodelleLaden(). 0.98.6 Gregor: schwebendes Inventarbild darüber entfernt
export function bodenObjekt(id, modelle = null, saat = 0) {
  const t = teileHolen(), g = new THREE.Group(), dreh = new THREE.Group(); dreh.rotation.y = (saat * 2.4) % (Math.PI * 2); g.add(dreh);
  const roh = WAFFEN_LIEGEN.includes(id) ? modelle?.roh?.[id] : null;
  let breit = 0.6;
  if (roh) {
    const w = roh.clone(true); w.traverse(o => { if (o.isMesh) { o.frustumCulled = true; o.castShadow = true; } });
    w.position.set(0, 0, 0); w.rotation.set(Math.PI / 2, 0, 0); w.scale.setScalar(1.1); w.updateMatrixWorld(true);   // auf die Seite gelegt
    const box = new THREE.Box3().setFromObject(w), mitte = box.getCenter(new THREE.Vector3());
    w.position.set(-mitte.x, 0.015 - box.min.y, -mitte.z); dreh.add(w); breit = Math.max(0.6, (box.max.x - box.min.x) * 1.15);
  } else {
    const m = new THREE.Mesh(dingGeometrie(id), t.mat); m.scale.setScalar(GROSS); m.position.y = 0.01; m.castShadow = true; dreh.add(m);
  }
  const s = new THREE.Mesh(t.scheibe, t.schein); s.scale.setScalar(breit); s.position.y = 0.025; s.renderOrder = 2; g.add(s); g.userData.schein = s;
  return g;
}
