// LVL4 Wetrowsk: die Raketenstellung am Bunker zeichnen und ihr Endkampf (server/raketenstellung.mjs, Lage: gemeinsam/raketenstellung.mjs) – Bunkerfront aus Beton mit Stahltoren,
// Flügelmauern, Sperren, Sandsäcke, Erdwälle, Funkmast, zwei Iskander und der Leitstand; Ladungen (E), Brand, Wracks und der Raketenstart, wenn die Zeit abläuft.
// Nachricht 'raketen' [Phase, Ladungen (Bits), [Zustand 0–100 je Ziel], Rest s]. Wird nur in Gebieten mit Terrasse geladen (client/spiel.mjs, dynamischer Import).
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { stellungPlan } from '../gemeinsam/raketenstellung.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { laden, modellLage } from './weltobjekte.mjs';
import { wrackBauen } from './wrackschaden.mjs';
import { texturieren, FELD } from './sperrbild.mjs';
import { verschneit, schneeAuf } from './schnee.mjs';
import { ladungsNetz } from './schiffklient.mjs';

const NAH = 2.2, START_S = 9, SCHUB = 5.5, AUFGERICHTET = 3.4;   // m: darüber ragen am Modell nur die aufgerichteten Raketen   // m, s Startanzeige wie RAKETEN.start, m/s² der steigenden Rakete
const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---- Bauteile: je Werkstoff gesammelt und zu einem Netz verschmolzen
class Bau {
  constructor() { this.teile = []; this.f = new THREE.Color(); }
  dazu(g, farbe, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    this.f.set(farbe); const n = q.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) this.f.toArray(c, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv'); this.teile.push(q); return this;
  }
  netz(mat, name) { const n = new THREE.Mesh(mergeGeometries(this.teile), mat); n.name = name; n.castShadow = n.receiveShadow = true; this.teile = []; return n; }
}
// Quader mit Fase (b × h × t, Mitte im Ursprung)
function fase(b, h, t, r = 0.06) {
  r = Math.min(r, b / 3, h / 3, t / 3); const s = new THREE.Shape(), x = b / 2 - r, y = h / 2 - r; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: t - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 1 }).translate(0, 0, -(t - 2 * r) / 2);
}
// Querschnitt [[x, y], …] auf der Länge l (längs z, Mitte im Ursprung), Kanten gebrochen
function profil(punkte, l, r = 0.03) {
  const s = new THREE.Shape(punkte.map(p => new THREE.Vector2(p[0], p[1])));
  return new THREE.ExtrudeGeometry(s, { depth: l - 2 * r, bevelSize: r, bevelOffset: -r, bevelThickness: r, bevelSegments: 1 }).translate(0, 0, -(l - 2 * r) / 2);
}
function leinwand(b, h, malen) {
  const c = document.createElement('canvas'); c.width = b; c.height = h; malen(c.getContext('2d'), b, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function schild(b, h, tex, x, y, z) {
  const n = new THREE.Mesh(new THREE.PlaneGeometry(b, h), verschneit(new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { seite: 0 }));
  n.position.set(x, y, z); n.receiveShadow = true; return n;
}
// Schmutz an der Front: Spritzer und Erde unten, Regenfahnen von der Dachkante, Flecken
const schmutz = () => leinwand(1024, 280, (c, b, h) => {
  const r = zufall(911);
  const g = c.createLinearGradient(0, h, 0, h - 70); g.addColorStop(0, 'rgba(48,38,26,0.75)'); g.addColorStop(1, 'rgba(48,38,26,0)'); c.fillStyle = g; c.fillRect(0, h - 70, b, 70);
  for (let i = 0; i < 170; i++) { const x = r() * b, l = 20 + r() * r() * 150, f = c.createLinearGradient(0, 0, 0, l); f.addColorStop(0, `rgba(30,28,24,${0.12 + r() * 0.22})`); f.addColorStop(1, 'rgba(30,28,24,0)'); c.fillStyle = f; c.fillRect(x, r() < 0.7 ? 0 : 46, 1 + r() * 5, l); }
  for (let i = 0; i < 2200; i++) { c.fillStyle = `rgba(${r() < 0.2 ? '96,62,34' : '36,34,30'},${r() * 0.2})`; const s = 1 + r() * r() * 7; c.fillRect(r() * b, h - r() * r() * h, s, s); }
});

function bunker(P, y0) {
  const beton = new Bau(), stahl = new Bau(), dunkel = new Bau(), B = P.bunker, zf = P.zf, mitte = P.cx;
  const BETON = 0x9b988f, HELL = 0xaaa79d, FUGE = 0x3c3b37, TOR = 0x4b5340, RAHMEN = 0x2f3230;
  const kasten = (bau, f, x0, x1, ya, yb, z0, z1, r) => bau.dazu(fase(x1 - x0, yb - ya, z1 - z0, r), f, (x0 + x1) / 2, y0 + (ya + yb) / 2, (z0 + z1) / 2);
  kasten(beton, BETON, B.x0, B.x1, -0.5, 6.5, B.z0, zf - 0.55, 0.12);   // Körper (hinten im Hang)
  // Front: Pfeiler neben den Toren, Sturz darüber
  const oeffnung = P.tore.map(t => [t.x - t.b / 2, t.x + t.b / 2]), stuecke = [[B.x0, oeffnung[0][0]], [oeffnung[0][1], oeffnung[1][0]], [oeffnung[1][1], B.x1]];
  for (const [a, b] of stuecke) kasten(beton, BETON, a, b, -0.4, 4.6, zf - 0.65, zf, 0.09);
  kasten(beton, BETON, B.x0, B.x1, 4.6, 6.4, zf - 0.65, zf + 0.02, 0.09);
  // Vorsatzpfeiler mit Sockel
  for (const x of [B.x0 + 0.45, oeffnung[0][0] - 0.55, oeffnung[0][1] + 0.55, oeffnung[1][0] - 0.55, oeffnung[1][1] + 0.55, B.x1 - 0.45]) {
    kasten(beton, HELL, x - 0.4, x + 0.4, -0.2, 6.35, zf - 0.1, zf + 0.28, 0.1); kasten(beton, HELL, x - 0.5, x + 0.5, -0.3, 0.55, zf - 0.1, zf + 0.4, 0.09);
  }
  // Dachplatte mit Überstand und Aufkantung
  kasten(beton, HELL, B.x0 - 0.3, B.x1 + 0.3, 6.4, 7.0, B.z0 - 0.1, zf + 0.5, 0.16); kasten(beton, BETON, B.x0 - 0.3, B.x1 + 0.3, 6.95, 7.3, zf + 0.1, zf + 0.45, 0.08);
  // Schalungsfugen und Ankerlöcher
  for (const [a, b] of stuecke) for (const y of [1.5, 3.05]) kasten(dunkel, FUGE, a + 0.1, b - 0.1, y, y + 0.03, zf - 0.02, zf + 0.006, 0.005);
  kasten(dunkel, FUGE, B.x0 + 0.1, B.x1 - 0.1, 5.45, 5.48, zf - 0.02, zf + 0.026, 0.005);
  for (let x = B.x0 + 1.6; x < B.x1 - 1; x += 1.7) { for (const y of [5.05, 5.9]) dunkel.dazu(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), FUGE, x, y0 + y, zf + 0.025, Math.PI / 2); kasten(dunkel, FUGE, x + 0.83, x + 0.86, 4.65, 6.38, zf, zf + 0.028, 0.005); }
  // Stahltore: zwei Flügel mit Rahmen, Riegeln, Streben, Nieten und Bändern im Stahlrahmen
  const tore = P.tore.map(t => {
    const tor = new Bau(), z = zf - 0.45;
    for (const s of [-1, 1]) {
      const fx = t.x + s * 1.24, teil = (f, x, y, dz, b, h, tief, rz = 0) => tor.dazu(fase(b, h, tief, 0.02), f, fx + x, y0 + y, z + dz, 0, 0, rz);
      teil(TOR, 0, 2.24, 0, 2.44, 4.5, 0.16);
      for (const y of [0.12, 1.5, 3.0, 4.38]) teil(RAHMEN, 0, y, 0.11, 2.4, 0.18, 0.08);
      for (const x of [-1.11, 1.11]) teil(RAHMEN, x, 2.25, 0.11, 0.18, 4.45, 0.08);
      for (const y of [0.81, 2.25, 3.69]) teil(TOR, 0, y, 0.1, 2.5, 0.11, 0.06, s * Math.atan2(1.28, 2.05));
      for (let x = -1.11; x <= 1.12; x += 0.37) for (const y of [0.12, 1.5, 3.0, 4.38]) tor.dazu(new THREE.SphereGeometry(0.035, 6, 4), RAHMEN, fx + x, y0 + y, z + 0.155);
      for (const y of [0.7, 2.25, 3.8]) tor.dazu(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 10), RAHMEN, fx + s * 1.24, y0 + y, z + 0.12);
      teil(RAHMEN, -s * 0.95, 2.0, 0.17, 0.1, 0.75, 0.09);
    }
    for (const s of [-1, 1]) kasten(stahl, RAHMEN, t.x + s * 2.5 - 0.11, t.x + s * 2.5 + 0.11, -0.1, 4.62, zf - 0.5, zf + 0.06, 0.03);
    kasten(stahl, RAHMEN, t.x - 2.6, t.x + 2.6, 4.56, 4.82, zf - 0.5, zf + 0.09, 0.03);
    return tor;
  });
  // Mitte: Stahltür, Sehschlitze, Lampe, Rohre
  kasten(stahl, RAHMEN, mitte - 0.75, mitte + 0.75, -0.1, 2.45, zf - 0.02, zf + 0.07, 0.03); kasten(stahl, TOR, mitte - 0.6, mitte + 0.6, -0.1, 2.28, zf + 0.03, zf + 0.11, 0.025);
  kasten(stahl, RAHMEN, mitte + 0.28, mitte + 0.46, 1.08, 1.14, zf + 0.11, zf + 0.19, 0.02); for (const y of [0.45, 1.8]) kasten(stahl, RAHMEN, mitte - 0.6, mitte + 0.6, y, y + 0.1, zf + 0.1, zf + 0.135, 0.01);
  for (const x of [-2.5, 2.5]) { kasten(beton, HELL, mitte + x - 0.75, mitte + x + 0.75, 2.45, 3.05, zf - 0.05, zf + 0.14, 0.05); kasten(dunkel, 0x0b0b0a, mitte + x - 0.55, mitte + x + 0.55, 2.66, 2.86, zf + 0.12, zf + 0.146, 0.005); }
  kasten(stahl, RAHMEN, mitte - 0.2, mitte + 0.2, 2.75, 2.95, zf, zf + 0.22, 0.05);
  for (const [dx, y] of [[-3.1, 3.4], [-3.1, 3.58]]) stahl.dazu(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 8), RAHMEN, mitte + 0.0 + dx + 3.1, y0 + y, zf + 0.1, 0, 0, Math.PI / 2);
  for (const x of [-3.05, 3.05]) stahl.dazu(new THREE.CylinderGeometry(0.06, 0.06, 3.7, 8), RAHMEN, mitte + x, y0 + 1.75, zf + 0.1);
  // Dach: Lüfterpilze, Kästen, Peitschenantennen
  for (const [dx, dz] of [[-10, -2.2], [-2, -3.4], [3.5, -1.8], [11, -3]]) { stahl.dazu(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 10), 0x55584f, mitte + dx, y0 + 7.35, zf + dz); stahl.dazu(new THREE.ConeGeometry(0.42, 0.28, 12), 0x55584f, mitte + dx, y0 + 7.88, zf + dz); }
  kasten(stahl, 0x59604a, mitte - 5.6, mitte - 4.2, 6.95, 7.75, zf - 2.4, zf - 1.4, 0.07);
  for (const [dx, h] of [[-4.5, 2.6], [8, 3.4]]) stahl.dazu(new THREE.CylinderGeometry(0.012, 0.03, h, 5), 0x222320, mitte + dx, y0 + 7 + h / 2, zf - 1.9);
  // Flügelmauern mit Abdeckung
  for (const f of P.fluegel) {
    const l = f.z1 - f.z0, form = [[0, -0.4], [l, -0.4], [l, f.h1], [0, f.h0]], w = profil(form.map(([u, v]) => [-u, v]), f.b, 0.06), schraeg = Math.atan2(f.h0 - f.h1, l);
    beton.dazu(w, BETON, f.x, y0, f.z0, 0, Math.PI / 2, 0); beton.dazu(fase(f.b + 0.2, 0.2, Math.hypot(l, f.h0 - f.h1) + 0.15, 0.06), HELL, f.x, y0 + (f.h0 + f.h1) / 2 + 0.06, (f.z0 + f.z1) / 2, schraeg);
  }
  return { beton, stahl, dunkel, tore };
}

