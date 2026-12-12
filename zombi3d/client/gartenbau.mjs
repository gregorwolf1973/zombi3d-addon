// Bauteile der Hintergärten (Paket L2, 11.12.2026): Gartenhaus mit Stülpschalung, Komposter (Lattenkasten), Holzstapel, Wäschespinne, Terrasse (Monoblock-Stühle, Schirm mit Segmenten).
// Reine Geometrie ohne Browser (in Node prüfbar). Jedes Teil ist eine nicht indizierte BufferGeometry mit position/normal/color; Teile mit userData.grp:
//   'holz'   = Brettertextur (client/grafik/bretter_atlas.jpg, linke Hälfte Sperrholz, CC0) × Instanzfarbe (Holzton je Garten) – hat uv
//   'stapel' = Textur der Scheitenden (Canvas, gartenstapelTextur) – hat uv
//   sonst    = nur Eckpunktfarben (kein uv)
// Maße/Lage wie bisher (gemeinsam/gartendinge.mjs GARTEN: hx quer, hz tief, +z = Vorderseite); nur die Darstellung ist feiner.
import * as THREE from 'three';
import { STUHL } from './modelle/gartenstuhl.mjs';

export const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };
// Holztöne als Faktor auf die Brettertextur (Mittelwert etwa 0,62 / 0,45 / 0,28): naturbraun, schwedenrot, grau-grünlich lasiert
export const HOLZTON = [[1.0, 0.85, 0.7], [1.25, 0.36, 0.34], [0.62, 0.98, 1.3]];
const SCHEIT_UV = { u0: 0.02, u1: 0.48, v0: 0.02, v1: 0.98 };

