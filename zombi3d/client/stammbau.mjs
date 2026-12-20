// 20.12. Gregor („Die umgefallenen Baumstämme sind zu gerade, ohne Äste, mit runden Zylinder-Enden“): liegender Stamm als eigenes Netz statt Zylinder.
// Maße in Metern für einen Stamm von STAMM.l lang und STAMM.d dick (Achse z, Mitte im Ursprung, Unterseite bei y = −d/2); je Instanz auf die echte Länge/Dicke skaliert.
// - leicht krumm (seitlich gebogen, kleine Wellen), verjüngt sich zur Spitze, Rinde mit Beulen
// - beide Enden gesplittert: zackige Bruchkante, eingesunkene helle Holzfläche, Spreißel nach außen
// - Aststummel und ein paar längere, abgebrochene Äste, schräg zur Spitze hin
// Eckfarben: Rinde weiß (die Rindentextur und die Instanzfarbe kommen vom Material, client/sperrbild.mjs), Holz an den Bruchstellen hell.
import * as THREE from 'three';

export const STAMM = Object.freeze({ l: 8, d: 0.4 });
const lin = f => f.map(v => v ** 2.2);
const HELL = lin([0.74, 0.6, 0.4]), MITTEL = lin([0.56, 0.41, 0.25]), DUNKEL = lin([0.36, 0.26, 0.16]), RINDE = [1, 1, 1];

export function stammGeometrie(saat = 1) {
  let s = saat * 9301 + 49297; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pos = [], far = [], idx = []; let n0 = 0;
  const punkt = (p, f) => { pos.push(p[0], p[1], p[2]); far.push(...f); return n0++; };
  const L = STAMM.l, R = STAMM.d / 2, NS = 18, NR = 10;
  const biegX = (z() - 0.5) * 0.5, welle = 0.03 + z() * 0.04, wPh = z() * 6.28, spitzeF = 0.62 + z() * 0.12;
  const rAn = t => R * (1.06 - (1 - spitzeF) * t) * (1 + 0.045 * Math.sin(t * 23 + saat) * Math.sin(t * 7.3 + saat * 2));
  const mitte = t => [biegX * Math.sin(Math.PI * t) + welle * Math.sin(t * 9 + wPh), -(R - rAn(t)) * 0.95, -L / 2 + L * t];   // Unterseite bleibt am Boden
  // Rindenrohr
  const ringe = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, c = mitte(t), r = rAn(t), ring = [];
    for (let k = 0; k < NR; k++) {
      const a = k / NR * Math.PI * 2, rr = r * (1 + (z() - 0.5) * 0.06);
      let zz = c[2]; if (i === 0) zz -= z() * R * 0.5; if (i === NS) zz += z() * R * 0.7;   // gezackte Bruchkante an beiden Enden
      ring.push(punkt([c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, zz], RINDE));
    }
    ringe.push(ring);
  }
  for (let i = 0; i < NS; i++) for (let k = 0; k < NR; k++) { const a = ringe[i][k], b = ringe[i][(k + 1) % NR], c = ringe[i + 1][k], d = ringe[i + 1][(k + 1) % NR]; idx.push(a, c, b, b, c, d); }
  // Bruchenden: eigener Kranz (harte Kante), Fläche eingesunken, helles Holz; Spreißel nach außen
  for (const [i, aus] of [[0, -1], [NS, 1]]) {
    const ring = ringe[i], t = i / NS, c = mitte(t), r = rAn(t), kranz = ring.map((v, k) => punkt([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], k % 2 ? MITTEL : HELL));
    const m = punkt([c[0], c[1], c[2] - aus * R * 0.25], DUNKEL);
    for (let k = 0; k < NR; k++) { const a = kranz[k], b = kranz[(k + 1) % NR]; if (aus > 0) idx.push(m, a, b); else idx.push(m, b, a); }
    for (let sp = 0; sp < 6; sp++) {
      const a = (sp + z() * 0.6) / 6 * Math.PI * 2, rr = r * (0.45 + 0.45 * z()), lang = R * (0.8 + 1.8 * z()), br = R * (0.12 + 0.1 * z());
      const bx = c[0] + Math.cos(a) * rr, by = c[1] + Math.sin(a) * rr, bz = c[2], tx = -Math.sin(a), ty = Math.cos(a);
      const spitze = punkt([bx + Math.cos(a) * lang * 0.25, by + Math.sin(a) * lang * 0.25, bz + aus * lang], DUNKEL);
      const p1 = punkt([bx + tx * br, by + ty * br, bz - aus * R * 0.1], MITTEL), p2 = punkt([bx - tx * br, by - ty * br, bz - aus * R * 0.1], HELL), p3 = punkt([bx - Math.cos(a) * br, by - Math.sin(a) * br, bz - aus * R * 0.1], MITTEL);
      if (aus > 0) idx.push(p1, p2, spitze, p2, p3, spitze, p3, p1, spitze); else idx.push(p2, p1, spitze, p3, p2, spitze, p1, p3, spitze);
    }
  }
  // Äste: Stummel (kurz) und ein paar längere, abgebrochene; schräg zur Spitze, nicht nach unten in den Boden
  const nAst = 6 + Math.floor(z() * 5);
  for (let q = 0; q < nAst; q++) {
    const t = 0.18 + z() * 0.78, c = mitte(t), r = rAn(t), a = (z() * 1.4 - 0.2) * Math.PI;   // −0,2π…1,2π: oben und seitlich
    const lang = q < 2 ? 0.7 + z() * 0.9 : 0.12 + z() * 0.35, rb = r * (q < 2 ? 0.32 : 0.22 + z() * 0.12), schraeg = 0.35 + z() * 0.5;
    const ra = [Math.cos(a), Math.sin(a)], dir = new THREE.Vector3(ra[0] * Math.cos(schraeg), ra[1] * Math.cos(schraeg), Math.sin(schraeg)).normalize();
    const basis = new THREE.Vector3(c[0] + ra[0] * r * 0.8, c[1] + ra[1] * r * 0.8, c[2]), u = new THREE.Vector3(-ra[1], ra[0], 0), v = new THREE.Vector3().crossVectors(dir, u).normalize();
    const NA = 6, ende = basis.clone().addScaledVector(dir, lang), re = rb * (0.45 + z() * 0.2), r0 = [], r1 = [];
    for (let k = 0; k < NA; k++) { const w = k / NA * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(w)).addScaledVector(v, Math.sin(w));
      r0.push(punkt(basis.clone().addScaledVector(o, rb).toArray(), RINDE)); r1.push(punkt(ende.clone().addScaledVector(o, re).addScaledVector(dir, (z() - 0.5) * re * 1.2).toArray(), RINDE)); }
    for (let k = 0; k < NA; k++) { const a0 = r0[k], b0 = r0[(k + 1) % NA], a1 = r1[k], b1 = r1[(k + 1) % NA]; idx.push(a0, b0, a1, b0, b1, a1); }
    const kr = r1.map((v2, k) => punkt([pos[v2 * 3], pos[v2 * 3 + 1], pos[v2 * 3 + 2]], k % 2 ? MITTEL : HELL)), mm = punkt(ende.toArray(), HELL);
    for (let k = 0; k < NA; k++) idx.push(mm, kr[k], kr[(k + 1) % NA]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(far, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
