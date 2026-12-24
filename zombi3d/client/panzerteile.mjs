// Räder und Anbauteile für Militärfahrzeuge (17.12.): runde Reifen mit Stollen und Felge statt Achtecken, Laufrollen mit Gummiring und Radnabe,
// dazu Kanister, Abschleppseile, Werkzeug, Staukisten, gerollte Planen, Reaktivkacheln, Luken … Alles in Metern ab Fahrzeugmitte (vorn +z, links +x, Boden y = 0);
// die Höhe bzw. der Abstand zur Bordwand wird per Strahl am Modell selbst gemessen, damit nichts schwebt oder steckt.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), F = h => new THREE.Color(h);
// --- Sammler: viele kleine Körper → ein Netz mit Eckenfarben
export class Teile {
  constructor() { this.p = []; this.n = []; this.c = []; }
  dazu(geo, farbe, m) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); const C = F(farbe);
    for (const v of g.attributes.position.array) this.p.push(v); for (const v of g.attributes.normal.array) this.n.push(v); for (let i = 0; i < g.attributes.position.count; i++) this.c.push(C.r, C.g, C.b); return this;
  }
  kasten(b, h, t, farbe, m) { return this.dazu(new THREE.BoxGeometry(b, h, t), farbe, m); }
  walze(r, l, farbe, m, seg = 14, r2 = r, offen = false) { return this.dazu(new THREE.CylinderGeometry(r2, r, l, seg, 1, offen), farbe, m); }
  rohr(punkte, r, farbe, seg = 24, m = null) { return this.dazu(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte), seg, r, 6), farbe, m); }
  get leer() { return !this.p.length; }
  geometrie() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g; }
}
export const lageM = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);

