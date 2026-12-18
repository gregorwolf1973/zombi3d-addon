// Reihenhaus-Gärten zeichnen (Lage und Regeln: gemeinsam/reihengaerten.mjs; Gregor 13.12.: abwechslungsreich, aber sparsam an Grafik und Rechenleistung): Bilder
// auf einfachen Vierecken statt Geometrie. EIN Canvas-Atlas (einmal gebaut) für Sichtschutzwände (Holz, WPC, Bambus), Gartentor, Markisen, Carportdach und
// Kinderfahrzeuge (Alpha-Ausschnitte); je Art EIN InstancedMesh (Zeichenaufruf), Plattenwege mit eigener kachelnder Textur. Gezeichnet werden nur Stücke in Sichtweite
// (alle 12 m neu gewählt). Panzer/Lkw walzen Sichtschutz, Tor, Möbel, Carport platt (Lagen wie die Gartendinge, client/gartendinge.mjs, Zerstörung gemeinsam/moebelbruch.mjs).
// Gefecht (krieg()): Gartentore stehen offen, ein Teil der Sichtschutzwände ist umgekippt. Schwache Geräte (sparsam): keine Kinderfahrzeuge, nur jedes zweite Gartenmöbel.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { REIHEN_ARTEN } from '../gemeinsam/reihengaerten.mjs';
import { GARAGEN_AUTOS } from '../gemeinsam/garagen.mjs';
import { autoTeile } from './garagen.mjs';

