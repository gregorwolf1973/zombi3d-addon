// 13.12.2026 Baustelle Lorenzareal zeichnen (Daten: gemeinsam/baustelle_daten.mjs, Hindernisse: gemeinsam/baustelle.mjs). Dreiecke sparen (Gregor):
//  - Blöcke: je Geschoss und Seite ein Viereck mit Wandbild (Beton mit dunklen Fensterlöchern – Räume ohne Licht –, gelbe Dämmung oder heller Putz mit
//    Fenstern), Attika, Flachdach. Stufen: roh (Beton), geruest/netz (Gerüst, unten gedämmt), fast (Putz, ein Gerüst mit Dämmung).
//  - Gerüst: keine Rohre, sondern durchbrochene Flächen (Ständer, Riegel, Geländer, grünes Bordbrett, Diagonale) innen und außen, Beläge je 2-m-Lage,
//    Stirnseiten, Treppenturm; Netz als halbdurchsichtige Fläche davor.
//  - Turmdrehkräne: Turm, Ausleger und Gegenausleger als Gitterbild auf wenigen Flächen, Ballast, Führerhaus, Seil und Haken.
//  - Baucontainer (ein-/zweistöckig), Betonsilo, Baustellentoiletten als einfache Körper.
// Alles in wenigen Netzen (ein Zeichenaufruf je Material); Bauzaun: client/zaeune.mjs (Unterart Bauzaun), Kiesberge und Kiesboden: Weltdaten.
import * as THREE from 'three';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P6: Betontextur (Poly Haven dirty_concrete CC0)
import { BS, BS_GH, BS_ATTIKA, BS_CONTAINER, BS_SILO, BS_DIXI, BS_KRAN, rechteck, BS_INNEN, BS_SOCKEL, BS_FENSTER, bsGh, bsOeffnungen } from '../gemeinsam/baustelle.mjs';
import { BS_INNEN_DATEN } from '../gemeinsam/baustelle_innen_daten.mjs';
import { WAND_AUSSEN } from '../gemeinsam/innenplan.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';

