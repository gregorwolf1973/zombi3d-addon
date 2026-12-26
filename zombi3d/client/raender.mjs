// Ränder der Karte (0.39.0): sichtbare Zäune, Hecken, Lärmschutzwände, Geländer und Quarantänesperren entlang der Grenze (gemeinsam/grenze.mjs, welt/grenze.json) – statt der
// früheren unsichtbaren Wand. Alles passt zur Kollision: Kanten haben dieselbe Dicke wie in KANTEN, Wracks, Lkw, Gitter, Schilder und Masten sind die Kästen der Kollision.
// Je Weltkachel (KachelPlan, Ebene `raender`) ein bis drei Netze mit EINEM Bildatlas (selbst gezeichnet, ohne Dateien) plus – falls Fahrzeuge der Sperren in der Kachel
// stehen – deren Modelle (Wracks, Lieferwagen) als Instanzen. Nachts leuchten Warnleuchten (blinken) und Flutlichtmasten (Lichtfleck am Boden).
// Keine Schatten geworfen (billig); Leuchten und Lichtflecke sind ungeleuchtete Materialien und kosten keine echten Lichter.
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { KANTEN } from '../gemeinsam/grenze.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { teile, laden, instanzen } from './weltobjekte.mjs';
import { texturieren, FELD } from './sperrbild.mjs';
import { DRAHT } from '../gemeinsam/draht.mjs';
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

const SPALTEN = 8, ZEILEN = 4, Z = 128;   // Atlas: 8 × 4 Zellen zu 128 Bildpunkten
const ZELLEN = ['draht', 'zaunSicht', 'bau', 'hecke', 'laerm', 'beton', 'holz', 'metall', 'schild', 'rolle', 'gitter', 'warn', 'fleck', 'wegschild', 'sand', 'sand2', 'sand3'];
const STUECK = { zaun: 2.5, bauzaun: 3.2, hecke: 2.5, laerm: 4, gelaender: 2, beton: 3 };   // Nennlänge eines Stücks (m)
const WRACK_DATEIEN = ['wrack_1', 'wrack_2'];
const SPERR_SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

