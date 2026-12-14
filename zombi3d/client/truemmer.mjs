// 0.69.0 Gefecht: Einschläge sichtbar und hörbar machen (Server: server/einschlag.mjs, Nachricht 'bum'). Feuerball, Staubwolke, fliegende Trümmer und
// Hausrat (client/truemmerpool.mjs), Krater mit Rußfleck, Rauchsäule mit Flammen, Kamerawackeln; der Knall kommt aus der Ferne verzögert an.
import * as THREE from 'three';
import { ScheibenBruch } from './scheibenbruch.mjs';
import { TruemmerPool, ARTEN } from './truemmerpool.mjs';
import { ART } from './rauchpool.mjs';
import { wind as WIND } from './wind.mjs';
import { SPAREN } from './sparen.mjs';
import { TRAUMA } from './knalltrauma.mjs';

const KRATER_R = [1.1, 2.1, 4], BEBEN = [[0.3, 25], [0.7, 60], [1.4, 150]], WEITE = [500, 1000, 2000];   // 0.84.0 Einschläge weit hörbar
// Gregor 12.12.: „Bei den Übungsplätzen keine Granateinschläge oder Trümmer liegen bleiben, damit beim Üben nichts stört“ – am Schießstand (uebung) verschwinden
// Krater und alle Trümmer (auch Hausrat) nach UEBUNG_S
export const UEBUNG_S = 30;
const KRATER_SICHT = SPAREN ? 120 : 300, KRATER_WEIT = SPAREN ? 90 : 170;   // 0.96.0 Krater bleiben bis zum Neustart (älteste werden zuerst ersetzt); weiter als KRATER_WEIT m werden sie nicht gezeichnet

