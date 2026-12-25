// 16.12. Gregor: „Die Trümmer haben noch immer eine schlechte Grafik, auch bei Ultra“ – vorher einfarbige Quader. Jetzt gebrochene Formen mit echten Oberflächen:
// alle Trümmer teilen EIN Oberflächenblatt (welt/texturen/truemmer_c/_n.webp, tools/truemmer_atlas_bauen.mjs), also keine zusätzlichen Zeichenaufrufe.
// Jede Form: Dreiecke mit Lage, Normalen, uv ins Blatt und Eckfarbe (Ton × Abdunkelung nach unten, damit die Stücke auf dem Boden aufliegen statt zu schweben).
import * as THREE from 'three';

export const FELD = { ziegel: 0, mauer: 1, beton: 2, kies: 3, holz: 4, altholz: 5, lack: 6, blech: 7, rost: 8, stoff: 9, erde: 10, matratze: 11, schirm: 12, buch: 13, papier: 14, moebel: 15 };
const RAND = 8 / 1024;   // Rand je Feld gegen Überlaufen in den kleinen Bildstufen
export const feldUV = (feld, u, v) => [(feld % 4) / 4 + RAND + (0.25 - 2 * RAND) * u, 1 - (Math.floor(feld / 4) / 4 + RAND + (0.25 - 2 * RAND) * (1 - v))];
export const zz = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + 4.1) * 43758.5453; return s - Math.floor(s); };   // fester Zufall 0..1

