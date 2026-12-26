// 25.12.2026 LVL3 Kertsch: Straßenrand nach Gregors Fotos – Freileitungen mit Hausanschlüssen, Fahrdraht für den O-Bus, gelbe Gasrohre mit Bögen über Einfahrten und Querstraßen, Fernwärmerohr auf
// blauen Stützen, Wartehäuschen aus Beton mit Mosaik, Getreidesilos mit Förderbrücke, Schilf am See, Müll und kaputte Bordsteine. Lagen aus <Welt>/krim.json (tools/krim_ausstattung.mjs),
// Maße gemeinsam/krimstrasse.mjs; Masten zeichnet client/laternen.mjs, Zäune client/krimzaun.mjs. Alles je 250-m-Feld ein Netz, Kleinteile nur in der Nähe.
import * as THREE from 'three';
import { trichterHoeren } from './erdwerke.mjs';
import { Bau } from './hafen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { InstanzSicht } from './instanzsicht.mjs';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { HALTE, MAST, ROHR, SILO_AB } from '../gemeinsam/krimstrasse.mjs';
import { glatteLinie } from '../gemeinsam/bodenkarte.mjs';
import { krimBauten } from './krimbauten.mjs';
import { hash01 } from '../gemeinsam/front.mjs';
import { SPAREN } from './sparen.mjs';
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

const FELD = 250, C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, GELB = C(0xd9a51e), GELBALT = C(0xb98a2a), CREME = C(0xd8cfb4), BLAU = C(0x3d6f9e), BETON = C(0xb9b4a8), WEISS = C(0xe6e4dc), EISEN = C(0x55524c), ZINK = C(0xb4bbbd);
const dach = (g, r) => { for (const m of r) g.add(m); };

// ---- Leitungen: dünne Linien, die mit der Entfernung verblassen (ein Draht ist weit weg schmaler als ein Bildpunkt)
function leitungsStoff(dick) {
  const m = new THREE.LineBasicMaterial({ color: 0x16181a, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDraht;').replace('#include <project_vertex>', `#include <project_vertex>\n vDraht = clamp(${(dick * 1000).toFixed(1)} * projectionMatrix[1][1] * 0.5 / max(0.1, -mvPosition.z), 0.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDraht;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vDraht;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'draht' + dick; return m;
}
class Draehte {
  constructor() { this.p = []; this.an = new Map(); }   // an: Mast (Ort) → Bereiche [von, bis) in p, zum Entfernen beim Umfallen
  bogen(a, b, durch, wo = []) {
    const n = Math.max(3, Math.min(9, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 4))), von = this.p.length; let v = a;
    for (let i = 1; i <= n; i++) { const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * durch * t * (1 - t), a[2] + (b[2] - a[2]) * t]; this.p.push(...v, ...q); v = q; }
    for (const [x, z] of wo) { const k = x + '/' + z; (this.an.get(k) ?? this.an.set(k, []).get(k)).push([von, this.p.length]); }
  }
  netz(stoff, name) { const g = new THREE.BufferGeometry(); this.ort = new THREE.Float32BufferAttribute(this.p, 3); g.setAttribute('position', this.ort); g.computeBoundingSphere(); const l = new THREE.LineSegments(g, stoff); l.name = name; l.renderOrder = 3; this.p = null; return l; }
  weg(x, z) { const l = this.an.get(x + '/' + z); if (!l) return; for (const [a, b] of l) for (let i = a; i < b; i += 3) this.ort.array.set([this.ort.array[a], -500, this.ort.array[a + 2]], i); this.ort.needsUpdate = true; this.an.delete(x + '/' + z); }
}
function leitungen(K, boden, laternen) {
  const D = new Draehte(), F = new Draehte(), nach = new Map(laternen.map(o => [o.x + '/' + o.z, o])), H = MAST.hoch;
  for (const [x0, z0, x1, z1, n] of K.draht) {
    const a = nach.get(x0 + '/' + z0), b = nach.get(x1 + '/' + z1); if (!a || !b) continue; const y0 = boden(x0, z0), y1 = boden(x1, z1), l = Math.hypot(x1 - x0, z1 - z0), gleich = Math.sign(a.nx * b.nx + a.nz * b.nz) || 1;
    for (const [lage, zahl] of [[0, n], [1, 2]]) for (let i = 0; i < zahl; i++) { const o = MAST.draht[zahl === 2 ? i * 3 : i], h = H - 0.05 - lage * 0.55; D.bogen([x0 + a.nx * o, y0 + h, z0 + a.nz * o], [x1 + b.nx * o * gleich, y1 + h, z1 + b.nz * o * gleich], 0.22 + l * 0.011 + hash01(Math.round(x0), i + lage * 4, 77) * 0.16, [[x0, z0], [x1, z1]]); }
  }
  for (const [x0, z0, x1, z1, y] of K.anschluss) for (const o of [0, 0.22]) D.bogen([x0, boden(x0, z0) + H - 0.65 - o, z0], [x1, y - o * 0.7, z1], 0.35 + o, [[x0, z0]]);
  for (const [x0, z0, x1, z1] of K.quer) for (const [h, s] of [[6.5, 0.32], [5.95, 0.1]]) F.bogen([x0, boden(x0, z0) + h, z0], [x1, boden(x1, z1) + h, z1], s, [[x0, z0], [x1, z1]]);
  for (const p of K.fahr) for (const s of [-0.3, 0.3]) { let v = null; for (let i = 0; i < p.length; i += 2) { const j = Math.min(i, p.length - 4), dx = p[j + 2] - p[j], dz = p[j + 3] - p[j + 1], l = Math.hypot(dx, dz) || 1, q = [p[i] - dz / l * s, boden(p[i], p[i + 1]) + 5.75, p[i + 1] + dx / l * s]; if (v) F.p.push(...v, ...q); v = q; } }
  return { D, F };
}