const Q = (w, h, d) => new THREE.BoxGeometry(w, h, d), Z = (r, h, s = 10) => new THREE.CylinderGeometry(r, r, h, s);
const lage = (g, x, y, z, ry, rx, rz) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
const faerben = (g, f) => {
  const n = g.attributes.position.count, a = new Float32Array(n * 3); const c = new THREE.Color(f);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
};
// einfarbiges Teil (ohne uv)
export function teil(geo, farbe, x, y, z, ry = 0, rx = 0, rz = 0, var_ = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); lage(g, x, y, z, ry, rx, rz);
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3), v = 1 + var_;
  for (let i = 0; i < n; i++) { f[i * 3] = c.r * v; f[i * 3 + 1] = c.g * v; f[i * 3 + 2] = c.b * v; }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
}
// Holzteil: Box/Zylinder mit Brettertextur (uv in die Sperrholzhälfte), heller/dunkler über helle (1 = Textur pur)
export function holz(geo, x, y, z, ry = 0, rx = 0, rz = 0, helle = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, SCHEIT_UV.u0 + (SCHEIT_UV.u1 - SCHEIT_UV.u0) * uv.getX(i), SCHEIT_UV.v0 + (SCHEIT_UV.v1 - SCHEIT_UV.v0) * uv.getY(i));
  lage(g, x, y, z, ry, rx, rz); faerben(g, new THREE.Color(helle, helle, helle)); g.userData.grp = 'holz'; return g;
}
// Dreiecke aus Punktlisten bauen (flach schattiert): tris = [[p, p, p, uv, uv, uv] …]
function aus(tris, farbe = null, grp = null) {
  const p = [], uv = [];
  for (const t of tris) for (let i = 0; i < 3; i++) { p.push(...t[i]); uv.push(...(t[3 + i] ?? [0, 0])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  faerben(g, farbe ?? 0xffffff); if (grp) g.userData.grp = grp; else g.deleteAttribute('uv'); return g;
}
const viereck = (a, b, c, d, ua, ub, uc, ud) => [[a, b, c, ua, ub, uc], [a, c, d, ua, uc, ud]];

// Wand mit Stülpschalung: Breite b, Höhe h, Ansicht nach +z, x −b/2 … b/2, y 0 … h; je Brett eine schräge Fläche und die Unterkante (Schattenfuge), Tiefe 3 cm.
// Maserung: jedes Brett bekommt einen anderen Streifen der Textur (waagrecht).
export function schalung(b, h, saat = 0, brett = 0.15) {
  const n = Math.max(1, Math.round(h / brett)), bh = h / n, t = [], u = x => SCHEIT_UV.u0 + (SCHEIT_UV.u1 - SCHEIT_UV.u0) * (x / b + 0.5), D = 0.03;
  for (let i = 0; i < n; i++) {
    const y0 = i * bh, y1 = (i + 1) * bh, v0 = 0.04 + zufall(saat * 31 + i * 1.7) * 0.8, v1 = v0 + 0.12;
    t.push(...viereck([-b / 2, y0, D], [b / 2, y0, D], [b / 2, y1, 0.0], [-b / 2, y1, 0.0], [u(-b / 2), v0], [u(b / 2), v0], [u(b / 2), v1], [u(-b / 2), v1]));
    if (i < n - 1) t.push(...viereck([-b / 2, y1, 0.0], [b / 2, y1, 0.0], [b / 2, y1, D], [-b / 2, y1, D], [0.02, 0.02], [0.02, 0.02], [0.02, 0.02], [0.02, 0.02]));
  }
  const g = aus(t, 0xffffff, 'holz'); return g;
}
// Giebeldreieck/-fünfeck (senkrechte Bretter): Punkte (x, y) im Umlauf, Ansicht nach +z
function giebel(pts, z) {
  const uvp = ([x, y]) => [SCHEIT_UV.u0 + (SCHEIT_UV.u1 - SCHEIT_UV.u0) * ((x + 1) / 2), SCHEIT_UV.v0 + y * 0.2], t = [];
  for (let i = 1; i + 1 < pts.length; i++) t.push([[pts[0][0], pts[0][1], z], [pts[i][0], pts[i][1], z], [pts[i + 1][0], pts[i + 1][1], z], uvp(pts[0]), uvp(pts[i]), uvp(pts[i + 1])]);
  return aus(t, 0xffffff, 'holz');
}
const platziert = (g, x, y, z, ry) => { lage(g, x, y, z, ry, 0, 0); return g; };
const DACH = 0x38393b, WEISS = 0xe6e3d9, ZINK = 0x8b9095;

function fensterSeite(x, y, z, ry, b = 0.62, h = 0.52) {   // Fenster mit weißem Rahmen, Kreuz, Glas und Fensterbrett in der Wand bei (x, z), Blick nach +z (lokal), dann um y gedreht
  const t = [], p = (g, lx, ly, lz) => { lage(g, lx, ly, lz, 0, 0, 0); lage(g, 0, 0, 0, ry, 0, 0); g.translate(x, y, z); return g; }, d = 0.05;
  t.push(p(teil(Q(b - 0.08, h - 0.08, 0.012), 0x9db3bd, 0, 0, 0.035), 0, 0, 0));
  for (const [w, hh, lx, ly] of [[b, 0.05, 0, h / 2 - 0.025], [b, 0.05, 0, -h / 2 + 0.025], [0.05, h, -b / 2 + 0.025, 0], [0.05, h, b / 2 - 0.025, 0], [0.03, h - 0.08, 0, 0], [b - 0.08, 0.03, 0, 0]]) t.push(p(teil(Q(w, hh, d), WEISS, 0, 0, 0.04), lx, ly, 0));
  t.push(p(teil(Q(b + 0.12, 0.035, 0.09), WEISS, 0, 0, 0.06), 0, -h / 2 - 0.02, 0));
  return t;
}

// Gartenhaus 2,0 × 3,0 m: Stülpschalung (Holzton per Instanz), Giebelbretter, Eckleisten, Pultdach… hier Satteldach mit Dachpappe und Überstand, Regenrinne mit Fallrohr, Tür mit Rahmen und Klinke, zwei Fenster
export function gartenhaus() {
  const t = [teil(Q(2.1, 0.12, 3.1), 0x6f6a62, 0, -0.05, 0)];
  t.push(platziert(schalung(2.0, 2.0, 1), 0, 0, 1.5, 0), platziert(schalung(2.0, 2.0, 2), 0, 0, -1.5, Math.PI), platziert(schalung(3.0, 2.0, 3), 1.0, 0, 0, Math.PI / 2), platziert(schalung(3.0, 2.0, 4), -1.0, 0, 0, -Math.PI / 2));
  const gp = [[-1.0, 2.0], [1.0, 2.0], [1.0, 2.12], [0, 2.74], [-1.0, 2.12]];
  t.push(giebel(gp, 1.502), giebel([...gp].reverse(), -1.502));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.push(holz(Q(0.07, 2.0, 0.07), x * 1.015, 1.0, z * 1.515, 0, 0, 0, 1.15));   // Eckleisten
  // Dach: Neigung 0,625 (wie vorher), Überstand seitlich 10 cm, vorn/hinten 20 cm; Dachpappe mit hellen Bahnenstößen und Firstkappe
  const w = Math.atan(0.625), len = Math.hypot(1.3, 0.8125) + 0.05;
  for (const s of [-1, 1]) {
    t.push(teil(Q(len, 0.05, 3.4), DACH, s * 0.65, 2.345 + 0.03, 0, 0, 0, -s * w));
    for (const zz of [-0.95, 0.35, 1.3]) t.push(teil(Q(len, 0.054, 0.03), 0x57595c, s * 0.65, 2.347 + 0.03, zz, 0, 0, -s * w));
    t.push(holz(Q(0.04, 0.12, 3.4), s * 1.295, 1.9, 0, 0, 0, 0, 0.9));   // Traufbrett
  }
  t.push(teil(Q(0.16, 0.07, 3.45), 0x2e2f31, 0, 2.77, 0));
  // Regenrinne an der rechten Traufe mit Fallrohr vorn
  t.push(teil(Z(0.045, 3.3, 7).rotateX(Math.PI / 2), ZINK, 1.36, 1.9, 0), teil(Z(0.03, 1.9, 6), ZINK, 1.36, 0.95, 1.3), teil(Q(0.06, 0.06, 0.06), ZINK, 1.36, 1.86, 1.3));
  // Tür: Rahmen, Blatt mit Querleiste, Klinke
  t.push(teil(Q(0.9, 1.88, 0.02), 0x2c1c10, 0, 0.94, 1.52), teil(Q(0.79, 1.78, 0.05), 0x5a3c22, 0, 0.89, 1.54), teil(Q(0.79, 0.12, 0.06), 0x6c4a2c, 0, 0.35, 1.555), teil(Q(0.79, 0.12, 0.06), 0x6c4a2c, 0, 1.45, 1.555), teil(Q(0.12, 0.025, 0.04), 0x2a2a2a, 0.28, 0.95, 1.6), teil(Q(0.04, 0.04, 0.02), 0x2a2a2a, 0.3, 0.95, 1.575));
  t.push(...fensterSeite(1.01, 1.3, 0.3, Math.PI / 2), ...fensterSeite(-1.01, 1.3, -0.35, -Math.PI / 2));
  return t;
}
// plattgewalzt (Grundfläche wie oben): Bodenplatte, schiefe Dachhälften, Wandbretter mit Holzton, Tür flach, Eckpfostenstümpfe
export function gartenhausPlatt() {
  const t = [teil(Q(2.1, 0.12, 3.1), 0x6f6a62, 0, -0.05, 0),
    teil(Q(1.25, 0.06, 2.95), DACH, -0.45, 0.2, 0.15, 0.06, 0, 0.14), teil(Q(1.2, 0.06, 2.8), 0x2e2f31, 0.55, 0.27, -0.2, -0.1, 0.05, -0.2),
    teil(Q(0.75, 0.04, 1.75), 0x5a3c22, 0.25, 0.09, 1.55, 1.2, 0, 0.05), teil(Q(0.5, 0.012, 0.4), 0x9db3bd, 1.25, 0.03, 0.4, 0.5)];
  const bretter = [[-1.15, 0.07, -0.3, 0.1, 2.6], [1.2, 0.08, 0.6, -0.15, 2.3], [-0.9, 0.12, 1.4, 0.9, 1.9], [0.7, 0.1, -1.6, 1.4, 2.1], [-0.2, 0.35, -1.2, 1.7, 1.6],
    [1.45, 0.05, -0.8, 0.35, 1.4], [-1.5, 0.05, 0.9, -0.4, 1.2], [0.1, 0.42, 0.5, 0.25, 1.5], [0.9, 0.15, 1.1, 2.4, 1.1], [-0.6, 0.38, -0.4, -0.6, 1.3]];
  bretter.forEach(([x, y, z, ry, l], i) => t.push(holz(Q(0.15, 0.03, l), x, y, z, ry, 0, (i % 2 ? 0.08 : -0.06), (zufall(i + 3) - 0.5) * 0.25, i % 3 ? 1 : 0.8)));
  for (const [x, z, h] of [[-0.95, -1.45, 0.35], [0.95, -1.45, 0.22], [-0.95, 1.45, 0.28], [0.95, 1.45, 0.4]]) t.push(holz(Q(0.09, h, 0.09), x, h / 2, z, 0, 0, 0, 0.8));
  for (let i = 0; i < 7; i++) t.push(holz(Q(0.05 + zufall(i) * 0.1, 0.02, 0.2 + zufall(i + 9) * 0.4), (zufall(i + 20) - 0.5) * 3.2, 0.03, (zufall(i + 30) - 0.5) * 4, zufall(i + 40) * 3));
  return t;
}

// Komposter: Lattenkasten 1 × 0,9 × 1 m aus Brettern mit Lücken, Eckpfosten, vorn nur drei Bretter (Entnahme), dunkler Kompost darin, halb aufliegender Deckel
export function komposter() {
  const t = [];
  for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) t.push(holz(Q(0.07, 0.92, 0.07), x, 0.46, z, 0, 0, 0, 1.1));
  for (let k = 0; k < 5; k++) {
    const y = 0.1 + k * 0.17;
    t.push(holz(Q(0.9, 0.14, 0.025), 0, y, -0.49), holz(Q(0.025, 0.14, 0.9), 0.49, y, 0, 0, 0, 0, 0.95), holz(Q(0.025, 0.14, 0.9), -0.49, y, 0, 0, 0, 0, 0.95));
    if (k < 3) t.push(holz(Q(0.9, 0.14, 0.025), 0, y, 0.49));
  }
  t.push(teil(new THREE.SphereGeometry(0.5, 7, 4).scale(0.9, 0.34, 0.9), 0x2c2016, 0, 0.55, 0, 0.3), teil(Q(0.3, 0.02, 0.2), 0x8d7a3a, 0.2, 0.84, 0.1, 0.6), teil(Q(0.2, 0.02, 0.25), 0x4f6a2a, -0.2, 0.8, 0.25, 0.2));
  t.push(holz(Q(1.04, 0.035, 0.52), 0, 0.93, -0.26), holz(Q(1.04, 0.05, 0.06), 0, 0.9, -0.1, 0, 0, 0, 0.9));
  return t;
}

// Holzstapel: Block 1,8 × 1,15 × 0,5 m, vorn/hinten Scheitenden (Textur), oben und seitlich Rinde, einzelne vorstehende Scheite, zwei Pfosten und ein Querholz an jedem Ende
export const STAPEL = { b: 1.8, h: 1.15, t: 0.5 };
export function holzstapel() {
  const { b, h, t: d } = STAPEL, t = [];
  const bl = (x0, x1, y0, y1, z, nz) => aus(viereck([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0], [1, 0], [1, 1], [0, 1]).map(f => nz < 0 ? [f[0], f[2], f[1], f[3], f[5], f[4]] : f), 0xffffff, 'stapel');
  t.push(bl(-b / 2, b / 2, 0.04, h, d / 2, 1), bl(-b / 2, b / 2, 0.04, h, -d / 2, -1));
  t.push(teil(Q(b, 0.01, d), 0x4a3828, 0, h, 0, 0, 0, 0, 0), teil(Q(0.01, h, d), 0x3c2d20, b / 2, h / 2 + 0.02, 0), teil(Q(0.01, h, d), 0x3c2d20, -b / 2, h / 2 + 0.02, 0));
  // vorstehende Scheite (Rinde graubraun, Birke weiß), sechseckig, mit hellem Schnitt
  for (let i = 0; i < 9; i++) {
    const x = (zufall(i * 3.1) - 0.5) * (b - 0.2), y = 0.12 + zufall(i * 5.3) * (h - 0.25), r = 0.05 + zufall(i + 7) * 0.03, vor = 0.03 + zufall(i + 2) * 0.07, front = i % 2 ? 1 : -1;
    const rinde = zufall(i + 40) < 0.2 ? 0xd8d4c8 : [0x4a3a2c, 0x5b4636, 0x3d3228][i % 3];
    t.push(teil(Z(r, d, 5).rotateX(Math.PI / 2), rinde, x, y, 0, 0, 0, 0, 0), teil(Z(r * 0.86, 0.02, 5).rotateX(Math.PI / 2), 0xc9a173, x, y, front * (d / 2 + vor), 0));
  }
  for (const x of [-b / 2 - 0.05, b / 2 + 0.05]) t.push(teil(Q(0.07, 1.25, 0.07), 0x5a4a38, x, 0.62, 0.3), teil(Q(0.07, 1.25, 0.07), 0x5a4a38, x, 0.62, -0.3), teil(Q(0.05, 0.06, 0.66), 0x5a4a38, x, 0.4, 0));
  return t;
}
// Textur der Scheitenden (nur im Browser): Kreise mit Jahresringen und dunkler Rinde; gilt für die Fläche b × h (Meter)
export function gartenstapelTextur(THREE_, doc = document) {
  const W = 512, H = 328, c = doc.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), kx = W / STAPEL.b, ky = H / (STAPEL.h - 0.04);
  g.fillStyle = '#1e1710'; g.fillRect(0, 0, W, H);
  const r0 = 0.078; let row = 0;
  for (let y = r0; y < STAPEL.h - 0.04 + r0; y += r0 * 1.78, row++) for (let x = (row % 2) * r0; x < STAPEL.b + r0; x += r0 * 2.05) {
    const s = zufall(x * 9 + y * 37 + row), r = r0 * (0.8 + 0.22 * s), px = x * kx, py = H - y * ky, rx = r * kx, ry = r * ky;
    const e = (k, f) => { g.beginPath(); g.ellipse(px, py, rx * k, ry * k, 0, 0, Math.PI * 2); g.fillStyle = f; g.fill(); };
    e(1, s < 0.18 ? '#cfc8b8' : '#4a392b'); e(0.84, ['#c8a276', '#d1ad80', '#b98e5e', '#d9bd92'][Math.floor(s * 4) % 4]); e(0.55, 'rgba(120,80,40,0.22)'); e(0.28, 'rgba(110,70,35,0.28)'); e(0.07, '#7a5230');
  }
  const t = new THREE_.CanvasTexture(c); t.colorSpace = THREE_.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Wäschespinne: Mast mit Hülse, Kreuzarme in der Diagonale (4 cm), drei quadratische Leinenringe (2 cm, hell); mit Wäsche: Tücher, Hemden, Handtuch auf Mittel- und Außenring
export function waeschespinne(mitWaesche = false) {
  const t = [teil(Z(0.045, 1.82, 8), 0x7d8288, 0, 0.91, 0), teil(Z(0.07, 0.35, 8), 0x55595e, 0, 0.17, 0), teil(Z(0.09, 0.12, 8), 0x6e7378, 0, 1.78, 0)];
  const L = 1.15;
  for (const a of [Math.PI / 4, -Math.PI / 4]) t.push(teil(Q(2 * L * Math.SQRT2, 0.04, 0.04), 0x7d8288, 0, 1.77, 0, a));
  const ringe = [0.35, 0.65, 1.0];
  for (const f of ringe) { const s = f * L; for (const [w, x, z] of [[2 * s, 0, s], [2 * s, 0, -s]]) t.push(teil(Q(w, 0.022, 0.022), 0xefefea, x, 1.745, z)); for (const x of [s, -s]) t.push(teil(Q(0.022, 0.022, 2 * s), 0xefefea, x, 1.745, 0)); }
  if (mitWaesche) {
    const farben = [0xd9d6cc, 0x3f6ea8, 0xc4443a, 0xe7c24b, 0x6a9a5a, 0xf0f0ea, 0x8e5a9a, 0x3c3f46];
    let k = 0; const hang = (x, z, ry, b, hh, f) => t.push(teil(Q(b, hh, 0.012), f, x, 1.74 - hh / 2 - 0.01, z, ry, 0, 0, (zufall(k++) - 0.5) * 0.15));
    const s2 = 0.65 * L, s3 = L;
    hang(-0.6, s3, 0, 0.9, 0.62, farben[0]); hang(0.0, s3, 0, 0.42, 0.5, farben[1]); hang(0.4, s3, 0, 0.42, 0.5, farben[2]); hang(-0.45, s2, 0, 0.4, 0.55, farben[3]);
    hang(s3, 0.2, Math.PI / 2, 0.38, 0.55, farben[4]); hang(s3, -0.45, Math.PI / 2, 0.38, 0.55, farben[5]); hang(-s3, 0.1, Math.PI / 2, 0.5, 0.7, farben[6]); hang(0.2, -s2, 0, 0.5, 0.3, farben[7]);
  }
  return t;
}

// Gartenstuhl aus dem vereinfachten Poly-Haven-Monoblock (STUHL), Rückseite nach −z, um ry gedreht
export function stuhlGeo(ry, x, z, farbe) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(STUHL.pos.length);
  for (let i = 0; i < P.length; i++) P[i] = STUHL.pos[i] / 1000;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(STUHL.idx, 1)); g.computeVertexNormals();
  const n = g.toNonIndexed(); n.computeVertexNormals(); lage(n, x, 0, z, ry, 0, 0); faerben(n, farbe); return n;
}
// Schirm mit Segmenten: Kegel mit wechselnden Bahnen, Saum aus kleinen Zipfeln nach unten
function schirm(farben, r = 1.25, y = 2.05) {
  const kegel = new THREE.ConeGeometry(r, 0.34, 12, 1, true).toNonIndexed(), p = kegel.attributes.position, n = p.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const mx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, mz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, seg = Math.floor(((Math.atan2(mz, mx) + Math.PI) / (2 * Math.PI)) * 12 + 0.01), col = new THREE.Color(farben[seg % 2]);
    for (let k = 0; k < 3; k++) { c[(i + k) * 3] = col.r; c[(i + k) * 3 + 1] = col.g; c[(i + k) * 3 + 2] = col.b; }
  }
  kegel.deleteAttribute('uv'); kegel.setAttribute('color', new THREE.BufferAttribute(c, 3)); lage(kegel, 0, y, 0, 0, 0, 0);
  kegel.userData.schirm = true;
  return [kegel, teil(Z(0.025, 0.14, 6), 0x3b3b3b, 0, y + 0.24, 0)];
}
export const TERRASSE_VAR = [{ stuhl: 0xe8e8e3, schirm: [0xb8473a, 0xeee6d2] }, { stuhl: 0x3b423f, schirm: [0x2f5f80, 0xe9e5d8] }];
export function terrasse(n, v = TERRASSE_VAR[0]) {
  const t = [teil(Q(1.2, 0.04, 0.8), 0xd8d4c8, 0, 0.74, 0), teil(Q(1.14, 0.06, 0.04), 0x8a8d90, 0, 0.7, 0.34), teil(Q(1.14, 0.06, 0.04), 0x8a8d90, 0, 0.7, -0.34),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => teil(Q(0.05, 0.72, 0.05), 0x4a4d52, a * 0.55, 0.36, b * 0.34)),
    teil(Z(0.03, 2.0, 6), 0x3b3b3b, 0, 1.0, 0), teil(Z(0.24, 0.05, 8), 0x55585c, 0, 0.025, 0), ...schirm(v.schirm)];
  const plaetze = [[0, 0.78, Math.PI], [0, -0.78, 0], [0.95, 0, -Math.PI / 2], [-0.95, 0, Math.PI / 2]].slice(0, n);
  for (const [x, z, ry] of plaetze) t.push(stuhlGeo(ry, x, z, v.stuhl));
  return t;
}

