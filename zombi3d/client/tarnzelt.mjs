// 21.12. Gregor: „Tarnnetze auf Stäben angehoben, mit Seilen abgespannt wie ein Zelt“ – über Panzerlöchern (hoch genug für die Panzer), über Grabenstücken,
// über den abgedeckten Grabenabschnitten und über einigen Kampfständen.
// Ein Netz ist ein Rechteck in eigenen Achsen (u längs, v quer) um eine Mitte, gedreht um „richtung“ (wie blick: u = (sin, cos)).
// Pfosten tragen es in Höhe h über dem natürlichen Boden; dazwischen hängt es durch. Abgespannte Seiten laufen bis zum Boden aus,
// offene Seiten (Schießscharte, Ausfahrt) hängen nur etwas tiefer. Von den Randpfosten gehen Seile zu Heringen im Boden.
import * as THREE from 'three';

const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rausch = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };

// p: { x, z, richtung, u0, u1, v0, v1, pfosten: [[u, v, h]], offen: { vorn, hinten, links, rechts }, aus: Auslauf der abgespannten Seiten in m }
// teile: { netze: [BufferGeometry], pfosten: [[x, yFuss, z, laenge]], seile: [[ax, ay, az, bx, by, bz]], heringe: [[x, y, z, w]] }
export function zeltNetz(p, gel, teile, schritt = 0.35) {
  const s = Math.sin(p.richtung), c = Math.cos(p.richtung), welt = (u, v) => [p.x + s * u + c * v, p.z + c * u - s * v];
  const grund = (x, z) => gel.terrainAn(x, z), oben = (x, z) => Math.max(gel.terrainAn(x, z), gel.hoeheAn(x, z));
  const aus = p.aus ?? 1.1, of = p.offen ?? {};
  // Höhe über dem Boden: Pfosten gewichtet (1/d²), Durchhang mit dem Abstand zum nächsten Pfosten, abgespannte Ränder laufen aus
  const relativ = (u, v) => {
    let sw = 0, sh = 0, dn = 1e9;
    for (const [pu, pv, h] of p.pfosten) { const d2 = (u - pu) ** 2 + (v - pv) ** 2, w = 1 / (d2 + 0.04); sw += w; sh += w * h; dn = Math.min(dn, Math.sqrt(d2)); }
    let r = sh / sw - (p.durchhang ?? 0.07) * dn * dn;
    const rand = [[!of.hinten, u - p.u0], [!of.vorn, p.u1 - u], [!of.rechts, v - p.v0], [!of.links, p.v1 - v]];
    let f = 1, offenNah = 1e9;
    for (const [fest, d] of rand) { if (fest) f = Math.min(f, glatt(0, aus, d)); else offenNah = Math.min(offenNah, d); }
    r -= 0.18 * (1 - glatt(0, 0.6, offenNah));
    return 0.04 + (Math.max(0.05, r) - 0.04) * f + (rausch(u * 3.1, v * 2.7) - 0.5) * 0.05;
  };
  const nu = Math.max(2, Math.ceil((p.u1 - p.u0) / schritt)), nv = Math.max(2, Math.ceil((p.v1 - p.v0) / schritt)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = p.u0 + (p.u1 - p.u0) * i / nu, v = p.v0 + (p.v1 - p.v0) * j / nv, [x, z] = welt(u, v);
    pos.push(x, Math.max(grund(x, z) + relativ(u, v), oben(x, z) + 0.06), z); uv.push(u / 1.6, v / 1.6);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, d = a + nv + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); teile.netze.push(g);
  // Pfosten (vom echten Boden, z. B. Grabensohle, bis unter das Netz) und Seile von den Randpfosten nach außen zu Heringen
  const mu = (p.u0 + p.u1) / 2, mv = (p.v0 + p.v1) / 2;
  for (const [pu, pv, h] of p.pfosten) {
    const [x, z] = welt(pu, pv), fuss = gel.hoeheAn(x, z), kopf = grund(x, z) + h - 0.02;
    teile.pfosten.push([x, fuss, z, Math.max(0.3, kopf - fuss)]);
    const nah = [[!of.hinten, pu - p.u0, -1, 0], [!of.vorn, p.u1 - pu, 1, 0], [!of.rechts, pv - p.v0, 0, -1], [!of.links, p.v1 - pv, 0, 1]].filter(e => e[0] && e[1] < aus + 0.6);
    for (const [, d, du, dv] of nah) {
      const weit = d + 0.9, su = pu + du * weit + (pu - mu) * 0.05, sv = pv + dv * weit + (pv - mv) * 0.05, [hx, hz] = welt(su, sv), hy = gel.hoeheAn(hx, hz);
      teile.seile.push([x, kopf, z, hx, hy + 0.08, hz]); teile.heringe.push([hx, hy, hz, p.richtung]);
    }
  }
}

// Pfostenreihe von a bis b mit Abstand ~3 m (beide Enden)
export function reihe(a, b, abstand = 3) { const n = Math.max(1, Math.round(Math.abs(b - a) / abstand)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); }

// alle gesammelten Teile als wenige Netze: Netzbahnen zusammengefasst, Pfosten/Seile/Heringe instanziert
export function zeltTeileZeichnen(gruppe, teile, { netzMat, pfostenMat, mergeGeometries }) {
  if (teile.netze.length) { const m = new THREE.Mesh(mergeGeometries(teile.netze), netzMat); m.castShadow = m.receiveShadow = true; m.name = 'tarnzelt'; gruppe.add(m); }
  const O = new THREE.Object3D(), oben = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const inst = (geo, mat, liste, setzen, name) => { if (!liste.length) return; const im = new THREE.InstancedMesh(geo, mat, liste.length); liste.forEach((e, i) => { O.position.set(0, 0, 0); O.quaternion.identity(); O.scale.set(1, 1, 1); setzen(e); O.updateMatrix(); im.setMatrixAt(i, O.matrix); }); im.castShadow = true; im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); gruppe.add(im); };
  inst(new THREE.CylinderGeometry(0.035, 0.045, 1, 6).translate(0, 0.5, 0), pfostenMat, teile.pfosten, ([x, y, z, l]) => { O.position.set(x, y, z); O.scale.set(1, l, 1); }, 'zeltpfosten');
  inst(new THREE.CylinderGeometry(0.009, 0.009, 1, 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x6e6248, roughness: 1 }), teile.seile, ([ax, ay, az, bx, by, bz]) => {
    d.set(bx - ax, by - ay, bz - az); const l = d.length(); O.position.set(ax, ay, az); O.quaternion.setFromUnitVectors(oben, d.normalize()); O.scale.set(1, l, 1); }, 'zeltseile');
  inst(new THREE.BoxGeometry(0.03, 0.12, 0.05).translate(0, 0.03, 0), new THREE.MeshStandardMaterial({ color: 0x3c3a36, roughness: 0.6, metalness: 0.4 }), teile.heringe, ([x, y, z, w]) => { O.position.set(x, y, z); O.rotation.set(0.35, w, 0); }, 'zeltheringe');
}
