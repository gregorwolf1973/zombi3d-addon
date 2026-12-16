// Gartenzäune, Hecken und Mauern zeichnen (0.66.0, Daten und Kollision: gemeinsam/zaeune.mjs). Nur die Umgebung: je 60-m-Feld ein Netz je Art,
// gebaut wenn man näher kommt (höchstens eines je Bild), abgebaut wenn man weg ist. Umgefahrene Stücke liegen flach. Bilder selbst gezeichnet.
import * as THREE from 'three';
import { ZA_ZAUN, ZA_HECKE, HALB } from '../gemeinsam/zaeune.mjs';
import { ULTRA } from './ultra.mjs';
import { BS } from '../gemeinsam/baustelle.mjs';
import { zaunArten, ZU_LATTEN, ZU_MASCHEN, ZU_STAB, ZU_JAEGER, ZU_BAU, JAEGER_HOEHE } from '../gemeinsam/zaunarten.mjs';

const FELD = 60;
const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };

function bild(w, h, malen) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; let s = 5; malen(c.getContext('2d'), () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function materialien() {
  const zaun = bild(128, 128, (g, r) => {   // 1 m Lattenzaun: sechs Latten, zwei Querriegel, dazwischen durchsichtig
    for (const y of [38, 96]) { g.fillStyle = '#5d4630'; g.fillRect(0, y, 128, 9); }
    for (let i = 0; i < 6; i++) {
      const x = 4 + i * 21.3, ton = 118 + r() * 34;
      g.fillStyle = `rgb(${ton},${ton * 0.76},${ton * 0.52})`; g.beginPath(); g.moveTo(x, 128); g.lineTo(x, 12); g.lineTo(x + 6.5, 2); g.lineTo(x + 13, 12); g.lineTo(x + 13, 128); g.fill();
      g.fillStyle = 'rgba(40,25,10,.35)'; g.fillRect(x + 9, 12, 4, 116); for (const y of [42, 100]) { g.fillStyle = '#2f2a24'; g.fillRect(x + 5, y, 3, 3); }
    }
  });
  const maschen = bild(640, 280, g => {   // Unterart Maschendraht: 2,5 m × 1,1 m, Pfosten am Rand (alle 2,5 m), Spanndraht oben und unten, Rautengeflecht, sonst durchsichtig
    g.strokeStyle = '#3f7a35'; g.lineWidth = 3;
    for (let x = -280; x < 640; x += 28) { g.beginPath(); g.moveTo(x, 280); g.lineTo(x + 280, 0); g.stroke(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 280, 280); g.stroke(); }
    g.fillStyle = '#2f5a2a'; g.fillRect(0, 5, 640, 7); g.fillRect(0, 268, 640, 5);
    g.fillStyle = '#7d8a80'; g.fillRect(0, 0, 9, 280); g.fillRect(631, 0, 9, 280); g.fillStyle = '#5a665d'; g.fillRect(6, 0, 3, 280); g.fillRect(631, 0, 3, 280);
  });
  const stab = bild(640, 280, g => {   // Unterart Stabmatte: anthrazit, senkrechte Stäbe alle 5 cm, drei Doppeldrähte, Pfosten am Rand
    g.fillStyle = '#34383d'; for (let x = 14; x < 626; x += 13) g.fillRect(x, 0, 4, 280);
    for (const y of [10, 136, 262]) { g.fillStyle = '#2b2e32'; g.fillRect(0, y, 640, 4); g.fillRect(0, y + 8, 640, 4); }
    g.fillStyle = '#41464c'; g.fillRect(0, 0, 14, 280); g.fillRect(626, 0, 14, 280); g.fillStyle = '#23262a'; g.fillRect(0, 0, 14, 8); g.fillRect(626, 0, 14, 8); g.fillRect(12, 0, 2, 280);
  });
  const jaeger = bild(512, 256, (g, r) => {   // Unterart Jägerzaun: 2 m × 1 m, runde Pfosten am Rand, zwei Riegel, gekreuzte Latten dazwischen
    const lat = (x0, y0, x1, y1) => { const ton = 120 + r() * 30; g.strokeStyle = `rgb(${ton},${ton * 0.78},${ton * 0.52})`; g.lineWidth = 11; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    for (let x = 20; x < 492; x += 80) { lat(x, 245, x + 60, 25); lat(x + 60, 245, x, 25); }
    for (const y of [70, 170]) { g.fillStyle = '#6b5236'; g.fillRect(0, y, 512, 15); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y + 12, 512, 3); }
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 18, 256); g.fillRect(494, 0, 18, 256); g.fillStyle = '#4e3a24'; g.fillRect(14, 0, 4, 256);
  });
  const blatt = bild(256, 256, (g, r) => {   // 0.84.3 dicht belaubte Schnittfläche: viele kleine Blätter, dunkle Lücken dazwischen
    g.fillStyle = '#26401f'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = r() * 256, y = r() * 256, hell = r(); g.fillStyle = `rgb(${40 + hell * 78},${78 + hell * 108},${28 + hell * 42})`;
      const lx = 3 + r() * 4, ly = 1.6 + r() * 2, w = r() * 3.14;
      for (const [ox, oy] of [[0, 0], [-256, 0], [0, -256], [-256, -256]]) { g.beginPath(); g.ellipse(x + ox, y + oy, lx, ly, w, 0, 6.29); g.fill(); }
    }
  });
  const stein = bild(128, 128, (g, r) => {
    g.fillStyle = '#8f8b83'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 22) for (let x = (y / 22) % 2 * -20; x < 128; x += 40) { const v = 140 + r() * 45; g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.9})`; g.fillRect(x + 2, y + 2, 36, 18); }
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
    g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 22px "DejaVu Sans", Arial, sans-serif'; g.fillText('BAUSTELLE', 75, 32);
    g.font = 'bold 14px "DejaVu Sans", Arial, sans-serif'; g.fillText('Betreten verboten!', 75, 56); g.font = '12px "DejaVu Sans", Arial, sans-serif'; g.fillText('Eltern haften für', 75, 76); g.fillText('ihre Kinder', 75, 90);
    g.fillStyle = '#8d9092'; g.fillRect(150, 0, 150, 100); g.strokeStyle = '#6f7274'; g.lineWidth = 6; g.strokeRect(153, 3, 144, 94);
  });
  schildBild.wrapS = schildBild.wrapT = THREE.ClampToEdgeWrapping;
  const bauzaun = bild(448, 256, bauzaunMalen);
  const laubTon = ULTRA ? new THREE.Color(0.86, 0.66, 0.78) : new THREE.Color(1, 1, 1);   // 16.12. unter der Filmkurve von „Ultra“ leuchtete das Heckengrün giftig
  return [
    new THREE.MeshLambertMaterial({ map: zaun, alphaTest: 0.5, side: THREE.DoubleSide }),
    new THREE.MeshLambertMaterial({ map: blatt, color: laubTon, vertexColors: true }),
    new THREE.MeshLambertMaterial({ map: stein }),
    new THREE.MeshLambertMaterial({ color: 0x6e5236, vertexColors: true }),   // 0.83.0 Pfosten und Riegel der Zäune
    new THREE.MeshLambertMaterial({ map: rand, color: laubTon, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true }),   // 0.83.0 Blattrand der Hecken
    new THREE.MeshLambertMaterial({ map: maschen, alphaTest: 0.5, side: THREE.DoubleSide }), new THREE.MeshLambertMaterial({ map: stab, alphaTest: 0.5, side: THREE.DoubleSide }),   // 5 Maschendraht, 6 Stabmatte
    new THREE.MeshLambertMaterial({ map: jaeger, alphaTest: 0.5, side: THREE.DoubleSide }),   // 7 Jägerzaun
    new THREE.MeshLambertMaterial({ map: bauzaun, alphaTest: 0.2, side: THREE.DoubleSide }), null,   // 8 Bauzaun (alphaTest 0,2: feines Gitter verschwindet sonst ab ~10 m), 9 frei
    new THREE.MeshLambertMaterial({ map: schildBild }),   // 10 Warnschild am Bauzaun (einseitig: vorn lesbar, hinten grau)
  ];
}

// Netz aus Vierecken: Ecken gegen den Uhrzeigersinn von außen gesehen
class Bau {
  constructor() { this.p = []; this.uv = []; this.f = []; this.i = []; }
  viereck(e, uv, hell = [1, 1, 1, 1]) {
    const n = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(...e[k]); this.uv.push(...uv[k]); this.f.push(hell[k], hell[k], hell[k]); }
    this.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  netz(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (mat.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.f, 3));
    g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; return m;
  }
}

const PERIODE = { [ZU_MASCHEN]: 2.5, [ZU_STAB]: 2.5, [ZU_JAEGER]: 2, [ZU_BAU]: 3.5 };   // m je Bildbreite der Unterarten; ein Pfosten am Anfang jedes Stücks (Stücke ≤ 2,5 m)
function stueck(bau, s, k, y0, y1, liegt, schlicht, holz, rand, za = ZU_LATTEN) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, qx = -uz, qz = ux, u0 = zufall(k), u1 = u0 + l;
  const ecke = (ende, quer, h) => [(ende ? s.x1 : s.x0) + qx * quer, (ende ? y1 : y0) + h, (ende ? s.z1 : s.z0) + qz * quer];
  if (s.art === ZA_ZAUN && za !== ZU_LATTEN) {   // Unterarten ohne Balkennetz: ein Viereck mit Bild (Pfosten im Bild), glatt entlang der Linie
    const P = PERIODE[za], h = za === ZU_JAEGER ? Math.min(s.h, JAEGER_HOEHE) : s.h, ub = l / P;
    if (liegt) { const w = zufall(k + 3) < 0.5 ? 1 : -1; bau.viereck([ecke(0, 0, 0.04), ecke(1, 0, 0.04), ecke(1, w * h, 0.09), ecke(0, w * h, 0.09)], [[0, 0], [ub, 0], [ub, 1], [0, 1]]); return; }
    bau.viereck([ecke(0, 0, -0.04), ecke(1, 0, -0.04), ecke(1, 0, h), ecke(0, 0, h)], [[0, 0], [ub, 0], [ub, 1], [0, 1]]); return;
  }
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
  if (s.art === ZA_HECKE) { heckeBauen(bau, s, k, y0, y1, l, ux, uz, qx, qz, u0, rand, schlicht); return; }
  const hecke = s.art === ZA_HECKE, b = HALB[s.art] * (hecke ? 0.85 + zufall(k + 1) * 0.3 : 1), h = s.h * (hecke ? 0.93 + zufall(k + 2) * 0.14 : 1), oben = b * (hecke ? 0.75 : 1);
  const v = [0.55, 0.55, 1, 1];
  for (const w of [1, -1]) {
    const e = [ecke(0, w * b, -0.1), ecke(1, w * b, -0.1), ecke(1, w * oben, h), ecke(0, w * oben, h)], uv = [[u0, 0], [u1, 0], [u1, h], [u0, h]];
    if (w > 0) bau.viereck([e[1], e[0], e[3], e[2]], [uv[1], uv[0], uv[3], uv[2]], v); else bau.viereck(e, uv, v);
  }
  bau.viereck([ecke(0, -oben, h), ecke(1, -oben, h), ecke(1, oben, h), ecke(0, oben, h)].reverse(), [[u0, 0], [u1, 0], [u1, oben * 2], [u0, oben * 2]]);
  if (schlicht) return;
  const kappe = (ende, dreh) => {
    const e = [ecke(ende, -b, -0.1), ecke(ende, b, -0.1), ecke(ende, oben, h), ecke(ende, -oben, h)], uv = [[0, 0], [b * 2, 0], [b * 2, h], [0, h]];
    if (dreh) bau.viereck([e[1], e[0], e[3], e[2]], [uv[1], uv[0], uv[3], uv[2]], v); else bau.viereck(e, uv, v);
  };
  kappe(0, false); kappe(1, true);
}

// Quader entlang des Stücks von Anteil a bis b, Höhe ya–yb über dem Boden, halbe Breite quer bq und längs bl (Pfosten), q = Versatz quer
function balken(bau, s, a, b, y0, y1, ya, yb, bq, bl, hell = 1, q = 0) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, qx = -uz, qz = ux;
  const p = (t, sl, sq, h) => { const tt = Math.max(0, Math.min(1, t)); return [s.x0 + s.dx * tt + ux * sl + qx * (q + sq), y0 + (y1 - y0) * tt + h, s.z0 + s.dz * tt + uz * sl + qz * (q + sq)]; };
  const la = a === b ? -bl : 0, lb = a === b ? bl : 0, v = [0.75 * hell, 0.75 * hell, hell, hell], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const sq of [bq, -bq]) { const e = [p(a, la, sq, ya), p(b, lb, sq, ya), p(b, lb, sq, yb), p(a, la, sq, yb)]; bau.viereck(sq > 0 ? e : [e[1], e[0], e[3], e[2]], uv, v); }
  for (const [t, sl, ende] of [[a, la, false], [b, lb, true]]) { const e = [p(t, sl, -bq, ya), p(t, sl, bq, ya), p(t, sl, bq, yb), p(t, sl, -bq, yb)]; bau.viereck(ende ? e : [e[1], e[0], e[3], e[2]], uv, v); }
  bau.viereck([p(a, la, -bq, yb), p(a, la, bq, yb), p(b, lb, bq, yb), p(b, lb, -bq, yb)].reverse(), uv, [hell, hell, hell, hell]);
}
// 0.83.0 Hecke als Körper: rundes Profil (Seiten, gewölbte Krone), Ränder wellig aus einem Rauschen über den Weltort – Nachbarstücke passen aneinander;
// beide Enden geschlossen. Unten dunkler (Schatten im Inneren).
const PROFIL = [[-0.9, -0.1], [-0.96, 0.3], [-0.95, 0.62], [-0.86, 0.85], [-0.55, 0.96], [0, 0.98], [0.55, 0.96], [0.86, 0.85], [0.95, 0.62], [0.96, 0.3], [0.9, -0.1]];
const rauschen = (x, z, y) => Math.sin(x * 2.1 + z * 0.7 + y * 1.3) * 0.5 + Math.sin(x * 0.9 - z * 2.6 + y * 2.9) * 0.3 + Math.sin((x + z) * 4.7 + y * 5.3) * 0.2;
function heckeBauen(bau, s, k, y0, y1, l, ux, uz, qx, qz, u0, rand, sparsam = false) {   // sparsam (Tablet): ein Büschel je Profilpunkt und Meter, dafür größer
  const b = HALB[ZA_HECKE] * (0.9 + zufall(k + 1) * 0.2), h = s.h, n = Math.max(1, Math.ceil(l / 0.5)), m = PROFIL.length;
  // 0.99.152 Gregor 11.12. (Paket L4): freie Heckenenden (kein Nachbarstück) laufen in einer Viertelellipse auf 70 % der Höhe aus – zusammen mit der Halbkuppel
  // wirkt das Ende gerundet statt abgeschnitten; im Heckenlauf (s.frei = 0) bleibt die Höhe
  const ENDE = 1.1, ende = t => { const f = (s.frei & 1 ? Math.min(1, t * l / ENDE) : 1) * (s.frei & 2 ? Math.min(1, (1 - t) * l / ENDE) : 1); return 0.7 + 0.3 * Math.sqrt(Math.max(0, 1 - (1 - f) ** 2)); };
  const punkt = (i, j) => {
    const t = i / n, [pq, ph] = PROFIL[j], x = s.x0 + s.dx * t, z = s.z0 + s.dz * t, y = ph * h * ende(t);
    const r = rauschen(x, z, y), aus = 1 + r * 0.18, hoch = ph > 0.9 ? r * 0.08 * h : 0;   // Seiten beulen, Krone wellt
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
    for (let i = 0; i < n; i += sparsam ? 2 : 1) for (let j = 3; j <= m - 4; j++) {
      if (z(i, j) > 0.62) continue;
      const t = (i + z(i, j * 5)) / n, [pq, ph] = PROFIL[j], p0 = punkt(Math.min(n, t * n), j);
      let nq = pq * b * 0.7, ny = (ph - 0.3) * h + 1.1; const nl = Math.hypot(nq, ny) || 1; nq /= nl; ny /= nl;
      const kipp = (z(i, j * 7 + 3) - 0.5) * 0.8, nx = qx * nq + ux * kipp * 0.5, nz = qz * nq + uz * kipp * 0.5;
      const L = Math.hypot(nx, ny, nz), N = [nx / L, ny / L, nz / L], raus = 0.02 + z(i, j * 13) * 0.05;   // 0.99.152 Paket L4: Blätter liegen auf der Krone auf statt schwarz über sie hinauszuragen
      const c = [p0[0] + N[0] * raus, p0[1] + N[1] * raus, p0[2] + N[2] * raus];
      const A0 = Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let T1 = [A0[1] * N[2] - A0[2] * N[1], A0[2] * N[0] - A0[0] * N[2], A0[0] * N[1] - A0[1] * N[0]]; const t1l = Math.hypot(...T1); T1 = T1.map(v => v / t1l);
      const T2 = [N[1] * T1[2] - N[2] * T1[1], N[2] * T1[0] - N[0] * T1[2], N[0] * T1[1] - N[1] * T1[0]];
      const w = z(i, j * 19) * 6.283, cw = Math.cos(w), sw = Math.sin(w), g = (0.22 + z(i, j * 23) * 0.12) * (sparsam ? 1.4 : 1);
      const ax = T1.map((v, q) => (v * cw + T2[q] * sw) * g), ay = T1.map((v, q) => (-v * sw + T2[q] * cw) * g);
      const ecke = (fa, fb) => [c[0] + ax[0] * fa + ay[0] * fb, c[1] + ax[1] * fa + ay[1] * fb, c[2] + ax[2] * fa + ay[2] * fb];
      const ton = 0.95 + z(i, j * 29) * 0.25;
      rand.viereck([ecke(-1, -1), ecke(1, -1), ecke(1, 1), ecke(-1, 1)], [[0, 0], [1, 0], [1, 1], [0, 1]], [ton, ton, ton * 1.05, ton * 1.05]);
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
    this.arten = zaunArten(zaeune.seg, ringe);   // Unterart je Stück, einmal vorab (gemeinsam/zaunarten.mjs)
    this.scene = scene; this.zaeune = zaeune; this.gelaende = gelaende; this.sparsam = sparsam; this.weit = sparsam ? 80 : 150;
    this.mats = materialien(); this.felder = new Map(); this.da = new Map(); this.version = zaeune.version; this.stand = Uint8Array.from(zaeune.weg);
    zaeune.seg.forEach((s, k) => { const c = Math.floor((s.x0 + s.x1) / 2 / FELD) + ':' + Math.floor((s.z0 + s.z1) / 2 / FELD); (this.felder.get(c) ?? this.felder.set(c, []).get(c)).push(k); });
    this.feldVon = new Map(); for (const [c, l] of this.felder) for (const k of l) this.feldVon.set(k, c);
  }
  bauen(c) {
    const baue = Array.from({ length: 11 }, () => new Bau()), ziel = { [ZU_MASCHEN]: 5, [ZU_STAB]: 6, [ZU_JAEGER]: 7, [ZU_BAU]: 8 };
    for (const k of this.felder.get(c)) {
      const s = this.zaeune.seg[k], za = s.art === ZA_ZAUN ? this.arten[k] : ZU_LATTEN;
      const y0 = this.gelaende.terrainAn(s.x0, s.z0), y1 = this.gelaende.terrainAn(s.x1, s.z1);
      if (za === ZU_BAU && zufall(k + 7) < 0.08 && !this.zaeune.weg[k]) schildTafel(baue[10], s, (y0 + y1) / 2);
      stueck(baue[za !== ZU_LATTEN ? ziel[za] : s.art], s, k, y0, y1, !!this.zaeune.weg[k], this.sparsam, baue[3], baue[4], za);
    }
    const netze = baue.map((b, a) => b.i.length ? b.netz(this.mats[a]) : null).filter(Boolean);
    for (const m of netze) this.scene.add(m);
    this.da.set(c, netze);
  }
  abbauen(c) { for (const m of this.da.get(c) ?? []) { this.scene.remove(m); m.geometry.dispose(); } this.da.delete(c); }
  aktualisieren(x, z) {
    if (this.version !== this.zaeune.version) {   // etwas ist umgefallen (oder wieder aufgestellt): die Felder neu bauen
      this.version = this.zaeune.version; const alt = new Set();
      for (let k = 0; k < this.stand.length; k++) if (this.stand[k] !== this.zaeune.weg[k]) { this.stand[k] = this.zaeune.weg[k]; alt.add(this.feldVon.get(k)); }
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