const PX = 64, FW = 3.6, GH = BS_GH, FELD = 2.5, LAGE = 2.0;
let saat = 11; const zufall = () => (saat = (saat * 1664525 + 1013904223) >>> 0) / 4294967296;   // feste Folge: auf allen Geräten gleiche Bilder
function leinwand(wm, hm, f, px = PX) { const c = document.createElement('canvas'); c.width = Math.round(wm * px); c.height = Math.round(hm * px); const g = c.getContext('2d'); f(g, c.width, c.height, v => v * px); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function rauschen(g, w, h, n, farben) { for (let i = 0; i < n; i++) { g.fillStyle = farben[(zufall() * farben.length) | 0]; g.fillRect(zufall() * w, zufall() * h, 1 + zufall() * 3, 1 + zufall() * 3); } }

// Wandfeld 3,6 m × 1 Geschoss: Beton (Fensterloch dunkel), Dämmung (gelb, Platten), Putz (hell, Fenster mit Rahmen und Glas)
function wandTextur(art) {
  return leinwand(FW, GH, (g, w, h, m) => {
    const oben = y => h - m(y);
    g.fillStyle = { beton: '#a7a49c', daemmung: '#d9b54a', putz: '#e4e1d8' }[art]; g.fillRect(0, 0, w, h);
    rauschen(g, w, h, 1800, art === 'daemmung' ? ['#cfa940', '#e2c05a', '#c9a23a'] : art === 'putz' ? ['#dcd9d0', '#ebe8df', '#d4d1c8'] : ['#9a978f', '#b3b0a8', '#8f8c85', '#aeaaa1']);
    if (art === 'daemmung') { g.strokeStyle = 'rgba(120,90,20,0.35)'; g.lineWidth = 1; for (let r = 0; r * 0.5 < GH; r++) { const y = oben(r * 0.5); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (r % 2) * 0.5; x < FW; x += 1) { g.beginPath(); g.moveTo(m(x), y); g.lineTo(m(x), y - m(0.5)); g.stroke(); } } }
    else if (art === 'beton') { g.fillStyle = '#918e86'; g.fillRect(0, oben(0.25), w, m(0.25)); g.strokeStyle = 'rgba(60,60,55,0.25)'; for (let x = 0; x < FW; x += 1.8) { g.beginPath(); g.moveTo(m(x), 0); g.lineTo(m(x), oben(0.25)); g.stroke(); } }
    const x0 = m(1.1), x1 = m(2.5), y0 = oben(2.4), y1 = oben(0.9);
    if (art === 'putz') {   // eingebautes Fenster: weißer Rahmen, dunkles Glas mit Spiegelung, Fensterbank
      g.fillStyle = '#f4f4f2'; g.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
      const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#2b3a48'); gr.addColorStop(0.5, '#4d6275'); gr.addColorStop(1, '#1f2a35'); g.fillStyle = gr; g.fillRect(x0 + 4, y0 + 4, x1 - x0 - 8, y1 - y0 - 8);
      g.fillStyle = '#f4f4f2'; g.fillRect((x0 + x1) / 2 - 2, y0, 4, y1 - y0); g.fillStyle = '#b9b6ae'; g.fillRect(x0 - 8, y1 + 2, x1 - x0 + 16, 6);
      return;
    }
    g.fillStyle = art === 'daemmung' ? '#8d8a83' : '#7d7a73'; g.fillRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
    g.fillStyle = '#121212'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.fillStyle = '#2a2a28'; g.fillRect(x0, y1 - 10, x1 - x0, 10);
  });
}
function geruestAussen() {
  return leinwand(FELD * 5, LAGE, (g, w, h, m) => {
    g.clearRect(0, 0, w, h); const oben = y => h - m(y);
    g.fillStyle = '#c9ccce'; for (let i = 0; i < 5; i++) g.fillRect(m(i * FELD), 0, 4, h);
    g.fillRect(0, oben(0.05), w, 4); g.fillRect(0, oben(0.55), w, 3); g.fillRect(0, oben(1.05), w, 4);
    g.fillStyle = '#2f8a3a'; g.fillRect(0, oben(0.17), w, m(0.15)); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, oben(0.17), w, 2);
    g.strokeStyle = '#b8bbbd'; g.lineWidth = 4; g.beginPath(); g.moveTo(m(2 * FELD), oben(0.05)); g.lineTo(m(3 * FELD), oben(LAGE - 0.02)); g.stroke();
  });
}
const geruestInnen = () => leinwand(FELD, LAGE, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#b5b8ba'; g.fillRect(0, 0, 4, h); g.fillRect(0, h - 5, w, 4); });
const belagTextur = () => leinwand(FELD, 0.64, (g, w, h) => { g.fillStyle = '#b4b8bc'; g.fillRect(0, 0, w, h); g.fillStyle = '#6c7074'; g.fillRect(0, h / 2 - 1, w, 2); g.fillRect(0, 0, w, 1); for (let x = 0; x < w; x += 10) for (let y = 4; y < h; y += 8) { g.fillStyle = '#7a7e82'; g.fillRect(x + ((y / 8) % 2) * 5, y, 3, 2); } });
const treppeTextur = () => leinwand(3.0, LAGE, (g, w, h, m) => {
  g.clearRect(0, 0, w, h); g.fillStyle = '#c9ccce'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h); g.fillRect(0, h - 4, w, 4); g.fillRect(0, h - m(1.05), w, 3);
  g.strokeStyle = '#9da1a5'; g.lineWidth = 8; g.beginPath(); g.moveTo(m(0.1), h - 6); g.lineTo(w - m(0.1), 6); g.stroke();
  g.fillStyle = '#7d8185'; for (let i = 1; i < 10; i++) { const x = m(0.1) + i * (w - m(0.2)) / 10, y = h - 6 - i * (h - 12) / 10; g.fillRect(x - 8, y - 2, 16, 4); }
});
const netzTextur = () => leinwand(2.5, LAGE, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let x = 0; x < w; x += 2) { const a = 0.55 + 0.18 * Math.sin(x * 0.09) + 0.07 * Math.sin(x * 0.37); g.fillStyle = `rgba(236,238,232,${a.toFixed(3)})`; g.fillRect(x, 0, 2, h); }
  g.fillStyle = 'rgba(150,155,150,0.35)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.fillStyle = 'rgba(210,212,205,0.95)'; g.fillRect(0, 0, w, 4);
});
// Kran-Gitter: Gurte am Rand, Diagonalen (Zickzack), Feld 2 m × 2 m
const kranGitter = () => leinwand(2, 2, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.fillStyle = '#e8b81e'; g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h); g.fillRect(0, h - 5, w, 5);
  g.strokeStyle = '#d9a915'; g.lineWidth = 5; g.beginPath(); g.moveTo(4, h - 3); g.lineTo(w - 4, 3); g.stroke();
}, 64);
const containerTextur = () => leinwand(6.06, 2.6, (g, w, h, m) => {   // Wellblech weißgrau, ein Fenster, eine Tür, dunkler Sockel
  g.fillStyle = '#d9dde0'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x, 0, 3, h); }
  g.fillStyle = '#2f4b78'; g.fillRect(0, 0, w, m(0.18)); g.fillRect(0, h - m(0.18), w, m(0.18)); g.fillRect(0, 0, m(0.12), h); g.fillRect(w - m(0.12), 0, m(0.12), h);
  g.fillStyle = '#1e2730'; g.fillRect(m(1.0), m(0.7), m(1.2), m(1.0)); g.fillStyle = '#5e6f80'; g.fillRect(m(1.05), m(0.75), m(1.1), m(0.4));
  g.fillStyle = '#8f9aa3'; g.fillRect(m(4.2), m(0.35), m(0.9), m(2.05)); g.fillStyle = '#333'; g.fillRect(m(4.95), m(1.35), m(0.08), m(0.12));
}, 48);