// --- Räder. Achse = x, Mitte = 0; s = Außenseite (±1), aussen = Abstand Mitte → Außenfläche
export function reifenBauen({ r, b, s, felge = 0x394030, fein = true }) {
  const t = new Teile(), seg = fein ? 40 : 18, h = b / 2, K = 0.62 * r, gummi = 0x1d1d1b;
  // Querschnitt (Radius, x) als Drehkörper: Wulst, Flanke, Schulter, Lauffläche
  const q = [[K, -h * 0.72], [r * 0.80, -h], [r * 0.93, -h * 0.93], [r * 0.975, -h * 0.74], [r * 0.982, 0], [r * 0.975, h * 0.74], [r * 0.93, h * 0.93], [r * 0.80, h], [K, h * 0.72]].map(([a, x]) => new THREE.Vector2(a, x));
  t.dazu(new THREE.LatheGeometry(q, seg).rotateZ(-Math.PI / 2), gummi);
  if (fein) for (let i = 0; i < 26; i++) for (const e of [-1, 1]) {   // Stollen im Fischgrät, laufen über die Schulter
    const w = (i + (e > 0 ? 0.5 : 0)) / 26 * Math.PI * 2, m = new THREE.Matrix4().makeRotationX(w).multiply(lageM(e * h * 0.47, r * 0.982, 0, 0, e * 0.42, -e * 0.05));
    t.kasten(h * 0.92, r * 0.045, r * 0.115, 0x232321, m);
  }
  if (fein) for (const e of [-1, 1]) t.dazu(new THREE.TorusGeometry(r * 0.86, r * 0.008, 4, seg).rotateY(Math.PI / 2).translate(e * h * 0.985, 0, 0), 0x2a2a27);
  // Felge: Horn, Schüssel, Nabe, Radmuttern
  const x = v => s * v, d = [[K * 1.04, h * 0.76], [K * 0.97, h * 0.80], [K * 0.93, h * 0.62], [K * 0.74, h * 0.36], [K * 0.52, h * 0.42], [K * 0.40, h * 0.66], [K * 0.36, h * 1.0], [0.001, h * 1.04]].map(([a, w]) => new THREE.Vector2(a, w));
  const dreh = s > 0 ? -Math.PI / 2 : Math.PI / 2; t.dazu(new THREE.LatheGeometry(d, seg).rotateZ(dreh), felge);
  t.dazu(new THREE.CircleGeometry(K * 1.02, seg).rotateY(-s * Math.PI / 2).translate(x(-h * 0.6), 0, 0), 0x23261e);
  if (fein) for (let i = 0; i < 12; i++) { const w = i / 12 * Math.PI * 2; t.walze(K * 0.045, h * 0.16, 0x55564f, new THREE.Matrix4().makeRotationX(w).multiply(lageM(x(h * 0.42), K * 0.62, 0, 0, 0, Math.PI / 2)), 6); }
  if (fein) for (let i = 0; i < 6; i++) { const w = (i + 0.5) / 6 * Math.PI * 2; t.walze(K * 0.03, h * 0.12, 0x55564f, new THREE.Matrix4().makeRotationX(w).multiply(lageM(x(h * 1.03), K * 0.26, 0, 0, 0, Math.PI / 2)), 6); }
  return t.geometrie();
}
// Laufrolle: Gummiring, gewölbte Scheibe mit Rippen, Nabe; zahn = Treibrad
export function rolleBauen({ r, b, s, felge = 0x2f3628, fein = true, zahn = false }) {
  const t = new Teile(), seg = fein ? 32 : 16, h = b / 2, K = zahn ? r * 0.8 : r * 0.82, dreh = s > 0 ? -Math.PI / 2 : Math.PI / 2, ring = (a, x0, x1, f) => t.dazu(new THREE.LatheGeometry([[K * 0.96, x0], [a * 0.985, x0], [a, x0 + 0.012], [a, x1 - 0.012], [a * 0.985, x1], [K * 0.96, x1]].map(([u, w]) => new THREE.Vector2(u, w)), seg).rotateZ(dreh), f);
  if (zahn) { for (const e of [0.62, -0.75]) { ring(r * 0.86, h * e - 0.02, h * e + 0.03, 0x4b4a44); for (let i = 0; i < 12; i++) t.kasten(0.04, r * 0.2, r * 0.16, 0x57564f, new THREE.Matrix4().makeRotationX(i / 12 * Math.PI * 2).multiply(lageM(s * h * e, r * 0.9, 0))); } }
  else { ring(r, h * 0.12, h, 0x1b1b19); ring(r, -h, -h * 0.12, 0x1b1b19); }
  const d = [[K, h * 0.93], [K * 0.94, h * 0.96], [K * 0.88, h * 0.74], [K * 0.62, h * 0.52], [K * 0.42, h * 0.62], [K * 0.34, h * 0.98], [K * 0.28, h * 1.06], [0.001, h * 1.08]].map(([a, w]) => new THREE.Vector2(a, w));
  t.dazu(new THREE.LatheGeometry(d, seg).rotateZ(dreh), felge); t.dazu(new THREE.CircleGeometry(K, seg).rotateY(-s * Math.PI / 2).translate(-s * h * 0.8, 0, 0), 0x1b1e17);
  if (fein) for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2, R = new THREE.Matrix4().makeRotationX(w); t.kasten(h * 0.16, K * 0.44, 0.022, felge, R.clone().multiply(lageM(s * h * 0.64, K * 0.66, 0, 0, 0, s * 0.35))); t.walze(0.014, 0.02, 0x5a5a52, R.clone().multiply(lageM(s * h * 1.04, K * 0.3, 0, 0, 0, Math.PI / 2)), 6); }
  return t.geometrie();
}
// je Art: Breite des Reifens, Mitte der Außenfläche (m), Felgenfarbe
const RAEDER = {
  boxer: { rad: { b: 0.40, aussen: 1.475, felge: 0x3a4130, naben: true } }, skyranger: { rad: { b: 0.40, aussen: 1.475, felge: 0x3a4130, naben: true } },
  btr82: { rad: { b: 0.36, felge: 0x4a5239 } }, t80: { rolle: { felge: 0x333a2b } },
};
let RADSTOFF = null; export const radStoff = () => RADSTOFF ??= new THREE.MeshStandardMaterial({ name: 'rad_neu', vertexColors: true, roughness: 0.85, metalness: 0.1 });
export function raederErsetzen(szene, art, M, fein) {   // M: Szene → Meter
  const d = RAEDER[art]; if (!d) return 0; const k = new THREE.Box3(), q = new THREE.Box3(), c = V(), g = V(), merk = new Map(), zurueck = new THREE.Matrix4(), orte = []; let zahl = 0;
  for (const n of [...szene.children]) {
    const art1 = n.name.startsWith('rad_') ? 'rad' : n.name.startsWith('rolle_') ? 'rolle' : null, e = art1 && d[art1]; if (!e) continue;
    k.makeEmpty(); n.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); k.union(q.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, o.matrixWorld))); } }); if (k.isEmpty()) continue;
    k.getCenter(c); k.getSize(g); const s = Math.sign(c.x), r = Math.max(g.y, g.z) / 2, b = e.b ?? g.x, aussen = e.aussen ?? Math.max(Math.abs(k.min.x), Math.abs(k.max.x)), zahn = art1 === 'rolle' && c.z < -3;
    const key = [art1, s, r.toFixed(2), b.toFixed(2), zahn].join(); let geo = merk.get(key); if (!geo) merk.set(key, geo = (art1 === 'rad' ? reifenBauen : rolleBauen)({ r, b, s, felge: e.felge, fein, zahn }));
    while (n.children.length) n.remove(n.children[0]); if (n.isMesh) continue;
    zurueck.multiplyMatrices(M, n.matrixWorld).invert(); const netz = new THREE.Mesh(geo.clone().applyMatrix4(lageM(s * (aussen - b / 2), c.y, c.z)).applyMatrix4(zurueck), radStoff()); netz.name = 'radneu'; n.add(netz); zahl++; orte.push({ art: art1, s, y: c.y, z: c.z, r, innen: aussen - b - 0.06 });
  }
  const weg = orte.filter(o => d[o.art].naben); if (weg.length) szene.traverse(o => { if (o.isMesh && !o.name.startsWith('radneu')) nabenWeg(o, weg, M); });
  return zahl;
}
// Alte, eckige Naben stecken beim Boxer in der Karosserie: Dreiecke ganz im Zylinder eines Rads entfallen
function nabenWeg(o, orte, M) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, L = new THREE.Matrix4().multiplyMatrices(M, o.matrixWorld), v = V(), T = p.count / 3, bleibt = [], im = (i, q) => { v.fromBufferAttribute(p, i).applyMatrix4(L); return v.x * q.s > q.innen && Math.hypot(v.y - q.y, v.z - q.z) < q.r * 0.9; };
  for (let t = 0; t < T; t++) if (!orte.some(q => im(t * 3, q) && im(t * 3 + 1, q) && im(t * 3 + 2, q))) bleibt.push(t); if (bleibt.length === T) return;
  const n = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const z = a.itemSize, aus = new Float32Array(bleibt.length * 3 * z); let w = 0; for (const t of bleibt) for (let e = 0; e < 3; e++) for (let c = 0; c < z; c++) aus[w++] = a.getComponent(t * 3 + e, c); n.setAttribute(k, new THREE.BufferAttribute(aus, z)); }
  o.geometry = n;
}

