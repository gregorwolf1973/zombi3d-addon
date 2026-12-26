// Gartenzäune, Hecken und Mauern zeichnen (0.66.0, Daten und Kollision: gemeinsam/zaeune.mjs). Nur die Umgebung: je 60-m-Feld ein Netz je Art,
// gebaut wenn man näher kommt (höchstens eines je Bild), abgebaut wenn man weg ist. Umgefahrene Stücke liegen flach. Bilder selbst gezeichnet.
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { ZA_ZAUN, ZA_HECKE, ZA_MAUER, HALB, LOCH, ZS } from '../gemeinsam/zaeune.mjs';
import { lochZaun, offeneEnden } from './zaunloch.mjs';
import { ULTRA_LICHT } from './ultra.mjs';
import { mauernOrdnen, mauerBauen } from './mauern.mjs';
import { teileMaterial } from './truemmerformen.mjs';
import { sportMaterialien, stueckSport, gartenMaschen, toreOrdnen } from './sportdinge.mjs';
import { BS } from '../gemeinsam/baustelle.mjs';
import { krimZaunStoff, stueckKrim, lochKrim } from './krimzaun.mjs';
import { zaunArten, ZU_LATTEN, ZU_MASCHEN, ZU_STAB, ZU_JAEGER, ZU_BAU, JAEGER_HOEHE } from '../gemeinsam/zaunarten.mjs';
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

const FELD = 60;
const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };

function bild(w, h, malen) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; let s = 5; malen(c.getContext('2d'), () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// 16.12. Gregor: „Zäune verbessern“ – Latten, Pfosten und Riegel mit fotografierter Holzoberfläche (Felder „altholz“ und „lack“ des Trümmerblatts, welt/texturen/truemmer_c.webp).
// Bis das Bild da ist, einfarbig; dann neu gemalt. brett(x, y, b, h, ton, w): ein Brett mit Maserung längs (h), links hell, rechts dunkel (Rundung)
const holzbild = typeof Image === 'undefined' ? null : new Image(), holzWarten = [];
if (holzbild) { holzbild.onload = () => { for (const f of holzWarten) f(); holzWarten.length = 0; }; holzbild.src = 'welt/texturen/truemmer_c.webp'; }
function holzBild(w, h, malen) {
  const t = bild(w, h, (g, r) => malen(g, r, brettMaler(g, r))); t.wrapT = THREE.ClampToEdgeWrapping;   // oben kein Streifen vom unteren Bildrand
  if (holzbild && !holzbild.complete) holzWarten.push(() => { const g = t.image.getContext('2d'); g.clearRect(0, 0, w, h); let s = 5; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; malen(g, r, brettMaler(g, r)); t.needsUpdate = true; });
  return t;
}
const brettMaler = (g, r) => (b, h, ton, form) => {   // um den Ursprung (oben links) der laufenden Verschiebung
  g.save(); g.beginPath(); if (form) form(); else g.rect(0, 0, b, h); g.clip();
  g.fillStyle = `rgb(${128 * ton},${104 * ton},${80 * ton})`; g.fillRect(-2, -2, b + 4, h + 4);
  if (holzbild?.complete && holzbild.naturalWidth) {
    const F = holzbild.naturalWidth / 4, k = F / 256, sb = 34 * k, sy = F + (10 + r() * 200) * k;   // Streifen aus dem Feld „altholz“ (Maserung dort waagrecht), um 90° gedreht
    g.save(); g.translate(b, 0); g.rotate(Math.PI / 2); g.drawImage(holzbild, F + 9 * k, sy, 238 * k, sb, 0, 0, h, b); g.restore();
    g.globalCompositeOperation = 'multiply'; const q = Math.min(255, 235 * ton); g.fillStyle = `rgb(${q},${q * 0.9},${q * 0.78})`; g.fillRect(-2, -2, b + 4, h + 4); g.globalCompositeOperation = 'source-over';
  }
  const v = g.createLinearGradient(0, 0, b, 0); v.addColorStop(0, 'rgba(255,240,210,0.16)'); v.addColorStop(0.25, 'rgba(255,240,210,0)'); v.addColorStop(0.7, 'rgba(20,12,4,0)'); v.addColorStop(1, 'rgba(20,12,4,0.5)'); g.fillStyle = v; g.fillRect(0, 0, b, h);
  const u = g.createLinearGradient(0, h * 0.72, 0, h); u.addColorStop(0, 'rgba(30,34,16,0)'); u.addColorStop(1, 'rgba(30,34,16,0.45)'); g.fillStyle = u; g.fillRect(0, h * 0.72, b, h * 0.28);   // unten feucht und vermoost
  g.restore();
};
function materialien() {
  const zaun = holzBild(512, 512, (g, r, brett) => {   // 1 m Lattenzaun: sechs Latten, zwei Querriegel, dazwischen durchsichtig
    for (const y of [152, 384]) { g.save(); g.translate(0, y + 36); g.rotate(-Math.PI / 2); brett(36, 512, 0.62); g.restore(); }
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 85.3 + (r() - 0.5) * 5, b = 54 + r() * 5, o = 4 + r() * 12;
      g.save(); g.translate(x, 0); brett(b, 512, 1 + r() * 0.35, () => { g.moveTo(0, 513); g.lineTo(0, 44 + o); g.lineTo(b / 2, o); g.lineTo(b, 44 + o); g.lineTo(b, 513); });
      for (const y of [170, 402]) { const rost = g.createLinearGradient(0, y, 0, y + 46); rost.addColorStop(0, 'rgba(70,34,14,0.55)'); rost.addColorStop(1, 'rgba(70,34,14,0)'); g.fillStyle = rost; g.fillRect(b / 2 - 4, y, 8, 46); g.fillStyle = '#2b2622'; g.beginPath(); g.arc(b / 2, y, 5, 0, 6.29); g.fill(); }   // Nagel mit Rostfahne
      g.restore();
    }
  });
  const stab = bild(640, 280, g => {   // Unterart Stabmatte: anthrazit, senkrechte Stäbe alle 5 cm, drei Doppeldrähte, Pfosten am Rand
    g.fillStyle = '#34383d'; for (let x = 14; x < 626; x += 13) g.fillRect(x, 0, 4, 280);
    for (const y of [10, 136, 262]) { g.fillStyle = '#2b2e32'; g.fillRect(0, y, 640, 4); g.fillRect(0, y + 8, 640, 4); }
    g.fillStyle = '#41464c'; g.fillRect(0, 0, 14, 280); g.fillRect(626, 0, 14, 280); g.fillStyle = '#23262a'; g.fillRect(0, 0, 14, 8); g.fillRect(626, 0, 14, 8); g.fillRect(12, 0, 2, 280);
  });
  const jaeger = holzBild(1024, 512, (g, r, brett) => {   // Unterart Jägerzaun: 2 m × 1 m, runde Pfosten am Rand, zwei Riegel, gekreuzte Halbrundlatten dazwischen
    const lat = (x0, y0, x1, y1, ton) => { const l = Math.hypot(x1 - x0, y1 - y0); g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2); g.translate(-12, 0); brett(24, l, ton, () => g.roundRect(0, 0, 24, l, 10)); g.restore(); };
    for (let x = 40; x < 984; x += 160) lat(x + 120, 50, x, 492, 0.72 + r() * 0.15);
    for (const y of [140, 340]) { g.save(); g.translate(0, y + 32); g.rotate(-Math.PI / 2); brett(32, 1024, 0.7); g.restore(); }
    for (let x = 40; x < 984; x += 160) { lat(x, 50, x + 120, 492, 0.95 + r() * 0.25); g.fillStyle = '#2b2622'; for (const q of [0.24, 0.69]) { g.beginPath(); g.arc(x + 120 * q, 50 + 442 * q, 4, 0, 6.29); g.fill(); } }
    for (const x of [0, 988]) { g.save(); g.translate(x, 0); brett(36, 512, 0.9); g.restore(); }
  });
  const balkenholz = holzBild(64, 256, (g, r, brett) => brett(64, 256, 1.1)); balkenholz.wrapT = THREE.RepeatWrapping;   // Pfosten und Riegel, Maserung senkrecht
  const blatt = bild(256, 256, (g, r) => {   // 0.84.3 dicht belaubte Schnittfläche: viele kleine Blätter, dunkle Lücken dazwischen
    g.fillStyle = '#26401f'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = r() * 256, y = r() * 256, hell = r(); g.fillStyle = `rgb(${40 + hell * 78},${78 + hell * 108},${28 + hell * 42})`;
      const lx = 3 + r() * 4, ly = 1.6 + r() * 2, w = r() * 3.14;
      for (const [ox, oy] of [[0, 0], [-256, 0], [0, -256], [-256, -256]]) { g.beginPath(); g.ellipse(x + ox, y + oy, lx, ly, w, 0, 6.29); g.fill(); }
    }
  });
  const rand = bild(256, 256, (g, r) => {   // 0.84.0 Blattbüschel (Vorlage: echte Hecke aus vielen Einzelblättern): spitze Blätter mit Mittelrippe, Ränder frei
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, w = r() * 6.283, l = 15 + r() * 12, b = l * (0.42 + r() * 0.12), hell = r();
      g.save(); g.translate(x, y); g.rotate(w);
      g.fillStyle = `rgb(${38 + hell * 70},${78 + hell * 105},${26 + hell * 34})`;
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.2, -b, l, 0); g.quadraticCurveTo(-l * 0.2, b, -l, 0); g.fill();
      g.strokeStyle = `rgba(20,40,12,${0.35 + 0.3 * r()})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-l * 0.9, 0); g.lineTo(l * 0.85, 0); g.stroke();
      g.fillStyle = 'rgba(255,255,220,0.13)'; g.beginPath(); g.ellipse(-l * 0.1, -b * 0.3, l * 0.45, b * 0.25, 0, 0, 6.29); g.fill();   // Glanz
      g.restore();
    }
  });
  // 13.12. Bauzaun (Lorenzareal): Feld 3,5 m × 2 m, verzinkter Rohrrahmen, engmaschiges Gitter, Betonfuß unten am Pfosten; Variante mit gelbem Warnschild
  const bauzaunMalen = (g, r) => {
    g.strokeStyle = 'rgba(200,205,208,0.95)'; g.lineWidth = 3;   // dick genug, dass das Gitter auch in den verkleinerten Bildstufen (Ferne) über alphaTest bleibt
    for (let x = 10; x < 448; x += 9) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 236); g.stroke(); }
    for (let y = 10; y < 236; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(448, y); g.stroke(); }
    g.fillStyle = '#c3c8cb'; g.fillRect(0, 0, 448, 7); g.fillRect(0, 230, 448, 7); g.fillRect(0, 0, 8, 240); g.fillRect(440, 0, 8, 240);
    g.fillStyle = '#9aa0a3'; g.fillRect(5, 0, 3, 240); g.fillRect(440, 0, 3, 240);
    g.fillStyle = '#8b8a85'; g.fillRect(0, 238, 26, 18); g.fillStyle = '#6f6e6a'; g.fillRect(0, 238, 26, 3);   // Betonfuß
  };
  // 13.12. Warnschild als eigene Tafel (der Zaun ist beidseitig, darauf stünde die Schrift von einer Seite spiegelverkehrt): links die Vorderseite, rechts die graue Rückseite
  const schildBild = bild(300, 100, g => {
    g.fillStyle = '#f3c614'; g.fillRect(0, 0, 150, 100); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(4, 4, 142, 92);
    g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 22px "DejaVu Sans", Arial, sans-serif'; g.fillText(ws('BAUSTELLE'), 75, 32);
    g.font = 'bold 14px "DejaVu Sans", Arial, sans-serif'; g.fillText(ws('Betreten verboten!'), 75, 56); g.font = '12px "DejaVu Sans", Arial, sans-serif'; g.fillText(ws('Eltern haften für'), 75, 76); g.fillText(ws('ihre Kinder'), 75, 90);
    g.fillStyle = '#8d9092'; g.fillRect(150, 0, 150, 100); g.strokeStyle = '#6f7274'; g.lineWidth = 6; g.strokeRect(153, 3, 144, 94);
  });
  schildBild.wrapS = schildBild.wrapT = THREE.ClampToEdgeWrapping;
  const bauzaun = bild(448, 256, bauzaunMalen);
  // 20.12. Gregor: „Suche Texturen für die Hecken, die sind knallgrün.“ – echte Blattfotos (ambientCG LeafSet024/LeafSet003, CC0; zombi3d-quellen/hecken/werkzeug/hecke.py)
  // ersetzen die gemalten Bilder, sobald sie geladen sind (bis dahin und in Tests die gemalten)
  for (const [t, n] of [[blatt, 'hecke_blatt.webp'], [rand, 'hecke_rand.webp']]) { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = 'welt/texturen/' + n; }
  const laubTon = ULTRA_LICHT ? new THREE.Color(0.97, 0.9, 0.95) : new THREE.Color(1, 1, 1);   // 16.12. unter der Filmkurve von „Ultra“ leuchtete das Heckengrün giftig; 20.12. Fotoblätter sind schon gedeckt
  return [
    new THREE.MeshLambertMaterial({ map: zaun, color: new THREE.Color(1.6, 1.5, 1.35), alphaTest: 0.5, side: THREE.DoubleSide }),
    new THREE.MeshLambertMaterial({ map: blatt, color: laubTon, vertexColors: true }),
    null,   // 2 Mauern: Werkstoff der Trümmer (client/mauern.mjs)
    new THREE.MeshLambertMaterial({ map: balkenholz, color: new THREE.Color(1.6, 1.5, 1.35), vertexColors: true }),   // 0.83.0 Pfosten und Riegel der Zäune
    laubMaterial(new THREE.MeshLambertMaterial({ map: rand, color: laubTon, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true })),   // 0.83.0 Blattrand der Hecken
    null, new THREE.MeshLambertMaterial({ map: stab, alphaTest: 0.5, side: THREE.DoubleSide }),   // 5 Maschendraht (client/sportdinge.mjs), 6 Stabmatte
    new THREE.MeshLambertMaterial({ map: jaeger, color: new THREE.Color(1.9, 1.75, 1.55), alphaTest: 0.5, side: THREE.DoubleSide }),   // 7 Jägerzaun
    new THREE.MeshLambertMaterial({ map: bauzaun, alphaTest: 0.2, side: THREE.DoubleSide }), null,   // 8 Bauzaun (alphaTest 0,2: feines Gitter verschwindet sonst ab ~10 m), 9 frei
    new THREE.MeshLambertMaterial({ map: schildBild }),   // 10 Warnschild am Bauzaun (einseitig: vorn lesbar, hinten grau)
  ];
}

// Laub: Rückseite so hell wie die Vorderseite (sonst dreht three die Normale um und die Hälfte der Büschel ist schwarz)
function laubMaterial(m) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  m.customProgramCacheKey = () => 'heckenlaub'; return m;
}
// Netz aus Vierecken: Ecken gegen den Uhrzeigersinn von außen gesehen
class Bau {
  constructor() { this.p = []; this.uv = []; this.f = []; this.i = []; this.n = []; }
  viereck(e, uv, hell = [1, 1, 1, 1], normale = null) {   // normale: eine für alle vier Ecken (Laub: Licht wie die Fläche darunter), sonst aus der Fläche gerechnet
    const n = this.p.length / 3; if (normale) for (let k = 0; k < 4; k++) this.n.push(...normale);
    for (let k = 0; k < 4; k++) { this.p.push(...e[k]); this.uv.push(...uv[k]); const c = hell[k]; if (Array.isArray(c)) this.f.push(...c); else this.f.push(c, c, c); }
    this.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  netz(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (mat.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.f, 3));
    g.setIndex(this.i); if (this.n.length === this.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); else g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; return m;
  }
}

const PERIODE = { [ZU_STAB]: 2.5, [ZU_JAEGER]: 2, [ZU_BAU]: 3.5 };   // m je Bildbreite der Unterarten; ein Pfosten am Anfang jedes Stücks (Stücke ≤ 2,5 m)
function stueck(bau, s, k, y0, y1, liegt, schlicht, holz, rand, za = ZU_LATTEN, weg = null) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, qx = -uz, qz = ux, u0 = zufall(k), u1 = u0 + l;
  const ecke = (ende, quer, h) => [(ende ? s.x1 : s.x0) + qx * quer, (ende ? y1 : y0) + h, (ende ? s.z1 : s.z0) + qz * quer];
  if (s.art === ZA_ZAUN && za !== ZU_LATTEN) {   // Unterarten ohne Balkennetz: ein Viereck mit Bild (Pfosten im Bild), glatt entlang der Linie
    const P = PERIODE[za], h = za === ZU_JAEGER ? Math.min(s.h, JAEGER_HOEHE) : s.h, ub = l / P;
    if (liegt) { const w = zufall(k + 3) < 0.5 ? 1 : -1; bau.viereck([ecke(0, 0, 0.04), ecke(1, 0, 0.04), ecke(1, w * h, 0.09), ecke(0, w * h, 0.09)], [[0, 0], [ub, 0], [ub, 1], [0, 1]]); return; }
    bau.viereck([ecke(0, 0, -0.04), ecke(1, 0, -0.04), ecke(1, 0, h), ecke(0, 0, h)], [[0, 0], [ub, 0], [ub, 1], [0, 1]]); return;
  }
  if (s.art === ZA_MAUER) { mauerBauen(bau, s, k, s.mauer, y0, y1, liegt, weg); return; }
  // 18.12. Gregor „eine Kachel mit Gras, die schwebt“: eine umgeschossene Hecke war ein flaches, gekipptes Viereck so breit wie die Hecke hoch (bis 2,4 m) –
  // am Hang oder neben der stehenden Hecke wirkte es wie eine schwebende Grasplatte. Jetzt ein niedriger, runder Laubhaufen, der dem Boden folgt.
  if (liegt && s.art === ZA_HECKE) { heckeBauen(bau, { ...s, h: Math.min(0.6, 0.3 * s.h), frei: 3, naht: null, hEnde: null }, k, y0, y1, l, ux, uz, qx, qz, u0, rand, schlicht); return; }
  if (liegt) {   // umgefahren: flach auf dem Boden, zur Seite gekippt
    const w = zufall(k + 3) < 0.5 ? 1 : -1;
    bau.viereck([ecke(0, 0, 0.04), ecke(1, 0, 0.04), ecke(1, w * s.h, 0.09), ecke(0, w * s.h, 0.09)], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]); return;
  }
  if (s.art === ZA_ZAUN) {   // 0.83.0 Latten als Bild (zwei Lagen, etwas Tiefe), dazu Pfosten und Riegel als Balken
    for (const q of [-0.018, 0.018]) bau.viereck([ecke(0, q, -0.05), ecke(1, q, -0.05), ecke(1, q, s.h), ecke(0, q, s.h)], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
    if (holz && !schlicht) {
      const n = Math.max(1, Math.round(l / 2.2));
      for (let i = zufall(k + 7) < 0.5 || k === 0 ? 0 : 1; i <= n; i++) balken(holz, s, i / n, i / n, y0, y1, -0.1, s.h + 0.08, 0.055, 0.055, 0.8);   // Pfosten
      for (const r of [0.3, 0.75]) balken(holz, s, 0, 1, y0, y1, s.h * r - 0.04, s.h * r + 0.04, 0.03, 0.06, 1, -0.06);   // Riegel hinter den Latten
    }
    return;
  }
  if (s.art === ZA_HECKE) { heckeBauen(bau, s, k, y0, y1, l, ux, uz, qx, qz, u0, rand, schlicht, weg); return; }
}

// Quader entlang des Stücks von Anteil a bis b, Höhe ya–yb über dem Boden, halbe Breite quer bq und längs bl (Pfosten), q = Versatz quer
function balken(bau, s, a, b, y0, y1, ya, yb, bq, bl, hell = 1, q = 0) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, qx = -uz, qz = ux;
  const p = (t, sl, sq, h) => { const tt = Math.max(0, Math.min(1, t)); return [s.x0 + s.dx * tt + ux * sl + qx * (q + sq), y0 + (y1 - y0) * tt + h, s.z0 + s.dz * tt + uz * sl + qz * (q + sq)]; };
  const la = a === b ? -bl : 0, lb = a === b ? bl : 0, v = [0.75 * hell, 0.75 * hell, hell, hell], uv = a === b ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 2], [1, 2], [1, 0]];   // Maserung längs: Pfosten senkrecht, Riegel waagrecht
  for (const sq of [bq, -bq]) { const e = [p(a, la, sq, ya), p(b, lb, sq, ya), p(b, lb, sq, yb), p(a, la, sq, yb)]; bau.viereck(sq > 0 ? e : [e[1], e[0], e[3], e[2]], uv, v); }
  for (const [t, sl, ende] of [[a, la, false], [b, lb, true]]) { const e = [p(t, sl, -bq, ya), p(t, sl, bq, ya), p(t, sl, bq, yb), p(t, sl, -bq, yb)]; bau.viereck(ende ? e : [e[1], e[0], e[3], e[2]], uv, v); }
  bau.viereck([p(a, la, -bq, yb), p(a, la, bq, yb), p(b, lb, bq, yb), p(b, lb, -bq, yb)].reverse(), uv, [hell, hell, hell, hell]);
}
// 0.83.0 Hecke als Körper: rundes Profil (Seiten, gewölbte Krone), Ränder wellig aus einem Rauschen über den Weltort – Nachbarstücke passen aneinander;
// beide Enden geschlossen. Unten dunkler (Schatten im Inneren).
const PROFIL = [[-0.9, -0.1], [-0.96, 0.3], [-0.95, 0.62], [-0.86, 0.85], [-0.55, 0.96], [0, 0.98], [0.55, 0.96], [0.86, 0.85], [0.95, 0.62], [0.96, 0.3], [0.9, -0.1]];
const rauschen = (x, z, y) => Math.sin(x * 2.1 + z * 0.7 + y * 1.3) * 0.5 + Math.sin(x * 0.9 - z * 2.6 + y * 2.9) * 0.3 + Math.sin((x + z) * 4.7 + y * 5.3) * 0.2;
function heckeBauen(bau, s, k, y0, y1, l, ux, uz, qx, qz, u0, rand, sparsam = false, weg = null) {   // sparsam (Tablet): ein Büschel je Profilpunkt und Meter, dafür größer
  const b = HALB[ZA_HECKE], breit = (x, z) => 1 + 0.1 * Math.sin(x * 0.23 + z * 0.17), h = s.h, hBei = t => s.hEnde ? s.hEnde[0] + (s.hEnde[1] - s.hEnde[0]) * t : h, n = Math.max(1, Math.ceil(l / 0.5)), m = PROFIL.length;
  // 0.99.152 Gregor 11.12. (Paket L4): freie Heckenenden (kein Nachbarstück) laufen in einer Viertelellipse auf 70 % der Höhe aus – zusammen mit der Halbkuppel
  // wirkt das Ende gerundet statt abgeschnitten; im Heckenlauf (s.frei = 0) bleibt die Höhe
  const ENDE = 1.1, ende = t => { const f = (s.frei & 1 ? Math.min(1, t * l / ENDE) : 1) * (s.frei & 2 ? Math.min(1, (1 - t) * l / ENDE) : 1); return 0.7 + 0.3 * Math.sqrt(Math.max(0, 1 - (1 - f) ** 2)); };
  const punkt = (i, j) => {
    const t = i / n, [pq, ph] = PROFIL[j], x = s.x0 + s.dx * t, z = s.z0 + s.dz * t, y = ph * hBei(t) * ende(t);
    const r = rauschen(x, z, y), aus = (1 + r * 0.18) * breit(x, z), hoch = ph > 0.9 ? r * 0.08 * h : 0;   // Seiten beulen, Krone wellt
    return [x + qx * pq * b * aus, y0 + (y1 - y0) * t + Math.max(-0.1, y + hoch), z + qz * pq * b * aus];
  };
  const hell = j => 0.62 + 0.38 * Math.max(0, PROFIL[j][1]);   // 0.84.3 Flächen bleiben Flächen (ohne dunklen Kern), oben heller
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const ua = u0 + l * i / n, ub = u0 + l * (i + 1) / n, va = j * 0.45, vb = (j + 1) * 0.45;
    bau.viereck([punkt(i, j), punkt(i, j + 1), punkt(i + 1, j + 1), punkt(i + 1, j)], [[ua, va], [ua, vb], [ub, vb], [ub, va]], [hell(j), hell(j + 1), hell(j + 1), hell(j)]);
  }
  // 0.84.3 Runde Enden (Gregor: „nur die Enden schick machen“): das halbe Profil um die Mittelachse gedreht, eine Halbkuppel; an Knicken füllt sie die Fuge
  const mitte = (m - 1) / 2, A = sparsam ? 4 : 7;
  for (const [i, aus] of [[0, -1], [n, 1]]) {
    const o = s.naht?.[i ? 1 : 0] ?? -1; if (o >= 0 && !weg?.[o]) continue;   // Hecke geht gerade weiter
    const t = i / n, cx = s.x0 + s.dx * t, cz = s.z0 + s.dz * t;
    const P = (a, j) => {   // a = 0 … A (rechts → außen → links), j = mitte … m-1 (Krone → Fuß)
      const th = Math.PI * a / A, pr = punkt(i, j), pl = punkt(i, m - 1 - j);
      const rr = Math.hypot(pr[0] - cx, pr[2] - cz), rl = Math.hypot(pl[0] - cx, pl[2] - cz), r = rr + (rl - rr) * a / A, y = pr[1] + (pl[1] - pr[1]) * a / A;
      const dx = qx * Math.cos(th) + ux * aus * Math.sin(th), dz = qz * Math.cos(th) + uz * aus * Math.sin(th);
      return [cx + dx * r, y, cz + dz * r];
    };
    for (let a = 0; a < A; a++) for (let j = mitte; j < m - 1; j++) {
      const q = [P(a, j), P(a, j + 1), P(a + 1, j + 1), P(a + 1, j)], uv = [[a * 0.3, j * 0.45], [a * 0.3, (j + 1) * 0.45], [(a + 1) * 0.3, (j + 1) * 0.45], [(a + 1) * 0.3, j * 0.45]], hl = [hell(j), hell(j + 1), hell(j + 1), hell(j)];
      if (aus > 0) bau.viereck(q, uv, hl); else bau.viereck([q[0], q[3], q[2], q[1]], [uv[0], uv[3], uv[2], uv[1]], [hl[0], hl[3], hl[2], hl[1]]);
    }
  }
  if (rand) {   // 0.84.3 oben ein paar Blätter: einzelne Büschel auf der Krone, leicht nach oben gekippt (Tablet: halb so viele)
    const z = (a, b2) => zufall(k * 977 + a * 131 + b2 * 17);
    for (let i = 0; i < n; i += sparsam ? 2 : 1) for (let j = 4; j <= m - 5; j++) {
      if (z(i, j) > 0.85) continue;
      const t = (i + z(i, j * 5)) / n, [pq, ph] = PROFIL[j], p0 = punkt(Math.min(n, t * n), j);
      let nq = pq * b * 0.7, ny = (ph - 0.3) * h + 1.1; const nl = Math.hypot(nq, ny) || 1; nq /= nl; ny /= nl;
      const kipp = (z(i, j * 7 + 3) - 0.5) * 0.8, nx = qx * nq + ux * kipp * 0.5, nz = qz * nq + uz * kipp * 0.5;
      // 24.12. Büschel stehen auf (Blattebene längs der Flächennormalen, halb in der Hecke), statt flach auf der Krone zu liegen: von der Seite waren das schwarze Striche
      const L = Math.hypot(nx, ny, nz), N = [nx / L, ny / L, nz / L], w = z(i, j * 19) * 3.14159, g = (0.1 + z(i, j * 23) * 0.07) * (sparsam ? 1.4 : 1);
      let T = [ux * Math.cos(w) + qx * Math.sin(w), 0, uz * Math.cos(w) + qz * Math.sin(w)]; const tn = T[0] * N[0] + T[2] * N[2]; T = T.map((v, q) => v - tn * N[q]); const tl = Math.hypot(...T) || 1; T = T.map(v => v / tl);
      const c = p0.map((v, q) => v + N[q] * g * (0.1 + z(i, j * 13) * 0.35)), ecke = (fa, fb) => c.map((v, q) => v + T[q] * g * fa + N[q] * g * fb);
      const ton = 0.95 + z(i, j * 29) * 0.25;
      rand.viereck([ecke(-1, -1), ecke(1, -1), ecke(1, 1), ecke(-1, 1)], [[0, 0], [1, 0], [1, 1], [0, 1]], [ton * 0.8, ton * 0.8, ton * 1.05, ton * 1.05], N);
    }
  }
}

// 13.12. Warnschild am Bauzaun: Vorderseite nach außen (weg vom nächsten Block der Baustelle), Rückseite grau nach innen; einseitige Flächen
const BLOCK_MITTEN = BS.bloecke.map(b => [b.ring.reduce((a, p) => a + p[0], 0) / b.ring.length, b.ring.reduce((a, p) => a + p[1], 0) / b.ring.length]);
function schildTafel(bau, s, y) {
  const l = Math.hypot(s.dx, s.dz) || 1, mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2;
  let nx = -s.dz / l, nz = s.dx / l, best = null, bd = Infinity;
  for (const [x, z] of BLOCK_MITTEN) { const d = (x - mx) ** 2 + (z - mz) ** 2; if (d < bd) { bd = d; best = [x, z]; } }
  if (best && nx * (mx - best[0]) + nz * (mz - best[1]) < 0) { nx = -nx; nz = -nz; }
  const W = 1.2, ya = y + 0.75, yb = y + 1.55;
  for (const [aus, u0] of [[0.025, 0], [0.012, 0.5]]) {   // vorn (nach außen) und Rückseite (nach innen)
    const sg = u0 ? -1 : 1, rx = nz * sg, rz = -nx * sg, cx = mx + nx * aus, cz = mz + nz * aus;
    bau.viereck([[cx - rx * W / 2, ya, cz - rz * W / 2], [cx + rx * W / 2, ya, cz + rz * W / 2], [cx + rx * W / 2, yb, cz + rz * W / 2], [cx - rx * W / 2, yb, cz - rz * W / 2]], [[u0, 0], [u0 + 0.5, 0], [u0 + 0.5, 1], [u0, 1]]);
  }
}

export class ZaunDarstellung {
  constructor({ scene, zaeune, gelaende, sparsam = false, ringe = [] }) {
    // 0.99.152: freie Heckenenden bestimmen (kein anderes Heckenstück endet innerhalb 0,35 m) – für die Rundung in heckeBauen
    for (const s of zaeune.seg) { if (s.art !== ZA_HECKE) continue; let m = 3; for (const [bit, x, z] of [[1, s.x0, s.z0], [2, s.x1, s.z1]]) for (const o of zaeune.bei(x, z) ?? []) { const q = zaeune.seg[o]; if (q === s || q.art !== ZA_HECKE) continue; if (Math.hypot(q.x0 - x, q.z0 - z) < 0.35 || Math.hypot(q.x1 - x, q.z1 - z) < 0.35) { m &= ~bit; break; } } s.frei = m; }
    // 24.12.: durchgehende Hecken – geht es am Ende fast gerade weiter, treffen sich beide Stücke in Höhe und Breite; die Halbkuppel im Inneren entfällt (halbe Dreiecke)
    zaeune.seg.forEach((s, k) => {
      if (s.art !== ZA_HECKE) return; s.naht = [-1, -1]; s.hEnde = [s.h, s.h];
      for (const [i, x, z] of [[0, s.x0, s.z0], [1, s.x1, s.z1]]) { let n = -1, viele = 0; for (const o of zaeune.bei(x, z) ?? []) { const q = zaeune.seg[o]; if (o === k || q.art !== ZA_HECKE || Math.min(Math.hypot(q.x0 - x, q.z0 - z), Math.hypot(q.x1 - x, q.z1 - z)) > 0.12) continue; viele++; if (Math.abs(q.dx * s.dx + q.dz * s.dz) / Math.sqrt(q.l2 * s.l2) > 0.94) n = o; } if (viele === 1 && n >= 0) { s.naht[i] = n; s.hEnde[i] = (s.h + zaeune.seg[n].h) / 2; } }
    });
    this.arten = zaunArten(zaeune.seg, ringe);   // Unterart je Stück, einmal vorab (gemeinsam/zaunarten.mjs)
    this.scene = scene; this.zaeune = zaeune; this.gelaende = gelaende; this.sparsam = sparsam; this.weit = sparsam ? 80 : 150;
    toreOrdnen(zaeune); const sp = sportMaterialien();
    this.mats = [...materialien(), sp.maschen, sp.netz, sp.gruen, sp.hell, zaeune.seg.some(s => s.sub >= 20) ? krimZaunStoff() : null];   // 11–14 Sportplätze (client/sportdinge.mjs), 15 Kertsch (client/krimzaun.mjs)
    this.mats[5] = sp.garten; if (this.mats[15]) sp.garten.color.set(0x6f675c);   // Kertsch: verzinkt und angerostet statt grün
    this.mats[2] = teileMaterial(!sparsam); for (const [k, m] of mauernOrdnen(zaeune.seg)) zaeune.seg[k].mauer = m;
    this.felder = new Map(); this.da = new Map(); this.version = zaeune.version; this.stand = Uint8Array.from(zaeune.weg);
    zaeune.seg.forEach((s, k) => { const c = Math.floor((s.x0 + s.x1) / 2 / FELD) + ':' + Math.floor((s.z0 + s.z1) / 2 / FELD); (this.felder.get(c) ?? this.felder.set(c, []).get(c)).push(k); });
    this.feldVon = new Map(); for (const [c, l] of this.felder) for (const k of l) this.feldVon.set(k, c);
  }
  bauen(c) {
    const baue = Array.from({ length: 16 }, () => new Bau()), pfosten = new Set(), ziel = { [ZU_STAB]: 6, [ZU_JAEGER]: 7, [ZU_BAU]: 8 }, sport = { holz: baue[3], maschen: baue[11], netz: baue[12], gruen: baue[13], hell: baue[14] };
    for (const k of this.felder.get(c)) {
      const s = this.zaeune.seg[k], za = s.art === ZA_ZAUN ? this.arten[k] : ZU_LATTEN;
      const y0 = this.gelaende.terrainAn(s.x0, s.z0), y1 = this.gelaende.terrainAn(s.x1, s.z1);
      if (this.zaeune.weg[k] === LOCH && s.art === ZA_ZAUN) {   // 25.12. aufgesprengt (client/zaunloch.mjs)
        const offen = offeneEnden(this.zaeune, k), boden = (x, z) => this.gelaende.terrainAn(x, z); if (s.sub >= 20) { lochKrim(baue[15], s, k, y0, y1, boden, offen); continue; }
        const hoch = s.sub === ZS.HOCH, M = hoch || za === ZU_MASCHEN; lochZaun({ blatt: hoch ? baue[11] : M ? baue[5] : baue[za !== ZU_LATTEN ? ziel[za] : 0], holz: baue[3], hell: hoch ? baue[13] : baue[14] }, za === ZU_JAEGER ? { ...s, h: Math.min(s.h, JAEGER_HOEHE) } : s, k, y0, y1, boden, { art: M ? 'maschen' : za === ZU_LATTEN ? 'latten' : za === ZU_JAEGER ? 'jaeger' : 'matte', P0: PERIODE[za] ?? 1, offen }); continue;
      }
      if (s.sub >= 20) { stueckKrim(baue[15], s, k, y0, y1, !!this.zaeune.weg[k]); continue; }
      if (s.durch) { stueckSport(sport, s, k, y0, y1, !!this.zaeune.weg[k]); continue; }
      if (za === ZU_BAU && zufall(k + 7) < 0.08 && !this.zaeune.weg[k]) schildTafel(baue[10], s, (y0 + y1) / 2);
      if (za === ZU_MASCHEN) { gartenMaschen({ garten: baue[5], hell: baue[14] }, s, k, y0, y1, !!this.zaeune.weg[k], pfosten); continue; }
      stueck(baue[za !== ZU_LATTEN ? ziel[za] : s.art], s, k, y0, y1, !!this.zaeune.weg[k], this.sparsam, baue[3], baue[4], za, this.zaeune.weg);
    }
    const netze = baue.map((b, a) => b.i.length ? b.netz(this.mats[a]) : null).filter(Boolean);
    for (const m of netze) { if (m.material === this.mats[2] || m.material === this.mats[15]) m.castShadow = !this.sparsam; verschneit(m.material, { seite: 0.4 }); this.scene.add(m); }
    this.da.set(c, netze);
  }
  abbauen(c) { for (const m of this.da.get(c) ?? []) { this.scene.remove(m); m.geometry.dispose(); } this.da.delete(c); }
  aktualisieren(x, z) {
    if (this.version !== this.zaeune.version) {   // etwas ist umgefallen (oder wieder aufgestellt): die Felder neu bauen
      this.version = this.zaeune.version; const alt = new Set();
      for (let k = 0; k < this.stand.length; k++) if (this.stand[k] !== this.zaeune.weg[k]) { this.stand[k] = this.zaeune.weg[k]; alt.add(this.feldVon.get(k)); for (const o of this.zaeune.seg[k].naht ?? []) if (o >= 0) alt.add(this.feldVon.get(o)); for (const e of this.zaeune.seg[k].mauer?.enden ?? []) for (const [, j] of e.nb) alt.add(this.feldVon.get(j)); }   // Mauer und Hecke: Nachbarn bekommen ein offenes Ende
      for (const c of alt) if (this.da.has(c)) { this.abbauen(c); this.bauen(c); }
    }
    const weit = (c, rand) => { const [i, j] = c.split(':').map(Number), dx = Math.max(i * FELD - x, 0, x - (i + 1) * FELD), dz = Math.max(j * FELD - z, 0, z - (j + 1) * FELD); return Math.hypot(dx, dz) > this.weit + rand; };
    for (const c of this.da.keys()) if (weit(c, 25)) this.abbauen(c);
    let beste = null, nah = Infinity;
    const r = Math.ceil(this.weit / FELD), ci = Math.floor(x / FELD), cj = Math.floor(z / FELD);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const c = i + ':' + j; if (this.da.has(c) || !this.felder.has(c) || weit(c, 0)) continue;
      const d = Math.hypot((i + 0.5) * FELD - x, (j + 0.5) * FELD - z); if (d < nah) { nah = d; beste = c; }
    }
    if (beste) this.bauen(beste);
  }
}