// Deckungen: Betonsperren (New Jersey), Sandsackwälle, Erdwälle
function deckungen(P, gel, beton, sack, erde) {
  const r = zufall(4711);
  for (const q of P.sperren) {
    const sx = Math.sin(q.w), sz = Math.cos(q.w), bei = u => [q.x + sx * u, q.z + sz * u];
    if (q.art === 'beton') {
      const n = Math.max(1, Math.round(q.l / 2)), e = q.l / n, J = [[-0.3, -0.08], [0.3, -0.08], [0.3, 0.16], [0.15, 0.4], [0.1, 1.1], [-0.1, 1.1], [-0.15, 0.4], [-0.3, 0.16]];
      for (let i = 0; i < n; i++) { const [x, z] = bei(-q.l / 2 + e * (i + 0.5)), y = gel.terrainAn(x, z); beton.dazu(profil(J, e - 0.07, 0.03), r() < 0.5 ? 0x9a968c : 0x8d8a82, x, y, z, 0, q.w + (r() - 0.5) * 0.03); beton.dazu(new THREE.TorusGeometry(0.07, 0.018, 5, 10, Math.PI), 0x4a2e1c, x, y + 1.1, z, 0, q.w + Math.PI / 2); }
    } else if (q.art === 'sack') {
      const sackForm = () => { const g = new THREE.SphereGeometry(1, 10, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = v => Math.sign(v) * Math.abs(v) ** 0.55; p.setXYZ(i, k(p.getX(i)) * 0.29, k(p.getY(i)) * 0.115, k(p.getZ(i)) * 0.2); } g.computeVertexNormals(); return g; };
      for (let lage = 0; lage < 5; lage++) for (const reihe of lage < 3 ? [-0.2, 0.2] : [0]) for (let u = -q.l / 2 + 0.28 + (lage % 2) * 0.27; u <= q.l / 2 - 0.24; u += 0.55) {
        const [x, z] = bei(u), v = reihe + (r() - 0.5) * 0.05; sack.dazu(sackForm(), r() < 0.33 ? 0x8b7d57 : r() < 0.5 ? 0x77714e : 0x9a8c66, x + sz * v, gel.terrainAn(x, z) + 0.1 + lage * 0.2, z - sx * v, (r() - 0.5) * 0.1, q.w + Math.PI / 2 + (r() - 0.5) * 0.18);
      }
    } else {   // Erdwall: gewölbtes Profil mit unruhigem Rücken, die Enden laufen flach aus
      const nl = 28, nq = 12, pos = [], idx = [];
      for (let i = 0; i <= nl; i++) { const u = -q.l / 2 + q.l * i / nl, ende = Math.min(1, Math.sin(Math.PI * i / nl) * 2.2), [x, z] = bei(u), y = gel.terrainAn(x, z);
        for (let j = 0; j <= nq; j++) { const t = j / nq * 2 - 1, v = t * q.b / 2 * (0.6 + 0.4 * ende) + (r() - 0.5) * 0.14, h = q.h * ende * Math.cos(t * Math.PI / 2) ** 0.8 * (0.86 + r() * 0.28); pos.push(x + sz * v, y - 0.08 + h, z - sx * v); } }
      for (let i = 0; i < nl; i++) for (let j = 0; j < nq; j++) { const a = i * (nq + 1) + j, c = a + nq + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); erde.dazu(g, 0x4d4132);
      for (let i = 0; i < 26; i++) { const [x, z] = bei((r() - 0.5) * q.l), v = (r() < 0.5 ? -1 : 1) * q.b * (0.38 + r() * 0.2); erde.dazu(new THREE.DodecahedronGeometry(0.06 + r() * 0.14, 0), r() < 0.3 ? 0x77726a : 0x423729, x + sz * v, gel.terrainAn(x, z) + 0.04, z - sx * v, r() * 3, r() * 3); }
    }
  }
}