// kleine Zufallsfolge aus der Saat des Servers: alle Spieler sehen dieselben Trümmer
const folge = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- Formen: aus Quadern und Zylindern zusammengesetzt, Farbe je Eckpunkt ----------
function bauen(teile) {
  const pos = [], nor = [], farbe = [];
  for (const [geo, hex, ort = [0, 0, 0]] of teile) {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex); g.translate(...ort); g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) farbe.push(c.r, c.g, c.b);
  }
  const aus = new THREE.BufferGeometry();
  aus.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); aus.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); aus.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  return aus;
}
const quader = (b, h, t) => new THREE.BoxGeometry(b, h, t);
const rolle = (r, l, n = 8, offen = false) => new THREE.CylinderGeometry(r, r, l, n, 1, offen);
function knolle(r, saat) {   // unregelmäßiger Klumpen
  const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const f = 0.65 + 0.7 * Math.abs(Math.sin((p.getX(i) * 91 + p.getY(i) * 47 + p.getZ(i) * 23 + saat) * 7)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.75, p.getZ(i) * f); }
  return g;
}
function wellblech() {
  const g = new THREE.PlaneGeometry(1.0, 0.75, 20, 3).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 38) * 0.018 + x * x * 0.25 + (x > 0.3 && z > 0.1 ? 0.12 : 0)); }
  return g;
}
const scherbe = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.09, 0, -0.05, 0.11, 0, -0.02, -0.02, 0, 0.12], 3)); return g; };
const FORMEN = {
  ziegel: () => bauen([[quader(0.23, 0.105, 0.115), 0x93503a]]),
  brocken: () => bauen([[knolle(0.15, 1), 0x77716a], [knolle(0.08, 9), 0x8d867b, [0.13, 0.02, 0.05]]]),
  erde: () => bauen([[knolle(0.12, 5), 0x4b3a28]]),
  brett: () => bauen([[quader(1.1, 0.035, 0.13), 0x8d6c47], [quader(0.25, 0.037, 0.06), 0x6e5236, [0.62, 0, 0.03]]]),
  blech: () => bauen([[wellblech(), 0x9aa0a3]]),
  stange: () => bauen([[rolle(0.035, 1.7, 6).rotateZ(Math.PI / 2), 0x74695f]]),
  scherbe: () => bauen([[scherbe(), 0xcfeaf2]]),
  stuhl: () => bauen([[quader(0.42, 0.05, 0.42), 0xa97b4b], [quader(0.42, 0.46, 0.045), 0xa97b4b, [0, 0.25, -0.19]], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [quader(0.045, 0.44, 0.045), 0x7d5934, [a * 0.18, -0.24, b * 0.18]])]),
  topf: () => bauen([[rolle(0.14, 0.17, 12, true), 0xbfc4c8], [rolle(0.14, 0.012, 12), 0x8d9296, [0, -0.085, 0]], [quader(0.16, 0.02, 0.03), 0x222222, [0.21, 0.06, 0]]]),
  koffer: () => bauen([[quader(0.62, 0.2, 0.42), 0x6b3f2b], [quader(0.63, 0.21, 0.03), 0x39261b, [0, 0, 0.12]], [quader(0.63, 0.21, 0.03), 0x39261b, [0, 0, -0.12]], [quader(0.16, 0.035, 0.04), 0x1c1c1c, [0, 0, 0.235]]]),
  fernseher: () => bauen([[quader(0.86, 0.055, 0.5), 0x17181a], [quader(0.8, 0.012, 0.44), 0x2b3a4a, [0, 0.03, 0]], [quader(0.2, 0.04, 0.12), 0x17181a, [0, -0.01, 0.3]]]),
  matratze: () => bauen([[quader(1.9, 0.19, 0.9), 0xddd6c6], [quader(1.91, 0.03, 0.91), 0x7f93ab], [quader(0.55, 0.12, 0.7), 0xf1eee6, [-0.62, 0.13, 0]]]),
  tuer: () => bauen([[quader(0.9, 0.045, 1.95), 0xe6dfd1], [quader(0.62, 0.052, 0.7), 0xcfc6b4, [0, 0, 0.5]], [quader(0.62, 0.052, 0.7), 0xcfc6b4, [0, 0, -0.45]], [quader(0.12, 0.1, 0.03), 0xb08d3c, [0.33, 0, 0]]]),
  buch: () => bauen([[quader(0.23, 0.05, 0.16), 0xffffff], [quader(0.215, 0.038, 0.162), 0xd9d2bd, [0.012, 0, 0]]]),
  papier: () => bauen([[new THREE.PlaneGeometry(0.21, 0.29).rotateX(-Math.PI / 2), 0xeeeae0]]),
  // 0.90.0 mehr Zeug: Steine, Holzsplitter, Stofffetzen, Kleidungsstücke, Kabelstücke (Farbe je Stück: setColorAt)
  stein: () => bauen([[knolle(0.055, 3), 0x8a857c]]),
  splitter: () => bauen([[quader(0.42, 0.022, 0.035).rotateY(0.15), 0x9b7b52], [quader(0.18, 0.02, 0.025), 0xb8956a, [0.22, 0.004, 0.03]]]),
  fetzen: () => bauen([[lappen(0.32, 0.22, 5), 0xffffff]]),
  kleidung: () => bauen([[lappen(0.55, 0.42, 9), 0xffffff], [lappen(0.16, 0.3, 2).translate(-0.3, 0, -0.05), 0xffffff], [lappen(0.16, 0.3, 4).translate(0.3, 0.01, -0.05), 0xffffff]]),
  kabel: () => bauen([[new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.6, 0, 0], [-0.25, 0.02, 0.18], [0.1, 0, -0.1], [0.45, 0.03, 0.12], [0.7, 0, 0.3]].map(v => new THREE.Vector3(...v))), 24, 0.012, 5), 0xffffff]]),
};
// unregelmäßig gewellter Stofflappen (b × t m), flach am Boden
function lappen(b, t, saat) {
  const g = new THREE.PlaneGeometry(b, t, 4, 3).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * (0.8 + 0.35 * Math.abs(Math.sin(i * 7.1 + saat))), Math.sin(x * 17 + saat) * 0.012 + Math.cos(z * 13 + saat) * 0.01, z * (0.8 + 0.3 * Math.abs(Math.cos(i * 3.3 + saat)))); }
  return g;
}
const STOFF = [0x3b4a6b, 0x7a2e2a, 0x5b5f3a, 0xd8d2c4, 0x2b2b2e, 0x8a6f4d, 0x4d6e7a, 0xa8a39a], KABEL = [0x1b1b1b, 0x2f2f33, 0x6b6b6b, 0xd8d8d0, 0x8b5a2b];
const BUNT = [0x8c2f2a, 0x2f5d8c, 0x3f6e44, 0xb08a2e, 0x5d3f6e, 0x9a9a92];

