// 0.96.0 Baumbruch: Die Baummodelle sind unten offen (Stammfuß ohne Deckfläche) – ein gefällter Baum zeigte dort eine hohle Röhre.
// Hier kommt ein Bruchstück dazu: helle Holzfläche mit gezackter Kante und spitzen Spreißeln, die nach unten (beim liegenden Stamm: nach hinten) abstehen.
// Fest aus dem Modell (kein Zufall), im normierten Modellraum (Höhe 1); steht der Baum, liegt alles im Boden.
import * as THREE from 'three';

const ZACKEN = 16, SPREISSEL = 9;
// Eckfarben rechnet three linear: die Werte sind als Bildschirmfarben (sRGB) gemeint, sonst wird das Holz fast weiß und überstrahlt (Gregor 8.12.: „Baumstümpfe nicht realistisch“)
const lin = f => f.map(v => v ** 2.2);
const HELL = lin([0.74, 0.6, 0.4]), MITTEL = lin([0.56, 0.41, 0.25]), DUNKEL = lin([0.36, 0.26, 0.16]), RINDE = lin([0.22, 0.17, 0.13]);
const zufall = n => Math.abs(Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1;

// Mitte und Radius des Stammfußes aus den Eckpunkten dicht über dem Boden (normiert: Höhe 1); null, wenn nichts gefunden
// 17.12. nur das Holz: bei einer Ultra-Kiefer hängen Nadeln bis zum Boden, die Bruchfläche wurde damit achtmal zu groß (Gregor: „die Wurzeln nach dem Umstürzen sind riesig“)
export function fussRing(teile, grenze = 0.02) {
  const v = new THREE.Vector3(), pk = [];
  for (const t of teile) { if ([].concat(t.mat ?? []).some(m => m.alphaTest > 0 || /leaves|laub/i.test(m.name ?? ''))) continue; const p = t.geo.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(t.m); if (v.y < grenze) pk.push([v.x, v.z]); } }
  if (pk.length < 3) return null;
  let cx = 0, cz = 0; for (const [x, z] of pk) { cx += x; cz += z; } cx /= pk.length; cz /= pk.length;
  const d = pk.map(([x, z]) => Math.hypot(x - cx, z - cz)).sort((a, b) => a - b), r = d[Math.floor(d.length * 0.5)];
  return r > 1e-4 ? { x: cx, z: cz, r } : null;
}

// Geometrie des Bruchstücks (nicht indiziert, Eckfarben): Deckfläche + Spreißel
export function bruchGeometrie(ring, saat = 1) {
  const pos = [], far = [], { x: cx, z: cz, r } = ring;
  const dreieck = (a, b, c, fa, fb = fa, fc = fa) => { pos.push(...a, ...b, ...c); far.push(...fa, ...fb, ...fc); };
  // Deckfläche: Fächer, leicht nach innen gewölbt (Mitte etwas höher), Rand zackig
  const rand = [];
  for (let k = 0; k < ZACKEN; k++) { const w = k / ZACKEN * Math.PI * 2, f = k % 2 ? 0.98 + 0.08 * zufall(k + saat) : 0.95 + 0.06 * zufall(k * 3 + saat); rand.push([cx + Math.cos(w) * r * f, -r * (0.04 + 0.35 * (k % 2) * (0.4 + zufall(k + 9 + saat))), cz + Math.sin(w) * r * f]); }
  const mitte = [cx, r * 0.12, cz];
  for (let k = 0; k < ZACKEN; k++) dreieck(mitte, rand[k], rand[(k + 1) % ZACKEN], HELL, k % 2 ? MITTEL : HELL, k % 2 ? HELL : MITTEL);
  // 16.12. Rindenkragen im Stamm (etwas über dem Fuß, innen, beim stehenden Baum unsichtbar) bis zur zackigen Kante: ohne ihn klaffte beim liegenden Baum eine Lücke zwischen Stamm und Bruchfläche
  const ringAn = (f, y) => rand.map((_, k) => { const w = k / ZACKEN * Math.PI * 2; return [cx + Math.cos(w) * r * f, r * y, cz + Math.sin(w) * r * f]; }), innen = ringAn(0.8, 0.08), kante = ringAn(1.04, 0);
  for (let k = 0; k < ZACKEN; k++) { const n = (k + 1) % ZACKEN; for (const [o, u, fo, fu] of [[innen, kante, RINDE, RINDE], [kante, rand, RINDE, MITTEL]]) { dreieck(o[k], u[n], u[k], fo, fu, fu); dreieck(o[k], o[n], u[n], fo, fo, fu); } }
  // Spreißel: dünne Pyramiden vom Rand nach unten, leicht nach außen/innen geneigt, verschieden lang
  for (let s = 0; s < SPREISSEL; s++) {
    const w = (s + 0.5 * zufall(s + saat)) / SPREISSEL * Math.PI * 2, rr = r * (0.55 + 0.4 * zufall(s * 5 + saat)), lang = r * (0.35 + 0.55 * zufall(s * 7 + saat)), breit = r * (0.1 + 0.08 * zufall(s * 11 + saat));   // kurze Spreißel statt meterlanger Stacheln
    const fx = cx + Math.cos(w) * rr, fz = cz + Math.sin(w) * rr, nei = (zufall(s * 13 + saat) - 0.4) * 0.8;
    const spitze = [fx + Math.cos(w) * lang * nei, -lang, fz + Math.sin(w) * lang * nei];
    const t = [-Math.sin(w), Math.cos(w)], rad = [Math.cos(w), Math.sin(w)];
    const a = [fx + t[0] * breit, 0.01 * r, fz + t[1] * breit], b = [fx - t[0] * breit, 0.01 * r, fz - t[1] * breit], c = [fx + rad[0] * breit * 0.8, 0.01 * r, fz + rad[1] * breit * 0.8];
    dreieck(a, b, spitze, MITTEL, MITTEL, DUNKEL); dreieck(b, c, spitze, MITTEL, HELL, DUNKEL); dreieck(c, a, spitze, HELL, MITTEL, DUNKEL);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(far, 3));
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

// Modellteil für den Pool ({ geo, mat, m }) oder null
export function bruchTeil(teile, saat = 1) {
  const ring = fussRing(teile); if (!ring) return null;
  return { geo: bruchGeometrie(ring, saat), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, flatShading: true }), m: new THREE.Matrix4() };
}