// Gittermast mit Schüsseln und Warnlicht auf einem Betonfuß
function mast(P, y0, beton, stahl) {
  const { x, z, hoch } = P.mast, FARBE = 0x6c6f68;
  beton.dazu(fase(1.6, 2.1, 1.6, 0.12), 0x97948b, x, y0 + 0.95, z);
  const stab = (a, b, r) => { const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); stahl.dazu(g, FARBE, m.x, m.y, m.z); };
  const ecke = (i, t) => { const b = 0.6 - 0.42 * t; return new THREE.Vector3(x + (i === 1 || i === 2 ? b : -b), y0 + 2 + (hoch - 2) * t, z + (i >= 2 ? b : -b)); };
  for (let i = 0; i < 4; i++) stab(ecke(i, 0), ecke(i, 1), 0.05);
  for (let k = 0; k < 12; k++) for (let i = 0; i < 4; i++) { stab(ecke(i, k / 12), ecke((i + 1) % 4, k / 12), 0.022); stab(ecke(i, k / 12), ecke((i + 1) % 4, (k + 1) / 12), 0.018); }
  for (const [t, w, r] of [[0.72, 0.4, 0.55], [0.86, -2.2, 0.4]]) { const y = y0 + 2 + (hoch - 2) * t, d = 0.55; stahl.dazu(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, 0.9).scale(1, 0.55, 1), 0xb9bbb4, x + Math.sin(w) * d, y, z + Math.cos(w) * d, -Math.PI / 2, w); }
  stahl.dazu(new THREE.CylinderGeometry(0.02, 0.03, 2.4, 5), 0x222320, x, y0 + hoch + 1.2, z);
}

