// 25.12.2026 eingestürzte Hausabschnitte (gemeinsam/einsturz.mjs) dauerhaft aus den fertigen Netzen schneiden: Außenhaut, Dach, Anbauten (Dreiecke an der Bruchkante geteilt, alle
// Eckwerte dazwischen gerechnet) und Instanzen (Fenster, Läden, Türen: auf Größe 0). So stimmen Fernsicht und Schatten ohne Mehraufwand je Bild; die gezackte Kante in der Nähe
// macht der Shader (client/innenschnitt.mjs imEinsturz). kasten: { ux, uz, lo, hi, v0, v1, y } – weg ist, was mit u zwischen lo und hi, v zwischen v0 und v1 über y liegt
import * as THREE from 'three';

// konvexes Vieleck (Ecken = Anteile an den drei Dreieckspunkten) an einer Ebene kappen: bleibt, wo d >= 0
function kappe(vieleck, d) { const aus = []; for (let i = 0; i < vieleck.length; i++) { const p = vieleck[i], q = vieleck[(i + 1) % vieleck.length], a = d(p), b = d(q); if (a >= 0) aus.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); aus.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); } } return aus; }
// steht das Dreieck senkrecht (Wand)? Ecken [u, v, y]
const steil = (a, b, c) => { const u = b[0] - a[0], v = b[1] - a[1], y = b[2] - a[2], U = c[0] - a[0], V = c[1] - a[1], Y = c[2] - a[2], n = u * V - v * U; return Math.abs(n) < 0.05 * Math.hypot(n, v * Y - y * V, y * U - u * Y); };
const GANZ = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// Dreiecke im Kasten herausschneiden. mitTeil: das Herausgeschnittene als eigene Geometrie zurückgeben (einstürzender Abschnitt). → { geaendert, teil }
export const netzTeil = (netz, K) => netzSchneiden(netz, K, true, true).teil;   // nur die Kopie des Stücks im Kasten, das Netz bleibt
export function netzSchneiden(netz, K, mitTeil = false, nurTeil = false) {
  const g = netz.geometry, P = g.attributes.position; if (!P || P.isInterleavedBufferAttribute || g.groups.length > 1) return { geaendert: false, teil: null };
  if (!g.boundingSphere) g.computeBoundingSphere(); const B = g.boundingSphere, M = netz.matrixWorld.elements, eins = M[0] === 1 && M[5] === 1 && M[10] === 1 && !M[12] && !M[13] && !M[14];
  { const x = eins ? B.center.x : M[0] * B.center.x + M[4] * B.center.y + M[8] * B.center.z + M[12], z = eins ? B.center.z : M[2] * B.center.x + M[6] * B.center.y + M[10] * B.center.z + M[14], u = x * K.ux + z * K.uz, v = -x * K.uz + z * K.ux, r = B.radius * (eins ? 1 : Math.hypot(M[0], M[1], M[2])); if (u + r < K.lo || u - r > K.hi || v + r < K.v0 || v - r > K.v1) return { geaendert: false, teil: null }; }
  const p = P.array, st = P.itemSize, idx = g.index?.array ?? null, n = idx ? idx.length : P.count, bleibt = [], neu = [], teil = [];   // neu/teil: [Ecke a, b, c, Vieleck]
  const uvy = i => { const o = i * st, x = p[o], y = p[o + 1], z = p[o + 2], X = eins ? x : M[0] * x + M[4] * y + M[8] * z + M[12], Y = eins ? y : M[1] * x + M[5] * y + M[9] * z + M[13], Z = eins ? z : M[2] * x + M[6] * y + M[10] * z + M[14]; return [X * K.ux + Z * K.uz, -X * K.uz + Z * K.ux, Y]; };
  let geaendert = false;
  for (let i = 0; i < n; i += 3) {
    const a = idx ? idx[i] : i, b = idx ? idx[i + 1] : i + 1, c = idx ? idx[i + 2] : i + 2, A = uvy(a), D = uvy(b), C = uvy(c), v = (A[1] + D[1] + C[1]) / 3, u0 = Math.min(A[0], D[0], C[0]), u1 = Math.max(A[0], D[0], C[0]);
    if (v < K.v0 || v > K.v1 || u1 <= K.lo || u0 >= K.hi || Math.max(A[2], D[2], C[2]) < K.y || (K.genau && !K.genau((A[0] + D[0] + C[0]) / 3, v, (A[2] + D[2] + C[2]) / 3)) || (K.nah && !K.nah(((A[0] + D[0] + C[0]) * K.ux - (A[1] + D[1] + C[1]) * K.uz) / 3, ((A[0] + D[0] + C[0]) * K.uz + (A[1] + D[1] + C[1]) * K.ux) / 3, (A[2] + D[2] + C[2]) / 3, steil(A, D, C)))) { bleibt.push(a, b, c); continue; }
    geaendert = true; if (K.genau) { if (mitTeil) teil.push([a, b, c, GANZ]); continue; } const u = q => q[0] * A[0] + q[1] * D[0] + q[2] * C[0];
    if (u0 < K.lo) { const l = kappe(GANZ, q => K.lo - u(q)); if (l.length > 2) neu.push([a, b, c, l]); }
    if (u1 > K.hi) { const l = kappe(GANZ, q => u(q) - K.hi); if (l.length > 2) neu.push([a, b, c, l]); }
    if (mitTeil) { let l = GANZ; if (u0 < K.lo) l = kappe(l, q => u(q) - K.lo); if (u1 > K.hi) l = kappe(l, q => K.hi - u(q)); if (l.length > 2) teil.push([a, b, c, l]); }
  }
  if (!geaendert) return { geaendert, teil: null };
  const bauen = (mitAlt, stuecke, alte) => {   // Geometrie aus den alten Ecken (mitAlt) und den neuen Vielecken
    let dazu = 0; for (const s of stuecke) dazu += s[3].length; const alt = mitAlt ? P.count : 0, attr = {}, ix = mitAlt ? alte.slice() : [];
    for (const [name, q] of Object.entries(g.attributes)) {
      if (q.isInstancedBufferAttribute) { attr[name] = q; continue; } const m = q.itemSize, feld = new q.array.constructor((alt + dazu) * m), rund = !(feld instanceof Float32Array); if (mitAlt) feld.set(q.array.subarray(0, alt * m)); let o = alt * m;
      for (const [a, b, c, l] of stuecke) for (const w of l) for (let k = 0; k < m; k++) { const x = q.array[a * m + k] * w[0] + q.array[b * m + k] * w[1] + q.array[c * m + k] * w[2]; feld[o++] = rund ? Math.round(x) : x; }
      attr[name] = new THREE.BufferAttribute(feld, m, q.normalized);
    }
    let e = alt; for (const s of stuecke) { for (let k = 1; k + 1 < s[3].length; k++) ix.push(e, e + k, e + k + 1); e += s[3].length; }
    return { attr, index: new THREE.BufferAttribute(new (alt + dazu > 65535 ? Uint32Array : Uint16Array)(ix), 1) };
  };
  if (!nurTeil) { const q = bauen(true, neu, bleibt); netz.userData.einAlt ??= { index: g.index, attributes: { ...g.attributes } }; for (const [name, a] of Object.entries(q.attr)) g.setAttribute(name, a); g.setIndex(q.index); }
  let t = null; if (mitTeil && teil.length) { const w = bauen(false, teil); t = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(w.attr)) t.setAttribute(name, a); t.setIndex(w.index); if (!eins) t.applyMatrix4(netz.matrixWorld); t.computeBoundingSphere(); }
  return { geaendert: true, teil: t };
}
// Instanzen, deren Ursprung jenseits der gezackten Kante liegt (0,55 m früher, sonst hinge ein halber Rahmen darin), verschwinden (auch in der Vorratsliste von client/instanzsicht.mjs) → Zahl
const NULLEN = new Array(12).fill(0);
export function instanzenWeg(netz, K) {
  let n = 0; for (const feld of [netz.instanceMatrix.array, netz.userData.voll]) {
    if (!feld) continue; const alt = netz.userData[feld === netz.userData.voll ? 'einVoll' : 'einInst'] ??= [];
    for (let o = 0; o + 15 < feld.length; o += 16) { const x = feld[o + 12], z = feld[o + 14], u = x * K.ux + z * K.uz, v = -x * K.uz + z * K.ux; if (!K.weg(u, v, feld[o + 13], 0.55) || v < K.v0 || v > K.v1 || feld[o + 13] < K.y || !(feld[o] || feld[o + 2] || feld[o + 5]) || (K.nah && !K.nah(x, z, feld[o + 13]))) continue; alt.push([o, feld.slice(o, o + 12)]); feld.set(NULLEN, o); n++; }
  }
  if (n) netz.instanceMatrix.needsUpdate = true; return n;
}
export function zurueckbauen(netz) {
  const a = netz.userData.einAlt; if (a) { for (const [name, q] of Object.entries(a.attributes)) netz.geometry.setAttribute(name, q); netz.geometry.setIndex(a.index); delete netz.userData.einAlt; }
  for (const [k, feld] of [['einInst', netz.instanceMatrix?.array], ['einVoll', netz.userData.voll]]) { const l = netz.userData[k]; if (l && feld) { for (const [o, w] of l) feld.set(w, o); netz.instanceMatrix.needsUpdate = true; } delete netz.userData[k]; }
}