export function kraterBild() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = folge(77);
  const fleck = (x, y, rad, farbe, a) => { const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(${farbe},${a})`); v.addColorStop(1, `rgba(${farbe},0)`); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  fleck(128, 128, 122, '14,11,8', 0.85);
  for (let i = 0; i < 90; i++) { const w = r() * 7, d = 25 + r() * 65; fleck(128 + Math.cos(w) * d, 128 + Math.sin(w) * d, 8 + r() * 24, r() < 0.2 ? '66,56,44' : '10,8,6', 0.55); }
  for (let i = 0; i < 34; i++) {   // ausgeworfene Erde: ungleich lange, nach außen verblassende Spritzer
    const w = r() * 7, a = 45 + r() * 30, l = 12 + r() * 40;
    for (let k = 0; k < 7; k++) { const d = Math.min(120, a + l * k / 6), q = w + (r() - 0.5) * 0.06; fleck(128 + Math.cos(q) * d, 128 + Math.sin(q) * d, (7 - k) * (0.7 + r() * 0.7) + 2, '14,10,7', 0.42 * (1 - k / 8)); }
  }
  fleck(128, 128, 55, '4,3,2', 0.95);
  // 0.96.0 ausgefranster Rand: Zacken und Ausbuchtungen statt rundem Fleck (Maske aus unregelmäßigem Vieleck, am Rand ausgeblendet)
  const m = document.createElement('canvas'); m.width = m.height = 256; const mg = m.getContext('2d'), N = 72, ph = [r() * 7, r() * 7, r() * 7];
  mg.beginPath();
  for (let i = 0; i <= N; i++) { const w = i / N * 6.2832, d = 92 + 14 * Math.sin(w * 3 + ph[0]) + 9 * Math.sin(w * 7 + ph[1]) + 11 * (r() - 0.5) * (1 + Math.sin(w * 11 + ph[2])); i ? mg.lineTo(128 + Math.cos(w) * d, 128 + Math.sin(w) * d) : mg.moveTo(128 + Math.cos(w) * d, 128 + Math.sin(w) * d); }
  mg.closePath(); mg.filter = 'blur(5px)'; mg.fillStyle = '#fff'; mg.fill();
  g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Truemmer {
  constructor({ scene, gelaende, innen = null, effekte, fahrK, ton, kamera }) {
    Object.assign(this, { scene, gelaende, innen, effekte, fahrK, ton, kamera });
    this.pool = new TruemmerPool({ sparen: SPAREN, boden: (x, z) => gelaende.terrainAn(x, z), wand: innen ? (x, z) => innen.hausAn(x, z) >= 0 : null });
    this.netze = {}; this.m = new THREE.Object3D(); this.farbe = new THREE.Color();
    for (const [name, a] of Object.entries(this.pool.arten)) {
      const mat = name === 'scherbe' ? new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, roughness: 0.1, metalness: 0.3, side: THREE.DoubleSide })
        : name === 'blech' || name === 'topf' || name === 'stange' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide })
          : new THREE.MeshLambertMaterial({ vertexColors: true, side: name === 'papier' || name === 'fetzen' || name === 'kleidung' ? THREE.DoubleSide : THREE.FrontSide });
      const n = new THREE.InstancedMesh(FORMEN[name](), mat, a.p.length);
      n.frustumCulled = false; n.count = a.p.length; n.visible = false; this.m.scale.setScalar(0); this.m.updateMatrix();
      for (let i = 0; i < a.p.length; i++) { n.setMatrixAt(i, this.m.matrix); n.setColorAt(i, this.farbe.setScalar(1)); }
      scene.add(n); this.netze[name] = n;
    }
    this.kraterMat = null; this.krater = []; this.nr = 0; this.spaeter = []; this.beben = 0; this.uhr = 0; this.zaehler = 0;
  }
  vomServer(m) {
    if (m.leer) return this.leeren();
    for (const [x, y, z, s, saat, haus] of m.l) this.einschlag([x / 100, y / 100, z / 100], s, saat, !!haus, !m.neu);
  }
  einschlag(p, s, saat, haus, alt = false, o = {}) {   // o.granate: Handgranate (kleiner Blitz, wenige Funken)
    const r = folge(saat), pool = this.pool, g = this.gelaende, boden = g.terrainAn(p[0], p[2]);
    pool.zufall = r;
    if (o.granate) return void this.handgranate(p, boden, r, alt);
    if ((this.innen?.hausAn(p[0], p[2]) ?? -1) < 0) this.kraterNeu(p[0], p[2], KRATER_R[s - 1] * (haus ? 0.8 : 1), r);
    if ((this.innen?.hausAn(p[0], p[2]) ?? -1) < 0) pool.rand(p[0], p[2], KRATER_R[s - 1] * (haus ? 0.8 : 1));
    ScheibenBruch.aktiv?.druck(p, s, alt);   // 0.83.0 Druckwelle: Scheiben im Umkreis platzen
    if (alt) { if (s >= 2 && haus) this.hausBrand?.(p[0], p[2]); pool.liegen(s, haus, p[0], p[2]); return; }
    this.zaehler++;
    // Trümmer fliegen vom Haus weg
    let nach = null;
    if (haus && this.innen) { let a = 0, b = 0; for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4; if (this.innen.hausAn(p[0] + Math.sin(w) * 2, p[2] + Math.cos(w) * 2) < 0) { a += Math.sin(w); b += Math.cos(w); } } const l = Math.hypot(a, b); if (l > 0.5) nach = [a / l, b / l]; }
    pool.werfen(s, haus, p[0], Math.max(p[1], boden + 0.3), p[2], nach);
    this.wolken(p, s, boden, r, o.granate);
    this.fahrK.blitzen([p[0], p[1] + 0.4, p[2]], o.granate ? 1.5 : [2, 4, 7][s - 1], o.granate ? 140 : [220, 420, 900][s - 1]);
    if (!haus) {   // 0.97.0 Gregor: dunkle, hohe, schmale Erdfontäne in der ersten Sekunde, dazu weit gestreuter Regen; Höhe ≈ 10 / 20 / 35 m
      const E = this.effekte, sa = [9.6, 13.5, 18][s - 1], n = [110, 240, 440][s - 1];   // Paket 4: drei Größen – viele kleine harte Klumpen, mittlere, wenige große durchsichtige Schleier
      E.fontaeneKlein.ausstossen(p[0], boden + 0.3, p[2], n * 0.55, { streu: 1.5 + 0.8 * s, auf: sa * 1.1, leben: 3 + 0.6 * s });
      E.fontaene.ausstossen(p[0], boden + 0.3, p[2], n * 0.35, { streu: 1 + 0.6 * s, auf: sa, leben: 3 + 0.6 * s });
      E.fontaeneGross.ausstossen(p[0], boden + 0.3, p[2], n * 0.12, { streu: 0.8 + 0.5 * s, auf: sa * 0.75, leben: 2.2 + 0.5 * s });
      E.fontaeneKlein.ausstossen(p[0], boden + 0.3, p[2], [20, 45, 80][s - 1], { streu: 4 + 3 * s, auf: sa * 0.6, leben: 2 + 0.5 * s });
    }
    this.effekte.funken.ausstossen(p[0], p[1] + 0.4, p[2], o.granate ? 8 : 25 * s, o.granate ? { streu: 5, auf: 3, leben: 0.2 } : { streu: 4 + 2 * s, auf: 4 + 2 * s, leben: 0.9 });
    if (s === 3) for (let i = 0; i < 3; i++) this.spaeter.push({ t: 0.12 + i * 0.14, fn: () => { const q = [p[0] + (r() - 0.5) * 5, p[1] + 0.5 + r() * 2, p[2] + (r() - 0.5) * 5]; this.fahrK.rauch.pool.explosion(q); this.fahrK.blitzen(q, 4, 600); } });
    const c = this.kamera.position, d = Math.hypot(p[0] - c.x, p[2] - c.z), [stark, weit] = BEBEN[s - 1];
    this.spaeter.push({ t: d > 30 ? d / 343 : 0, fn: () => {
      this.beben = Math.max(this.beben, stark * Math.max(0, 1 - d / weit));
      const ton = this.ton(), opt = { knall: true, weite: WEITE[s - 1], trauma: s === 1 ? TRAUMA.klein : TRAUMA.radius };   // 0.99.91 Knalltrauma-Radius je Stufe
      ton?.spiele('einschlag', p, [2, 2.6, 3][s - 1], [0.95, 0.72, 0.5][s - 1], opt);   // 0.83.0 lauter, ohne Unfallgeräusch; dafür tiefes Grollen
      if (s >= 2 || haus) ton?.spiele('einschlag', p, 1.2 + 0.4 * s, [0.6, 0.45, 0.35][s - 1], { ...opt, quelle: `t${Math.round(p[0])},${Math.round(p[2])}` });
    } });
        // 0.97.0 Gregor: Krater rauchen nicht lange (Staubwolke verzieht sich); eine hohe Rauchsäule gibt es nur, wenn etwas brennt (Haus, Fahrzeug)
    if (s >= 2 && haus) this.hausBrand?.(p[0] - (nach?.[0] ?? 0) * 1.5, p[2] - (nach?.[1] ?? 0) * 1.5);   // knapp im Haus (gegen die Wurfrichtung)
  }
  // Handgranate (Gregor 8.12., Grundlage Airburst): greller weißer Blitz, Feuerball ≈ 1 m, kaum zu sehen, Splitterstrahlen rundum – keine Erde, kein Staub, keine Säule.
  // Danach grauer Pulverrauch, der auf ≈ 2 m aufquillt und in einen Dunst übergeht, der ≈ 1 min steht und sich dann verzieht.
  handgranate(p, boden, r, alt = false) {
    const drin = (this.innen?.hausAn(p[0], p[2]) ?? -1) >= 0, y = Math.max(p[1], boden) + 0.3;
    if (!drin) this.kraterNeu(p[0], p[2], 0.45, r);   // kleiner Brandfleck
    ScheibenBruch.aktiv?.druck(p, 1, alt);
    if (alt) return;
    this.zaehler++;
    const pool = this.fahrK.rauch.pool, j = () => r() - 0.5; pool.zufall = r; pool.boden = boden;
    this.fahrK.blitzen([p[0], y, p[2]], 2.5, 1800); this.fahrK.exLicht.color.setHex(0xffffff); this.fahrK.exT = 0.16;   // weiß, grell, sehr kurz
    this.fahrK.sfx?.muendungsblitz(new THREE.Vector3(p[0], y, p[2]), 3, 22);   // Blitzstern wie beim Airburst, größer
    for (let i = 0; i < 3; i++) pool.neu(ART.FEUER, p[0] + j() * 0.2, y + j() * 0.2, p[2] + j() * 0.2, j(), j(), j(), 0.25, 0.5, 1, 0.08 + r() * 0.05, 4);   // Feuerball ≈ 1 m, ≈ 0,1 s
    this.fahrK.splitter?.rundum([p[0], y, p[2]], pool.zahl(36), r);
    this.effekte.funken.ausstossen(p[0], y, p[2], 14, { streu: 7, auf: 4, leben: 0.3 });
    for (let i = 0, n = pool.zahl(20); i < n; i++) {   // Pulverrauch: dichte graue Kugel, quillt in ≈ 1 s auf ≈ 4 m Durchmesser (Gregor 12.12. 3 m, 13.12. „etwas vergrößern“) und verblasst
      const w = r() * 6.283, v = 0.8 + r() * 1.4, h = r();
      pool.neu(r() < 0.3 ? ART.RUSS : ART.RAUCH, p[0] + j() * 0.5, y + h * 0.8, p[2] + j() * 0.5, Math.cos(w) * v, 0.45 + h * 1.2, Math.sin(w) * v, 0.4, 1.2 + r() * 0.6, 0.55 + r() * 0.3, 5 + r() * 5, 2.2, 0.04).still = drin;
    }
    // 13.12. Gregor „etwas mehr Fetzen des Rauches in verschiedene Richtungen ziehen“: 7–9 Rauchfetzen schießen schräg nach außen und oben, je eine Kette aus
    // kleiner werdenden Ballen (vorn schnell, hinten langsamer) – sie ziehen als Schweif 2–4 m hinaus und zerfasern dort
    for (let i = 0, n = pool.zahl(7 + Math.floor(r() * 3)); i < n; i++) {
      const w = (i + r() * 0.7) / n * 6.283, auf = 0.3 + r() * 0.9, v0 = 3 + r() * 2.5;
      for (let k = 0; k < 4; k++) {
        const v = v0 * (1 - k * 0.2), gr = 0.55 - k * 0.09;
        pool.neu(k === 0 && r() < 0.4 ? ART.RUSS : ART.RAUCH, p[0] + j() * 0.2, y + j() * 0.2, p[2] + j() * 0.2, Math.cos(w) * v, auf * v, Math.sin(w) * v, gr * 0.5, gr * 1.6, 0.5 - k * 0.07, 3 + r() * 3, 1.4, 0.03).still = drin;
      }
    }
    for (let i = 0, n = pool.zahl(6); i < n; i++) {   // Dunst: große, durchsichtige graue Ballen, bleiben fast stehen (im Raum dichter), ≈ 60 s
      const w = r() * 6.283, d = r() * 1.2;
      pool.neu(ART.DUNST, p[0] + Math.cos(w) * d, boden + 0.8 + r() * 1.2, p[2] + Math.sin(w) * d, Math.cos(w) * 0.25, 0.03, Math.sin(w) * 0.25, 0.8, 2.2 + r() * 1.2, drin ? 0.42 : 0.28, 55 + r() * 10, 0.3, 0.01).still = drin;   // im Raum steht er, draußen nimmt ihn der Wind mit
    }
    const c = this.kamera.position, d = Math.hypot(p[0] - c.x, p[2] - c.z);
    this.spaeter.push({ t: d > 30 ? d / 343 : 0, fn: () => {
      this.beben = Math.max(this.beben, BEBEN[0][0] * Math.max(0, 1 - d / BEBEN[0][1]));
      this.ton()?.spiele('einschlag', p, 2, 0.95, { knall: true, weite: WEITE[0], trauma: TRAUMA.klein });
    } });
  }
  wolken(p, s, boden, r, granate = false) {   // Handgranate: kein Feuerball, nur Pulverrauch und Staub
    const pool = this.fahrK.rauch.pool; pool.impuls(p, boden, granate ? 2.5 : [4, 6, 8][s - 1], granate); if (!granate) pool.explosion(p, true); pool.boden = boden;   // Paket 4: Impuls statt langsamer Staubblase
    // 0.97.0 Gregor: bodennahe, dichte Staub-/Rauchwolke, die sich in 3–6 s auf 20–30 m Durchmesser ausbreitet (seitlich schnell, kaum Auftrieb) und in 30–60 s ausdünnt
    // Paket 4: schnell aufgehend (Bremse 3–5.5: nach ≈ 0,3 s fast am Ziel statt langsam wachsender Blase), ungleich dicht und groß; Handgranate kleiner und mit weniger Teilchen
    const R = granate ? 3.5 : [5, 9, 13][s - 1];   // Wolkenradius je Stärke: Breite ≈ 10 / 18 / 26 m, bleibt bis ≈ 5 m Höhe
    for (let i = 0, n = pool.zahl(granate ? 26 : 50 + 40 * s); i < n; i++) {
      const w = r() * 6.283, b = 3 + r() * 2.5, reich = R * (0.35 + 0.65 * Math.sqrt(r())), v = reich * b, gross = r();
      pool.neu(r() < 0.45 ? ART.ERDE : r() < 0.5 ? ART.RAUCH : ART.STAUB, p[0] + Math.cos(w), boden + 0.5 + r() * (1.2 + s), p[2] + Math.sin(w), Math.cos(w) * v, 0.2 + r() * 0.5, Math.sin(w) * v, 1 + gross, (granate ? 2.2 : 3 + s) + gross * 2.6, 0.3 + 0.6 * r() * r() + 0.25 * (1 - gross), 30 + r() * 30, b, 0.01 + r() * 0.04);
    }
    // 0.96.0 Gregor (Vorlagen Warschau 1944, Flandern 1917): blumenkohlartige Wolke – viele einzelne Ballen nebeneinander, innen fast schwarzbrauner Erdkern, außen hellgraue Ränder,
    // breit und eher niedrig (steigt auf ≈ 7 / 11 / 15 m, dann bremsen die Ballen); danach zieht eine graue Dunstfahne seitlich weg und trübt die Sicht ein
    const H = granate ? 4 : [7, 11, 15][s - 1], BR = granate ? 1.8 : [2.6, 3.8, 5][s - 1];
    for (let i = 0, n = pool.zahl(granate ? 10 : 22 + 12 * s); i < n; i++) {
      const w = r() * 6.283, d = BR * Math.sqrt(r()), hoch = r(), k = d / BR, bremse = 2.2 + r() * 1.2, vy = H * bremse * (0.35 + 0.65 * hoch) * (1 - 0.35 * k), v = (0.6 + 2.4 * k) * bremse * (0.6 + 0.8 * r());
      const rand = k > 0.55 && r() < 0.65 || hoch > 0.85;   // außen und ganz oben hellgrau, innen Erde
      pool.neu(rand ? ART.RAUCH : ART.ERDE, p[0] + Math.cos(w) * d * 0.5, boden + 0.4 + r() * 1.2, p[2] + Math.sin(w) * d * 0.5, Math.cos(w) * v, vy, Math.sin(w) * v, 1.1 + r() * 0.6, 2 + s * 0.45 + r() * 1.7, rand ? 0.35 + 0.35 * r() : 0.65 + 0.3 * r(), 16 + r() * 14, bremse, 0.02);   // Paket 4: ungleich dicht, Ränder durchsichtiger
    }
    for (let i = 0, n = pool.zahl(granate ? 4 : 8 + 4 * s); i < n; i++) {   // Dunstfahne: große, durchsichtige graue Ballen, treiben mit dem Wind weg und bleiben über eine Minute
      const w = r() * 6.283, d = R * 0.5 * r(), v = (1 + r() * 2) * Math.min(1, Math.hypot(WIND.x, WIND.z) / 0.58), wind = Math.atan2(WIND.z, WIND.x);   // 11.12. Schub in die aktuelle Windrichtung (vorher fest 0,5/0,3: am Schießstand zog die Fahne gegen den übrigen Rauch), bei Flaute keiner
      pool.neu(ART.DUNST, p[0] + Math.cos(w) * d, boden + 2 + r() * 5, p[2] + Math.sin(w) * d, Math.cos(wind) * v * 1.5 + Math.cos(w) * 0.8, 0.1 + r() * 0.3, Math.sin(wind) * v * 1.5 + Math.sin(w) * 0.8, 4, 9 + 2 * s + r() * 5, 0.3 + r() * 0.12, 60 + r() * 40, 0.15, 0.03);
    }
  }
  kraterNeu(x, z, r, zufall) {
    this.kraterMat ??= new THREE.MeshLambertMaterial({ map: kraterBild(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geo = new THREE.PlaneGeometry(r * 3.4, r * 3.4, 8, 8).rotateX(-Math.PI / 2).rotateY(zufall() * 6.283), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, this.gelaende.terrainAn(p.getX(i) + x, p.getZ(i) + z) + 0.045, p.getZ(i) + z);
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    const n = new THREE.Mesh(geo, this.kraterMat); n.renderOrder = 1; n.position.set(0, 0, 0); n.userData.xz = [x, z]; n.userData.t = this.uhr; this.scene.add(n); this.krater.push(n);
    if (this.krater.length > KRATER_SICHT) { const alt = this.krater.shift(); this.scene.remove(alt); alt.geometry.dispose(); }
  }
  aktualisieren(dt) {
    dt = Math.min(dt, 0.1); this.uhr += dt;
    for (const e of this.spaeter) if ((e.t -= dt) <= 0) e.fn();
    this.spaeter = this.spaeter.filter(e => e.t > 0);
    this.beben *= Math.exp(-3.5 * dt); if (this.beben < 0.005) this.beben = 0;
    this.pool.uebung = !!this.uebung; if (this.uebung) this.pool.leben = UEBUNG_S;
    this.pool.schritt(dt);
    if (this.uebung && this.krater.length && this.uhr - this.krater[0].userData.t > UEBUNG_S) { const alt = this.krater.shift(); this.scene.remove(alt); alt.geometry.dispose(); }
    if ((this.kraterUhr = (this.kraterUhr ?? 0) - dt) <= 0 && this.krater.length > 8) { this.kraterUhr = 0.5; const c = this.kamera.position; for (const k of this.krater) k.visible = Math.hypot(k.userData.xz[0] - c.x, k.userData.xz[1] - c.z) < KRATER_WEIT; }   // 0.96.0 ferne Krater nicht zeichnen
    const m = this.m;
    for (const [name, a] of Object.entries(this.pool.arten)) {
      if (!a.neu.size) continue;
      const n = this.netze[name];
      for (const i of a.neu) {
        const q = a.p[i];
        if (q.an) { m.position.set(q.x, q.y - q.sink, q.z); m.rotation.set(q.ex, q.ey, q.ez); m.scale.setScalar(q.gr); } else m.scale.setScalar(0);
        m.updateMatrix(); n.setMatrixAt(i, m.matrix);
        if (q.an && q.alter <= dt + 0.06) { if (name === 'buch' || name === 'koffer') this.farbe.setHex(name === 'buch' ? BUNT[Math.floor(q.ton * BUNT.length)] : q.ton < 0.5 ? 0xffffff : 0x88aacc); else if (name === 'fetzen' || name === 'kleidung') this.farbe.setHex(STOFF[Math.floor(q.ton * STOFF.length)]); else if (name === 'kabel') this.farbe.setHex(KABEL[Math.floor(q.ton * KABEL.length)]); else this.farbe.setScalar(0.72 + q.ton * 0.45); n.setColorAt(i, this.farbe); n.instanceColor.needsUpdate = true; }
      }
      a.neu.clear(); n.instanceMatrix.needsUpdate = true; n.visible = a.p.some(q => q.an);
    }
  }
  // Kamera kurz verwackeln; liefert die Rücknahme (nach dem Zeichnen aufrufen)
  wackeln(kamera) {
    if (!this.beben) return null;
    const alt = kamera.quaternion.clone(), t = this.uhr, b = this.beben * 0.035;
    kamera.rotateX(Math.sin(t * 47) * b); kamera.rotateY(Math.sin(t * 31 + 2) * b * 0.6); kamera.rotateZ(Math.sin(t * 39 + 4) * b * 0.8); kamera.updateMatrixWorld();
    return () => { kamera.quaternion.copy(alt); kamera.updateMatrixWorld(); };
  }
  leeren() {
    this.pool.leeren(); for (const n of this.krater.splice(0)) { this.scene.remove(n); n.geometry.dispose(); }
    this.spaeter.length = 0; this.beben = 0;
  }
}