// ---- Rohre: sechskantige Rohre an Linienzügen [x, z, h, …] über dem Gelände, mit gleicher Wandung an Knicken
function rohr(bau, p, r, f, boden, n = 6) {
  const P = []; for (let i = 0; i < p.length; i += 3) P.push(new THREE.Vector3(p[i], boden(p[i], p[i + 1]) + p[i + 2], p[i + 1])); const T = P.map((q, i) => { const v = new THREE.Vector3(); if (i) v.add(q.clone().sub(P[i - 1]).normalize()); if (i + 1 < P.length) v.add(P[i + 1].clone().sub(q).normalize()); return v.lengthSq() < 1e-6 ? new THREE.Vector3(0, 1, 0) : v.normalize(); });
  let s = new THREE.Vector3(1, 0, 0); if (Math.abs(T[0].x) > 0.8) s.set(0, 0, 1); const ring = T.map((t, i) => { s = s.clone().sub(t.clone().multiplyScalar(s.dot(t))).normalize(); const o = t.clone().cross(s); return Array.from({ length: n }, (_, k) => { const a = k / n * 2 * Math.PI; return P[i].clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(o, Math.sin(a) * r).toArray(); }); });
  bau.frei(); for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n; bau.vier(ring[i][k], ring[i + 1][k], ring[i + 1][m], ring[i][m], f); }
}
const inFeldern = () => { const m = new Map(); return { fuer: (x, z) => { const k = Math.floor(x / FELD) + ':' + Math.floor(z / FELD); return m.get(k) ?? m.set(k, new Bau()).get(k); }, netze: (stoff, name, schatten = false) => [...m.values()].map(b => { const n = b.netz(stoff, name); if (n) { n.castShadow = schatten; n.receiveShadow = true; } return n; }).filter(Boolean) }; };