const ZELLE = 256, N = 4, PLATT = 0.12;
const rnd = (() => { let s = 17; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
const hashL = (l, k = 0) => { const v = Math.sin(l.x * 12.9898 + l.z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
// Zelle (Spalte c, Zeile r) → UV-Rechteck (Canvas-Zeile 0 oben)
const uvZelle = (c, r) => ({ u0: c / N + 0.002, u1: (c + 1) / N - 0.002, v0: 1 - (r + 1) / N + 0.002, v1: 1 - r / N - 0.002 });

// ---------------------------------------------------------------- Bilder
function atlasMalen() {
  const c = document.createElement('canvas'); c.width = c.height = ZELLE * N; const g = c.getContext('2d');
  const zelle = (sp, ze, f) => { g.save(); g.translate(sp * ZELLE, ze * ZELLE); g.beginPath(); g.rect(0, 0, ZELLE, ZELLE); g.clip(); f(g); g.restore(); };
  // 0,0 Holz-Sichtschutz (2,8 × 1,8 m): senkrechte Bretter, Pfosten an den Rändern
  zelle(0, 0, g => {
    g.fillStyle = '#2a1d12'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 20; i++) { const x = 8 + i * 12, t = 112 + rnd() * 40; g.fillStyle = `rgb(${t},${t * 0.72},${t * 0.45})`; g.fillRect(x, 4, 11, 248); g.fillStyle = 'rgba(40,22,8,.28)'; g.fillRect(x + 3 + rnd() * 4, 4, 1, 248); }
    g.fillStyle = '#5a4630'; g.fillRect(0, 0, 8, 256); g.fillRect(248, 0, 8, 256); g.fillRect(0, 0, 256, 5); g.fillRect(0, 251, 256, 5);
  });
  // 1,0 WPC grau: waagerechte Leisten mit dunklen Fugen
  zelle(1, 0, g => {
    g.fillStyle = '#2b2e31'; g.fillRect(0, 0, 256, 256);
    for (let y = 6; y < 252; y += 16) { const t = 112 + rnd() * 16; g.fillStyle = `rgb(${t},${t + 3},${t + 7})`; g.fillRect(8, y, 240, 14); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(8, y, 240, 2); }
    g.fillStyle = '#3c4044'; g.fillRect(0, 0, 8, 256); g.fillRect(248, 0, 8, 256);
  });
  // 2,0 Bambusmatte: senkrechte Rohre mit Knoten, drei Bindedrähte, Rahmen
  zelle(2, 0, g => {
    g.fillStyle = '#4a3b22'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 32; i++) { const x = 6 + i * 7.6, t = 150 + rnd() * 40; g.fillStyle = `rgb(${t},${t * 0.9},${t * 0.55})`; g.fillRect(x, 3, 6.4, 250); g.fillStyle = 'rgba(70,50,15,.45)'; for (let y = 20 + rnd() * 30; y < 250; y += 45 + rnd() * 30) g.fillRect(x, y, 6.4, 2); }
    g.fillStyle = '#3a3226'; for (const y of [40, 128, 216]) g.fillRect(0, y, 256, 3);
    g.fillStyle = '#6b5a3c'; g.fillRect(0, 0, 5, 256); g.fillRect(251, 0, 5, 256);
  });
  // 3,0 Gartentor (1 × 1 m): Pfosten links/rechts, Lattenflügel mit Spitzen, durchsichtig dazwischen
  zelle(3, 0, g => {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#6f6a62'; g.fillRect(0, 10, 28, 246); g.fillRect(228, 10, 28, 246); g.fillStyle = '#85807a'; g.fillRect(0, 4, 28, 10); g.fillRect(228, 4, 28, 10);
    for (const y of [70, 190]) { g.fillStyle = '#5d4630'; g.fillRect(28, y, 200, 12); }
    for (let i = 0; i < 9; i++) { const x = 34 + i * 21.5, t = 130 + rnd() * 30; g.fillStyle = `rgb(${t},${t * 0.78},${t * 0.52})`; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 50); g.lineTo(x + 9, 36); g.lineTo(x + 18, 50); g.lineTo(x + 18, 256); g.fill(); }
    g.fillStyle = '#222'; g.fillRect(200, 120, 14, 8);
  });
  // Zeile 1: Markisen (Streifen, unten Zackenkante für die Blende)
  const FARBEN = [['#d9622b', '#f4efe4'], ['#3c8a4a', '#f4efe4'], ['#6c7480', '#e9e9e4'], ['#2a5fa0', '#f4efe4']];
  FARBEN.forEach(([a, b], i) => zelle(i, 1, g => {
    for (let x = 0; x < 256; x += 32) { g.fillStyle = (x / 32) % 2 ? b : a; g.fillRect(x, 0, 32, 256); }
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 40, 256, 3); g.fillRect(0, 150, 256, 3);
    g.globalCompositeOperation = 'destination-out'; for (let x = 0; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 256); g.lineTo(x + 16, 214); g.lineTo(x + 32, 256); g.fill(); }
  }));
  // 0,2 Carportdach: graue Trapezprofile (Platten), Rinne an der Kante
  zelle(0, 2, g => { g.fillStyle = '#8a9096'; g.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 21) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, 0, 5, 256); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 8, 0, 3, 256); } g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 256, 8); g.fillRect(0, 248, 256, 8); });
  // 3,2 Schirmstoff: helle Bahnen
  zelle(3, 2, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(0,0,0,.10)'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 2, 256); });
  // Zeile 3: Kinderfahrzeuge (Alpha), 3,3 weiß (Vertexfarben)
  const rad = (g, x, y, r) => { g.fillStyle = '#222'; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); g.fillStyle = '#9a9a9a'; g.beginPath(); g.arc(x, y, r * 0.45, 0, 6.29); g.fill(); };
  zelle(0, 3, g => {   // Roller
    g.clearRect(0, 0, 256, 256); rad(g, 60, 214, 26); rad(g, 204, 214, 26);
    g.fillStyle = '#d82a2a'; g.fillRect(60, 196, 150, 12); g.fillStyle = '#444'; g.fillRect(196, 40, 9, 176); g.fillRect(168, 34, 64, 10);
  });
  zelle(1, 3, g => {   // Bobbycar
    g.clearRect(0, 0, 256, 256); g.fillStyle = '#e8c010'; g.beginPath(); g.roundRect(20, 120, 216, 60, 18); g.fill(); g.fillStyle = '#d82a2a'; g.beginPath(); g.roundRect(70, 80, 80, 50, 12); g.fill();
    g.fillStyle = '#222'; g.fillRect(170, 80, 36, 8); rad(g, 62, 196, 28); rad(g, 196, 196, 28);
  });
  zelle(2, 3, g => {   // Kinderfahrrad
    g.clearRect(0, 0, 256, 256); rad(g, 62, 190, 46); rad(g, 196, 190, 46); g.strokeStyle = '#2a64c8'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(62, 190); g.lineTo(112, 110); g.lineTo(196, 190); g.moveTo(112, 110); g.lineTo(160, 110); g.lineTo(196, 190); g.moveTo(160, 110); g.lineTo(168, 60); g.lineTo(196, 56); g.stroke();
    g.fillStyle = '#222'; g.fillRect(96, 94, 34, 12);
  });
  zelle(3, 3, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function wegBild() {   // Betonplatten 60 × 60 cm, Bild = 1,2 × 1,2 m
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const t = 150 + rnd() * 22; g.fillStyle = `rgb(${t},${t - 2},${t - 8})`; g.fillRect(i * 64, j * 64, 64, 64); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '60,55,50'},.07)`; g.fillRect(i * 64 + rnd() * 62, j * 64 + rnd() * 62, 2 + rnd() * 3, 2); } }
  g.fillStyle = '#4e4a42'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 62, 128, 4); g.fillRect(0, 125, 128, 3); g.fillRect(0, 0, 3, 128); g.fillRect(62, 0, 4, 128); g.fillRect(125, 0, 3, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// ---------------------------------------------------------------- Geometrien (alle mit Vertexfarbe und UV im Atlas)
const weiss = [1, 1, 1];
function vier(p, uv, farbe = weiss, aoff = 0) {   // ein Viereck (4 Punkte, 4 UV), gegen den Uhrzeigersinn von vorn
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...farbe, ...farbe, ...farbe, ...farbe], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}
const Z = (c, r) => uvZelle(c, r), uvR = z => [[z.u0, z.v0], [z.u1, z.v0], [z.u1, z.v1], [z.u0, z.v1]];
function quader(cx, cy, cz, sx, sy, sz, farbe = [0.8, 0.8, 0.8], zelle = Z(3, 3)) {   // Quader um (cx, cy, cz), Ausdehnung sx/sy/sz, volle Zelle als UV
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, uv = uvR(zelle), f = [];
  const seiten = [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]];
  for (const s of seiten) f.push(vier(s, uv, farbe)); return mergeGeometries(f.map(g => g.index ? g.toNonIndexed() : g));
}
const gerade = (...gs) => mergeGeometries(gs.map(g => (g.index ? g.toNonIndexed() : g)));

const geoSichtschutz = () => gerade(vier([[-1.4, 0, 0], [1.4, 0, 0], [1.4, 1.8, 0], [-1.4, 1.8, 0]], uvR(Z(0, 0))));
const geoTor = () => gerade(vier([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], uvR(Z(3, 0))));
const geoWeg = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.6, 0, -0.6, 0.6, 0, -0.6, 0.6, 0, 0.6, -0.6, 0, 0.6], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 3, 2, 0, 2, 1]); return g; };
function geoMarkise() {   // von der Wand (z = −1, y = 2,35) schräg nach vorn (z = +1, y = 1,95), vorn eine Blende mit Zacken
  const z = Z(0, 1), hoch = z.v1, tief = z.v0, blende = tief + (hoch - tief) * 0.2;
  return gerade(vier([[-1.5, 2.35, -1], [1.5, 2.35, -1], [1.5, 1.95, 1], [-1.5, 1.95, 1]], [[z.u0, hoch], [z.u1, hoch], [z.u1, blende], [z.u0, blende]]),
    vier([[-1.5, 1.95, 1], [1.5, 1.95, 1], [1.5, 1.7, 1.02], [-1.5, 1.7, 1.02]], [[z.u0, blende], [z.u1, blende], [z.u1, tief], [z.u0, tief]]));
}
function geoCarport() {
  const dach = Z(0, 2), g = [quader(0, 2.4, 0, 3.3, 0.1, 5.7, [0.9, 0.9, 0.9], dach), quader(0, 2.31, 0, 3.0, 0.08, 5.4, [0.3, 0.3, 0.3])];
  for (const [x, z] of [[-1.45, -2.6], [1.45, -2.6], [-1.45, 2.6], [1.45, 2.6]]) g.push(quader(x, 1.15, z, 0.1, 2.3, 0.1, [0.22, 0.23, 0.25]));
  return mergeGeometries(g);
}
function geoMoebel() {   // Tisch, vier Stühle, Schirm (Mast + Dach, Schirmfarbe per Instanzfarbe)
  const t = [quader(0, 0.74, 0, 1.0, 0.04, 1.0, [0.55, 0.55, 0.55]), quader(0, 0.37, 0, 0.1, 0.72, 0.1, [0.4, 0.4, 0.4])];
  for (const [dx, dz, ry] of [[0, 0.85, 0], [0, -0.85, 1], [0.85, 0, 2], [-0.85, 0, 3]]) {
    const sz = dz !== 0 ? 0.45 : 0.45; t.push(quader(dx, 0.45, dz, sz, 0.05, sz, [0.85, 0.85, 0.8]));
    const bx = ry === 2 ? dx + 0.2 : ry === 3 ? dx - 0.2 : dx, bz = ry === 0 ? dz + 0.2 : ry === 1 ? dz - 0.2 : dz;
    t.push(quader(bx, 0.72, bz, ry >= 2 ? 0.05 : 0.45, 0.5, ry >= 2 ? 0.45 : 0.05, [0.85, 0.85, 0.8]));
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.push(quader(dx + a * 0.19, 0.22, dz + b * 0.19, 0.04, 0.44, 0.04, [0.45, 0.45, 0.45]));
  }
  t.push(quader(0.0, 1.1, 0, 0.05, 2.2, 0.05, [0.3, 0.3, 0.32]));
  const dach = [], seg = 8, r = 1.25, y0 = 2.1, y1 = 2.38, z = Z(3, 2), p = [], uv = [], f = [], idx = [];
  p.push(0, y1 + 0.1, 0); uv.push((z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2); f.push(1, 1, 1);
  for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832; p.push(Math.cos(a) * r, y0, Math.sin(a) * r); uv.push(z.u0 + (z.u1 - z.u0) * (i % 2), z.v0); f.push(1, 1, 1); }
  for (let i = 0; i < seg; i++) idx.push(0, i + 2, i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(idx); g.computeVertexNormals();
  t.push(g.toNonIndexed()); return mergeGeometries(t);
}
function geoKind() {   // zwei gekreuzte Vierecke, 0,9 m breit und hoch (Bild in Zeile 3, Fahrzeug per aOff-Spalte)
  const z = Z(0, 3), uv = uvR(z);
  return gerade(vier([[-0.45, 0, 0], [0.45, 0, 0], [0.45, 0.9, 0], [-0.45, 0.9, 0]], uv), vier([[0, 0, -0.45], [0, 0, 0.45], [0, 0.9, 0.45], [0, 0.9, -0.45]], uv));
}

// ---------------------------------------------------------------- Darstellung
export class ReihenGaerten {
  // lagen: this.lagen aus client/gartendinge.mjs (mit y, platt); wege: zaeune.reihen.wege; gelaende.terrainAn; krieg(): Gefecht
  constructor({ scene, lagen, wege = [], gelaende, sparsam = false, krieg = () => false }) {
    this.scene = scene; this.lagen = lagen; this.gelaende = gelaende; this.sparsam = sparsam; this.krieg = krieg; this.sicht = sparsam ? 70 : 140; this.ort = null; this.meshes = [];
    const mein = lagen.filter(l => REIHEN_ARTEN[l.art]); if (!mein.length && !wege.length) return;
    this.atlas = atlasMalen();
    const mat = new THREE.MeshLambertMaterial({ map: this.atlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {   // je Instanz eine UV-Verschiebung (Variante: Spalte im Atlas)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv += aOff;\n#endif');
    };
    mat.customProgramCacheKey = () => 'reihengaerten';
    this.mat = mat;
    const GEO = { sichtschutz: geoSichtschutz, gartentor: geoTor, markise: geoMarkise, carport: geoCarport, gartenmoebel: geoMoebel, kinderding: geoKind };
    const werke = { sichtschutz: true, gartentor: true, markise: true, carport: true, gartenmoebel: true, kinderding: !sparsam };
    this.arten = new Map();
    for (const [art, bau] of Object.entries(GEO)) {
      if (!werke[art]) continue; const liste = mein.filter(l => l.art === art); if (!liste.length) continue;
      const im = new THREE.InstancedMesh(bau(), mat, liste.length); im.geometry.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(liste.length * 2), 2));
      im.count = 0; im.frustumCulled = false; im.receiveShadow = true; scene.add(im); this.arten.set(art, { im, liste }); this.meshes.push(im);
    }
    const autoListe = mein.filter(l => l.art === 'carport' && l.v === 1);
    // 17.12. Gregor („WTF?“): unter dem Carport stand ein Auto aus sechs Quadern – jetzt dieselben Fahrzeugmodelle wie in den offenen Garagen, je Art und Bauteil ein InstancedMesh
    this.autos = []; const arten = Object.keys(GARAGEN_AUTOS);
    for (const art of arten) {
      const liste = autoListe.filter(l => arten[Math.floor(hashL(l, 8) * arten.length)] === art); if (!liste.length) continue;
      autoTeile(art).then(tl => { if (!tl) return; const netze = tl.map(t => { const im = new THREE.InstancedMesh(t.geo, t.mat, liste.length); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = !sparsam; scene.add(im); this.meshes.push(im); return { im, m: t.m }; }); this.autos.push({ liste, netze }); if (this.ort) this.aktualisieren(this.ort.x, this.ort.z, true); });
    }
    // Plattenwege: Stücke zu 1,2 m
    const stuecke = []; for (const w of wege) { const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), n = Math.max(1, Math.ceil(L / 1.2)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; stuecke.push({ x0: w.x0 + (w.x1 - w.x0) * a, z0: w.z0 + (w.z1 - w.z0) * a, x1: w.x0 + (w.x1 - w.x0) * b, z1: w.z0 + (w.z1 - w.z0) * b, l: L / n }); } }
    this.stuecke = stuecke;
    if (stuecke.length) {
      const wm = new THREE.MeshLambertMaterial({ map: wegBild(), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const im = new THREE.InstancedMesh(geoWeg(), wm, stuecke.length); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; scene.add(im); this.weg = im; this.meshes.push(im);
    }
  }
  get instanzen() { return this.meshes.reduce((n, m) => n + m.count, 0); }
  get zeichenaufrufe() { return this.meshes.filter(m => m.count > 0).length; }
  aktualisieren(x, z, erzwingen = false) {
    if (!this.arten) return; if (!erzwingen && this.ort && Math.hypot(x - this.ort.x, z - this.ort.z) < 12) return;
    this.ort = { x, z }; const s2 = this.sicht * this.sicht, krieg = !!this.krieg(), g = this.gelaende;
    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), flach = new THREE.Vector3(1.04, PLATT, 1.04), farbe = new THREE.Color();
    const nah = l => { const dx = l.x - x, dz = l.z - z; return dx * dx + dz * dz <= s2; };
    const TON = [[1, 1, 1], [0.95, 0.75, 0.7], [0.75, 0.9, 0.8], [0.75, 0.85, 1]];
    for (const [art, { im, liste }] of this.arten) {
      const off = im.geometry.getAttribute('aOff'); let n = 0;
      for (let i = 0; i < liste.length; i++) {
        const l = liste[i]; if (!nah(l)) continue;
        const platt = l.platt; q.setFromAxisAngle(Y, l.w); P.set(l.x, l.y, l.z); let sk = platt ? flach : S;
        if (art === 'sichtschutz') {
          off.setXY(n, (l.v % 3) * 0.25, 0);
          if (krieg && !platt && hashL(l, 3) < 0.4) {   // umgekippt: um die lange Achse, Winkel und leichte Drehung nach Ort
            const seite = hashL(l, 4) < 0.5 ? 1 : -1; qa.setFromAxisAngle(X, seite * (1.38 + hashL(l, 5) * 0.15)); q.multiply(qa); P.y = l.y + 0.02;
          }
        } else if (art === 'gartentor') {
          // Geometrie: Angel bei x = 0, Flügel nach +x; Mitte der Lage = Torlage → um −0,5 versetzen
          const ax = Math.cos(l.w), az = -Math.sin(l.w); P.x -= ax * 0.5; P.z -= az * 0.5;
          if (krieg && !platt) { qa.setFromAxisAngle(Y, (hashL(l, 6) < 0.5 ? 1 : -1) * (1.2 + hashL(l, 7) * 0.4)); q.multiply(qa); }
        } else if (art === 'markise') off.setXY(n, (l.v % 4) * 0.25, 0);
        else if (art === 'gartenmoebel') im.setColorAt(n, farbe.setRGB(...TON[l.v % 4], THREE.LinearSRGBColorSpace));
        else if (art === 'kinderding') { off.setXY(n, (l.v % 3) * 0.25, 0); sk = platt ? flach : S; }
        else if (art === 'carport') off.setXY(n, 0, 0);
        im.setMatrixAt(n++, M.compose(P, q, sk));
      }
      im.count = n; im.instanceMatrix.needsUpdate = true; off.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    for (const { liste, netze } of this.autos) {
      let n = 0; const F = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), h = (a, b) => g.netzAn(a, b);
      for (const l of liste) {   // steht schräg auf schrägem Boden: Räder bei ±1,3 m längs, ±0,75 m quer
        if (!nah(l)) continue; const s = Math.sin(l.w), c = Math.cos(l.w), y = [h(l.x + s * 1.3, l.z + c * 1.3), h(l.x - s * 1.3, l.z - c * 1.3), h(l.x + c * 0.75, l.z - s * 0.75), h(l.x - c * 0.75, l.z + s * 0.75)];
        F.set(s * 2.6, y[0] - y[1], c * 2.6).normalize(); R.set(c * 1.5, y[2] - y[3], -s * 1.5); U.crossVectors(F, R).normalize(); R.crossVectors(U, F);
        M.makeBasis(R, U, F).setPosition(l.x, (y[0] + y[1] + y[2] + y[3]) / 4 + 0.02, l.z); if (l.platt) M.multiply(M2.makeScale(1.04, PLATT, 1.04));
        for (const { im, m } of netze) im.setMatrixAt(n, M2.multiplyMatrices(M, m)); n++;
      }
      for (const { im } of netze) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    }
    if (this.weg) {
      const im = this.weg; let n = 0; const F = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3();
      for (const s of this.stuecke) {
        const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, dx = cx - x, dz = cz - z; if (dx * dx + dz * dz > s2) continue;
        const y0 = g.terrainAn(s.x0, s.z0), y1 = g.terrainAn(s.x1, s.z1); F.set(s.x1 - s.x0, y1 - y0, s.z1 - s.z0).normalize(); R.set(F.z, 0, -F.x).normalize(); U.crossVectors(F, R);
        M.makeBasis(R, U, F); M.setPosition((s.x0 + s.x1) / 2, (y0 + y1) / 2 + 0.03, (s.z0 + s.z1) / 2); M2.makeScale(1, 1, s.l / 1.2); im.setMatrixAt(n++, M.multiply(M2));
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
    }
  }
}