// die aufgerichteten Raketen aus dem Modell nehmen (beim Start) → { fuss: ihr Fuß je Seite [{ x, y, z }], zurueck() }
function raketenAbheben(o, boden) {
  o.g.updateMatrixWorld(true); const alt = [], seiten = [null, null], v = new THREE.Vector3();
  o.klon.traverse(m => {
    if (!m.isMesh) return; const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, nr = i => (I ? I.getX(i) : i), bleibt = [];
    for (let i = 0; i < n; i += 3) {
      const e = [0, 1, 2].map(k => v.fromBufferAttribute(P, nr(i + k)).applyMatrix4(m.matrixWorld).clone());
      if (Math.max(e[0].y, e[1].y, e[2].y) < boden + AUFGERICHTET) { bleibt.push(nr(i), nr(i + 1), nr(i + 2)); continue; }
      for (const q of e) (seiten[q.x < o.g.position.x ? 0 : 1] ??= new THREE.Box3()).expandByPoint(q);
    }
    if (bleibt.length === n) return; const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(m.geometry.attributes)) g.setAttribute(n, a); g.setIndex(bleibt); g.boundingSphere = m.geometry.boundingSphere; alt.push([m, m.geometry]); m.geometry = g;
  });
  return { fuss: seiten.filter(Boolean).map(s => ({ x: (s.min.x + s.max.x) / 2, y: s.min.y - 0.6, z: (s.min.z + s.max.z) / 2 })), zurueck: () => { for (const [m, g] of alt) m.geometry = g; } };
}

