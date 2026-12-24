// 23.12. Gregor: „der pzh2000 muss echter aussehen“ – Laufwerk der Panzerhaubitze 2000: sieben Laufrollen mit Gummiring, Treibrad vorn, Leitrad hinten, vier Stützrollen und eine
// Kette aus einzelnen Gliedern (Stahlkörper, Gummipolster, Verbinder, Führungszahn), die wirklich um die Räder läuft. Vorher ein glattes schwarzes Band, nichts bewegte sich.
// Maße aus dem 3D-Druck-Modell (tools/pzh_stl.mjs), Modellraum: y = 0 Boden, vorn +z, links +x. Das Modell pzh.glb hat kein eigenes Laufwerk mehr (nur pzh_lod.glb).
// Kettenlauf: ein Morphziel. Ziel des Glieds i ist die Lage des Glieds i + 1; der Anteil 0..1 ist der Weg innerhalb einer Teilung. Nach einer Teilung sieht die Kette wieder gleich aus.
import * as THREE from 'three';
import { Teile, lageM, rolleBauen, radStoff } from './panzerteile.mjs';

export const LAUF = Object.freeze({
  x: 1.385, breit: 0.53, dick: 0.05,                                                        // Kettenmitte quer, Breite, halbe Dicke unter den Rädern
  rollen: [2.43, 1.67, 0.91, 0.12, -0.865, -1.61, -2.37], rolle: { r: 0.355, y: 0.455, b: 0.44 },   // z der Laufrollen
  treib: { r: 0.33, y: 0.985, z: 3.2, b: 0.46 }, leit: { r: 0.29, y: 0.985, z: -3.2, b: 0.46 },
  stuetz: [2.06, 0.67, -0.685, -1.885], stuetzrolle: { r: 0.125, y: 1.135, b: 0.3 }, teilung: 0.17, durchhang: 0.022,
});
// Kettenlinie (Mitte der Glieder): Hüllkurve um Treibrad, Laufrollen, Leitrad und Stützrollen; Laufrichtung vorwärts: unten nach hinten, oben nach vorn → [[y, z, ty, tz]] in gleichen Abständen
export function kettenLinie(n = 0) {
  const L = LAUF, d = L.dick, kreise = [[L.treib.y, L.treib.z, L.treib.r + d], [L.rolle.y, L.rollen[0], L.rolle.r + d], [L.rolle.y, L.rollen.at(-1), L.rolle.r + d], [L.leit.y, L.leit.z, L.leit.r + d], ...L.stuetz.map(z => [L.stuetzrolle.y, z, L.stuetzrolle.r + d])], roh = [];
  for (const [y, z, r] of kreise) for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2; roh.push([y + Math.sin(a) * r, z + Math.cos(a) * r]); }
  // Hüllkurve um alle Räder (Andrew), im Uhrzeigersinn (z nach rechts, y nach oben): oben nach vorn, vorn hinunter, unten nach hinten
  roh.sort((a, b) => a[1] - b[1] || a[0] - b[0]); const dreh = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const kette = l => { const h = []; for (const q of l) { while (h.length > 1 && dreh(h.at(-2), h.at(-1), q) >= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const pkt = [...kette(roh), ...kette([...roh].reverse())];
  // Obertrum hängt zwischen den Stützrollen leicht durch
  const fein = []; for (let i = 0; i < pkt.length; i++) { const a = pkt[i], b = pkt[(i + 1) % pkt.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 0.04)); for (let j = 0; j < m; j++) fein.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); }
  const auf = [L.leit.z, ...[...L.stuetz].reverse(), L.treib.z]; for (const p of fein) if (p[0] > 1.2) for (let i = 1; i < auf.length; i++) if (p[1] >= auf[i - 1] && p[1] < auf[i]) { p[0] -= Math.sin((p[1] - auf[i - 1]) / (auf[i] - auf[i - 1]) * Math.PI) * L.durchhang; break; }
  const s = [0]; for (let i = 0; i < fein.length; i++) { const a = fein[i], b = fein[(i + 1) % fein.length]; s.push(s[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const lang = s.at(-1); n ||= Math.round(lang / L.teilung); const aus = []; let i = 0;
  const ort = w => { w = (w % lang + lang) % lang; if (s[i] > w) i = 0; while (s[i + 1] <= w) i++; const a = fein[i], b = fein[(i + 1) % fein.length], u = (w - s[i]) / (s[i + 1] - s[i]); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  for (let k = 0; k < n; k++) { const w = k * lang / n, a = ort(w - lang / n * 0.42), b = ort(w + lang / n * 0.42), l = Math.hypot(b[0] - a[0], b[1] - a[1]); aus.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l]); }
  return { glieder: aus, lang, teilung: lang / n };
}
// ein Glied: x quer, y nach außen (zum Boden hin), z in Laufrichtung
export function gliedBauen(t, fein = true) {
  const p = t, B = LAUF.breit, stahl = 0x4b4740, gummi = 0x1e1d1b, a = (x, y, z, rx = 0) => lageM(x, y, z, rx);
  for (const s of [-1, 1]) {
    p.kasten(B * 0.39, 0.042, 0.118, stahl, a(s * B * 0.25, 0, 0));                         // Stahlkörper
    const g = new THREE.BoxGeometry(B * 0.35, 0.034, 0.112), q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) > 0) { q.setX(i, q.getX(i) * 0.9); q.setZ(i, q.getZ(i) * 0.8); } g.computeVertexNormals(); p.dazu(g, gummi, a(s * B * 0.25, 0.037, 0));   // Gummipolster, außen schmaler
    p.kasten(0.032, 0.05, 0.158, 0x57524a, a(s * (B / 2 - 0.016), 0, 0.085));               // Endverbinder über dem Bolzen
  }
  p.kasten(0.05, 0.05, 0.15, 0x57524a, a(0, 0, 0.085));                                      // Mittelverbinder
  { const g = new THREE.BoxGeometry(0.05, 0.1, 0.085), q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) < 0) { q.setX(i, q.getX(i) * 0.5); q.setZ(i, q.getZ(i) * 0.45); } g.computeVertexNormals(); p.dazu(g, 0x5d584f, a(0, -0.07, 0)); }   // Führungszahn nach innen
  if (fein) p.walze(0.017, B * 0.96, 0x3b3832, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0, 0.085), 6, 0.017, true);   // Bolzen zwischen den Gliedern
}
// Kette einer Seite: Netz mit Morphziel, userData.glied = Teilung (m)
export function ketteBauen(seite, stoff, fein = true) {
  const { glieder, teilung } = kettenLinie(), eins = new Teile(); gliedBauen(eins, fein);
  const g1 = eins.geometrie(), P = g1.attributes.position.array, N = g1.attributes.normal.array, C = g1.attributes.color.array, m = P.length, n = glieder.length, pos = new Float32Array(m * n), nor = new Float32Array(m * n), far = new Float32Array(m * n), pz = new Float32Array(m * n);
  // Achsen: außen = (−tz, ty)-Drehung der Laufrichtung, so dass der Zahn zur Mitte der Kette zeigt
  glieder.forEach(([y, z, ty, tz], i) => {
    const ay = tz, az = -ty, o = i * m, helle = 0.9 + 0.2 * Math.abs(Math.sin(i * 12.9898));
    for (let k = 0; k < m; k += 3) {
      pos[o + k] = P[k] + seite * LAUF.x; pos[o + k + 1] = y + P[k + 1] * ay + P[k + 2] * ty; pos[o + k + 2] = z + P[k + 1] * az + P[k + 2] * tz;
      nor[o + k] = N[k]; nor[o + k + 1] = N[k + 1] * ay + N[k + 2] * ty; nor[o + k + 2] = N[k + 1] * az + N[k + 2] * tz;
      far[o + k] = C[k] * helle; far[o + k + 1] = C[k + 1] * helle; far[o + k + 2] = C[k + 2] * helle;
      pz[o + k] = P[k] + seite * LAUF.x; pz[o + k + 1] = 0.62 - P[k + 1]; pz[o + k + 2] = P[k + 2];   // Schmutz je Glied gleich (client/panzerlack.mjs): wandert mit, springt beim Umlauf nicht
    }
  });
  const g = new THREE.BufferGeometry(), at = (a, s = 3) => new THREE.BufferAttribute(a, s); g.setAttribute('position', at(pos)); g.setAttribute('normal', at(nor)); g.setAttribute('color', at(far)); g.setAttribute('aPz', at(pz));
  const schieb = a => { const b = new Float32Array(a.length); b.set(a.subarray(m)); b.set(a.subarray(0, m), a.length - m); return b; };
  g.morphAttributes.position = [at(schieb(pos))]; g.morphAttributes.normal = [at(schieb(nor))]; g.morphTargetsRelative = false; g.computeBoundingSphere();
  const netz = new THREE.Mesh(g, stoff); netz.name = 'kettenglieder'; return { netz, teilung, glieder: n };
}
export const kettenStoff = () => KSTOFF ??= new THREE.MeshStandardMaterial({ name: 'kette_neu', vertexColors: true, roughness: 0.7, metalness: 0.3 }); let KSTOFF = null;
// Laufwerk an das geladene Modell hängen: Knoten rolle_<l|r><nr> (client/laufrollen.mjs) und kette_<l|r> (client/fahrzeugdarstellung.mjs)
export function laufwerkBauen(szene, { fein = true } = {}) {
  const L = LAUF; let zahl = 0;
  for (const [kn, s] of [['l', 1], ['r', -1]]) {
    let nr = 0; const setz = (geo, y, z) => { const n = new THREE.Group(), m = new THREE.Mesh(geo, radStoff()); n.name = `rolle_${kn}${++nr}`; n.position.set(s * L.x, y, z); m.name = 'radneu'; n.add(m); szene.add(n); zahl++; };
    const lauf = rolleBauen({ r: L.rolle.r, b: L.rolle.b, s, felge: 0x343b2c, fein }), stuetz = rolleBauen({ r: L.stuetzrolle.r, b: L.stuetzrolle.b, s, felge: 0x2c3226, fein: false });
    for (const z of L.rollen) setz(lauf, L.rolle.y, z);
    setz(rolleBauen({ r: L.treib.r, b: L.treib.b, s, felge: 0x343b2c, fein, zahn: true }), L.treib.y, L.treib.z); setz(rolleBauen({ r: L.leit.r, b: L.leit.b, s, felge: 0x343b2c, fein }), L.leit.y, L.leit.z);
    if (fein) for (const z of L.stuetz) setz(stuetz, L.stuetzrolle.y, z);
    const k = ketteBauen(s, kettenStoff(), fein), h = new THREE.Group(); h.name = 'kette_' + kn; h.userData.glied = k.teilung; h.add(k.netz); szene.add(h);
  }
  return zahl;
}