// 0.99.44 Baumstumpf (Baum auf 1 m abgebrochen, gemeinsam/baeume.mjs KNICK): Einheitsstück (Radius 1, Höhe 1) – Rinde als leicht kegeliger Zylinder,
// oben die Bruchfläche mit den Spreißeln nach oben (45 % ihrer Länge, die Bruchfläche liegt etwas unter dem Rindenrand). Je Stumpf skaliert (Radius, Höhe, Radius) als Instanz.
export function stumpfGeometrie() {
  const t = stumpfTeile(), g = new THREE.BufferGeometry(), r = t.rinde.attributes.position, k = t.kappe.attributes.position, RINDE = [lin([0.3, 0.2, 0.14]), lin([0.36, 0.25, 0.17])];
  const far = []; for (let i = 0; i < r.count; i++) far.push(...RINDE[Math.floor(i / 6) % 2]); for (let i = 0; i < k.count; i++) far.push(t.kappe.attributes.color.getX(i), t.kappe.attributes.color.getY(i), t.kappe.attributes.color.getZ(i));
  g.setAttribute('position', new THREE.Float32BufferAttribute([...r.array, ...k.array], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(far, 3));
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// 20.12. Gregor („verbliebene Baumstümpfe sollen die gleiche Textur haben wie die umgefallenen Bäume“): Stumpf in zwei Teilen – Rindenmantel mit UV
// (u rundum 0..1, v = Höhe im Einheitsstück; client/pflanzen.mjs rechnet v je Instanz auf Meter um und legt die Rinde der Baummodelle darauf) und Bruchkappe mit Farben
export function stumpfTeile() {
  const pos = [], uv = [], N = 12, rand = k => 0.86 + 0.3 * zufall((k % N) * 7 + 3);   // Rindenrand ungleich hoch: ausgefranster Bruch statt Tischplatte
  for (let k = 0; k < N; k++) {
    const w0 = k / N * Math.PI * 2, w1 = (k + 1) / N * Math.PI * 2, u = 1.08, o = 0.97;   // unten breiter (Wurzelanlauf)
    const a = [Math.cos(w0) * u, -0.15, Math.sin(w0) * u], b = [Math.cos(w1) * u, -0.15, Math.sin(w1) * u], c = [Math.cos(w1) * o, rand(k + 1), Math.sin(w1) * o], d = [Math.cos(w0) * o, rand(k), Math.sin(w0) * o];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c); const u0 = k / N, u1 = (k + 1) / N; uv.push(u0, a[1], u1, c[1], u1, b[1], u0, a[1], u0, d[1], u1, c[1]);
  }
  const rinde = new THREE.BufferGeometry(); rinde.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rinde.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rinde.computeVertexNormals(); rinde.computeBoundingSphere();
  const kp = [], kf = [], kappe = bruchGeometrie({ x: 0, z: 0, r: 0.93 }, 5), p = kappe.attributes.position, c = kappe.attributes.color;
  for (let i = 0; i < p.count; i += 3) for (const j of [0, 2, 1]) { kp.push(p.getX(i + j), 0.88 - p.getY(i + j) * 0.45, p.getZ(i + j)); kf.push(c.getX(i + j), c.getY(i + j), c.getZ(i + j)); }   // gespiegelt: Reihenfolge der Ecken tauschen
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setAttribute('color', new THREE.Float32BufferAttribute(kf, 3)); kg.computeVertexNormals(); kg.computeBoundingSphere();
  return { rinde, kappe: kg };
}