// Viereck-Sammler mit UV (ohne Index)
class Bau {
  constructor() { this.p = []; this.uv = []; }
  vier(P, U) { for (const k of [0, 1, 2, 0, 2, 3]) { this.p.push(P[k][0], P[k][1], P[k][2]); this.uv.push(U[k][0], U[k][1]); } }
  dreieck(P, U) { for (let k = 0; k < 3; k++) { this.p.push(P[k][0], P[k][1], P[k][2]); this.uv.push(U[k][0], U[k][1]); } }
  netz(mat, name, schatten = true) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = schatten; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}
// Quader (Mitte x/z, Boden y, Länge l längs Winkel w, Breite b, Höhe h) in einen Bau, UV in Metern / su
function quader(bau, x, y, z, l, b, h, w, su = 1, oben = true) {
  const R = rechteck(x, z, l, b, w), P = (i, yy) => [R[i][0], yy, R[i][1]], L = [l, b, l, b];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; bau.vier([P(i, y), P(j, y), P(j, y + h), P(i, y + h)], [[0, 0], [L[i] / su, 0], [L[i] / su, h / su], [0, h / su]]); }
  if (oben) bau.vier([P(0, y + h), P(1, y + h), P(2, y + h), P(3, y + h)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

export function bsZeichnen(scene, daten) {
  const teile = daten.kollision?.bsTeile; if (!teile) return null;
  const terrain = (x, z) => daten.gelaende.terrainAn(x, z), y0Von = (ring, i) => teile[i]?.y0 ?? Math.min(...ring.map(([x, z]) => terrain(x, z)));
  const D = THREE.DoubleSide, alpha = map => new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: D });
  const S = m => schnittAnwenden(m);   // 13.12. begehbare Blöcke: drinnen fällt alles über dem Geschoss weg wie bei den Häusern (client/innenschnitt.mjs)
  const mat = {
    beton: S(new THREE.MeshLambertMaterial({ map: wandTextur('beton'), side: D })), daemmung: S(new THREE.MeshLambertMaterial({ map: wandTextur('daemmung'), side: D })), putz: S(new THREE.MeshLambertMaterial({ map: wandTextur('putz'), side: D })),
    platte: S(texturieren(new THREE.MeshLambertMaterial({ color: 0x9c9991, side: D }), SP.beton, 1.4, 0.85)), aussen: alpha(geruestAussen()), innen: alpha(geruestInnen()), treppe: alpha(treppeTextur()),
    belag: new THREE.MeshLambertMaterial({ map: belagTextur(), side: D, emissive: 0x2a2c2e }), netz: new THREE.MeshLambertMaterial({ map: netzTextur(), transparent: true, depthWrite: false, side: D }),
    kran: alpha(kranGitter()), gelb: texturieren(new THREE.MeshLambertMaterial({ color: 0xe8b81e }), SP.lack, 1.2, 0.7), grau: texturieren(new THREE.MeshLambertMaterial({ color: 0x6f6e6a }), SP.lack, 1.2, 0.7), weiss: texturieren(new THREE.MeshLambertMaterial({ color: 0xe9ebe8 }), SP.lack, 1.2, 0.5),
    container: new THREE.MeshLambertMaterial({ map: containerTextur() }), dixi: texturieren(new THREE.MeshLambertMaterial({ color: 0x2a62b8 }), SP.kunststoff, 0.8, 0.7), seil: new THREE.MeshLambertMaterial({ color: 0x222222, side: D }),
  };
  const B = Object.fromEntries(Object.keys(mat).map(k => [k, new Bau()])), V = (x, y, z) => [x, y, z];
  // Blöcke
  BS.bloecke.forEach((b, bi) => {
    const ring = b.ring, n = ring.length, y0 = y0Von(ring, bi) - 0.4, begehbar = BS_INNEN.includes(bi), gh = bsGh(bi);
    const yE = begehbar ? BS_INNEN_DATEN.plaene.find(p => p.block === bi)?.yf ?? y0 + 0.4 + BS_SOCKEL : y0 + 0.4, H = yE + b.g * gh - y0;   // yE: Erdgeschossboden
    let fl = 0; for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; fl += p[0] * q[1] - q[0] * p[1]; }
    const aussen = (a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1, s = fl > 0 ? 1 : -1; return [s * dz / L, -s * dx / L]; };
    if (begehbar) { blockBegehbar(B, b, bi, y0, yE, gh, aussen); return; }
    for (let i = 0; i < n; i++) {
      const a = ring[i], c = ring[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ger = b.geruest.includes(i);
      for (let e = 0; e < b.g; e++) {
        const art = b.stufe === 'fast' ? (ger ? 'daemmung' : 'putz') : ger && e < b.daemm ? 'daemmung' : 'beton', ya = y0 + (e ? 0.4 + e * GH : 0), yb = y0 + 0.4 + (e + 1) * GH, va = e ? 0 : -0.4 / GH;
        B[art].vier([V(a[0], ya, a[1]), V(c[0], ya, c[1]), V(c[0], yb, c[1]), V(a[0], yb, a[1])], [[0, va], [L / FW, va], [L / FW, 1], [0, 1]]);
      }
      const yt = y0 + H; B.platte.vier([V(a[0], yt, a[1]), V(c[0], yt, c[1]), V(c[0], yt + BS_ATTIKA, c[1]), V(a[0], yt + BS_ATTIKA, a[1])], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // Attika
    }
    dachUndGeruest(B, b, y0, H, aussen);
  });
  function dachUndGeruest(B, b, y0, H, aussen) {
    const ring = b.ring, n = ring.length;
    // Flachdach (Fächer aus dem Umriss, auch für nicht konvexe Umrisse über THREE.ShapeUtils)
    const tri = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [i, j, k] of tri) B.platte.dreieck([V(ring[i][0], y0 + H, ring[i][1]), V(ring[j][0], y0 + H, ring[j][1]), V(ring[k][0], y0 + H, ring[k][1])], [[0, 0], [1, 0], [0, 1]]);
    // Gerüst, Netz, Treppenturm
    const HG = H + 1.0, lagen = Math.ceil(HG / LAGE), oben = y0 + lagen * LAGE;
    for (const k of b.geruest) {
      const a = ring[k], c = ring[(k + 1) % n], [nx, nz] = aussen(a, c), L = Math.hypot(c[0] - a[0], c[1] - a[1]), ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L, ue = 1.0;
      const pa = [a[0] - ex * ue, a[1] - ez * ue], pb = [c[0] + ex * ue, c[1] + ez * ue], LL = L + 2 * ue, off = (p, d) => [p[0] + nx * d, p[1] + nz * d];
      const ai = off(pa, 0.3), bi = off(pb, 0.3), ao = off(pa, 1.0), bo = off(pb, 1.0), yb = y0 + 0.4;
      B.aussen.vier([V(ao[0], yb, ao[1]), V(bo[0], yb, bo[1]), V(bo[0], oben, bo[1]), V(ao[0], oben, ao[1])], [[0, 0], [LL / (FELD * 5), 0], [LL / (FELD * 5), lagen], [0, lagen]]);
      B.innen.vier([V(ai[0], yb, ai[1]), V(bi[0], yb, bi[1]), V(bi[0], oben, bi[1]), V(ai[0], oben, ai[1])], [[0, 0], [LL / FELD, 0], [LL / FELD, lagen], [0, lagen]]);
      for (const [p, q] of [[ai, ao], [bi, bo]]) B.innen.vier([V(p[0], yb, p[1]), V(q[0], yb, q[1]), V(q[0], oben, q[1]), V(p[0], oben, p[1])], [[0, 0], [0.28, 0], [0.28, lagen], [0, lagen]]);
      for (let l = 1; l <= lagen; l++) { const y = yb + l * LAGE - 0.02; B.belag.vier([V(ai[0], y, ai[1]), V(bi[0], y, bi[1]), V(bo[0], y, bo[1]), V(ao[0], y, ao[1])], [[0, 0], [LL / FELD, 0], [LL / FELD, 0.7 / 0.64], [0, 0.7 / 0.64]]); }
      if (b.netz.includes(k)) { const no = off(pa, 1.06), nb = off(pb, 1.06); B.netz.vier([V(no[0], yb + 0.2, no[1]), V(nb[0], yb + 0.2, nb[1]), V(nb[0], oben, nb[1]), V(no[0], oben, no[1])], [[0, 0], [LL / 2.5, 0], [LL / 2.5, lagen], [0, lagen]]); }
      if (b.treppe && b.treppe[0] === k) {
        const s = b.treppe[1] * L, c0 = [a[0] + ex * s + nx * 1.0, a[1] + ez * s + nz * 1.0], c1 = [c0[0] + ex * 3, c0[1] + ez * 3], c2 = [c1[0] + nx * 2, c1[1] + nz * 2], c3 = [c0[0] + nx * 2, c0[1] + nz * 2], ecken = [c0, c1, c2, c3];
        for (let j = 0; j < 4; j++) { const p = ecken[j], q = ecken[(j + 1) % 4], lj = j % 2 ? 2 / 3 : 1; B.treppe.vier([V(p[0], yb, p[1]), V(q[0], yb, q[1]), V(q[0], oben, q[1]), V(p[0], oben, p[1])], [[0, 0], [lj, 0], [lj, lagen], [0, lagen]]); }
      }
    }
  }
  // 13.12. Begehbarer Block (Variante A): Sockel, Geschosse zu 2,8 m; in EG und OG echte Fenster- und Türlöcher (bsOeffnungen, dieselben wie im Innenplan) mit Laibung
  // bis zur Innenseite der Außenwand; vor der Tür eine Bohlenrampe vom Gelände zur Schwelle
  function blockBegehbar(B, b, bi, y0, yE, gh, aussen) {
    const ring = b.ring, n = ring.length, { tuer, fenster } = bsOeffnungen(bi), W = WAND_AUSSEN;
    for (let i = 0; i < n; i++) {
      const a = ring[i], c = ring[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L, [nx, nz] = aussen(a, c), ger = b.geruest.includes(i);
      const P = (u, y, t = 0) => V(a[0] + ex * u - nx * t, y, a[1] + ez * u - nz * t);   // t: Tiefe nach innen
      const flaeche = (art, u0, u1, ya, yb, yBasis) => { if (u1 - u0 < 0.005 || yb - ya < 0.005) return; const v = y => (y - yBasis) / gh; B[art].vier([P(u0, ya), P(u1, ya), P(u1, yb), P(u0, yb)], [[u0 / FW, v(ya)], [u1 / FW, v(ya)], [u1 / FW, v(yb)], [u0 / FW, v(yb)]]); };
      B.beton.vier([P(0, y0), P(L, y0), P(L, yE), P(0, yE)], [[0, -0.3], [L / FW, -0.3], [L / FW, 0], [0, 0]]);   // Sockel
      for (let e = 0; e < b.g; e++) {
        const art = ger && e < b.daemm ? 'daemmung' : 'beton', ya = yE + e * gh, yb = ya + gh;
        const loecher = e < 2 ? fenster.filter(f => f.kante === i && f.e === e).map(f => [f.u - 0.7, f.u + 0.7, ya + BS_FENSTER.y0, ya + BS_FENSTER.y1]) : [];
        if (e === 0 && tuer.kante === i) loecher.push([tuer.u - tuer.b / 2, tuer.u + tuer.b / 2, ya, ya + tuer.h]);
        loecher.sort((p, q) => p[0] - q[0]);
        let u = 0;
        for (const [u0, u1, h0, h1] of loecher) {
          flaeche(art, u, u0, ya, yb, ya); flaeche(art, u0, u1, ya, h0, ya); flaeche(art, u0, u1, h1, yb, ya); u = u1;
          const lai = (p, q, r, s) => B.platte.vier([p, q, r, s], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // Laibung (Beton, ungestrichen)
          lai(P(u0, h0), P(u0, h0, W), P(u0, h1, W), P(u0, h1)); lai(P(u1, h0, W), P(u1, h0), P(u1, h1), P(u1, h1, W)); lai(P(u0, h1), P(u0, h1, W), P(u1, h1, W), P(u1, h1));
          if (h0 > ya + 0.01) lai(P(u0, h0, W), P(u0, h0), P(u1, h0), P(u1, h0, W));
        }
        flaeche(art, u, L, ya, yb, ya);
      }
      const yt = yE + b.g * gh; B.platte.vier([V(a[0], yt, a[1]), V(c[0], yt, c[1]), V(c[0], yt + BS_ATTIKA, c[1]), V(a[0], yt + BS_ATTIKA, a[1])], [[0, 0], [1, 0], [1, 1], [0, 1]]);   // Attika
    }
    { const t = tuer, qx = t.nz, qz = -t.nx, R = 0.7, T = 1.3, g = (x, z) => terrain(x, z) + 0.03;   // Rampe aus Bohlen
      const p0 = [t.x - qx * R, t.z - qz * R], p1 = [t.x + qx * R, t.z + qz * R], p2 = [p1[0] + t.nx * T, p1[1] + t.nz * T], p3 = [p0[0] + t.nx * T, p0[1] + t.nz * T];
      B.belag.vier([V(p0[0], yE + 0.01, p0[1]), V(p1[0], yE + 0.01, p1[1]), V(p2[0], g(...p2), p2[1]), V(p3[0], g(...p3), p3[1])], [[0, 0], [2 * R / FELD, 0], [2 * R / FELD, T / 0.64], [0, T / 0.64]]); }
    dachUndGeruest(B, b, y0, yE + b.g * gh - y0, aussen);
  }
  // Kräne
  const kranStart = BS.bloecke.length;
  BS.kraene.forEach((k, i) => {
    const y0 = y0Von(rechteck(k.x, k.z, 2, 2, 0), kranStart + i), R = BS_KRAN, yt = y0 + k.h, ux = Math.cos(k.w), uz = Math.sin(k.w), qx = -uz, qz = ux;
    const E = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([a, b]) => [k.x + a, k.z + b]);
    for (let j = 0; j < 4; j++) { const p = E[j], q = E[(j + 1) % 4]; B.kran.vier([V(p[0], y0, p[1]), V(q[0], y0, q[1]), V(q[0], yt, q[1]), V(p[0], yt, p[1])], [[0, 0], [1, 0], [1, k.h / 2], [0, k.h / 2]]); }
    quader(B.grau, k.x, y0 - 0.2, k.z, 4.5, 4.5, 1.0, 0, 1);   // Fundament
    quader(B.gelb, k.x, yt, k.z, 2.6, 2.6, 1.2, k.w, 1);       // Drehwerk
    quader(B.weiss, k.x + qx * 1.9, yt - 0.6, k.z + qz * 1.9, 2.0, 1.6, 2.2, k.w, 1);   // Führerhaus
    // Ausleger (Dreiecksquerschnitt 1,6 m) und Gegenausleger (12 m, flach) mit Ballast; Turmspitze
    const ya = yt + 1.2, L = k.l, G = 12, h2 = 1.6, w2 = 0.8, P = (l, q, y) => V(k.x + ux * l + qx * q, y, k.z + uz * l + qz * q);
    B.kran.vier([P(0, -w2, ya), P(L, -w2, ya), P(L, 0, ya + h2 * 0.3), P(0, 0, ya + h2)], [[0, 0], [L / 2, 0], [L / 2, 1], [0, 1]]);
    B.kran.vier([P(0, w2, ya), P(L, w2, ya), P(L, 0, ya + h2 * 0.3), P(0, 0, ya + h2)], [[0, 0], [L / 2, 0], [L / 2, 1], [0, 1]]);
    B.kran.vier([P(0, -w2, ya), P(L, -w2, ya), P(L, w2, ya), P(0, w2, ya)], [[0, 0], [L / 2, 0], [L / 2, 0.8], [0, 0.8]]);
    B.kran.vier([P(0, -w2, ya), P(-G, -w2, ya), P(-G, w2, ya), P(0, w2, ya)], [[0, 0], [G / 2, 0], [G / 2, 0.8], [0, 0.8]]);
    for (const s of [-1, 1]) B.kran.vier([P(-G, s * w2, ya), P(0, s * w2, ya), P(0, s * w2, ya + 0.9), P(-G, s * w2, ya + 0.9)], [[0, 0], [G / 2, 0], [G / 2, 0.45], [0, 0.45]]);
    quader(B.grau, k.x - ux * (G - 2), ya - 2.2, k.z - uz * (G - 2), 3.2, 2.2, 2.2, k.w, 1);   // Ballast
    B.kran.vier([P(-R, -R, ya), P(R, -R, ya), P(0, 0, ya + 6), P(0, 0, ya + 6)], [[0, 0], [1, 0], [1, 3], [0, 3]]);   // Turmspitze (Pyramide aus Flächen)
    B.kran.vier([P(-R, R, ya), P(R, R, ya), P(0, 0, ya + 6), P(0, 0, ya + 6)], [[0, 0], [1, 0], [1, 3], [0, 3]]);
    for (const [l, y1] of [[L * 0.7, ya + h2 * 0.5], [-G + 1, ya + 0.9]]) { const a = P(0, 0, ya + 6), c = P(l, 0, y1), d = 0.04; B.seil.vier([[a[0] - qx * d, a[1], a[2] - qz * d], [c[0] - qx * d, c[1], c[2] - qz * d], [c[0] + qx * d, c[1], c[2] + qz * d], [a[0] + qx * d, a[1], a[2] + qz * d]], [[0, 0], [1, 0], [1, 1], [0, 1]]); }   // Abspannungen
    const lk = L * (0.35 + 0.4 * ((i * 0.37) % 1)), hk = y0 + 6 + ((i * 7) % 5) * 3, a = P(lk, 0, ya), d = 0.05;   // Laufkatze, Seil, Haken
    B.seil.vier([[a[0] - qx * d, ya, a[2] - qz * d], [a[0] - qx * d, hk, a[2] - qz * d], [a[0] + qx * d, hk, a[2] + qz * d], [a[0] + qx * d, ya, a[2] + qz * d]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    quader(B.gelb, a[0], hk - 0.9, a[2], 0.7, 0.5, 0.9, k.w, 1);
  });
  // Container, Silo, Toiletten
  const cStart = kranStart + BS.kraene.length;
  BS.container.forEach((c, i) => { const y0 = y0Von(rechteck(c.x, c.z, BS_CONTAINER.l, BS_CONTAINER.b, c.w), cStart + i); for (let s = 0; s < c.n; s++) quader(B.container, c.x, y0 + s * BS_CONTAINER.h, c.z, BS_CONTAINER.l, BS_CONTAINER.b, BS_CONTAINER.h, c.w, 1); });
  const sStart = cStart + BS.container.length;
  BS.silo.forEach((s, i) => {
    const y0 = y0Von([[s.x, s.z]], sStart + i), r = BS_SILO.r, N = 12, ring = (y, rr) => Array.from({ length: N }, (_, j) => V(s.x + Math.cos(j / N * 6.283) * rr, y, s.z + Math.sin(j / N * 6.283) * rr));
    const u0 = ring(y0 + 3.4, r), u1 = ring(y0 + BS_SILO.h - 0.4, r), spitze = ring(y0 + 1.6, 0.25), deckel = ring(y0 + BS_SILO.h, 0.5);
    for (let j = 0; j < N; j++) { const q = (j + 1) % N; B.weiss.vier([u0[j], u0[q], u1[q], u1[j]], [[0, 0], [1, 0], [1, 1], [0, 1]]); B.weiss.vier([spitze[j], spitze[q], u0[q], u0[j]], [[0, 0], [1, 0], [1, 1], [0, 1]]); B.weiss.vier([u1[j], u1[q], deckel[q], deckel[j]], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) quader(B.grau, s.x + a * r * 0.75, y0, s.z + b * r * 0.75, 0.18, 0.18, 3.6, 0, 1);
  });
  const dStart = sStart + BS.silo.length;
  BS.dixi.forEach((d, i) => { const y0 = y0Von(rechteck(d.x, d.z, BS_DIXI.b, BS_DIXI.b, d.w), dStart + i); quader(B.dixi, d.x, y0, d.z, BS_DIXI.b, BS_DIXI.b, BS_DIXI.h - 0.1, d.w, 1, false); quader(B.weiss, d.x, y0 + BS_DIXI.h - 0.1, d.z, BS_DIXI.b + 0.06, BS_DIXI.b + 0.06, 0.12, d.w, 1); });

  const gruppe = new THREE.Group(); gruppe.name = 'baustelle';
  for (const [k, b] of Object.entries(B)) { const m = b.netz(mat[k], 'baustelle_' + k, k !== 'netz' && k !== 'seil'); if (!m) continue; if (k === 'netz') m.renderOrder = 2; gruppe.add(m); }
  scene.add(gruppe);
  return { gruppe, dreiecke: gruppe.children.reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0) };
}