// Sammler: Geometrien mit Feld(ern) zusammenfügen. o: feld | Funktion(Normale, Mitte) → Feld; m: Meter je Feldbreite; ton: Helligkeit/Farbe; ort, dreh
export class Form {
  constructor() { this.p = []; this.uv = []; this.c = []; this.nr = 0; }
  dazu(geo, { feld = 2, m = 0.5, ton = 1, ort = [0, 0, 0], dreh = [0, 0, 0], ganz = false, lage = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M = lage ?? new THREE.Matrix4().compose(new THREE.Vector3(...ort), new THREE.Quaternion().setFromEuler(new THREE.Euler(...dreh)), new THREE.Vector3(1, 1, 1));
    g.computeBoundingBox(); const bb = g.boundingBox, gr = bb.getSize(new THREE.Vector3()), su = zz(this.nr, 1), sv = zz(this.nr++, 2), farbe = Array.isArray(ton) ? ton : [ton, ton, ton];
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); N.subVectors(B, A).cross(C.clone().sub(A)).normalize();
      const f = typeof feld === 'function' ? feld(N, A.clone().add(B).add(C).divideScalar(3)) : feld, ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z);
      // Projektion je Fläche auf die Hauptachse; Holz läuft längs (x). ganz: das ganze Feld über die Fläche gespannt (Buch, Bildschirm, Papier)
      const eben = ay >= ax && ay >= az ? [['x', 'z']] : az >= ax ? [['x', 'y']] : [['z', 'y']], [a, b] = eben[0], mitte = [A, B, C].map(q => [q[a] - bb.min[a], q[b] - bb.min[b]]);
      const sx = ganz ? Math.max(gr[a], 1e-4) : Math.max(m, gr[a] * 1.001), sy = ganz ? Math.max(gr[b], 1e-4) : Math.max(m, gr[b] * 1.001), vu = ganz ? 0 : su * (1 - gr[a] / sx), vv = ganz ? 0 : sv * (1 - gr[b] / sy);
      [A, B, C].forEach((q, k) => { const [u, v] = feldUV(f, mitte[k][0] / sx + vu, mitte[k][1] / sy + vv); this.uv.push(u, v); q.applyMatrix4(M); this.p.push(q.x, q.y, q.z); this.c.push(...farbe); });
    }
    return this;
  }
  // unten: so dunkel ist die Unterkante (Abdunkelung am Boden)
  fertig(unten = 0.5) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); g.computeBoundingBox();
    const { min, max } = g.boundingBox, h = Math.max(1e-4, max.y - min.y); for (let i = 0; i < this.p.length / 3; i++) { const u = Math.min(1, (this.p[i * 3 + 1] - min.y) / h * 1.6), f = unten + (1 - unten) * u; for (let k = 0; k < 3; k++) this.c[i * 3 + k] *= f; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g;
  }
}
// Quader mit abgestoßenen Kanten; enden: [−x, +x] wie stark das Ende gebrochen ist (m), kante: Abrieb der Ecken (m), n: Unterteilung
export function bruchQuader(b, h, t, { enden = [0, 0], kante = 0.006, n = [3, 2, 2], saat = 1 } = {}) {
  const g = new THREE.BoxGeometry(b, h, t, ...n), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = Math.round(x * 997) + Math.round(y * 991) * 31 + Math.round(z * 983) * 57 + saat * 13, ex = Math.abs(Math.abs(x) - b / 2) < 1e-5, ey = Math.abs(Math.abs(y) - h / 2) < 1e-5, ez = Math.abs(Math.abs(z) - t / 2) < 1e-5, ecken = ex + ey + ez;
    if (ecken >= 2) { const q = kante * (ecken === 3 ? 1.7 : 1) * (0.3 + 1.2 * zz(k)); if (ex) x -= Math.sign(x) * q; if (ey) y -= Math.sign(y) * Math.min(q, h * 0.3); if (ez) z -= Math.sign(z) * Math.min(q, t * 0.3); }
    if (ex) { const e = enden[x < 0 ? 0 : 1]; if (e) x -= Math.sign(x) * e * zz(k, 7); }
    p.setXYZ(i, x, y, z);
  }
  return g;
}
// unregelmäßiger Brocken; fein 0/1, flach: Höhe, kanten: wie kantig (0 rund … 1)
export function klumpen(r, saat, fein = 1, flach = 0.75) {
  const g = new THREE.IcosahedronGeometry(r, fein), p = g.attributes.position, eb = Array.from({ length: 5 }, (_, i) => { const w = zz(saat, i) * 6.283, y = zz(saat, i + 9) * 1.6 - 0.6, l = Math.hypot(1, y); return [Math.cos(w) / l, y / l, Math.sin(w) / l, r * (0.55 + 0.3 * zz(saat, i + 20))]; });
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = 0.86 + 0.28 * zz(Math.round(x / r * 50) + Math.round(y / r * 50) * 17 + Math.round(z / r * 50) * 41, saat); x *= f; y *= f; z *= f;
    for (const [a, b, c, d] of eb) { const q = x * a + y * b + z * c - d; if (q > 0) { x -= a * q; y -= b * q; z -= c * q; } }   // ebene Bruchflächen
    p.setXYZ(i, x, y * flach, z);
  }
  return g;
}
const stab = (l, r, n = 6) => new THREE.CylinderGeometry(r, r, l, n, 1).rotateZ(Math.PI / 2);
const kabel = (punkte, r, n = 10, k = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte.map(v => new THREE.Vector3(...v))), n, r, k);
// gewellter Lappen (b × t m) mit ausgefranstem Rand
function lappen(b, t, saat, nx = 7, nz = 5, hoch = 0.02, franse = 0.3) {
  const g = new THREE.PlaneGeometry(b, t, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rand = Math.abs(Math.abs(x) - b / 2) < 1e-4 || Math.abs(Math.abs(z) - t / 2) < 1e-4, f = rand ? 1.08 - franse + franse * zz(i, saat) : 1; p.setXYZ(i, x * f, hoch * (0.5 + 0.5 * Math.sin(x * 15 + saat) * Math.cos(z * 13 + saat * 2)) + hoch * 0.6 * zz(i, saat + 3), z * f); }
  return g;
}
function wellblech(b = 1, t = 0.75, fein = 20) {
  const g = new THREE.PlaneGeometry(b, t, fein, 4).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rand = Math.abs(Math.abs(z) - t / 2) < 1e-4; p.setXYZ(i, x, Math.sin(x / b * 44) * 0.016 + x * x * 0.22 + Math.max(0, x - 0.2) * Math.max(0, z + 0.1) * 0.9, z * (rand ? 0.9 + 0.14 * zz(i, 4) : 1)); }
  return g;
}
const bruchfeld = (aussen, innen, grenze) => (n, q) => (Math.abs(q.x) > grenze && Math.abs(n.x) > 0.45 ? innen : aussen);   // gebrochenes Ende: anderes Feld