// ---- Bildatlas ----
function atlasZeichnen() {
  const c = document.createElement('canvas'); c.width = SPALTEN * Z; c.height = ZEILEN * Z; const g = c.getContext('2d');
  const zelle = (name, malen) => { const i = ZELLEN.indexOf(name), x = (i % SPALTEN) * Z, y = Math.floor(i / SPALTEN) * Z; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, Z, Z); g.clip(); malen(g); g.restore(); };
  let s = 7; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const rauschen = (basis, streu, n, groesse = 3) => { g.fillStyle = basis; g.fillRect(0, 0, Z, Z); for (let i = 0; i < n; i++) { const v = (r() - 0.5) * streu; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`; g.fillRect(r() * Z, r() * Z, groesse * (0.5 + r()), groesse * (0.5 + r())); } };
  zelle('draht', g => { g.strokeStyle = '#8b9096'; g.lineWidth = 3; for (let x = 6; x < Z; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Z); g.stroke(); } for (let y = 8; y < Z; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(Z, y); g.stroke(); g.beginPath(); g.moveTo(0, y + 5); g.lineTo(Z, y + 5); g.stroke(); } });
  zelle('zaunSicht', g => {   // unten Sichtschutzstreifen, oben Gitter
    g.fillStyle = '#4c7a49'; g.fillRect(0, 34, Z, Z - 34);
    for (let x = 0; x < Z; x += 8) { g.fillStyle = x % 16 ? '#3f6a3c' : '#5a8a55'; g.fillRect(x, 34, 7, Z - 34); }
    g.fillStyle = '#9aa0a5'; g.fillRect(0, 34, Z, 4); g.fillRect(0, Z - 4, Z, 4);
    g.strokeStyle = '#8b9096'; g.lineWidth = 3; for (let x = 6; x < Z; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 36); g.stroke(); } for (const y of [4, 16, 28]) { g.beginPath(); g.moveTo(0, y); g.lineTo(Z, y); g.stroke(); }
  });
  zelle('bau', g => {   // Bauzaunfeld: Metallrahmen, dunkles Sichtschutznetz
    g.fillStyle = '#2f3f37'; g.fillRect(0, 0, Z, Z); g.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 0; y < Z; y += 4) for (let x = (y / 4) % 2 * 2; x < Z; x += 4) g.fillRect(x, y, 2, 2);
    g.strokeStyle = '#a7adb2'; g.lineWidth = 7; g.strokeRect(3.5, 3.5, Z - 7, Z - 7); g.lineWidth = 4; g.beginPath(); g.moveTo(3, 3); g.lineTo(Z - 3, Z - 3); g.moveTo(Z - 3, 3); g.lineTo(3, Z - 3); g.stroke();
    g.fillStyle = '#d0432b'; g.fillRect(14, 54, Z - 28, 20); g.fillStyle = '#f2f2f0'; for (let x = 14; x < Z - 14; x += 28) g.fillRect(x, 54, 14, 20);   // Warnband
  });
  zelle('hecke', g => { rauschen('#35592f', 120, 700, 5); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${40 + r() * 40},${90 + r() * 70},${35 + r() * 30},.8)`; g.beginPath(); g.ellipse(r() * Z, r() * Z, 4 + r() * 6, 3 + r() * 4, r() * 3, 0, 7); g.fill(); } });
  zelle('laerm', g => { rauschen('#b4b3ac', 60, 400, 4); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, 3, Z); g.fillRect(Z - 3, 0, 3, Z); for (const y of [Z * 0.25, Z * 0.5, Z * 0.75]) g.fillRect(0, y, Z, 2); g.fillStyle = 'rgba(60,80,50,.25)'; g.fillRect(0, Z - 24, Z, 24); });
  zelle('beton', g => { rauschen('#b5b3ac', 90, 500, 4); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Z * 0.5, Z, 3); g.fillStyle = '#d14a2f'; g.fillRect(0, 8, Z, 16); g.fillStyle = '#f2f2ee'; for (let x = 0; x < Z; x += 32) g.fillRect(x, 8, 16, 16); });
  zelle('holz', g => { rauschen('#8a6a46', 70, 300, 3); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < Z; y += 32) g.fillRect(0, y, Z, 2); });
  zelle('metall', g => { rauschen('#5a6066', 50, 200, 3); });
  zelle('schild', g => {   // Warnschild ohne Wappen und Zeichen: nur Schrift
    g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, Z, Z); g.fillStyle = '#c4271c'; g.fillRect(5, 5, Z - 10, 30); g.fillRect(5, Z - 35, Z - 10, 30);
    g.strokeStyle = '#c4271c'; g.lineWidth = 5; g.strokeRect(5, 5, Z - 10, Z - 10);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `700 17px ${SPERR_SCHRIFT}`; g.fillText(ws('SPERRGEBIET'), Z / 2, 21);
    g.fillStyle = '#222'; g.font = `700 21px ${SPERR_SCHRIFT}`; g.fillText(ws('QUARANTÄNE'), Z / 2, 62); g.font = `600 12px ${SPERR_SCHRIFT}`; g.fillText(ws('Betreten verboten'), Z / 2, 86);
    g.fillStyle = '#fff'; g.font = `700 14px ${SPERR_SCHRIFT}`; g.fillText(ws('KEIN DURCHGANG'), Z / 2, Z - 20);
  });
  zelle('rolle', g => { g.strokeStyle = '#a9aeb3'; g.lineWidth = 3; for (let x = -20; x < Z + 20; x += 16) { g.beginPath(); g.ellipse(x + 8, Z / 2, 22, Z * 0.42, 0, 0, 7); g.stroke(); } g.lineWidth = 1.5; for (let x = 0; x < Z; x += 6) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x + 3, 24); g.moveTo(x, Z - 10); g.lineTo(x + 3, Z - 24); g.stroke(); } });
  zelle('gitter', g => { g.strokeStyle = '#d6d8da'; g.lineWidth = 5; g.strokeRect(4, 4, Z - 8, Z - 8); for (let y = 10; y < Z - 4; y += 18) { g.fillStyle = '#d73b2a'; for (let x = 6; x < Z - 6; x += 28) g.fillRect(x, y, 14, 9); g.fillStyle = '#f4f4f0'; for (let x = 20; x < Z - 6; x += 28) g.fillRect(x, y, 14, 9); } g.strokeStyle = '#aaa'; g.lineWidth = 3; for (let x = 12; x < Z; x += 14) { g.beginPath(); g.moveTo(x, 4); g.lineTo(x, Z - 4); g.stroke(); } });
  zelle('warn', g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, Z, Z); });
  zelle('fleck', g => { const gr = g.createRadialGradient(Z / 2, Z / 2, 2, Z / 2, Z / 2, Z / 2); gr.addColorStop(0, 'rgba(255,248,224,1)'); gr.addColorStop(0.35, 'rgba(255,240,200,.55)'); gr.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, Z, Z); });
  zelle('wegschild', g => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, Z, Z); g.fillStyle = '#c4271c'; g.fillRect(0, 0, Z, 28); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 15px ${SPERR_SCHRIFT}`; g.fillText(ws('SPERRGEBIET'), Z / 2, 15); g.fillStyle = '#222'; g.font = `700 18px ${SPERR_SCHRIFT}`; g.fillText(ws('QUARANTÄNE'), Z / 2, 66); });
  for (const [name, ton] of [['sand', '#a58f63'], ['sand2', '#8f7d55'], ['sand3', '#b59f74']]) zelle(name, g => {   // Jutesack: Gewebe, Naht längs, Abnäher an den Enden, unten schattig
    rauschen(ton, 55, 520, 3);
    g.lineWidth = 1; for (let p = 2; p < Z; p += 5) { g.strokeStyle = 'rgba(70,52,24,.17)'; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, Z); g.stroke(); g.strokeStyle = 'rgba(255,240,200,.10)'; g.beginPath(); g.moveTo(0, p); g.lineTo(Z, p); g.stroke(); }
    g.strokeStyle = 'rgba(55,40,18,.6)'; g.lineWidth = 2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(8, Z * 0.5); g.lineTo(Z - 8, Z * 0.5); g.stroke(); g.setLineDash([]);
    for (const x of [10, Z - 10]) { g.lineWidth = 3; g.strokeStyle = 'rgba(55,40,18,.45)'; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (x < Z / 2 ? 7 : -7), Z / 2, x, Z); g.stroke(); }
    const v = g.createLinearGradient(0, 0, 0, Z); v.addColorStop(0, 'rgba(40,28,10,.35)'); v.addColorStop(0.3, 'rgba(40,28,10,0)'); v.addColorStop(0.75, 'rgba(40,28,10,0)'); v.addColorStop(1, 'rgba(40,28,10,.35)'); g.fillStyle = v; g.fillRect(0, 0, Z, Z);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
const uvZelle = name => { const i = ZELLEN.indexOf(name), sp = i % SPALTEN, ze = Math.floor(i / SPALTEN), e = 2 / (SPALTEN * Z); return [sp / SPALTEN + e, 1 - (ze + 1) / ZEILEN + e * 2, (sp + 1) / SPALTEN - e, 1 - ze / ZEILEN - e * 2]; };

// ---- Netzsammler ----
// Sandsack: Stützstellen längs [Lage −1…1, Breiten-, Höhenanteil] und Teilung rundum
const SACK_LAENGS = [[-1, 0.04, 0.04], [-0.96, 0.7, 0.34], [-0.7, 0.97, 0.88], [-0.2, 1, 1], [0.3, 0.97, 0.9], [0.72, 0.98, 0.93], [0.96, 0.72, 0.36], [1, 0.04, 0.04]], SACK_RUND = 8;
// Sandsackwall: Lagen im Verband, oben schmaler; die oberste Reihe liegt unordentlich. a, b = halbe Länge und Breite wie die Kollision
export function sandwall(B, cx, y0, cz, a, b, yaw, r, nied = false) {   // nied: nur die unteren drei Lagen + oberste Reihe (≈ 0,6 m)
  const ux = Math.sin(yaw), uz = Math.cos(yaw), lage = 0.17, lang = 0.6;
  [[2, 0.5], [2, 0.5], [2, 0.46], [2, 0.38], [2, 0.34], [1, 0]].forEach(([reihen, ab], i) => {
    if (nied && i > 2 && i < 5) return;
    // 20.12. Gregor: „Die Enden der Sandsackhaufen so, dass immer der unterste Sack 1/3–1/2 Länge unter der darüberliegenden Reihe vorsteht – ein abgestuftes Ende, das stabil steht“
    const ih = nied && i === 5 ? 3 : i, stufe = Math.min(lang * 0.4, Math.max(0.05, (a - 0.35) / 5)), halb = a + 0.04 - ih * stufe, n = Math.max(1, Math.round(halb * 2 / lang) - (i % 2)), schritt = halb * 2 / (n + (i % 2)), oben = i === 5;
    for (let q = 0; q < reihen; q++) for (let j = 0; j < n; j++) {
      if (oben && r() < 0.12) continue;
      const v = -halb + schritt * (j + 0.5 + (i % 2) * 0.5) + (r() - 0.5) * 0.05, quer = (reihen === 2 ? (q ? 1 : -1) * ab * b : 0) + (r() - 0.5) * (oben ? 0.1 : 0.03);
      const breit = reihen === 2 ? b * (1.12 - i * 0.025) : b * 0.95, dreh = (r() - 0.5) * (oben ? 0.5 : 0.12);
      B.sack(cx + ux * v + uz * quer, y0 + 0.095 + ih * lage + (r() - 0.5) * 0.014, cz + uz * v - ux * quer, schritt * (1.04 + r() * 0.08), breit, 0.2 + r() * 0.025, yaw + dreh, ['sand', 'sand', 'sand2', 'sand3'][Math.floor(r() * 4)]);
    }
  });
}

class Bau {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  // Viereck a, b, c, d (im Kreis); u-Bereich [ua, ub] in Zellen-Anteilen (auch > 1: wiederholt sich NICHT, daher nur 0..1 benutzen)
  viereck(a, b, c, d, zelle, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    const [ua, va, ub, vb] = uvZelle(zelle), k = this.p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); }
    const U = f => ua + (ub - ua) * f, V = f => va + (vb - va) * f;
    this.uv.push(U(u0), V(v0), U(u1), V(v0), U(u1), V(v1), U(u0), V(v1)); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Quader um (cx, cz) mit Fuß y0, Höhe h, Länge l entlang yaw (blick-Winkel: sin = x, cos = z), Breite b
  kasten(cx, y0, cz, l, h, b, yaw, zelle) {
    const ux = Math.sin(yaw), uz = Math.cos(yaw), vx = uz, vz = -ux, E = (i, j, y) => [cx + ux * i * l / 2 + vx * j * b / 2, y0 + y * h, cz + uz * i * l / 2 + vz * j * b / 2];
    const a = E(-1, -1, 0), b2 = E(1, -1, 0), c = E(1, 1, 0), d = E(-1, 1, 0), a2 = E(-1, -1, 1), b3 = E(1, -1, 1), c2 = E(1, 1, 1), d2 = E(-1, 1, 1);
    this.viereck(a, b2, b3, a2, zelle); this.viereck(b2, c, c2, b3, zelle); this.viereck(c, d, d2, c2, zelle); this.viereck(d, a, a2, d2, zelle); this.viereck(a2, b3, c2, d2, zelle);
  }
  // gewölbter Sack: Mitte (cx, cy, cz), Länge l entlang yaw, Breite b, Höhe h; die Enden laufen platt zusammen
  sack(cx, cy, cz, l, b, h, yaw, zelle) {
    const [ua, va, ub, vb] = uvZelle(zelle), ux = Math.sin(yaw), uz = Math.cos(yaw), M = SACK_RUND, k0 = this.p.length / 3, pkt = [];
    SACK_LAENGS.forEach(([u, sb, sh]) => { for (let j = 0; j <= M; j++) {
      const w = j / M * Math.PI * 2 - Math.PI / 2, c = Math.cos(w), n = Math.sin(w), quer = Math.sign(c) * Math.abs(c) ** 0.65 * b / 2 * sb, hoch = Math.sign(n) * Math.abs(n) ** (n < 0 ? 0.35 : 0.75) * h / 2 * sh, v = u * l / 2;
      pkt.push([cx + ux * v + uz * quer, cy + hoch, cz + uz * v - ux * quer]);
    } });
    const R = M + 1, S = SACK_LAENGS.length, an = (i, j) => pkt[Math.max(0, Math.min(S - 1, i)) * R + ((j % M) + M) % M];
    for (let i = 0; i < S; i++) for (let j = 0; j <= M; j++) {
      const p = pkt[i * R + j]; this.p.push(p[0], p[1], p[2]);
      let n;
      if (i === 0 || i === S - 1) n = [ux * (i ? 1 : -1), 0, uz * (i ? 1 : -1)];
      else { const e = an(i + 1, j), f = an(i - 1, j), g = an(i, j + 1), d = an(i, j - 1), a = [e[0] - f[0], e[1] - f[1], e[2] - f[2]], q = [g[0] - d[0], g[1] - d[1], g[2] - d[2]]; n = [q[1] * a[2] - q[2] * a[1], q[2] * a[0] - q[0] * a[2], q[0] * a[1] - q[1] * a[0]]; if (n[0] * (p[0] - cx) + n[1] * (p[1] - cy) + n[2] * (p[2] - cz) < 0) n = n.map(x => -x); }
      const len = Math.hypot(...n) || 1; this.n.push(n[0] / len, n[1] / len, n[2] / len);
      this.uv.push(ua + (ub - ua) * i / (S - 1), va + (vb - va) * j / M);
    }
    for (let i = 0; i + 1 < S; i++) for (let j = 0; j < M; j++) { const a = k0 + i * R + j, c = a + R; this.i.push(a, c, c + 1, a, c + 1, a + 1); }
  }
  geometrie() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i.length > 65000 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g;
  }
  get leer() { return this.i.length === 0; }
}
const zufall = seed => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

export class Raender {
  // grenze: Grenze (gemeinsam/grenze.mjs); gelaende: hoeheAn; modelle: { name → Szene } der Fahrzeuge
  constructor({ scene, grenze, gelaende, meta, modelle }) {
    this.scene = scene; this.g = grenze; this.hoch = (x, z) => gelaende.hoeheAn(x, z); this.meta = meta; this.modelle = modelle;
    this.atlas = atlasZeichnen();
    this.mat = new THREE.MeshLambertMaterial({ map: this.atlas, alphaTest: 0.45, side: THREE.DoubleSide });
    this.matLeucht = new THREE.MeshBasicMaterial({ color: 0xffa21a, fog: true }); this.matMast = new THREE.MeshBasicMaterial({ color: 0xfff1cf, fog: true });
    this.matFleck = new THREE.MeshBasicMaterial({ map: this.atlas, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe9b0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.nacht = 0; this.zaehler = { kacheln: 0 };
    // Stücke und Kästen je Kachel vorsortieren (Mitte entscheidet)
    this.stuecke = new Map(); this.kisten = new Map();
    const add = (m, k, v) => { let l = m.get(k); if (!l) m.set(k, l = []); l.push(v); };
    this.g.seg.forEach((s, ei) => {
      const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), n = Math.max(1, Math.round(l / STUECK[s.art])), st = l / n;
      for (let q = 0; q < n; q++) {
        const t0 = q / n, t1 = (q + 1) / n, a = [s.x0 + (s.x1 - s.x0) * t0, s.z0 + (s.z1 - s.z0) * t0], b = [s.x0 + (s.x1 - s.x0) * t1, s.z0 + (s.z1 - s.z0) * t1];
        add(this.stuecke, kachelNr(meta, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), { a, b, art: s.art, ei, q, n, laenge: st, erste: q === 0, letzte: q === n - 1 });
      }
    });
    this.g.kasten.forEach((k, i) => add(this.kisten, kachelNr(meta, k.cx, k.cz), { k, i }));
    this.fahrzeuge = {};
    for (const [art, name, laenge] of [['wrack0', WRACK_DATEIEN[0], 4.4], ['wrack1', WRACK_DATEIEN[1], 4.4], ['lkw', 'iveco', 7.6]]) { const m = modelle[name]; if (m) this.fahrzeuge[art] = teile(m, { laenge }); }
  }
  // Ebene für den KachelPlan (kachelWelt.ebene('raender', 'klein', raender.kachel))
  get kachel() { return { bauen: t => this.bauen(t), entladen: i => this.entladen(i) }; }
  bauen(t) {
    const st = this.stuecke.get(t.k) ?? [], ki = this.kisten.get(t.k) ?? [];
    if (!st.length && !ki.length) return { objekte: [] };
    const fest = new Bau(), leucht = new Bau(), fleck = new Bau(), objekte = [], hoch = this.hoch;
    for (const s of st) this.stueck(s, fest, leucht);
    for (const { k, i } of ki) this.kiste(k, i, fest, leucht, fleck);
    if (!fest.leer) { const m = new THREE.Mesh(fest.geometrie(), this.mat); m.receiveShadow = true; m.frustumCulled = true; objekte.push(m); }
    if (!leucht.leer) { const m = new THREE.Mesh(leucht.geometrie(), this.matLeucht); objekte.push(m); }
    if (!fleck.leer) { const m = new THREE.Mesh(fleck.geometrie(), this.matFleck); m.renderOrder = 2; objekte.push(m); }
    // Fahrzeuge der Sperren (Wracks, Lieferwagen): Instanzen je Art
    const je = {}; for (const { k } of ki) if (this.fahrzeuge[k.art]) (je[k.art] ??= []).push({ x: k.cx, y: hoch(k.cx, k.cz), z: k.cz, w: Math.atan2(k.su, k.cu) });
    for (const [art, pos] of Object.entries(je)) for (const im of instanzen({ add: o => objekte.push(o) }, this.fahrzeuge[art], pos, false)) { /* in objekte */ void im; }
    for (const o of objekte) this.scene.add(schneeAuf(o));
    this.zaehler.kacheln++;
    return { objekte };
  }
  entladen(inhalt) {
    for (const o of inhalt.objekte) { this.scene.remove(o); if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); }
    this.zaehler.kacheln--;
  }
  // Ein Kantenstück (Nennlänge je Art) als Geometrie
  stueck(s, B, L) {
    const hoch = this.hoch, [ax, az] = s.a, [bx, bz] = s.b, ga = hoch(ax, az), gb = hoch(bx, bz), dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), H = KANTEN[s.art].hoehe, dick = KANTEN[s.art].dicke;
    const r = zufall(Math.round(ax * 13 + az * 7 + s.q));
    const nx = dz / l, nz = -dx / l;   // Normale zur Seite (außen)
    const Pt = (x, z, y, off = 0) => [x + nx * off, y, z + nz * off];
    if (s.art === 'zaun') {
      B.viereck(Pt(ax, az, ga - 0.05), Pt(bx, bz, gb - 0.05), Pt(bx, bz, gb + H - 0.1), Pt(ax, az, ga + H - 0.1), 'zaunSicht');
      B.kasten(ax, Math.min(ga, gb) - 0.15, az, 0.09, H + 0.15, 0.09, yaw, 'metall'); if (s.letzte) B.kasten(bx, Math.min(ga, gb) - 0.15, bz, 0.09, H + 0.15, 0.09, yaw, 'metall');
    } else if (s.art === 'bauzaun') {
      B.viereck(Pt(ax, az, ga + 0.1), Pt(bx, bz, gb + 0.1), Pt(bx, bz, gb + H), Pt(ax, az, ga + H), 'bau');
      B.kasten(ax, ga - 0.05, az, 0.38, 0.3, dick * 2, yaw, 'beton'); if (s.letzte) B.kasten(bx, gb - 0.05, bz, 0.38, 0.3, dick * 2, yaw, 'beton');
    } else if (s.art === 'hecke') {
      const h0 = H * (0.88 + r() * 0.2), h1 = H * (0.88 + r() * 0.2), w = dick;
      B.viereck(Pt(ax, az, ga - 0.15, w), Pt(bx, bz, gb - 0.15, w), Pt(bx, bz, gb + h1, w * 0.85), Pt(ax, az, ga + h0, w * 0.85), 'hecke');
      B.viereck(Pt(bx, bz, gb - 0.15, -w), Pt(ax, az, ga - 0.15, -w), Pt(ax, az, ga + h0, -w * 0.85), Pt(bx, bz, gb + h1, -w * 0.85), 'hecke');
      B.viereck(Pt(ax, az, ga + h0, w * 0.85), Pt(bx, bz, gb + h1, w * 0.85), Pt(bx, bz, gb + h1, -w * 0.85), Pt(ax, az, ga + h0, -w * 0.85), 'hecke');
    } else if (s.art === 'laerm') {
      const w = dick;
      B.viereck(Pt(ax, az, ga - 0.1, w), Pt(bx, bz, gb - 0.1, w), Pt(bx, bz, gb + H, w), Pt(ax, az, ga + H, w), 'laerm');
      B.viereck(Pt(bx, bz, gb - 0.1, -w), Pt(ax, az, ga - 0.1, -w), Pt(ax, az, ga + H, -w), Pt(bx, bz, gb + H, -w), 'laerm');
      B.viereck(Pt(ax, az, ga + H, w), Pt(bx, bz, gb + H, w), Pt(bx, bz, gb + H, -w), Pt(ax, az, ga + H, -w), 'metall');
      B.kasten(ax, Math.min(ga, gb) - 0.1, az, 0.34, H + 0.25, 0.34, yaw, 'metall'); if (s.letzte) B.kasten(bx, Math.min(ga, gb) - 0.1, bz, 0.34, H + 0.25, 0.34, yaw, 'metall');
    } else if (s.art === 'gelaender') {
      B.kasten(ax, Math.min(ga, gb) - 0.1, az, 0.08, H + 0.1, 0.08, yaw, 'holz'); if (s.letzte) B.kasten(bx, Math.min(ga, gb) - 0.1, bz, 0.08, H + 0.1, 0.08, yaw, 'holz');
      for (const y of [0.55, H - 0.05]) { const mx = (ax + bx) / 2, mz = (az + bz) / 2, g0 = (ga + gb) / 2; B.kasten(mx, g0 + y, mz, l + 0.08, 0.09, 0.07, yaw, 'holz'); }
    } else if (s.art === 'beton') {
      const w = dick, wo = 0.14, ex = (x, z, y, off) => Pt(x, z, y, off);
      const k0 = [ax, az], k1 = [bx, bz];   // Querschnitt: unten ±w, oben ±wo, Höhe H
      B.viereck(ex(...k0, ga, w), ex(...k1, gb, w), ex(...k1, gb + H, wo), ex(...k0, ga + H, wo), 'beton');
      B.viereck(ex(...k1, gb, -w), ex(...k0, ga, -w), ex(...k0, ga + H, -wo), ex(...k1, gb + H, -wo), 'beton');
      B.viereck(ex(...k0, ga + H, wo), ex(...k1, gb + H, wo), ex(...k1, gb + H, -wo), ex(...k0, ga + H, -wo), 'beton');
      B.viereck(ex(...k0, ga, -w), ex(...k0, ga, w), ex(...k0, ga + H, wo), ex(...k0, ga + H, -wo), 'beton'); B.viereck(ex(...k1, gb, w), ex(...k1, gb, -w), ex(...k1, gb + H, -wo), ex(...k1, gb + H, wo), 'beton');
      // NATO-Draht: Rolle auf der Wand (ein Zylinder je Stück, liegend), Warnleuchte auf jedem zweiten Stück
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, gy = (ga + gb) / 2 + H + 0.26, rr = 0.26, seg = 8, ux = dx / l, uz = dz / l;
      for (let q = 0; q < seg; q++) {
        const a0 = q / seg * 2 * Math.PI, a1 = (q + 1) / seg * 2 * Math.PI, P = (t, ang) => [mx + ux * (t * (l + 0.1) / 2) + nx * Math.cos(ang) * rr, gy + Math.sin(ang) * rr, mz + uz * (t * (l + 0.1) / 2) + nz * Math.cos(ang) * rr];
        B.viereck(P(-1, a0), P(1, a0), P(1, a1), P(-1, a1), 'rolle');
      }
      if ((s.q + s.ei) % 2 === 0) { L.kasten(mx, gy + rr, mz, 0.3, 0.2, 0.3, yaw, 'warn'); }
    }
  }
  // Ein Kasten der Kollision (Gitter, Schild, Mast; Fahrzeuge zeichnet bauen() über Instanzen)
  kiste(k, i, B, L, F) {
    const hoch = this.hoch, g0 = hoch(k.cx, k.cz), yaw = Math.atan2(k.su, k.cu);
    if (k.art === 'gitter') {
      const ux = k.su, uz = k.cu, v = [uz, -ux];
      const a = [k.cx - ux * k.a, g0 + 0.08, k.cz - uz * k.a], b = [k.cx + ux * k.a, g0 + 0.08, k.cz + uz * k.a];
      B.viereck(a, b, [b[0], g0 + 1.1, b[2]], [a[0], g0 + 1.1, a[2]], 'gitter');
      for (const t of [-0.85, 0.85]) B.kasten(k.cx + ux * k.a * t, g0, k.cz + uz * k.a * t, 0.07, 0.2, k.b * 2, yaw, 'metall');   // Füße quer
      void v;
    } else if (k.art === 'schild') {
      B.kasten(k.cx, g0 - 0.1, k.cz, 0.12, 2.9, 0.12, yaw, 'metall');
      // Tafel: zeigt nach innen und nach außen, über Kopfhöhe (die Kollision ist der Pfosten)
      const ux = k.su, uz = k.cu, w = 0.55, y0 = g0 + 2.15, y1 = g0 + 2.9, nx = -uz * 0.08, nz = ux * 0.08;   // Tafel liegt auf der Seite, zu der ihre Vorderseite zeigt (sonst Schrift gespiegelt)
      B.viereck([k.cx - ux * w + nx, y0, k.cz - uz * w + nz], [k.cx + ux * w + nx, y0, k.cz + uz * w + nz], [k.cx + ux * w + nx, y1, k.cz + uz * w + nz], [k.cx - ux * w + nx, y1, k.cz - uz * w + nz], 'schild');
      B.viereck([k.cx + ux * w - nx, y0, k.cz + uz * w - nz], [k.cx - ux * w - nx, y0, k.cz - uz * w - nz], [k.cx - ux * w - nx, y1, k.cz - uz * w - nz], [k.cx + ux * w - nx, y1, k.cz + uz * w - nz], 'schild');
    } else if (k.art === 'sand') {
      sandwall(B, k.cx, g0 - 0.04, k.cz, k.a, k.b, yaw, zufall(Math.round(k.cx * 31 + k.cz * 17)));
    } else if (k.art === 'mast') {
      B.kasten(k.cx, g0 - 0.1, k.cz, 0.16, 6.6, 0.16, yaw, 'metall');
      L.kasten(k.cx, g0 + 6.3, k.cz, 1.1, 0.26, 0.5, yaw, 'warn');   // Strahler (nachts hell)
      // Lichtfleck am Boden (nach innen = quer zur Grenze, zur Fahrbahn): nur nachts sichtbar
      const r = 12, y = g0 + 0.1; F.viereck([k.cx - r, y, k.cz - r], [k.cx + r, y, k.cz - r], [k.cx + r, y, k.cz + r], [k.cx - r, y, k.cz + r], 'fleck');
    }
  }
  // jedes Bild: nacht = 0 (Tag) … 1 (volle Nacht, szene.nachtStaerke), t = Zeit in s
  aktualisieren(t, dunkel) {
    this.nacht = dunkel;
    const blink = 0.5 + 0.5 * Math.sin(t * 5.5), an = 0.35 + 0.65 * dunkel;
    this.matLeucht.color.setRGB(1 * an * (0.45 + 0.55 * (dunkel > 0.1 ? blink : 0.8)), 0.62 * an * (0.45 + 0.55 * (dunkel > 0.1 ? blink : 0.8)), 0.1 * an, THREE.SRGBColorSpace);
    this.matMast.color.setRGB(1, 0.95, 0.8);
    this.matFleck.opacity = 0.9 * Math.min(1, dunkel * 1.4);
  }
}

// Fahrzeugmodelle der Sperren laden (leise, wenn eines fehlt: dann zeichnet der Kasten nichts, die Kollision bleibt)
export async function raenderBauen({ scene, daten }) {
  if (!daten.grenze) return null;
  const namen = [...WRACK_DATEIEN, 'iveco'], liste = await Promise.all(namen.map(n => laden('fahrzeuge/' + n))), modelle = {};
  namen.forEach((n, i) => { if (liste[i]) modelle[n] = liste[i]; });
  return new Raender({ scene, grenze: daten.grenze, gelaende: daten.gelaende, meta: daten.meta, modelle });
}

// 0.99.46 Sandsackwälle der Bundeswehr-Stellungen (client/stellungenklient.mjs): ein Netz für alle Wälle, gleiche Säcke wie an den Sperren
let sandMat = null;
export function sandNetz(waelle, hoch, breit) {
  if (!waelle.length) return null;
  sandMat ??= new THREE.MeshLambertMaterial({ map: atlasZeichnen(), alphaTest: 0.45, side: THREE.DoubleSide });
  // 0.99.144 je Kartenfeld (96 m) ein Netz statt eines über die ganze Karte: außerhalb des Bildes wird es nicht gezeichnet
  const felder = new Map(), gruppe = new THREE.Group(); gruppe.name = 'stellungen_sand'; gruppe.matrixAutoUpdate = false;
  for (const wall of waelle) { const k = Math.floor(wall[0] / 96) + '|' + Math.floor(wall[1] / 96); (felder.get(k) ?? felder.set(k, []).get(k)).push(wall); }
  for (const liste of felder.values()) {
    const B = new Bau();
    for (const [x, z, w, a, h] of liste) sandwall(B, x, hoch(x, z) - 0.04, z, a, breit, w, zufall(Math.round(x * 31 + z * 17)), h > 0 && h < 0.8);
    const m = new THREE.Mesh(B.geometrie(), sandMat); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); gruppe.add(m);
  }
  return gruppe;
}

// Stacheldrahtrolle (eigene Geometrie, CC0): Spirale r ≈ 0,38 m mit 2,5 Windungen je m und kurzen Dornen; ein LineSegments-Netz für alle Rollen
let drahtMat, gassen = [];
// 20.12. Gassen im Draht (gemeinsam/draht.mjs, Meldung 'dg'): plattgewalzt liegt der Draht flach am Boden, gesprengt fehlt er (Enden hängen zum Rand hin herab).
// Bestehende Netze baut drahtGassenAnwenden neu, wenn eine Gasse sie berührt; neue Netze nehmen die zuletzt gemeldeten Gassen gleich mit.
export function drahtGassenAnwenden(szene, luecken) {
  gassen = luecken;
  szene.traverse(m => {
    const d = m.userData?.draht; if (!d) return;
    const [x0, z0, x1, z1] = d.box, ihre = luecken.filter(([x, z, r]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r), sig = ihre.map(g => g.join(',')).join(';');
    if (sig === d.sig) return;
    const neu = drahtNetz(d.rollen, d.hoch); if (!neu) return;
    m.geometry.dispose(); m.geometry = neu.geometry; d.sig = sig;
  });
}
function gasseBei(x, z) {   // [Anteil 0..1 (1 = mitten in der Gasse), Art] der stärksten Gasse an (x, z)
  let f = 0, art = 0;
  for (const [gx, gz, r, a] of gassen) { const d = Math.hypot(x - gx, z - gz); if (d >= r) continue; const v = Math.min(1, (r - d) / (r * 0.35)); if (v > f || (v === f && a > art)) { f = v; art = a; } }
  return [f, art];
}
export function drahtNetz(rollen, hoch) {
  if (!rollen.length) return null;
  // 20.12. Gregor („3 Rollen Stacheldraht übereinander“ → „Pyramide“): je Rolle zwei Lagen nebeneinander am Boden, eine darüber (gemeinsam/draht.mjs DRAHT);
  // verzinkter, teils angerosteter Draht im Licht (vorher flach ohne Licht), Farbe aus der Rost-Textur des Sperren-Atlas (client/sperrbild.mjs)
  drahtMat ??= texturieren(new THREE.MeshStandardMaterial({ color: 0x6f7376, roughness: 0.72, metalness: 0.3, side: THREE.DoubleSide }), FELD.rost, 0.6, 0.8);
  const p = [], R = DRAHT.R, SCHRITT = 14, WIND = 2.5, LAGEN = [[-R * 0.98, DRAHT.hoch - 0.04, 0], [R * 0.98, DRAHT.hoch - 0.04, 0.37], [0, DRAHT.hoch + R * 1.62, 0.71]];   // quer, Höhe der Achse, Phasenversatz
  for (const [cx, cz, yaw, a] of rollen) {
    const ux = Math.sin(yaw), uz = Math.cos(yaw), r = zufall(Math.round(cx * 13 + cz * 7));
    for (const [q, hy, ph0] of LAGEN) {
      const n = Math.round(2 * a * WIND * SCHRITT), Rr = R * (0.94 + r() * 0.1);
      const pt = i => {
        const v = -a + 2 * a * i / n, ph = i / SCHRITT * 2 * Math.PI + ph0 * 6.28, x = cx + ux * v - uz * q, z = cz + uz * v + ux * q, c = Math.cos(ph) * Rr, X = x - uz * c, Z = z + ux * c, y = hoch(x, z);
        let Y = y + hy + Math.sin(ph) * Rr;
        if (gassen.length) { const [f, art] = gasseBei(x, z); if (art === 1 && f > 0.75) return null; if (f > 0) Y = y + 0.03 + 0.04 * (1 + Math.sin(ph)) + (Y - y - 0.03) * (1 - f) ** (art ? 0.6 : 1.5); }
        return [X, Y, Z];
      };
      let a0 = pt(0);
      for (let i = 1; i <= n; i++) {
        const b = pt(i); if (!a0 || !b) { a0 = b; continue; } p.push(...a0, ...b);
        if (i % 3 === 0) { const d = 0.07 + r() * 0.03, w = r() * Math.PI; p.push(...b, b[0] + Math.cos(w) * d, b[1] + Math.sin(w) * d, b[2] + Math.cos(w * 1.7) * d); }
        a0 = b;
      }
    }
    // Winkelpfähle an den Enden und in der Mitte, durch die Pyramide bis über die obere Lage
    for (const v of [-a, 0, a]) { const x = cx + ux * v, z = cz + uz * v, y = hoch(x, z); if (gassen.length && gasseBei(x, z)[0] > 0.3) continue; p.push(x, y, z, x, y + DRAHT.hoch + R * 2.7, z); }
  }
  // jede Linie als zwei gekreuzte schmale Streifen (Linien wären nur 1 Pixel dick und aus der Ferne unsichtbar)
  const pos = [], idx = [], W = 0.008;   // 20.12. dünner (1,6 cm statt 2,8 cm)
  for (let i = 0; i < p.length; i += 6) {
    const ax = p[i], ay = p[i + 1], az = p[i + 2], bx = p[i + 3], by = p[i + 4], bz = p[i + 5], dx = bx - ax, dy = by - ay, dz = bz - az;
    let nx = -dz, nz = dx; const ny = 0, nl = Math.hypot(nx, nz);   // Linie × senkrecht
    if (nl < 1e-6) { nx = 1; nz = 0; } else { nx /= nl; nz /= nl; }
    const qx = dy * nz - dz * ny, qy = dz * nx - dx * nz, qz = dx * ny - dy * nx, ql = Math.hypot(qx, qy, qz) || 1;
    for (const [ox, oy, oz] of [[nx * W, ny * W, nz * W], [qx / ql * W, qy / ql * W, qz / ql * W]]) {
      const j = pos.length / 3;
      pos.push(ax - ox, ay - oy, az - oz, ax + ox, ay + oy, az + oz, bx + ox, by + oy, bz + oz, bx - ox, by - oy, bz - oz); idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, drahtMat); m.name = 'stellungen_draht'; m.frustumCulled = false; m.castShadow = true;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [cx, cz, , a] of rollen) { x0 = Math.min(x0, cx - a); x1 = Math.max(x1, cx + a); z0 = Math.min(z0, cz - a); z1 = Math.max(z1, cz + a); }
  m.userData.draht = { rollen, hoch, box: [x0 - 1, z0 - 1, x1 + 1, z1 + 1], sig: gassen.filter(([x, z, r]) => x > x0 - 1 - r && x < x1 + 1 + r && z > z0 - 1 - r && z < z1 + 1 + r).map(g => g.join(',')).join(';') };
  return m;
}
