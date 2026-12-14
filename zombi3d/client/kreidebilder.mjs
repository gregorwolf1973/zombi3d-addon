// 13.12. Paket C2: Kreidebilder auf den Spielstraßen zeichnen (Lage: gemeinsam/kreide.mjs). Die Motive malt der Code einmal in ein Canvas (4 × 2 Felder
// zu 256 × 512 Bildpunkten, je 1,25 × 2,5 m): mehrfach leicht versetzte, halb durchsichtige Striche und ausgeriebene Flecken wie Straßenkreide.
// Ein Netz für alle Bilder, knapp über dem Boden und dem Gelände folgend; rein sichtbar.
import * as THREE from 'three';
import { Bau } from './strassenausstattung.mjs';
import { KREIDE, kreideOrte } from '../gemeinsam/kreide.mjs';

const FARBEN = { weiss: '#f4f1e8', rosa: '#f3a3c6', gelb: '#f5e07a', blau: '#8fcdf2', gruen: '#a7e29b', orange: '#f6b46b', lila: '#c7a6ef', rot: '#ee7f7f' };
const FW = 256, FH = 512;   // Feld in Bildpunkten (≈ 205 je m)

// Zufall fest (gleiche Bilder auf allen Rechnern)
function zufallVon(start) { let s = start >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function atlas() {
  const c = document.createElement('canvas'); c.width = FW * 4; c.height = FH * 2; const g = c.getContext('2d'), z = zufallVon(1312);
  // Kreidestrich: Pfad drei- bis viermal leicht versetzt nachziehen
  const strich = (farbe, breite, pfad) => {
    g.strokeStyle = farbe; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < 4; k++) { g.globalAlpha = 0.32; g.lineWidth = breite * (0.75 + 0.5 * z()); g.save(); g.translate((z() - 0.5) * 3, (z() - 0.5) * 3); g.beginPath(); pfad(); g.stroke(); g.restore(); }
    g.globalAlpha = 1;
  };
  const kreis = (x, y, r) => () => g.arc(x, y, r, 0, Math.PI * 2);
  const linie = (...p) => () => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
  const text = (t, x, y, gr, farbe, dreh = 0) => { g.save(); g.translate(x, y); g.rotate(dreh); g.font = `bold ${gr}px "Comic Sans MS", "Chalkboard SE", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = farbe; for (let k = 0; k < 3; k++) { g.globalAlpha = 0.45; g.fillText(t, (z() - 0.5) * 3, (z() - 0.5) * 3); } g.restore(); g.globalAlpha = 1; };
  const feld = (i, f) => { g.save(); g.translate((i % 4) * FW, Math.floor(i / 4) * FH); g.beginPath(); g.rect(0, 0, FW, FH); g.clip(); f(); g.restore(); };
  // 0 Himmel und Hölle
  feld(0, () => {
    const x0 = 128, B = 92, kaesten = [[0, 1], [0, 2], [-1, 3], [1, 3], [0, 4], [-1, 5], [1, 5]];
    for (const [sp, r] of kaesten) { const x = x0 + sp * B / 2 - B / 2, y = FH - 30 - r * 62; strich(FARBEN.weiss, 6, () => g.rect(x, y, B, 62)); }
    kaesten.forEach(([sp, r], n) => text(String(n + 1), x0 + sp * B / 2, FH - 30 - r * 62 + 31, 34, FARBEN.gelb));
    strich(FARBEN.weiss, 6, () => g.arc(x0, FH - 30 - 5 * 62, B * 0.75, Math.PI, 0)); text('HIMMEL', x0, FH - 30 - 5 * 62 - 28, 24, FARBEN.blau);
    text('START', x0, FH - 14, 22, FARBEN.rosa);
  });
  // 1 Sonne mit Wolke
  feld(1, () => {
    strich(FARBEN.gelb, 8, kreis(128, 170, 62)); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; strich(FARBEN.orange, 6, linie(128 + Math.cos(a) * 80, 170 + Math.sin(a) * 80, 128 + Math.cos(a) * 112, 170 + Math.sin(a) * 112)); }
    strich(FARBEN.gelb, 5, () => { g.arc(108, 160, 8, 0, 7); }); strich(FARBEN.gelb, 5, () => { g.arc(148, 160, 8, 0, 7); }); strich(FARBEN.gelb, 6, () => g.arc(128, 180, 28, 0.3, Math.PI - 0.3));
    strich(FARBEN.blau, 7, () => { g.arc(80, 380, 34, Math.PI * 0.5, Math.PI * 1.5); g.arc(122, 350, 40, Math.PI, 0); g.arc(170, 370, 32, Math.PI * 1.3, Math.PI * 0.5); g.lineTo(80, 414); });
  });
  // 2 Blumenwiese mit Herz
  feld(2, () => {
    for (const [x, y, f] of [[70, 300, FARBEN.rosa], [140, 260, FARBEN.lila], [200, 320, FARBEN.rot]]) {
      strich(FARBEN.gruen, 6, linie(x, y + 22, x + 4, FH - 40)); strich(FARBEN.gruen, 5, () => g.ellipse(x + 18, y + 100, 16, 7, -0.5, 0, 7));
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; strich(f, 6, () => g.ellipse(x + Math.cos(a) * 20, y + Math.sin(a) * 20, 13, 9, a, 0, 7)); }
      strich(FARBEN.gelb, 7, kreis(x, y, 8));
    }
    strich(FARBEN.rot, 7, () => { g.moveTo(128, 150); g.bezierCurveTo(60, 100, 80, 40, 128, 80); g.bezierCurveTo(176, 40, 196, 100, 128, 150); });
    strich(FARBEN.gruen, 7, linie(20, FH - 40, 236, FH - 40));
  });
  // 3 Haus mit Baum
  feld(3, () => {
    strich(FARBEN.weiss, 7, () => g.rect(50, 230, 130, 120)); strich(FARBEN.rot, 7, linie(38, 236, 115, 160, 192, 236));
    strich(FARBEN.gelb, 6, () => g.rect(70, 255, 34, 34)); strich(FARBEN.blau, 6, () => g.rect(125, 290, 34, 60));
    strich(FARBEN.orange, 7, linie(215, 350, 215, 270)); strich(FARBEN.gruen, 8, kreis(215, 245, 34));
    strich(FARBEN.gruen, 7, linie(10, 352, 246, 352)); text('UNSER HAUS', 128, 420, 30, FARBEN.rosa, -0.04);
  });
  // 4 Familie (Strichmännchen)
  feld(4, () => {
    const fig = (x, gr, f) => { const k = gr / 100; strich(f, 6, kreis(x, 300 - 120 * k, 18 * k)); strich(f, 6, linie(x, 300 - 100 * k, x, 300 - 40 * k)); strich(f, 6, linie(x - 30 * k, 300 - 80 * k, x, 300 - 90 * k, x + 30 * k, 300 - 80 * k)); strich(f, 6, linie(x - 22 * k, 300 + 4 * k, x, 300 - 40 * k, x + 22 * k, 300 + 4 * k)); };
    fig(55, 110, FARBEN.blau); fig(120, 100, FARBEN.rosa); fig(175, 65, FARBEN.gelb); fig(220, 55, FARBEN.gruen);
    text('Mama  Papa  ich  Ben', 128, 360, 24, FARBEN.weiss); strich(FARBEN.gelb, 6, kreis(210, 80, 30));
  });
  // 5 Regenbogen
  feld(5, () => {
    [FARBEN.rot, FARBEN.orange, FARBEN.gelb, FARBEN.gruen, FARBEN.blau, FARBEN.lila].forEach((f, k) => strich(f, 11, () => g.arc(128, 330, 110 - k * 12, Math.PI, 0)));
    strich(FARBEN.blau, 7, () => { g.arc(40, 350, 22, 0, 7); }); strich(FARBEN.blau, 7, () => { g.arc(216, 350, 22, 0, 7); });
    text('Alles wird gut', 128, 430, 30, FARBEN.weiss, 0.03);
  });
  // 6 Schnecke, Sterne
  feld(6, () => {
    strich(FARBEN.orange, 7, () => { for (let a = 0; a < Math.PI * 6; a += 0.15) { const r = 6 + a * 5.5; const x = 128 + Math.cos(a) * r, y = 300 + Math.sin(a) * r; if (a === 0) g.moveTo(x, y); else g.lineTo(x, y); } });
    strich(FARBEN.gruen, 7, linie(40, 400, 220, 400, 236, 370)); strich(FARBEN.gruen, 5, linie(232, 372, 240, 345)); strich(FARBEN.gruen, 5, linie(236, 372, 250, 350));
    for (const [x, y] of [[50, 80], [190, 120], [110, 160], [210, 60]]) strich(FARBEN.gelb, 5, () => { for (let k = 0; k <= 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 4 / 5; const px = x + Math.cos(a) * 22, py = y + Math.sin(a) * 22; if (!k) g.moveTo(px, py); else g.lineTo(px, py); } });
  });
  // 7 Nachricht
  feld(7, () => {
    text('MAMA', 128, 120, 52, FARBEN.weiss, -0.05); text('wir sind', 128, 190, 40, FARBEN.weiss, -0.03); text('bei OMA', 128, 255, 46, FARBEN.weiss, -0.04);
    strich(FARBEN.rosa, 7, () => { g.moveTo(128, 400); g.bezierCurveTo(80, 360, 92, 316, 128, 344); g.bezierCurveTo(164, 316, 176, 360, 128, 400); });
    strich(FARBEN.blau, 6, linie(60, 300, 200, 300, 186, 290)); strich(FARBEN.blau, 6, linie(200, 300, 186, 310));
  });
  // ausgerieben: Kreide haftet nur auf den Steinköpfen – viele kleine Lücken, ein paar verwischte Stellen
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + 0.6 * z()})`; g.fillRect(z() * c.width, z() * c.height, 1 + z() * 3, 1 + z() * 3); }
  for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(z() * c.width, z() * c.height, 10 + z() * 30, 5 + z() * 12, z() * 3, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class KreideDarstellung {
  constructor({ scene, daten }) {
    this.netz = null; const orte = kreideOrte(daten.strassen); if (!orte.length) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0), bau = new Bau(), auf = 0.035, NB = 2, NL = 4;
    for (const o of orte) {
      const lx = Math.sin(o.w), lz = Math.cos(o.w), qx = lz, qz = -lx, u0 = (o.m % 4) / 4, v0 = Math.floor(o.m / 4) / 2;   // Längsachse (Bild-oben → unten), quer
      const k = [];
      for (let j = 0; j <= NL; j++) { const r = []; for (let i = 0; i <= NB; i++) {
        const a = (i / NB - 0.5) * KREIDE.b, b = (0.5 - j / NL) * KREIDE.l, x = o.x + qx * a + lx * b, z = o.z + qz * a + lz * b;
        r.push(bau.ecke(x, hoehe(x, z) + auf, z, 0, 1, 0, u0 + (1 - i / NB) * 0.25, 1 - (v0 + (j / NL) * 0.5)));
      } k.push(r); }
      for (let j = 0; j < NL; j++) for (let i = 0; i < NB; i++) bau.viereck(k[j][i], k[j][i + 1], k[j + 1][i + 1], k[j + 1][i]);   // Vorderseite nach oben
    }
    const mat = new THREE.MeshStandardMaterial({ map: atlas(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.netz = new THREE.Mesh(bau.geometrie(), mat); this.netz.name = 'kreidebilder'; this.netz.receiveShadow = true; this.netz.renderOrder = 2; scene.add(this.netz);
  }
}