// ---- Wartehäuschen: Betonkasten mit überstehender Dachplatte, innen Mosaik (Meer, Sonne, Fische), Sitzbank, Haltestellenschild
function mosaikBild() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const g = c.getContext('2d'); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, M = 16;
  const motive = [(x, y) => { const w = Math.sin(x * 9 + y * 4) * 0.05; const d = Math.hypot(x - 0.72, (y - 0.32) * 0.4); return d < 0.085 ? '#e2a22e' : d < 0.11 ? '#c8642c' : y > 0.55 + w ? (Math.sin(y * 60 + x * 12) > 0.3 ? '#2f6f9a' : '#4a93b4') : y > 0.5 + w ? '#e9ecdf' : '#a9c9cf'; },
    (x, y) => { const f = [[0.25, 0.4], [0.6, 0.6], [0.8, 0.3]].some(([a, b]) => { const u = (x - a) * 1.2, v = (y - b) * 0.42; return (u / 0.13) ** 2 + (v / 0.055) ** 2 < 1 || (u > 0.1 && u < 0.19 && Math.abs(v) < (u - 0.1) * 0.7); }); return f ? '#d98a3a' : Math.sin(x * 26 + Math.sin(y * 9) * 2) > 0.55 ? '#7fb8a8' : '#3c8a86'; },
    (x, y) => (Math.abs(((x * 6) % 1) - 0.5) * 2 + Math.abs(((y * 2.4) % 1) - 0.5) * 2 < 0.62 ? '#c7503a' : Math.abs(((x * 6) % 1) - 0.5) * 2 + Math.abs(((y * 2.4) % 1) - 0.5) * 2 < 0.9 ? '#e7dfc4' : '#4d7c9c')];
  motive.forEach((f, k) => { const y0 = k * 256; g.fillStyle = '#b7b1a2'; g.fillRect(0, y0, 1024, 256); for (let i = 0; i < 1024 / M; i++) for (let j = 0; j < 256 / M; j++) { if (r() < 0.045) continue; g.fillStyle = f((i + 0.5) * M / 1024, (j + 0.5) * M / 256); g.fillRect(i * M + 1, y0 + j * M + 1, M - 2, M - 2); if (r() < 0.4) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.12)`; g.fillRect(i * M + 1, y0 + j * M + 1, M - 2, M - 2); } } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function haltSchild(namen) {   // blaues Schild „А“ mit dem Namen der Haltestelle
  const c = document.createElement('canvas'); c.width = 256; c.height = 128 * Math.max(1, namen.length); const g = c.getContext('2d');
  namen.forEach((n, i) => { const y = i * 128; g.fillStyle = '#1f55a0'; g.fillRect(0, y, 256, 128); g.fillStyle = '#fff'; g.fillRect(6, y + 6, 244, 116); g.fillStyle = '#1f55a0'; g.fillRect(10, y + 10, 236, 108); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 62px Arial, sans-serif'; g.fillText('А', 44, y + 66); let p = 30; do g.font = `700 ${p}px Arial, "DejaVu Sans", sans-serif`; while (g.measureText(n || 'автобус').width > 160 && --p > 12); g.fillText(n || 'автобус', 160, y + 46); g.font = '600 20px Arial, sans-serif'; g.fillText('5 · 16 · 19', 160, y + 88); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function haltestellen(K, boden) {
  const M = HALTE, bau = new Bau(), bild = new Bau(true), schild = new Bau(true), stahl = new Bau(), n = K.halte.length, W = [1, 1, 1];
  K.halte.forEach(([x, z, w, art], k) => {
    const y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => boden(x + a * M.l / 2, z + b * M.t / 2))), oben = Math.max(boden(x, z), y) + 0.02, h = oben + M.h, f = [C(0xc9c3b2), C(0xb7c4c4), C(0xd0c0a4)][art];
    for (const b of [bau, bild, schild, stahl]) b.lage(x, z, w);   // u: zur Straße, v: längs
    const hi = -(M.t - M.wand) / 2; bau.kasten(hi, y - 0.4, 0, M.wand, h - y + 0.4, M.l, f); for (const s of [-1, 1]) bau.kasten(0, y - 0.4, s * (M.l - M.wand) / 2, M.t, h - y + 0.4, M.wand, f);
    bau.kasten(0.15, h, 0, M.t + 0.75, 0.16, M.l + 0.5, BETON); bau.kasten(0.1, y - 0.4, 0, M.t + 1.1, oben - y + 0.42, M.l + 0.6, C(0x9d998e)); bau.kasten(hi + 0.42, oben + 0.44, 0, 0.42, 0.07, M.l - 0.9, C(0x7c5a38)); for (const s of [-1.4, 0, 1.4]) bau.kasten(hi + 0.42, oben, s, 0.3, 0.45, 0.18, BETON);
    const q = hi + M.wand / 2 + 0.012, L = M.l / 2 - M.wand, v0 = 1 - (art + 1) / 3, v1 = 1 - art / 3; const tafel = (b, A, U) => { b.dreieck(A[0], A[1], A[2], W); b.uv.push(...U[0], ...U[1], ...U[2]); b.dreieck(A[0], A[2], A[3], W); b.uv.push(...U[0], ...U[2], ...U[3]); };
    tafel(bild, [[q, oben + 0.75, L], [q, oben + 0.75, -L], [q, h - 0.1, -L], [q, h - 0.1, L]], [[0, v0], [1, v0], [1, v1], [0, v1]]);
    const u = M.t / 2 + 0.55, v = M.l / 2 + 0.7; stahl.zylinder(u, oben - 0.4, v, 0.04, 3.1, C(0x8b8d8c), 8); for (const s of [1, -1]) tafel(schild, s > 0 ? [[u + 0.05, oben + 2.1, v + 0.5], [u + 0.05, oben + 2.1, v - 0.5], [u + 0.05, oben + 2.6, v - 0.5], [u + 0.05, oben + 2.6, v + 0.5]] : [[u - 0.05, oben + 2.1, v - 0.5], [u - 0.05, oben + 2.1, v + 0.5], [u - 0.05, oben + 2.6, v + 0.5], [u - 0.05, oben + 2.6, v - 0.5]], [[0, 1 - (k + 1) / n], [1, 1 - (k + 1) / n], [1, 1 - k / n], [0, 1 - k / n]]);
  });
  const st = (map, rau) => new THREE.MeshStandardMaterial({ map, roughness: rau });
  return [bau.netz(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), SP.beton, 1.4, 0.9), 'halte'), bild.netz(st(mosaikBild(), 0.7), 'mosaik'), schild.netz(st(haltSchild(K.halte.map(h => h[4])), 0.6), 'haltschild'), stahl.netz(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), SP.lack, 1, 0.7), 'haltmast')].filter(Boolean).map(m => { m.castShadow = m.receiveShadow = true; return m; });
}

// ---- Getreidesilos: verzinktes Wellblech, Kegeldach, Leiter, oben die Förderbrücke, daneben der Elevatorturm
function silos(liste, info) {
  if (!liste.length) return []; const nach = new Map(info.map(h => [h.id, h])), mantel = new Bau(true), st = new Bau(), orte = [], P = (w, r, y) => [Math.sin(w) * r, y, Math.cos(w) * r];
  for (const t of liste) {
    const h = nach.get(t.id); if (!h) continue; const y0 = h.zg - 0.6, H = h.zg + t.h - 4.2, r = t.r, n = 48, spitze = H + r * 0.42; orte.push([t.x, t.z, spitze, r, y0]); mantel.lage(t.x, t.z, 0); st.lage(t.x, t.z, 0);
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, U = 2 * Math.PI * r; const v = (A, B, Q, D, ua, ub, va, vb, f) => { mantel.dreieck(A, B, Q, f); mantel.uv.push(ua, va, ub, va, ub, vb); mantel.dreieck(A, Q, D, f); mantel.uv.push(ua, va, ub, vb, ua, vb); }; v(P(a, r, y0), P(b, r, y0), P(b, r, H), P(a, r, H), i / n * U, (i + 1) / n * U, y0, H, ZINK);
      const R = r + 0.25; v(P(a, R, H - 0.1), P(b, R, H - 0.1), P(b, 0.9, spitze), P(a, 0.9, spitze), i / n * U, (i + 1) / n * U, 0, r, ZINK.map(c => c * 0.92)); }
    st.zylinder(0, spitze - 0.1, 0, 0.95, 0.9, ZINK, 12); st.zylinder(0, y0 - 0.3, 0, r + 0.35, 1.0, BETON, n, r + 0.3);
    for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, [x, , z] = P(a, r + 0.07, 0); st.balken([x, y0 + 0.6, z], [x, H, z], 0.14, ZINK.map(c => c * 0.8)); }   // senkrechte Aussteifung
    for (const s of [-0.25, 0.25]) { const [x, , z] = P(0.6 + s / r, r + 0.35, 0); st.balken([x, y0 + 1.5, z], [x, H + 1, z], 0.05, C(0xc79a1c)); } for (let y = y0 + 1.8; y < H + 0.8; y += 0.32) st.balken(P(0.6 - 0.25 / r, r + 0.35, y), P(0.6 + 0.25 / r, r + 0.35, y), 0.03, C(0xc79a1c));
  }
  if (orte.length > 1) {   // Förderbrücke über alle Spitzen, am Ende Turm
    st.frei(); orte.sort((a, b) => a[1] - b[1]); const a = orte[0], b = orte.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, y = Math.max(...orte.map(o => o[2])) + 1.4, A = [a[0] - ux * (a[3] + 6), y, a[1] - uz * (a[3] + 6)], B = [b[0] + ux * 2, y, b[1] + uz * 2], n = Math.round((l + a[3] + 8) / 2.5), Q = (t, s, h) => [A[0] + (B[0] - A[0]) * t - uz * s, y + h, A[2] + (B[2] - A[2]) * t + ux * s], F = C(0x8c979c);
    for (const s of [-0.9, 0.9]) { for (const h of [0, 2.1]) st.balken(Q(0, s, h), Q(1, s, h), 0.16, F); for (let i = 0; i < n; i++) { st.balken(Q(i / n, s, 0), Q(i / n, s, 2.1), 0.09, F); st.balken(Q(i / n, s, i % 2 ? 0 : 2.1), Q((i + 1) / n, s, i % 2 ? 2.1 : 0), 0.08, F); } } st.vier(Q(0, -0.9, 0), Q(1, -0.9, 0), Q(1, 0.9, 0), Q(0, 0.9, 0), EISEN); st.vier(Q(0, -1, 2.25), Q(1, -1, 2.25), Q(1, 1, 2.25), Q(0, 1, 2.25), ZINK);
    const yb = a[4] - 0.5; for (const u of [-1.4, 1.4]) for (const v of [-1.4, 1.4]) st.balken([A[0] + u, yb, A[2] + v], [A[0] + u, y + 4, A[2] + v], 0.22, F); for (let h = yb + 2.5, i = 0; h < y + 4; h += 2.6, i++) for (const [p, q] of [[[-1.4, -1.4], [1.4, -1.4]], [[1.4, -1.4], [1.4, 1.4]], [[1.4, 1.4], [-1.4, 1.4]], [[-1.4, 1.4], [-1.4, -1.4]]]) { st.balken([A[0] + p[0], h, A[2] + p[1]], [A[0] + q[0], h, A[2] + q[1]], 0.12, F); st.balken([A[0] + p[0], h - 2.6, A[2] + p[1]], [A[0] + q[0], h, A[2] + q[1]], 0.08, F); } st.lage(A[0], A[2], 0); st.kasten(0, y + 2.6, 0, 3.4, 2.6, 3.4, C(0x7f8d94)); st.kasten(0, yb, 0, 1, y - yb + 3, 1, ZINK);
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let y = 0; y < 128; y += 8) { const v = g.createLinearGradient(0, y, 0, y + 8); v.addColorStop(0, '#ffffff'); v.addColorStop(0.5, '#c4c8c9'); v.addColorStop(0.8, '#8d9293'); v.addColorStop(1, '#f4f4f4'); g.fillStyle = v; g.fillRect(0, y, 256, 8.5); }
  for (let i = 0; i < 26; i++) { const x = r() * 256, h = 20 + r() * 100; g.fillStyle = `rgba(110,64,34,${0.08 + 0.22 * r()})`; g.fillRect(x, r() * 60, 2 + r() * 7, h); } g.fillStyle = 'rgba(40,44,46,0.5)'; for (const x of [0, 128]) g.fillRect(x, 0, 2, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 5.6, 1 / 2.8); t.anisotropy = 8;
  return [mantel.netz(new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }), 'silo'), st.netz(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2, side: THREE.DoubleSide }), SP.lack, 1.4, 0.8), 'silostahl')].map(m => { m.castShadow = m.receiveShadow = true; return m; });
}

// ---- Schilf: Büschel aus drei gekreuzten Tafeln, wiegen sich im Wind
function schilf(liste, boden) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, rgb = (k, a = 1) => `rgba(${Math.round(k[0])},${Math.round(k[1])},${Math.round(k[2])},${a})`; g.lineCap = 'round';
  for (let i = 0; i < 78; i++) {   // dünne Halme, lange Blätter, fedrige graubraune Rispen
    const x = 16 + r() * 480, h = 230 + r() * 250, n = (r() - 0.5) * 70, q = r(), k = q < 0.62 ? [184 + r() * 28, 174 + r() * 24, 134 + r() * 22] : [112 + r() * 26, 124 + r() * 24, 72 + r() * 18], tief = 0.55 + 0.45 * i / 78, f = k.map(v => v * tief), P = t => [x + n * t * t, 512 - h * t];
    g.strokeStyle = rgb(f); g.lineWidth = 2.2 + r() * 1.6; g.beginPath(); g.moveTo(x, 512); for (let t = 0.1; t <= 1.001; t += 0.1) g.lineTo(...P(t)); g.stroke();
    for (let j = 0; j < 4; j++) { const [bx, by] = P(0.18 + r() * 0.6), d = r() < 0.5 ? 1 : -1, l = 40 + r() * 46, fall = r() * 60 - 18; g.fillStyle = rgb(f.map(v => v * (0.86 + 0.24 * r()))); g.beginPath(); g.moveTo(bx - 1.5, by + 5); g.quadraticCurveTo(bx + d * l * 0.4, by - 42, bx + d * l, by - 14 + fall); g.quadraticCurveTo(bx + d * l * 0.42, by - 34, bx + 1.5, by - 5); g.fill(); }
    if (r() < 0.6) { const [px, py] = P(1), b = [146 + r() * 34, 134 + r() * 28, 112 + r() * 22].map(v => v * (0.75 + 0.25 * tief)), sg = n > 0 ? 1 : -1; for (let j = 0; j < 34; j++) { const u = j / 34, l = 5 + 15 * Math.sin(Math.PI * (0.15 + 0.8 * u)); g.strokeStyle = rgb(b.map(v => v * (0.85 + 0.3 * r())), 0.95); g.lineWidth = 1.8; g.beginPath(); const yy = py - 34 + u * 62, xx = px + sg * (1 - u) * 9; g.moveTo(xx, yy); g.lineTo(xx + sg * l * (0.5 + 0.6 * r()), yy + 6 + r() * 9); g.moveTo(xx, yy); g.lineTo(xx - sg * l * 0.4 * r(), yy + 5 + r() * 7); g.stroke(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const geo = mergeGeometries([0, 1.05, 2.1].map(w => new THREE.PlaneGeometry(2, 2.3).translate(0, 1.1, 0).rotateY(w))), nr = geo.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  const uZ = { value: 0 }, mat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide }); mat.onBeforeCompile = sh => { sh.uniforms.uZ = uZ; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec2 o = instanceMatrix[3].xz; float b = max(position.y, 0.0) * 0.045; transformed.x += b * sin(uZ * 1.3 + o.x * 0.21 + o.y * 0.17) + b * 0.5 * sin(uZ * 3.1 + o.x * 1.7); transformed.z += b * 0.6 * cos(uZ * 1.1 + o.y * 0.23); }'); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; mat.customProgramCacheKey = () => 'schilf';
  const m = new THREE.InstancedMesh(geo, mat, liste.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0), F = new THREE.Color(), _ton = new THREE.Color();
  liste.forEach(([x, z], i) => { const h = k => hash01(i, k, 251), g0 = 0.75 + 0.55 * h(1); M.compose(new THREE.Vector3(x, boden(x, z) - 0.08, z), Q.setFromAxisAngle(O, h(2) * 6.28), new THREE.Vector3(g0 * (0.9 + 0.4 * h(3)), g0, g0 * (0.9 + 0.4 * h(3)))); m.setMatrixAt(i, M); m.setColorAt(i, F.setScalar(0.72 + 0.4 * h(4)).multiply(_ton.setRGB(1, 0.95 + 0.1 * h(5), 0.86 + 0.14 * h(5)))); });
  m.name = 'schilf'; m.receiveShadow = true; m.computeBoundingSphere(); return { m, uZ };
}

// ---- Müll: acht Arten als Instanzen; Bordsteine an Haupt- und Wohnstraßen, viele fehlen oder liegen schief
const farbig = (g, f) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(f, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g.index ? g.toNonIndexed() : g; };
function muellFormen() {
  // Müllsack: glatte Haut (Normalen aus der zusammenhängenden Form), Falten vom Knoten nach unten, oben zugebunden mit Zipfel
  const sack = (rr, f) => {
    const n = 14, r = [[0.55, 0], [0.92, 0.1], [1.05, 0.32], [1.0, 0.62], [0.78, 0.92], [0.42, 1.13], [0.13, 1.24], [0.1, 1.3], [0.24, 1.44]], pos = [], ix = [], farbe = [];
    r.forEach(([q, h], k) => { for (let i = 0; i <= n; i++) { const w = (i % n) / n * Math.PI * 2, falte = 1 + (k > 2 && k < 7 ? 0.1 : 0.05) * Math.sin(w * 5 + rr * 40) + 0.07 * Math.sin(w * 2 + k * 0.7) + 0.05 * Math.cos(w * 7 + k), hell = 0.85 + 0.35 * h / 1.4 + 0.2 * Math.sin(w * 5 + rr * 40); pos.push(Math.cos(w) * q * falte * rr * 1.08, h * rr * 0.95, Math.sin(w) * q * falte * rr); farbe.push(f[0] * hell, f[1] * hell, f[2] * hell); if (k && i < n) { const a = (k - 1) * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); return g.toNonIndexed();
  };
  const B = (l, h, b, f, x = 0, y = 0, z = 0, w = 0) => farbig(new THREE.BoxGeometry(l, h, b).rotateY(w).translate(x, y + h / 2, z), f), rundum = (g, x, z, w) => g.rotateZ(Math.PI / 2).rotateY(w).translate(x, 0.04, z);
  return [
    mergeGeometries([farbig(rundum(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 7), 0, 0, 0.4), C(0x3f6b3a)), farbig(rundum(new THREE.CylinderGeometry(0.014, 0.02, 0.09, 6), 0.13, -0.055, 0.4), C(0x3f6b3a)), farbig(rundum(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 7), -0.3, 0.25, 1.9), C(0x8fb4c4))]),
    sack(0.27, C(0x34363c)), mergeGeometries([sack(0.22, C(0xd9d9d2)), sack(0.19, C(0x4b76a8)).translate(0.36, 0, 0.14)]),
    mergeGeometries([B(0.42, 0.26, 0.32, C(0x9a7448)), B(0.3, 0.012, 0.3, C(0xa98254), 0.36, 0.2, 0), B(0.55, 0.012, 0.4, C(0x8a6840), -0.45, 0.01, 0.3, 0.7)]),
    farbig(new THREE.TorusGeometry(0.24, 0.095, 7, 16).rotateX(Math.PI / 2).translate(0, 0.095, 0), C(0x1d1c1b)),
    mergeGeometries([farbig(rundum(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8), 0, 0, 0.9), C(0xb23a34)), farbig(rundum(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8), 0.22, 0.2, 2.4), C(0xb9bcbe)), B(0.12, 0.004, 0.09, C(0xd8d2c0), -0.2, 0, 0.12, 0.5)]),
    mergeGeometries([B(0.21, 0.004, 0.3, C(0xd9d6ca), 0, 0.004, 0, 0.3), B(0.21, 0.004, 0.3, C(0xcfcabb), 0.35, 0.004, 0.1, 1.2), B(0.26, 0.004, 0.18, C(0xc4b98f), -0.28, 0.004, 0.26, 2.2), B(0.09, 0.05, 0.07, C(0xc9583a), 0.1, 0, -0.3, 0.8)]),
    mergeGeometries([B(0.25, 0.11, 0.12, C(0x8f4a34), 0, 0, 0, 0.3), B(0.25, 0.11, 0.12, C(0x96513a), 0.24, 0, 0.16, 1.4), B(0.14, 0.09, 0.12, C(0x85452f), -0.18, 0, 0.2, 2.1), B(0.9, 0.03, 0.12, C(0x86705a), 0.1, 0.09, -0.1, 0.15)]),
  ];
}
function kleinteile(K, strassen, boden) {
  const aus = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), matt = new THREE.MeshLambertMaterial({ vertexColors: true });
  muellFormen().forEach((geo, art) => { const l = K.muell.filter(q => q[2] === art); if (!l.length) return; const m = new THREE.InstancedMesh(geo, matt, l.length); l.forEach(([x, z, , w], i) => { const g = 0.85 + 0.35 * hash01(i, art, 61); M.compose(V.set(x, boden(x, z) + 0.004, z), Q.setFromEuler(E.set(0, w, 0)), S.set(g, g, g)); m.setMatrixAt(i, M); }); m.name = 'muell'; m.receiveShadow = true; m.userData.vonBis = [0, SPAREN ? 35 : 85]; aus.push(m); });
  // Bordsteine 1,0 × 0,16 m; im gebauten Zustand 7 cm über der Fahrbahn
  const L = [], art = new Set(['primary', 'residential']), kreuz = (x, z, ohne) => strassen.some(s => s !== ohne && s.k && x > s.k[0] && x < s.k[2] && z > s.k[1] && z < s.k[3] && s.g.some((_, i) => { if (i % 2 || i + 3 >= s.g.length) return false; const ax = s.g[i], az = s.g[i + 1], dx = s.g[i + 2] - ax, dz = s.g[i + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * u, z - az - dz * u) < s.b / 2 + 0.5; }));
  if (!SPAREN) strassen.forEach((s, nr) => { if (!art.has(s.t)) return; for (const v of [-1, 1]) { let weg = 0; for (let i = 0; i + 3 < s.g.length; i += 2) { const ax = s.g[i], az = s.g[i + 1], dx = s.g[i + 2] - ax, dz = s.g[i + 3] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue; for (; weg < l; weg += 1.04) { const h = k => hash01(nr * 4096 + Math.round((weg + i * 50) * 1), k + (v > 0 ? 9 : 0), 83), x = ax + dx / l * weg - dz / l * v * (s.b / 2 + 0.06), z = az + dz / l * weg + dx / l * v * (s.b / 2 + 0.06); if (Math.abs(x) > 748 || Math.abs(z) > 748 || h(1) < 0.13 + 0.5 * (hash01(nr, Math.floor(weg / 14), 84) < 0.2) || kreuz(x, z, s)) continue; L.push([x, z, Math.atan2(dx, dz) + (h(2) - 0.5) * 0.07 + (h(3) < 0.07 ? (h(4) - 0.5) * 0.7 : 0), (h(5) - 0.5) * 0.1 + (h(3) < 0.07 ? 0.25 * (h(6) - 0.5) : 0), h(7)]); } weg -= l; } } });
  if (L.length) { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.3, 1.0).translate(0, -0.08, 0), texturieren(new THREE.MeshLambertMaterial({ color: 0xffffff }), SP.beton, 0.8, 0.9), L.length), F = new THREE.Color(); L.forEach(([x, z, w, k, t], i) => { M.compose(V.set(x, boden(x, z), z), Q.setFromEuler(E.set(k * 0.5, w, k, 'YXZ')), S.set(1, 1, 0.94 + 0.06 * t)); m.setMatrixAt(i, M); m.setColorAt(i, F.setRGB(0.5 + 0.2 * t, 0.49 + 0.19 * t, 0.45 + 0.17 * t)); }); m.name = 'bordstein'; m.receiveShadow = true; m.userData.vonBis = [0, 110]; aus.push(m); }
  return aus;
}

// daten.krim: krim.json; laternen: Masten (client/laternen.mjs) – ihre Orte tragen die Leitungen
export function krimZeichnen(scene, daten, laternen) {
  const K = daten.krim; if (!K) return null; const t0 = performance.now(), gel = daten.gelaende, boden = (x, z) => gel.terrainAn(x, z), g = new THREE.Group(); g.name = 'krim';
  const { D, F } = leitungen(K, boden, laternen?.orte ?? []); g.add(D.netz(leitungsStoff(0.026), 'leitungen'), F.netz(leitungsStoff(0.022), 'fahrdraht'));
  const lack = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), SP.lack, 0.9, 0.9), R = inFeldern();
  for (const [i, { r, p }] of K.rohre.entries()) rohr(R.fuer(p[0], p[1]), p, r, hash01(i, 1, 7) < 0.7 ? GELB : GELBALT, boden, r < 0.04 ? 4 : 6);
  for (const [i, [x, z, h]] of K.stuetzen.entries()) { const b = R.fuer(x, z).lage(x, z, 0), y = boden(x, z); b.zylinder(0, y - 0.4, 0, 0.038, h + 0.36, hash01(i, 2, 7) < 0.6 ? GELB : EISEN, 6, 0.038, null); if (h < 3) b.kasten(0, y + h - 0.075, 0, 0.16, 0.03, 0.16, EISEN); }
  for (const p of K.fern) {   // dickes Fernwärmerohr auf blauen Böcken; der Bogen über die Straße hängt in einem Fachwerk
    rohr(R.fuer(p[0], p[1]), p, 0.26, CREME, boden, 10); let seit = 9; for (let i = 0; i < p.length; i += 3) { if (i) seit += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); const x = p[i], z = p[i + 1], h = p[i + 2], hoch = h > 3, y = boden(x, z), b = R.fuer(x, z).frei();
      if (!hoch && seit > 6) { seit = 0; for (const s of [-0.3, 0.3]) b.balken([x + s, y - 0.4, z + s * 0.4], [x + s * 0.6, y + h - 0.2, z + s * 0.25], 0.09, BLAU); b.balken([x - 0.45, y + h - 0.3, z], [x + 0.45, y + h - 0.3, z], 0.1, BLAU); }
      if (hoch && i + 5 < p.length && p[i + 5] > 3) { const x1 = p[i + 3], z1 = p[i + 4], y1 = boden(x1, z1); for (const o of [-0.45, 0.65]) b.balken([x, y + h + o, z], [x1, y1 + h + o, z1], 0.09, BLAU); b.balken([x, y + h - 0.45, z], [x1, y1 + h + 0.65, z1], 0.07, BLAU); b.balken([x, y + h - 0.45, z], [x, y + h + 0.65, z], 0.07, BLAU); }
      if (hoch && ((i && p[i - 1] < 3) || (i + 5 < p.length && p[i + 5] < 3))) for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) b.balken([x + dx, y - 0.4, z + dz], [x + dx * 0.6, y + h + 0.6, z + dz * 0.6], 0.1, BLAU); }
  }
  dach(g, R.netze(lack, 'gasrohr', !SPAREN)); if (K.halte.length) dach(g, haltestellen(K, boden)); dach(g, silos((daten.hafen?.tanks ?? []).filter(t => t.h > SILO_AB), daten.hausInfo ?? []));
  krimBauten(g, daten);
  const S = K.schilf.length ? schilf(SPAREN ? K.schilf.filter((_, i) => i % 3 === 0) : K.schilf, boden) : null, sicht = new InstanzSicht(); if (S) g.add(S.m);
  const strassen = (daten.strassen?.strassen ?? []).filter(s => s.p?.length >= 4 && s.t !== 'footway' && s.t !== 'path' && s.t !== 'track' && s.t !== 'rail').map(s => { const l = s.p.length >= 6 ? glatteLinie(s.p) : s.p, X = l.filter((_, i) => i % 2 === 0), Z = l.filter((_, i) => i % 2); return { t: s.t, b: s.b, g: l, k: [Math.min(...X) - 6, Math.min(...Z) - 6, Math.max(...X) + 6, Math.max(...Z) + 6] }; });
  for (const m of kleinteile(K, strassen, boden)) { g.add(m); sicht.merken(m); }
  if (gel.erdwerke) trichterHoeren.push(() => sicht.aussortieren((x, z) => !gel.erdwerke.grasFrei(x, z, 0.5)));   // 26.12. über frischen Trichtern schwebten Bordsteine und Müll
  for (const m of g.children) { m.matrixAutoUpdate = false; m.updateMatrix(); } scene.add(schneeAuf(g)); console.log(`[krim] ${Math.round(performance.now() - t0)} ms`); let gefallen = -1;
  return { gruppe: g, aktualisieren(x, z, zeit) {
    sicht.aktualisieren(x, z); if (S) S.uZ.value = zeit;
    if (laternen && laternen.fall.size !== gefallen) { gefallen = laternen.fall.size; laternen.orte.forEach((o, i) => { if (laternen.liste[i]?.um === undefined) return; D.weg(o.x, o.z); F.weg(o.x, o.z); }); }   // umgefahrener Mast: seine Leitungen sind gerissen
  } };
}