// --- Anbauteile (je ein Bauplan; m = Lage)
const OLIV = 0x3b4330, TARP = 0x4a4a35, STAHL = 0x4a4a46, HOLZ = 0x6b5234, GURT = 0x2b2a22, SCHWARZ = 0x1a1a18;
const B = {
  kanister(t, m, f = OLIV) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.kasten(0.34, 0.40, 0.15, f, a(0, 0.2, 0)); t.kasten(0.30, 0.34, 0.165, f, a(0, 0.2, 0)); for (const w of [0.7, -0.7]) t.kasten(0.36, 0.035, 0.17, f, a(0, 0.2, 0, 0, 0, w)); for (const z of [-0.045, 0, 0.045]) t.kasten(0.16, 0.02, 0.018, f, a(-0.02, 0.46, z)); for (const x of [-0.1, 0.06]) t.kasten(0.02, 0.06, 0.11, f, a(x, 0.43, 0)); t.walze(0.03, 0.06, STAHL, a(0.12, 0.43, 0, 0, 0, -0.3), 10); t.kasten(0.36, 0.03, 0.18, GURT, a(0, 0.28, 0)); },
  plane(t, m, l = 1.2, r = 0.13, f = TARP) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.walze(r, l, f, a(0, r, 0, 0, 0, Math.PI / 2), 12); t.walze(r * 0.8, l + 0.05, 0x3d3d2c, a(0, r, 0, 0, 0, Math.PI / 2), 10); for (const x of [-0.36, 0.36]) { t.walze(r * 1.07, 0.04, GURT, a(x * l, r, 0, 0, 0, Math.PI / 2), 12); t.kasten(0.05, 0.05, 0.02, STAHL, a(x * l, r, r * 1.07)); } },
  rucksack(t, m, f = 0x41452f) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); const g = new THREE.SphereGeometry(0.5, 10, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) for (const [s, w] of [['X', 0.40], ['Y', 0.52], ['Z', 0.26]]) { const v = p['get' + s](i) * 2; p['set' + s](i, Math.sign(v) * Math.pow(Math.abs(v), 0.45) * w / 2); } g.computeVertexNormals(); t.dazu(g, f, a(0, 0.26, 0)); for (const x of [-0.15, 0.15]) t.kasten(0.12, 0.2, 0.08, 0x383c29, a(x, 0.18, 0.14)); t.kasten(0.34, 0.16, 0.05, 0x383c29, a(0, 0.42, 0.12, 0.35)); for (const x of [-0.08, 0.08]) t.kasten(0.03, 0.5, 0.29, GURT, a(x, 0.27, 0)); },
  kiste(t, m, b = 0.8, h = 0.3, d = 0.3, f = OLIV) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.kasten(b, h * 0.8, d, f, a(0, h * 0.4, 0)); t.kasten(b + 0.03, h * 0.2, d + 0.03, f, a(0, h * 0.88, 0)); for (const x of [-0.3, 0.3]) { t.kasten(0.05, 0.09, 0.02, STAHL, a(x * b, h * 0.76, d / 2 + 0.015)); t.kasten(0.03, h * 0.75, 0.015, f, a(x * b * 1.35, h * 0.38, d / 2 + 0.007)); } t.kasten(0.14, 0.02, 0.03, SCHWARZ, a(0, h * 0.5, d / 2 + 0.025)); },
  spaten(t, m) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.walze(0.017, 0.8, HOLZ, a(0, 0.05, 0, Math.PI / 2), 8); t.kasten(0.12, 0.03, 0.03, HOLZ, a(0, 0.05, -0.41)); t.kasten(0.19, 0.012, 0.26, STAHL, a(0, 0.045, 0.5, 0.06)); for (const z of [-0.22, 0.22]) t.kasten(0.06, 0.075, 0.035, SCHWARZ, a(0, 0.035, z)); },
  axt(t, m) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.walze(0.018, 0.78, HOLZ, a(0, 0.05, 0, Math.PI / 2), 8); t.kasten(0.2, 0.03, 0.09, STAHL, a(0.05, 0.05, 0.37)); for (const z of [-0.2, 0.2]) t.kasten(0.06, 0.075, 0.035, SCHWARZ, a(0, 0.035, z)); },
  brecheisen(t, m) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.walze(0.015, 1.3, STAHL, a(0, 0.04, 0, Math.PI / 2), 6); for (const z of [-0.4, 0.4]) t.kasten(0.05, 0.06, 0.03, SCHWARZ, a(0, 0.03, z)); },
  luke(t, m, r = 0.3, f = OLIV) { const a = (x, y, z, rx = 0, ry = 0, rz = 0) => m.clone().multiply(lageM(x, y, z, rx, ry, rz)); t.walze(r * 1.12, 0.05, f, a(0, 0.025, 0), 24); t.walze(r, 0.05, f, a(0, 0.07, 0), 24, r * 0.94); t.kasten(r * 0.8, 0.05, 0.1, f, a(0, 0.06, -r * 1.05)); t.rohr([V(-0.07, 0.09, r * 0.5), V(-0.05, 0.14, r * 0.5), V(0.05, 0.14, r * 0.5), V(0.07, 0.09, r * 0.5)], 0.01, STAHL, 8, m); for (const w of [-0.9, 0, 0.9]) { const R = m.clone().multiply(lageM(0, 0, 0, 0, w)); t.kasten(0.15, 0.1, 0.09, f, R.clone().multiply(lageM(0, 0.05, r * 1.25))); t.kasten(0.12, 0.05, 0.012, 0x0c1418, R.clone().multiply(lageM(0, 0.065, r * 1.25 + 0.046))); } },
  kachel(t, m, b = 0.3, h = 0.07, d = 0.26, f = 0x363d2c) { const a = (x, y, z) => m.clone().multiply(lageM(x, y, z)); t.kasten(b, h, d, f, a(0, h / 2, 0)); for (const x of [-1, 1]) t.walze(0.014, 0.02, STAHL, a(x * b * 0.36, h + 0.008, -d * 0.33), 6); },
  kettenglied(t, m) { const a = (x, y, z, rx = 0) => m.clone().multiply(lageM(x, y, z, rx)); t.kasten(0.5, 0.05, 0.15, 0x3a3631, a(0, 0.03, 0)); for (const x of [-0.13, 0.13]) t.kasten(0.2, 0.03, 0.11, 0x1c1c1a, a(x, 0.068, 0)); t.walze(0.02, 0.6, 0x4a453d, m.clone().multiply(lageM(0, 0.03, 0.09, 0, 0, Math.PI / 2)), 8); },
  fassdeckel(t, m, r) { t.walze(r, 0.03, 0x2f3628, m, 24); t.walze(r * 0.2, 0.05, STAHL, m.clone().multiply(lageM(r * 0.45, 0, 0)), 10); },
  schaekel(t, m) { t.dazu(new THREE.TorusGeometry(0.065, 0.018, 6, 14), 0x565650, m.clone().multiply(lageM(0, -0.05, 0.05, 0.35))); t.kasten(0.05, 0.14, 0.09, OLIV, m.clone().multiply(lageM(-0.07, 0.02, 0.03))); t.kasten(0.05, 0.14, 0.09, OLIV, m.clone().multiply(lageM(0.07, 0.02, 0.03))); },
  leuchte(t, m) { t.kasten(0.2, 0.1, 0.06, SCHWARZ, m.clone().multiply(lageM(0, 0, 0.03))); t.kasten(0.07, 0.06, 0.012, 0x6e1410, m.clone().multiply(lageM(-0.05, 0, 0.065))); t.kasten(0.05, 0.06, 0.012, 0x8a4a10, m.clone().multiply(lageM(0.05, 0, 0.065))); },
  scheinwerfer(t, m) { const q = m.clone().multiply(lageM(0, 0.1, 0, Math.PI / 2)); t.walze(0.085, 0.12, SCHWARZ, q, 16, 0.1); t.walze(0.085, 0.012, 0xb9b8ac, q.clone().multiply(lageM(0, 0.061, 0)), 16); for (const x of [-0.12, 0.12]) t.rohr([V(x, 0, -0.06), V(x, 0.18, 0), V(x, 0.2, 0.12), V(x, 0, 0.14)], 0.009, STAHL, 8, m); t.rohr([V(-0.12, 0.2, 0.1), V(0.12, 0.2, 0.1)], 0.009, STAHL, 2, m); },
  // Scheinwerfer im Schutzbügel: schwarzes Gehäuse, helles Glas, Tarnlicht und Blinker daneben (vorn = +z)
  lampe(t, m, s = 1) { const a = (x, y, z) => m.clone().multiply(lageM(x, y, z, Math.PI / 2)); t.walze(0.09, 0.07, SCHWARZ, a(0, 0, 0.0), 18, 0.095); t.walze(0.08, 0.012, 0xd8d6c6, a(0, 0, 0.038), 18); t.walze(0.05, 0.016, 0xf2f0e4, a(0, 0, 0.04), 14); t.kasten(0.07, 0.05, 0.04, SCHWARZ, m.clone().multiply(lageM(s * 0.14, 0.03, 0))); t.kasten(0.055, 0.036, 0.012, 0xb8621a, m.clone().multiply(lageM(s * 0.14, 0.03, 0.024))); },
  belag(t, m, b = 0.6, l = 0.6) { t.kasten(b, 0.012, l, 0x23271e, m.clone().multiply(lageM(0, 0.004, 0))); },   // rauer, rutschfester Anstrich
  antenne(t, m, h = 2.4) { const a = (x, y, z) => m.clone().multiply(lageM(x, y, z)); t.walze(0.06, 0.09, OLIV, a(0, 0.045, 0), 10, 0.05); t.walze(0.028, 0.16, SCHWARZ, a(0, 0.16, 0), 8, 0.02); t.rohr([V(0, 0.2, 0), V(0, h * 0.45, -0.01), V(0, h * 0.8, -0.045), V(0, h, -0.09)], 0.008, SCHWARZ, 12, m); },   // wenig gebogen: beim Brand fällt der Stab weg (client/wrackschaden.mjs, unter 12 cm), der Fuß bleibt
  griff(t, m, l = 0.3) { t.rohr([V(0, 0, -l / 2), V(0, 0.05, -l / 2 + 0.02), V(0, 0.05, l / 2 - 0.02), V(0, 0, l / 2)], 0.01, STAHL, 8, m); },
  tritt(t, m, b = 0.3) { t.rohr([V(-b / 2, 0, 0), V(-b / 2, -0.02, 0.1), V(b / 2, -0.02, 0.1), V(b / 2, 0, 0)], 0.013, STAHL, 10, m); },
  schrauben(t, m, l = 1, n = 8) { for (let i = 0; i < n; i++) t.walze(0.014, 0.018, 0x4d4d45, m.clone().multiply(lageM((i / (n - 1) - 0.5) * l, 0.008, 0)), 6); },
  balken(t, m, l = 2.3, r = 0.13) { t.walze(r, l, 0x5d4a33, m.clone().multiply(lageM(0, 0, 0, 0, 0, Math.PI / 2)), 11, r * 0.9); for (const x of [-0.35, 0.35]) t.walze(r * 1.1, 0.05, STAHL, m.clone().multiply(lageM(x * l, 0, 0, 0, 0, Math.PI / 2)), 11); },
};
// Strahlmessung am Modell (Meter): oben(x, z) → Höhe der Oberseite, seite(y, z, s) → |x| der Bordwand, ende(x, y, s) → z von Heck/Bug
export function messer(szene, M, nur) {
  const ray = new THREE.Raycaster(), netze = []; szene.traverse(o => { if (o.isMesh && (o.name === 'turm_netz' || !/netz|abzeichen|antenne/i.test(o.name)) && nur(o)) netze.push(o); });
  const inv = M.clone().invert(), a = V(), b = V(), p = V();
  const t = (von, richtung) => { a.copy(von).applyMatrix4(inv); b.copy(von).add(richtung).applyMatrix4(inv).sub(a).normalize(); ray.set(a, b); ray.far = Infinity; const h = ray.intersectObjects(netze, false)[0]; return h ? p.copy(h.point).applyMatrix4(M).clone() : null; };
  return { oben: (x, z, ab = 9) => t(V(x, ab, z), V(0, -1, 0))?.y, seite: (y, z, s) => t(V(s * 6, y, z), V(-s, 0, 0))?.x, ende: (x, y, s, ab = 12) => t(V(x, y, s * ab), V(0, 0, -s))?.z };
}
// Bauplan: [Teil, Auflage, …Ort, Zusatz]. 'o' x z ry = auf der Oberseite; 's' s y z = an der Bordwand (y des Teils zeigt nach außen); 'w' s y z = steht außen an der Wand; 'h' s x y = an Heck (−1)/Bug (+1); 'x' x y z = genau dort, Achse quer
// Auf dem Rumpf bleiben die Plätze der Aufgesessenen frei (gemeinsam/vorruecken.mjs sitzplaetze, geprüft in tests/panzerteile.test.mjs)
export const PLAN = {
  leopard: { rumpf: [
    ['seil', [[1.25, -4.2], [1.3, -3.2], [1.15, -2.2], [1.3, -1.4]]], ['seil', [[-1.25, -4.2], [-1.3, -3.2], [-1.15, -2.2], [-1.3, -1.4]]], ['spaten', 'o', 1.6, -2.4, 0], ['axt', 'o', -1.6, -2.5, 0], ['brecheisen', 'o', 1.6, -3.8, 0],
    ...[-0.3, 0.3].flatMap(x => [0, 1].map(i => ['kettenglied', 'h', -1, x * 1.9, 1.22 + i * 0.19])), ['schaekel', 'h', -1, 0.95, 0.95], ['schaekel', 'h', -1, -0.95, 0.95], ['leuchte', 'h', -1, 1.4, 1.35], ['leuchte', 'h', -1, -1.4, 1.35]],
  turm: [['plane', 'o', 0, -3.3, 0, 1.7, 0.14], ['kiste', 'o', 0.85, -2.7, Math.PI / 2, 0.7, 0.26, 0.4], ['rucksack', 'h', -1, 0.75, 2.0], ['rucksack', 'h', -1, 0.25, 2.02], ['kanister', 'h', -1, -0.35, 2.02], ['kanister', 'h', -1, -0.78, 2.02], ['griff', 'o', 1.0, -1.7, 0], ['griff', 'o', -1.0, -1.7, 0]] },
  marder: { rumpf: [['plane', 'o', 0, -1.65, 0.05, 1.1, 0.12], ['kanister', 'h', -1, 1.25, 1.35], ['kanister', 'h', -1, -1.25, 1.35], ['seil', [[1.3, -2.6], [1.35, -1.6], [1.25, -0.6], [1.35, 0.3]]], ['schaekel', 'h', -1, 0.9, 0.85], ['schaekel', 'h', -1, -0.9, 0.85]], turm: [] },
  puma: { rumpf: [['seil', [[1.2, -3.0], [1.25, -2.0], [1.1, -1.0], [1.25, 0.2]]], ['kanister', 'h', -1, 0.95, 1.3], ['kanister', 'h', -1, 0.55, 1.3], ['schaekel', 'h', -1, 1.0, 0.8], ['schaekel', 'h', -1, -1.0, 0.8], ['griff', 's', 1, 1.75, -1.0], ['griff', 's', 1, 1.75, 0.6], ['griff', 's', -1, 1.75, -1.0], ['griff', 's', -1, 1.75, 0.6]], turm: [['plane', 'o', 0.3, -1.75, 0, 0.9, 0.1]] },
  boxer: { rumpf: [...boxerTeile(), ['luke', 'o', 0.55, 1.35, 0, 0.28], ['luke', 'o', -0.5, -1.6, 0, 0.32], ['luke', 'o', 0.5, -1.6, 0, 0.32], ['plane', 'o', 0, -3.2, 0, 1.6, 0.13]], turm: [] },
  skyranger: { rumpf: [...boxerTeile(), ['luke', 'o', 0.55, 1.7, 0, 0.28]], turm: [] },
  t80: { rumpf: [...[0, 1, 2].flatMap(i => [-3, -2, -1, 0, 1, 2, 3].map(x => ['kachel', 'o', x * 0.32, 2.15 - i * 0.34, 0, 0.29, 0.075, 0.3])), ...[1, -1].flatMap(s => [0, 1, 2, 3].map(i => ['platte', 's', s, 0.98, 1.75 - i * 0.62])), ['balken', 'h', -1, 0, 0.98], ['seil', [[1.35, -3.4], [1.4, -2.6], [1.3, -1.8], [1.4, -1.0]]], ...[1, -1].map(s => ['fassdeckel', 'x', s * 0.9, 1.34, -4.45, 0.295]), ['spaten', 'o', 1.6, -2.4, 0], ['scheinwerfer', 'o', 1.15, 2.2, 0], ['scheinwerfer', 'o', -1.15, 2.2, 0]],
    turm: [['plane', 'o', 0.2, -2.5, 0, 1.3, 0.12], ['kiste', 'h', -1, -0.6, 1.62, 0.6, 0.26, 0.24], ['luke', 'o', 0.42, -1.35, 0, 0.26]] },
  btr82: { rumpf: [['seil', [[1.0, -3.2], [1.05, -2.2], [0.95, -1.2], [1.05, -0.4]]], ['plane', 'o', 0.15, -2.3, 0, 1.1, 0.12], ['kanister', 'o', -0.8, -2.35, 1.57], ['spaten', 'o', -1.0, -1.0, 0], ['schaekel', 'h', 1, 0.6, 1.0], ['schaekel', 'h', 1, -0.6, 1.0], ['schaekel', 'h', -1, 0.7, 1.0], ['schaekel', 'h', -1, -0.7, 1.0]], turm: [] },
  // 23.12. PzH 2000: Scheinwerfer und Rückleuchten, Abschleppseile, Werkzeug, Ersatzglieder am Bug, rutschfeste Trittflächen, Antennen
  pzh: { rumpf: [...[1, -1].flatMap(s => [['lampe', 'h', 1, s * 1.42, 1.79, s], ['leuchte', 'h', -1, s * 1.45, 1.35], ['schaekel', 'h', -1, s * 0.8, 0.85], ['schaekel', 'h', 1, s * 0.75, 0.95], ['tritt', 'w', s, 1.1, -4.4], ['griff', 's', s, 1.75, -3.8], ['belag', 'o', s * 0.72, 1.35, 0, 0.75, 0.8], ['belag', 'o', s * 0.45, -0.95, 0, 0.7, 0.45]]),
    ['kettenglied', 'h', 1, 0.0, 1.05], ['kettenglied', 'h', 1, 0.0, 1.22], ['seil', [[-1.12, -1.0], [-1.2, -0.4], [-1.1, 0.2], [-1.18, 0.7]]], ['spaten', 'o', 1.6, -0.35, 0], ['axt', 'o', -1.62, -0.35, 0], ['brecheisen', 'o', -1.45, -0.35, 0]],
  turm: [['plane', 'o', 0.3, -2.6, 0, 1.4, 0.13], ['kanister', 'o', -0.9, -2.4, 1.57], ['kanister', 'o', -0.9, -2.05, 1.57], ['antenne', 'o', 0.78, -5.0, 0, 2.6], ['antenne', 'o', -0.78, -5.0, 0, 2.2], ['belag', 'o', 0.0, -4.55, 0, 0.95, 0.8], ['griff', 'o', 0.62, -4.3, 0], ['griff', 'o', -0.62, -4.3, 0]] },
};
function boxerTeile() {
  return [...[1, -1].flatMap(s => [['kiste', 'w', s, 1.52, -2.95, 0.75, 0.34, 0.2], ['griff', 's', s, 1.75, -0.3], ['schrauben', 's', s, 1.42, -0.2, 2.6, 12], ['schrauben', 's', s, 1.42, 2.2, 1.4, 7], ['tritt', 'w', s, 1.02, -0.2]]), ['kanister', 'w', 1, 1.5, 0.75], ['kanister', 'w', 1, 1.5, 0.35], ['kanister', 'w', -1, 1.5, 0.55],
    ['seil', [[1.0, -3.0], [1.05, -2.0], [0.95, -1.0], [1.05, 0.2]]], ['spaten', 'o', -1.0, -0.6, 0], ['axt', 'o', -1.0, -2.2, 0], ['schaekel', 'h', -1, 0.75, 0.82], ['schaekel', 'h', -1, -0.75, 0.82], ['schaekel', 'h', 1, 0.6, 1.0], ['schaekel', 'h', 1, -0.6, 1.0], ...[0, 1, 2, 3].map(i => ['tritt', 'h', -1, -0.95, 1.1 + i * 0.36])];
}
B.platte = (t, m) => { t.kasten(0.58, 0.06, 0.5, 0x363d2c, m.clone().multiply(lageM(0, 0.03, 0))); for (const x of [-0.2, 0.2]) for (const z of [-0.18, 0.18]) t.walze(0.02, 0.02, STAHL, m.clone().multiply(lageM(x, 0.068, z)), 6); };
const GROSS = new Set(['plane', 'kiste', 'balken', 'rucksack', 'platte', 'kanister']);   // diese auch am Fernmodell
let TEILSTOFF = null; export const teilStoff = () => TEILSTOFF ??= new THREE.MeshStandardMaterial({ name: 'anbau', vertexColors: true, roughness: 0.8, metalness: 0.15 });
export function anbauen(szene, art, M, fern = false) {
  const P = PLAN[art]; if (!P) return 0; const turm = szene.getObjectByName('turm'), rohr = szene.getObjectByName('rohr'), unter = (o, w) => { for (let q = o; q; q = q.parent) if (q === w) return true; return false; }; let zahl = 0;
  for (const [teil, liste] of Object.entries(P)) {
    if (!liste.length || (teil === 'turm' && !turm)) continue; const m = messer(szene, M, o => (teil === 'turm' ? unter(o, turm) && !(rohr && unter(o, rohr)) : !(turm && unter(o, turm)) && !(rohr && unter(o, rohr)))), t = new Teile();
    for (const [was, auf, a, b, c, ...zu] of liste) {
      if (fern && !GROSS.has(was)) continue;
      if (was === 'seil') { const pkt = auf.map(([x, z]) => { const y = m.oben(x, z); return y === undefined ? null : V(x, y + 0.025, z); }); if (pkt.some(q => !q)) continue; const ys = pkt.map(q => q.y); if (Math.max(...ys) - Math.min(...ys) > 0.5) continue; t.rohr(pkt, 0.017, 0x57544c, 32); for (const q of [pkt[0], pkt.at(-1)]) t.dazu(new THREE.TorusGeometry(0.05, 0.016, 6, 12).rotateX(Math.PI / 2), 0x57544c, lageM(q.x, q.y, q.z)); zahl++; continue; }
      let L = null;
      if (auf === 'o') { const d = 0.12, y = m.oben(a, b), v = m.oben(a, b + d), h = m.oben(a, b - d), l = m.oben(a + d, b), r = m.oben(a - d, b); if (y === undefined) continue;
        const nx = v !== undefined && h !== undefined && Math.abs(v - h) < 0.3 ? -Math.atan2(v - h, 2 * d) : 0, nz = l !== undefined && r !== undefined && Math.abs(l - r) < 0.3 ? Math.atan2(l - r, 2 * d) : 0;
        L = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(nx, 0, nz)).setPosition(a, y - 0.004, b).multiply(lageM(0, 0, 0, 0, c)); if (was === 'antenne') L = lageM(a, y - 0.02, b); }
      else if (auf === 's' || auf === 'w') { const x = m.seite(b, c, a); if (x === undefined || Math.abs(x) < 0.7) continue; const x2 = m.seite(b + 0.1, c, a) ?? x, kipp = Math.abs(x2 - x) < 0.15 ? Math.atan2((x - x2) * a, 0.1) : 0;
        L = auf === 's' ? new THREE.Matrix4().makeRotationZ(-a * (Math.PI / 2 - kipp)).setPosition(x, b, c).multiply(was === 'schrauben' ? lageM(0, 0, 0, 0, Math.PI / 2) : lageM(0, 0, 0, 0, was === 'platte' ? Math.PI / 2 : 0)) : lageM(x + a * (was === 'kiste' ? zu[2] / 2 : was === 'tritt' ? 0 : 0.09), b, c, 0, a * Math.PI / 2); }
      else if (auf === 'h') { const z = m.ende(b, c, a); if (z === undefined) continue; L = lageM(b, c, z + a * ({ rucksack: 0.14, kanister: 0.09, balken: 0.14, kiste: (zu[2] ?? 0.3) / 2 }[was] ?? 0), 0, a < 0 ? Math.PI : 0); if (was === 'kettenglied') L.multiply(lageM(0, 0, 0, Math.PI / 2)); }
      else if (auf === 'x') L = lageM(a, b, c, 0, 0, Math.PI / 2);
      if (!L) continue; B[was](t, L, ...zu); zahl++;
    }
    if (t.leer) continue; const ziel = teil === 'turm' ? turm : szene, g = t.geometrie().applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, ziel.matrixWorld).invert()), n = new THREE.Mesh(g, teilStoff()); n.name = 'anbau_' + teil; ziel.add(n);
  }
  return zahl;
}
