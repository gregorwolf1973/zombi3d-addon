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

// 25.12. Marder: Laufrollen, Stützrollen, Leit- und Treibrad stecken im Modell mit im Wannennetz. Beim Laden (client/weltobjekte.mjs) werden die zusammenhängenden Teile, die um eine Radachse
// liegen, als Knoten rolle_<l|r><nr> (Drehpunkt = Achse) herausgelöst, die Schwingarme dahinter als Knoten laufwerk: so drehen sich die Rollen und bleiben samt Kette am Boden, wenn die Wanne schwingt.
// Maße in Modelleinheiten (m): Rad = Teil mit runder Seitenansicht ab RAD.ab, Mitte höchstens RAD.oben über dem Boden, mindestens RAD.aussen neben der Mitte, mindestens RAD.ecken Punktnummern (20 Dreiecke; Bleche und Kästen haben weniger)
const RAD = { ab: 0.24, rund: 0.06, ecken: 60, oben: 0.98, aussen: 0.7, arm: 0.36, armOben: 0.62 };
export function rollenAbtrennen(wurzel) {
  if (wurzel.children.some(n => n.name.startsWith('rolle_'))) return 0; wurzel.updateMatrixWorld(true); const zurueck = wurzel.matrixWorld.clone().invert(), V = new THREE.Vector3(), M = new THREE.Matrix4(), teile = [];
  wurzel.traverse(m => {
    if (!m.isMesh) return; let q = m; while (q.parent && q.parent !== wurzel) q = q.parent; if (/^(turm|abzeichen|kette_)/.test(q.name)) return;
    const P = m.geometry.attributes.position, I = m.geometry.index, n = P.count, ort = new Float32Array(n * 3), e = Int32Array.from({ length: n }, (_, i) => i), f = a => { while (e[a] !== a) a = e[a] = e[e[a]]; return a; }, da = new Map(); M.multiplyMatrices(zurueck, m.matrixWorld);
    for (let i = 0; i < n; i++) { V.fromBufferAttribute(P, i).applyMatrix4(M).toArray(ort, i * 3); const k = `${Math.round(V.x * 500)},${Math.round(V.y * 500)},${Math.round(V.z * 500)}`, a = da.get(k); if (a === undefined) da.set(k, i); else e[f(i)] = f(a); }
    const z = I ? I.count : n, an = i => (I ? I.getX(i) : i); for (let i = 0; i < z; i += 3) { const a = f(an(i)); e[f(an(i + 1))] = a; e[f(an(i + 2))] = a; }
    const T = new Map(); for (let i = 0; i < n; i++) { const w = f(i); let t = T.get(w); if (!t) T.set(w, t = { m, a: [9, 9, 9], b: [-9, -9, -9], drei: [] }); for (let j = 0; j < 3; j++) { const c = ort[i * 3 + j]; if (c < t.a[j]) t.a[j] = c; if (c > t.b[j]) t.b[j] = c; } }
    for (let i = 0; i < z; i += 3) T.get(f(an(i))).drei.push(an(i), an(i + 1), an(i + 2)); m.userData.ort = ort; teile.push(...T.values());
  });
  for (const t of teile) { t.x = (t.a[0] + t.b[0]) / 2; t.y = (t.a[1] + t.b[1]) / 2; t.z = (t.a[2] + t.b[2]) / 2; t.h = t.b[1] - t.a[1]; t.l = t.b[2] - t.a[2]; }
  const achsen = []; for (const t of teile.filter(q => Math.abs(q.x) > RAD.aussen && q.y < RAD.oben && q.h > RAD.ab && q.drei.length >= RAD.ecken && Math.abs(q.h - q.l) < RAD.rund * q.h).sort((p, q) => q.h - p.h)) { const s = Math.sign(t.x); if (!achsen.some(A => A.s === s && Math.hypot(A.y - t.y, A.z - t.z) < A.r * 0.8)) achsen.push({ s, m: t.m, y: t.y, z: t.z, r: t.h / 2, teile: [] }); }
  const arme = [], weg = new Map();
  for (const t of teile) {
    if (Math.abs(t.x) < RAD.aussen || !t.drei.length) continue; const s = Math.sign(t.x), A = achsen.find(q => q.s === s && q.m === t.m && Math.hypot(q.y - t.y, q.z - t.z) + Math.max(t.h, t.l) / 2 < q.r * 1.12), arm = !A && t.y < RAD.armOben && t.l < 1 && achsen.some(q => q.s === s && Math.hypot(q.y - t.y, q.z - t.z) < RAD.arm);
    if (A) A.teile.push(t); else if (arm) arme.push(t); else continue; (weg.get(t.m) ?? weg.set(t.m, new Set()).get(t.m)).add(t);
  }
  const netz = (l, y, z) => [...new Set(l.map(t => t.m))].map(m => {   // Punkte der Teile eines Netzes in ein eigenes, Lage relativ zur Achse
    const G = m.geometry, neu = new Map(), alt = [], idx = []; for (const t of l) if (t.m === m) for (const i of t.drei) { let k = neu.get(i); if (k === undefined) { neu.set(i, k = alt.length); alt.push(i); } idx.push(k); }
    const g = new THREE.BufferGeometry(), nm = new THREE.Matrix3().getNormalMatrix(M.multiplyMatrices(zurueck, m.matrixWorld)), ort = m.userData.ort;
    for (const [name, A] of Object.entries(G.attributes)) { const w = A.itemSize, F = new Float32Array(alt.length * w); alt.forEach((i, k) => { if (name === 'position') { F[k * 3] = ort[i * 3]; F[k * 3 + 1] = ort[i * 3 + 1] - y; F[k * 3 + 2] = ort[i * 3 + 2] - z; } else if (name === 'normal') V.fromBufferAttribute(A, i).applyMatrix3(nm).normalize().toArray(F, k * 3); else for (let j = 0; j < w; j++) F[k * w + j] = A.getComponent(i, j); }); g.setAttribute(name, new THREE.BufferAttribute(F, w)); }
    g.setIndex(idx); return new THREE.Mesh(g, m.material); });
  const nr = { 1: 0, [-1]: 0 }; for (const A of achsen) { if (!A.teile.length) continue; const k = new THREE.Group(); k.name = 'rolle_' + (A.s > 0 ? 'l' : 'r') + ++nr[A.s]; k.position.set(0, A.y, A.z); k.add(...netz(A.teile, A.y, A.z)); wurzel.add(k); }
  if (arme.length) { const k = new THREE.Group(); k.name = 'laufwerk'; k.add(...netz(arme, 0, 0)); wurzel.add(k); }
  const rest = new Map(); for (const t of teile) if (!weg.get(t.m)?.has(t) && weg.has(t.m)) (rest.get(t.m) ?? rest.set(t.m, []).get(t.m)).push(...t.drei);
  for (const [m, idx] of rest) { m.geometry = m.geometry.clone(); m.geometry.setIndex(idx); } wurzel.traverse(m => { delete m.userData.ort; }); wurzel.updateMatrixWorld(true); return achsen.length;
}