// fein: PC (mehr Dreiecke bei den vielen kleinen Stücken), sonst Tablet
export function trummerFormen(fein = true) {
  const k = fein ? 1 : 0, F = FELD, holzEnde = [1.25, 1.1, 0.85];
  return {
    ziegel: () => new Form().dazu(bruchQuader(0.23, 0.065, 0.112, { enden: [0.004, 0.07], kante: 0.009, n: fein ? [3, 1, 2] : [2, 1, 1], saat: 3 }), { feld: F.ziegel, m: 0.24 }).dazu(bruchQuader(0.1, 0.012, 0.09, { enden: [0.02, 0.02], kante: 0.004, n: [2, 1, 1], saat: 5 }), { feld: F.beton, m: 0.5, ort: [-0.04, 0.034, 0], ton: 1.15 }).fertig(0.55),   // mit Mörtelrest
    brocken: () => new Form().dazu(klumpen(0.16, 1, k, 0.62), { feld: n => (n.y > 0.8 ? F.beton : F.kies), m: 0.45 }).dazu(klumpen(0.075, 9, 0, 0.8), { feld: F.kies, m: 0.4, ort: [0.15, -0.035, 0.06] }).fertig(),
    erde: () => new Form().dazu(klumpen(0.12, 5, k, 0.7), { feld: F.erde, m: 0.3, ton: 1.1 }).fertig(0.55),
    stein: () => new Form().dazu(klumpen(0.055, 3, 0, 0.75), { feld: F.kies, m: 0.22, ton: 1.1 }).fertig(0.55),
    mauer: () => new Form().dazu(bruchQuader(0.52, 0.12, 0.34, { enden: [0.1, 0.12], kante: 0.03, n: fein ? [6, 1, 5] : [3, 1, 3], saat: 8 }), { feld: n => (Math.abs(n.y) > 0.6 ? F.mauer : Math.abs(n.x) > 0.6 ? F.ziegel : F.mauer), m: 0.52 }).dazu(bruchQuader(0.4, 0.015, 0.26, { enden: [0.12, 0.12], kante: 0.02, n: [4, 1, 3], saat: 4 }), { feld: F.lack, m: 0.7, ort: [0.02, -0.066, 0], ton: 0.8 }).fertig(),   // Stück Ziegelwand mit Putz auf einer Seite
    platte: () => new Form().dazu(bruchQuader(0.95, 0.13, 0.62, { enden: [0.16, 0.22], kante: 0.03, n: fein ? [6, 1, 5] : [3, 1, 3], saat: 2 }), { feld: n => (Math.abs(n.y) > 0.7 ? F.beton : F.kies), m: 0.95, ton: 1.05 })
      .dazu(kabel([[0.3, 0, -0.16], [0.55, 0.02, -0.17], [0.72, 0.09, -0.12]], 0.008, 5, 4), { feld: F.rost, m: 0.3 }).dazu(kabel([[0.3, 0.01, 0.02], [0.58, 0, 0.03], [0.8, -0.03, 0.08]], 0.008, 5, 4), { feld: F.rost, m: 0.3 }).dazu(kabel([[-0.3, 0, 0.18], [-0.52, 0.02, 0.2], [-0.64, 0.12, 0.24]], 0.008, 5, 4), { feld: F.rost, m: 0.3 }).fertig(),   // Betonplatte mit Bewehrungsstahl
    brett: () => new Form().dazu(bruchQuader(1.15, 0.03, 0.13, { enden: [0.005, 0.2], kante: 0.004, n: [4, 1, fein ? 5 : 3], saat: 6 }), { feld: bruchfeld(F.altholz, F.holz, 0.36), m: 0.6, ton: 1.25 }).dazu(bruchQuader(0.2, 0.012, 0.03, { enden: [0, 0.1], kante: 0.003, n: [2, 1, 2], saat: 9 }), { feld: F.holz, m: 0.4, ort: [0.52, 0.01, 0.03], dreh: [0, 0.2, 0.15], ton: holzEnde }).fertig(0.6),
    splitter: () => new Form().dazu(bruchQuader(0.4, 0.018, 0.036, { enden: [0.12, 0.16], kante: 0.003, n: [2, 1, 2], saat: 3 }), { feld: F.holz, m: 0.4, dreh: [0, 0.15, 0] }).dazu(bruchQuader(0.16, 0.012, 0.022, { enden: [0.04, 0.08], kante: 0.002, n: [2, 1, 1], saat: 4 }), { feld: F.holz, m: 0.4, ort: [0.2, 0.004, 0.03], ton: holzEnde }).fertig(0.65),
    blech: () => new Form().dazu(wellblech(1, 0.75, fein ? 26 : 16), { feld: (n, q) => (zz(Math.floor(q.x * 5), Math.floor(q.z * 5)) < 0.22 ? F.rost : F.blech), m: 1, ton: 1.05 }).fertig(0.7),
    stange: () => new Form().dazu(kabel([[-0.85, 0, 0], [-0.3, 0.01, 0.02], [0.3, 0, -0.03], [0.62, 0.03, 0.04], [0.85, 0.1, 0.16]], 0.024, fein ? 12 : 8, 6), { feld: F.rost, m: 0.8 }).fertig(0.6),
    scherbe: () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.09, 0, -0.05, -0.03, 0.004, 0.1, 0.05, 0, 0.06, -0.09, 0, -0.05, 0.05, 0, 0.06, 0.12, 0.006, -0.03, -0.09, 0, -0.05, 0.12, 0.006, -0.03, 0.02, 0, -0.08], 3)); return new Form().dazu(g, { feld: F.lack, m: 1, ton: [0.8, 0.95, 1] }).fertig(1); },
    stuhl: () => {   // zerbrochener Stuhl: ein Bein fehlt, Lehne mit Sprossen
      const f = new Form().dazu(bruchQuader(0.42, 0.035, 0.42, { kante: 0.012, n: [2, 1, 2] }), { feld: F.moebel, m: 0.5, ton: 1.3 }), b = (o, h, dreh = [0, 0, 0]) => f.dazu(bruchQuader(0.036, h, 0.036, { kante: 0.004, n: [1, 2, 1] }), { feld: F.moebel, m: 0.5, ort: o, dreh, ton: 1.2 });
      b([-0.18, -0.23, -0.18], 0.44); b([0.18, -0.23, -0.18], 0.44); b([-0.18, -0.23, 0.18], 0.44); b([0.19, -0.1, 0.19], 0.17, [0.1, 0, 0.15]);
      b([-0.185, 0.24, -0.19], 0.46, [-0.1, 0, 0]); b([0.185, 0.24, -0.19], 0.46, [-0.1, 0, 0]);
      for (const [y, h] of [[0.42, 0.09], [0.26, 0.05]]) f.dazu(bruchQuader(0.36, h, 0.018, { kante: 0.006, n: [3, 1, 1] }), { feld: F.moebel, m: 0.5, ort: [0, y, -0.2 - (y - 0.24) * 0.1], ton: 1.35 });
      for (const [x, z, w] of [[0, 0.18, 0], [-0.18, 0, 1.571]]) f.dazu(stab(0.34, 0.011, 5), { feld: F.moebel, m: 0.5, ort: [x, -0.28, z], dreh: [0, w, 0] }); return f.fertig(0.6);
    },
    topf: () => { const wand = new THREE.CylinderGeometry(0.14, 0.128, 0.16, 16, 2, true), p = wand.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.09 && p.getY(i) > 0) p.setX(i, p.getX(i) - 0.035);   // Delle
      return new Form().dazu(wand, { feld: F.blech, m: 0.4, ton: 1.35 }).dazu(new THREE.CylinderGeometry(0.128, 0.128, 0.008, 16), { feld: F.blech, m: 0.4, ort: [0, -0.078, 0], ton: 0.9 }).dazu(new THREE.TorusGeometry(0.14, 0.006, 4, 16).rotateX(Math.PI / 2), { feld: F.blech, m: 0.4, ort: [0, 0.08, 0], ton: 1.5 }).dazu(bruchQuader(0.17, 0.02, 0.03, { kante: 0.005, n: [2, 1, 1] }), { feld: F.moebel, m: 0.4, ort: [-0.22, 0.055, 0], ton: 0.35 }).fertig(0.6); },
    koffer: () => { const f = new Form().dazu(bruchQuader(0.62, 0.2, 0.42, { kante: 0.022, n: [4, 2, 3] }), { feld: F.buch, m: 1.4, ton: [0.5, 0.29, 0.17] }); for (const z of [0.12, -0.12]) f.dazu(bruchQuader(0.632, 0.212, 0.034, { kante: 0.02, n: [3, 2, 1] }), { feld: F.moebel, m: 0.6, ort: [0, 0, z], ton: 0.5 }); for (const x of [-0.26, 0.26]) for (const z of [-0.17, 0.17]) f.dazu(bruchQuader(0.1, 0.208, 0.09, { kante: 0.02, n: [1, 1, 1] }), { feld: F.rost, m: 0.6, ort: [x, 0, z], ton: 0.75 }); return f.dazu(kabel([[-0.08, 0, 0.21], [-0.06, 0, 0.25], [0.06, 0, 0.25], [0.08, 0, 0.21]], 0.011, 8, 5), { feld: F.moebel, m: 0.4, ton: 0.35 }).fertig(0.6); },
    fernseher: () => new Form().dazu(bruchQuader(0.88, 0.035, 0.52, { kante: 0.008, n: [2, 1, 2] }), { feld: F.blech, m: 1, ton: 0.2 }).dazu(new THREE.PlaneGeometry(0.84, 0.48).rotateX(-Math.PI / 2), { feld: F.schirm, ganz: true, ort: [0, 0.0185, 0], ton: 1.2 }).dazu(bruchQuader(0.05, 0.02, 0.16, { n: [1, 1, 1] }), { feld: F.blech, ort: [0, -0.005, 0.32], ton: 0.25 }).dazu(bruchQuader(0.4, 0.015, 0.14, { n: [1, 1, 1] }), { feld: F.blech, ort: [0, -0.01, 0.42], ton: 0.25 }).fertig(0.6),
    matratze: () => {   // durchhängend, mit runden Kanten und Einstichen
      const g = new THREE.BoxGeometry(1.9, 0.19, 0.9, fein ? 14 : 8, 3, fein ? 8 : 5), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const rx = Math.max(0, Math.abs(x) - 0.87), rz = Math.max(0, Math.abs(z) - 0.37), h = 1 - Math.min(1, (rx + rz) * 6) * 0.45; const mulde = y > 0 ? -0.018 * Math.abs(Math.sin(x * 8.2) * Math.sin(z * 9)) : 0; y = y * h + mulde + 0.05 * Math.max(0, x - 0.3) ** 2 + 0.06 * Math.max(0, -x - 0.5) * Math.max(0, z + 0.2); p.setXYZ(i, x + 0.02 * Math.sin(z * 5), y, z + 0.03 * Math.sin(x * 2.2)); }
      return new Form().dazu(g, { feld: F.matratze, m: 1.9, ton: 1 }).fertig(0.5); },
    tuer: () => new Form().dazu(bruchQuader(0.86, 0.038, 1.9, { enden: [0.005, 0.005], kante: 0.008, n: fein ? [4, 1, 8] : [2, 1, 4], saat: 3 }), { feld: F.lack, m: 1.9 }).dazu(bruchQuader(0.6, 0.012, 0.66, { kante: 0.01, n: [2, 1, 2] }), { feld: F.lack, m: 1.6, ort: [0, 0.018, 0.5], ton: 0.86 }).dazu(bruchQuader(0.6, 0.012, 0.8, { kante: 0.01, n: [2, 1, 2] }), { feld: F.lack, m: 1.6, ort: [0, 0.018, -0.42], ton: 0.86 })
      .dazu(bruchQuader(0.2, 0.044, 0.24, { enden: [0.07, 0.07], kante: 0.03, n: [3, 1, 3], saat: 12 }), { feld: F.holz, m: 0.5, ort: [0.33, 0, -0.9], ton: 1.1 }).dazu(bruchQuader(0.04, 0.012, 0.2, { kante: 0.003, n: [1, 1, 1] }), { feld: F.blech, m: 0.4, ort: [0.37, 0.024, 0.02], ton: 1.4 }).dazu(stab(0.12, 0.009, 6), { feld: F.blech, m: 0.4, ort: [0.32, 0.055, 0.06], ton: 1.5 }).fertig(0.7),   // ausgerissene Ecke, Klinke
    buch: () => new Form().dazu(new THREE.BoxGeometry(0.21, 0.034, 0.15, 1, 1, 1), { feld: F.papier, m: 0.5, ort: [0.005, 0, 0], ton: 0.9 }).dazu(new THREE.BoxGeometry(0.23, 0.005, 0.165).rotateZ(0.04), { feld: F.buch, ganz: true, ort: [0, 0.021, 0] }).dazu(new THREE.BoxGeometry(0.23, 0.005, 0.165), { feld: F.buch, ort: [0, -0.02, 0], ganz: true }).dazu(new THREE.BoxGeometry(0.006, 0.042, 0.165), { feld: F.buch, ort: [-0.113, 0, 0], m: 0.3 }).fertig(0.7),
    papier: () => new Form().dazu(lappen(0.2, 0.28, 3, 3, 3, 0.012, 0.06), { feld: F.papier, ganz: true }).fertig(0.9),
    fetzen: () => new Form().dazu(lappen(0.34, 0.24, 5), { feld: F.stoff, m: 0.5 }).fertig(0.75),
    kleidung: () => new Form().dazu(lappen(0.5, 0.62, 9, 8, 8, 0.045), { feld: F.stoff, m: 0.8 }).dazu(lappen(0.46, 0.17, 2, 7, 3, 0.04), { feld: F.stoff, m: 0.8, ort: [-0.38, 0, -0.22], dreh: [0, 0.5, 0], ton: 0.9 }).dazu(lappen(0.46, 0.17, 4, 7, 3, 0.05), { feld: F.stoff, m: 0.8, ort: [0.34, 0.01, -0.12], dreh: [0, -0.9, 0], ton: 0.9 }).fertig(0.6),
    kabel: () => new Form().dazu(kabel([[-0.6, 0, 0], [-0.25, 0.02, 0.18], [0.1, 0, -0.1], [0.45, 0.03, 0.12], [0.7, 0, 0.3]], 0.009, fein ? 24 : 14, 5), { feld: F.stoff, m: 1 }).fertig(0.7),
  };
}
// Verschlagbrett (client/barrikadeklient.mjs): Breite b m, raue Enden, Nägel
export function verschlagBrett(b, saat = 1) {
  const f = new Form().dazu(bruchQuader(b, 0.19, 0.032, { enden: [0.05, 0.06], kante: 0.006, n: [6, 4, 1], saat }), { feld: n => (Math.abs(n.x) > 0.5 ? FELD.holz : saat % 3 === 1 ? FELD.holz : FELD.altholz), m: 0.75, ton: [1, 1.25, 0.9][saat % 3] });
  for (const x of [-b / 2 + 0.14, b / 2 - 0.14]) for (const y of [-0.045, 0.05]) for (const v of [-1, 1]) f.dazu(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 7).rotateX(Math.PI / 2), { feld: FELD.rost, m: 0.2, ort: [x + 0.02 * zz(saat, y), y, v * 0.0175], ton: 0.7 });
  return f.fertig(0.82);
}
// Staub: nach einem Einschlag liegt auf allem, was nach oben zeigt, heller Mauerstaub (ungleichmäßig, fest je Stück). Für Materialien von Instanznetzen
export function staubig(mat, staerke = 0.42) {
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStaub;').replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vStaub = vec3(position.xz * 9.0 + instanceMatrix[3].xz * 3.7, normalize(mat3(instanceMatrix) * normal).y);
  #else
  vStaub = vec3(position.xz * 9.0, normal.y);
  #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStaub;').replace('#include <color_fragment>', `#include <color_fragment>
  { float f = 0.5 + 0.25 * sin(vStaub.x * 1.7 + sin(vStaub.y * 2.3)) + 0.25 * sin(vStaub.y * 1.3 + sin(vStaub.x * 3.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.28, 0.25), ${staerke.toFixed(2)} * (0.35 + 0.65 * max(0.0, vStaub.z)) * (0.35 + 0.9 * f)); }`);
  };
  mat.customProgramCacheKey = () => 'staub' + staerke; return mat;
}
let blatt = null;
// Oberflächenblatt (einmal geladen). relief: mit Normalenbild (PC)
export function trummerBlatt(relief = true) {
  blatt ??= {}; const lade = n => { const t = new THREE.TextureLoader().load('welt/texturen/' + n); t.anisotropy = 4; return t; };
  if (!blatt.c) { blatt.c = lade('truemmer_c.webp'); blatt.c.colorSpace = THREE.SRGBColorSpace; } if (relief) blatt.n ??= lade('truemmer_n.webp');
  return { map: blatt.c, ...(relief ? { normalMap: blatt.n } : {}) };
}

// Schuttfläche (2 × 2 m, nahtlos) für Schutthaufen: Eckfarbe × Bild, uv von oben (schuttUV)
let schutt = null;
export function schuttMaterial(relief = true) {
  if (!schutt) { const lade = n => { const t = new THREE.TextureLoader().load('welt/texturen/' + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }, c = lade('schutt_c.webp'); c.colorSpace = THREE.SRGBColorSpace; schutt = new THREE.MeshLambertMaterial({ map: c, vertexColors: true, ...(relief ? { normalMap: lade('schutt_n.webp') } : {}) }); }
  return schutt;
}
// Material für Brocken und Schuttteile aus dem Oberflächenblatt
let teile = null;
export const teileMaterial = (relief = true) => (teile ??= staubig(new THREE.MeshLambertMaterial({ ...trummerBlatt(relief), vertexColors: true }), 0.35));
// Teile des Schuttteppichs (client/schuttteppich.mjs) in den Maßen m = [x, y, z]
export function schuttTeil(art, m) {
  const F = FELD, q = (feld, breite, o = {}) => new Form().dazu(bruchQuader(m[0], m[1], m[2], { enden: [m[0] * 0.04, m[0] * 0.3], kante: Math.min(0.02, m[1] * 0.3), n: [2, 1, 1], saat: 7, ...o }), { feld, m: breite }).fertig(0.6);
  if (art === 'ziegel') return q(F.ziegel, 0.5);
  if (art === 'stein') return q(F.ziegel, 0.25);
  if (art === 'putz') return q(n => (Math.abs(n.y) > 0.6 ? F.lack : F.kies), 0.9, { n: [3, 1, 2], enden: [m[0] * 0.25, m[0] * 0.3], kante: 0.03 });
  if (art === 'balken') return q((n, p) => (p.x > m[0] * 0.3 || Math.abs(n.x) > 0.6 ? F.holz : F.altholz), 0.8, { n: [3, 1, 2], enden: [0.01, 0.3] });
  if (art === 'blech') { const g = wellblech(m[0], m[2], 12); g.scale(1, 0.6, 1); return new Form().dazu(g, { feld: (n, p) => (zz(Math.floor(p.x * 6), Math.floor(p.z * 6)) < 0.3 ? F.rost : F.blech), m: 1 }).fertig(0.7); }
  const g = klumpen(0.5, 11, 1, 1); g.scale(m[0] * 1.1, m[1] * 1.1, m[2] * 1.1); return new Form().dazu(g, { feld: n => (n.y > 0.75 ? F.beton : F.kies), m: 0.5 }).fertig(0.5);
}