// Rakete: Rumpf, Spitze, vier Leitflossen, Ringe; darunter der Abgasstrahl
function rakete() {
  const g = new THREE.Group(), grau = verschneit(new THREE.MeshStandardMaterial({ color: 0x8f938a, roughness: 0.5, metalness: 0.45 }), { menge: 0 }), dunkel = new THREE.MeshStandardMaterial({ color: 0x23251f, roughness: 0.6, metalness: 0.4 });
  const teil = (geo, m, y) => { const n = new THREE.Mesh(geo, m); n.position.y = y; n.castShadow = true; g.add(n); return n; };
  teil(new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.46, 0.25], [0.46, 5.3], [0.42, 5.9], [0.3, 6.6], [0.14, 7.1], [0, 7.3]].map(p => new THREE.Vector2(...p)), 20), grau, 0);
  teil(new THREE.CylinderGeometry(0.47, 0.47, 0.16, 20), dunkel, 4.9); teil(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 20), dunkel, 1.7);
  for (let i = 0; i < 4; i++) { const f = teil(profil([[0.4, 0.05], [1.05, 0.05], [1.05, 0.45], [0.4, 1.3]], 0.07, 0.01), dunkel, 0); f.rotation.y = i * Math.PI / 2; }
  const strahl = new THREE.Group(), glut = (r, l, farbe, a) => { const n = new THREE.Mesh(new THREE.ConeGeometry(r, l, 16, 1, true).rotateX(Math.PI).translate(0, -l / 2, 0), new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); strahl.add(n); };
  glut(0.3, 3.2, 0xfff2c8, 0.95); glut(0.55, 6, 0xff9a30, 0.7); glut(0.95, 9, 0xff5a14, 0.3); g.add(strahl); g.strahl = strahl; return g;
}