// Trampolin und Sandkasten unverändert (Stand 0.99.150)
export function trampolin() {
  const t = [teil(new THREE.TorusGeometry(1.75, 0.03, 6, 20).rotateX(Math.PI / 2), 0x3b4048, 0, 0.62, 0), teil(Z(1.72, 0.03, 20), 0x16191f, 0, 0.62, 0), teil(new THREE.TorusGeometry(1.6, 0.1, 6, 20).rotateX(Math.PI / 2), 0x2e6b3a, 0, 0.63, 0)];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; t.push(teil(Z(0.025, 0.62, 5), 0x3b4048, Math.cos(a) * 1.7, 0.31, Math.sin(a) * 1.7)); } return t;
}
export function sandkasten() {
  return [teil(Q(1.5, 0.22, 0.05), 0x9a6b3d, 0, 0.11, 0.725), teil(Q(1.5, 0.22, 0.05), 0x9a6b3d, 0, 0.11, -0.725), teil(Q(0.05, 0.22, 1.4), 0x9a6b3d, 0.725, 0.11, 0), teil(Q(0.05, 0.22, 1.4), 0x9a6b3d, -0.725, 0.11, 0), teil(Q(1.4, 0.04, 1.4), 0xd9c48f, 0, 0.17, 0),
    teil(Z(0.09, 0.14, 8), 0xd2362b, 0.3, 0.26, 0.2)];
}

// Zusammenfassung: Dreiecke je Teilemenge
export const dreiecke = teile => teile.reduce((s, g) => s + g.attributes.position.count / 3, 0);