export class StellungsKlient {
  // feuer(): Großfeuer (client/grossfeuer.mjs) oder null
  constructor({ scene, daten, netz, feuer = () => null }) {
    Object.assign(this, { scene, netz, feuer }); this.gel = daten.gelaende; this.phase = 0; this.bits = 0; this.zustand = [100, 100, 100]; this.rest = 0; this.t = 0; this.seit = 0; this.rauchT = 0; this.raketen = []; this.braende = new Set(); this.fahrzeuge = [];
    const P = this.P = stellungPlan(daten.hafen.terrasse), y0 = this.y0 = this.gel.terrainAn(P.cx, P.zf + 8), gruppe = this.gruppe = new THREE.Group(); gruppe.name = 'raketenstellung'; scene.add(gruppe);
    const stoff = (feld, m, st, rau, metall, o) => verschneit(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rau, metalness: metall }), feld, m, st), o);
    const mB = stoff(FELD.beton, 2.4, 0.95, 0.93, 0), mS = stoff(FELD.lack, 1.6, 0.85, 0.6, 0.35), mSack = stoff(FELD.sack, 0.7, 0.9, 0.95, 0, { menge: 0.75 }), mE = stoff(FELD.fels, 1.8, 0.8, 1, 0, { menge: 0.55 }), mD = verschneit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { seite: 0 });
    mE.side = THREE.DoubleSide; this.verbrannt = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.92, metalness: 0.2 });
    const B = bunker(P, y0), sack = new Bau(), erde = new Bau(); deckungen(P, this.gel, B.beton, sack, erde); mast(P, y0, B.beton, B.stahl);
    this.tore = B.tore.map((t, i) => { const n = t.netz(mS, 'tor' + i); gruppe.add(n); return { n, heil: mS, x: P.tore[i].x }; });
    gruppe.add(B.beton.netz(mB, 'bunkerbeton'), B.stahl.netz(mS, 'bunkerstahl'), B.dunkel.netz(mD, 'bunkerfugen'), sack.netz(mSack, 'sandsaecke'), erde.netz(mE, 'erdwaelle'));
    this.lampe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff1808, emissiveIntensity: 3 })); this.lampe.position.set(P.mast.x, y0 + P.mast.hoch + 0.1, P.mast.z); gruppe.add(this.lampe);
    // Schmutz, Nummern, Warnschild, Warnstreifen an den Toren
    gruppe.add(schild(26, 6.4, schmutz(), P.cx, y0 + 3.2, P.zf + 0.035));
    P.tore.forEach((t, i) => {
      gruppe.add(schild(1.1, 1.1, leinwand(128, 128, c => { c.fillStyle = 'rgba(222,220,208,0.85)'; c.font = 'bold 110px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), 64, 70); }), t.x, y0 + 5.5, P.zf + 0.045));
      for (const s of [-1, 1]) gruppe.add(schild(0.34, 3.6, leinwand(32, 340, (c, b, h) => { c.fillStyle = '#b99a22'; c.fillRect(0, 0, b, h); c.fillStyle = '#1b1b18'; for (let y = -40; y < h; y += 56) { c.beginPath(); c.moveTo(0, y + 32); c.lineTo(b, y); c.lineTo(b, y + 28); c.lineTo(0, y + 60); c.fill(); } const r = zufall(5 + s); for (let k = 0; k < 160; k++) { c.fillStyle = `rgba(60,55,48,${r() * 0.6})`; c.fillRect(r() * b, r() * h, 2 + r() * 5, 2 + r() * 9); } }), t.x + s * 2.95, y0 + 1.8, P.zf + 0.3));
    });
    gruppe.add(schild(2.6, 0.75, leinwand(384, 112, (c, b, h) => { c.fillStyle = '#c9c6b8'; c.fillRect(0, 0, b, h); c.strokeStyle = '#8c1f16'; c.lineWidth = 8; c.strokeRect(6, 6, b - 12, h - 12); c.fillStyle = '#8c1f16'; c.textAlign = 'center'; c.font = 'bold 44px Arial'; c.fillText('СТОЙ!', b / 2, 52); c.font = 'bold 30px Arial'; c.fillText('ЗАПРЕТНАЯ ЗОНА', b / 2, 92); }), P.cx, y0 + 4.18, P.zf + 0.05));
    // Ladungen an den Zielen
    this.netze = P.stellen.map(p => { const n = ladungsNetz(); n.position.set(p.ladung.x, this.gel.terrainAn(p.ladung.x, p.ladung.z), p.ladung.z); n.rotation.y = p.ladung.w; n.visible = false; gruppe.add(n); return n; });
    this.abgehoben = []; this.fertig = this.fahrzeugeLaden();
    netz.ereignis.raketen = d => this.stand(d); if (netz.raketen) this.stand(netz.raketen);
  }
  async fahrzeugeLaden() {
    const mods = await Promise.all(this.P.fahrzeuge.map(f => laden('fahrzeuge/' + f.art)));
    this.P.fahrzeuge.forEach((f, i) => {
      const mod = mods[i]; if (!mod) return;
      const lage = modellLage(mod, FAHRZEUGE[f.art].l), g = new THREE.Group(), innen = new THREE.Group(), klon = mod;
      klon.scale.setScalar(lage.f); klon.position.set(lage.x, lage.y, lage.z); klon.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); innen.add(klon); g.add(innen);
      g.position.set(f.x, this.gel.terrainAn(f.x, f.z), f.z); g.rotation.y = f.w; schneeAuf(klon); this.gruppe.add(g); this.fahrzeuge[i] = { g, innen, klon, art: f.art, turm: null };
    });
    this.wracksStellen();
  }
  zerstoert(i) { return this.phase === 3 || this.phase === 4 || this.zustand[i] <= 0; }
  // verkohlte Fahrzeuge (client/wrackschaden.mjs) und Brände an den zerstörten Zielen; im neuen Spiel wieder heil
  wracksStellen() {
    this.fahrzeuge.forEach((o, i) => {
      if (!o || this.zerstoert(i) === !!o.schaden) return;
      if (o.schaden) { o.schaden.aufraeumen(); o.schaden = null; } else { try { o.schaden = wrackBauen(o, 7 + i * 3); o.schaden.nachfuehren(); } catch (e) { console.warn('[stellung] Wrack', e?.message); } }
    });
    const f = this.feuer(), P = this.P, gross = this.phase === 3 || this.phase === 4;
    const soll = P.fahrzeuge.map((q, i) => this.zerstoert(i) && ['stellung' + i, q.x, q.z, q.w, q.l, q.b]).concat(P.tore.map((t, i) => gross && ['stellungtor' + i, t.x, P.zf + 0.9, Math.PI / 2, 4.5, 1.6]));
    soll.forEach((s, i) => {
      const k = i < 3 ? 'stellung' + i : 'stellungtor' + (i - 3);
      if (!s) { if (this.braende.delete(k)) f?.stopp(k); return; }
      if (!f || this.braende.has(k)) return; this.braende.add(k); const [, x, z, w, l, b] = s; f.wrack(k, x, this.gel.terrainAn(x, z), z, w, l, b);
    });
  }
  stand([phase, bits, zustand, rest]) {
    const alt = this.phase, vorher = this.zustand; Object.assign(this, { phase, bits, zustand, rest }); this.t = 0;
    this.netze.forEach((n, i) => { n.visible = !!(bits >> i & 1) && phase <= 2; });
    const f = this.feuer(), knall = (x, z, s, ms = 0) => { const los = () => f?.explosion([x, this.gel.terrainAn(x, z) + 1.5, z], s); if (ms && typeof setTimeout === 'function') setTimeout(los, ms); else los(); };
    if (phase === 1) this.P.fahrzeuge.forEach((q, i) => { if (zustand[i] <= 0 && vorher[i] > 0) { knall(q.x, q.z, 1.6); knall(q.x, q.z + 3, 1.1, 600); } });
    if (phase === 3 && alt < 3) {   // die Stellung fliegt in die Luft: die Fahrzeuge, dann die Tore des Bunkers
      this.P.fahrzeuge.forEach((q, i) => { knall(q.x, q.z, 1.9, i * 350); knall(q.x, q.z - 4, 1.3, 900 + i * 500); });
      this.P.tore.forEach((t, i) => { knall(t.x, this.P.zf + 1.5, 1.7, 1600 + i * 450); knall(t.x + 3, this.P.zf + 2, 1.2, 3200 + i * 700); });
    }
    // Tore: nach der Sprengung schwarz und aus den Angeln gedrückt
    const kaputt = phase === 3 || phase === 4; this.tore.forEach((t, i) => { t.n.material = kaputt ? this.verbrannt : t.heil; t.n.position.set(0, 0, kaputt ? 0.12 : 0); t.n.rotation.set(0, 0, 0); if (kaputt) { const s = i ? -1 : 1, w = 0.025 * s; t.n.rotation.y = w; t.n.position.x = t.x * (1 - Math.cos(w)) - this.P.zf * Math.sin(w); t.n.position.z = 0.16 + this.P.zf * (1 - Math.cos(w)) + t.x * Math.sin(w); } });
    if (phase === 5 && alt !== 5) this.seit = Math.max(0, START_S - rest);
    if (phase !== 5 && phase !== 0) { /* die Raketen bleiben verschwunden */ } else if (phase === 0) this.raketenWeg();
    this.wracksStellen();
  }
  raketenWeg() { for (const r of this.raketen) this.scene.remove(r); this.raketen = []; for (const a of this.abgehoben) a.zurueck(); this.abgehoben = []; }
  // E-Hinweis an einer freien Stelle (client/spiel.mjs)
  angebot(v) {
    if (this.phase !== 1) return null; let i = -1, bd = NAH; this.P.stellen.forEach((p, k) => { const d = Math.hypot(p.x - v.x, p.z - v.z); if (!(this.bits >> k & 1) && this.zustand[k] > 0 && d <= bd) { bd = d; i = k; } });
    return i < 0 ? null : { hinweis: `E: Sprengladung anbringen – ${this.P.stellen[i].name} (5 s)`, tun: () => this.netz.senden2('ladung', i) };
  }
  aktualisieren(dt) {
    this.t += dt; this.lampe.material.emissiveIntensity = (performance.now() % 2000) < 1000 && this.phase !== 3 && this.phase !== 4 ? 5 : 0.1;
    if (this.bits && this.phase <= 2) { const an = this.phase === 2 ? (this.t * 5) % 1 < 0.5 : this.t % 1.4 < 0.12; for (const n of this.netze) if (n.visible) n.lampe.material.emissiveIntensity = an ? 6 : 0; }
    for (const o of this.fahrzeuge) o?.schaden?.glimmen();
    if (this.braende.size < (this.phase === 3 || this.phase === 4 ? 5 : this.zustand.filter(z => z <= 0).length)) this.wracksStellen();   // das Feuer war beim Stand noch nicht da
    if (this.phase === 5) this.starten(dt);
  }
  // die Raketen steigen: erst gemächlich aus den Fahrzeugen, dann immer schneller, bis außer Sicht
  starten(dt) {
    const f = this.feuer();
    if (!this.raketen.length) {
      if (!this.fahrzeuge[0] || !this.fahrzeuge[1]) return;   // Modelle laden noch
      this.abgehoben = [0, 1].map(i => raketenAbheben(this.fahrzeuge[i], this.y0));
      let fuss = this.abgehoben.flatMap(a => a.fuss); if (!fuss.length) fuss = this.P.fahrzeuge.slice(0, 2).map(q => ({ x: q.x, y: this.y0 + 2.4, z: q.z - 3 }));   // anderes Modell ohne aufgerichtete Raketen
      this.raketen = fuss.map(p => { const r = rakete(); r.position.set(p.x, p.y, p.z); r.fuss = p.y; this.scene.add(r); return r; });
      for (const q of this.P.fahrzeuge.slice(0, 2)) for (let i = 0; i < 4; i++) f?.aufschlag(q.x + (i % 2 ? 2 : -2), this.y0, q.z + (i < 2 ? 0 : -5), 1.6);
    }
    this.seit += dt; this.rauchT -= dt; const rauch = this.rauchT <= 0; if (rauch) this.rauchT = 0.05;
    this.raketen.forEach((r, i) => {
      const t = Math.max(0, this.seit - i * 0.6); r.position.y = r.fuss + 0.5 * SCHUB * t * t; r.strahl.visible = t > 0; r.strahl.scale.set(1, 0.85 + Math.random() * 0.3, 1); r.visible = r.position.y < this.y0 + 600;
      if (rauch && t > 0 && r.visible && f) { f.fahne(r.position.x, r.position.y - 3, r.position.z, false, true); if (t < 3) f.fahne(r.position.x + Math.random() * 8 - 4, this.y0 + 0.8, r.position.z + Math.random() * 8 - 4, false, true); if (t < 2.5) f.fahne(r.position.x, r.position.y - 1.5, r.position.z, true, false); }
    });
  }
}
