// 24.12. Gregor: „Es sollen in Kertsch einige Werbeplakate rumstehen wie auf den Bildern“ – Stele, Vitrine, Tafel auf zwei Beinen und Großfläche am Mast mit russischen Plakaten
// (welt/texturen/plakate_ru.webp: eigene Gestaltung mit Soldaten und Hafenbildern aus dem Spiel, zombi3d-quellen/plakate/kertsch/plakate.py; keine echten Personen oder Abzeichen).
// Plätze: <Welt>/hafen.json `plakate` [{ art, x, z, w (Blickrichtung der Vorderseite), m (Motiv) }]; Maße und Kollision: gemeinsam/hafen.mjs PLAKAT. Alle zusammen zwei Zeichenaufrufe.
import * as THREE from 'three';
import { PLAKAT } from '../gemeinsam/hafen.mjs';
const A = 2048, FELD = m => (m < 4 ? [m * 512, 0, 512, 768] : [(m - 4) % 2 * 1024, 768 + (m - 4 >> 1) * 640, 1024, 640]);   // Motive 0–3 hoch, 4–7 quer

export function plakateBauen(Bau, liste, gelaende, C) {
  const rahmen = new Bau(), bild = new Bau(true), DUNKEL = C(0x2c3134), GRAU = C(0x8b9094), HELL = C(0xb9bec1), WEISS = C(0xffffff);
  const flaeche = (u, y0, h, b, m, hinten) => {   // Bild in der Ebene u, von vorn (+u) oder hinten gesehen
    const [px, py, pw, ph] = FELD(m), u0 = (px + 3) / A, u1 = (px + pw - 3) / A, v1 = 1 - (py + 3) / A, v0 = 1 - (py + ph - 3) / A, l = hinten ? b / 2 : -b / 2, r = -l, E = [[u, y0, l], [u, y0, r], [u, y0 + h, r], [u, y0 + h, l]], T = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const t of [[0, 1, 2], [0, 2, 3]]) { bild.dreieck(...t.map(i => E[i]), WEISS); bild.uv.push(...t.flatMap(i => T[i])); }
  };
  for (const [i, o] of liste.entries()) {
    const P = PLAKAT[o.art]; if (!P) continue; const y = gelaende.terrainAn(o.x, o.z), zwei = o.m < 4 ? (o.m + 1 + i % 3) % 4 : 4 + (o.m - 4 + 1 + i % 3) % 4; for (const b of [rahmen, bild]) b.lage(o.x, o.z, o.w);
    const [bb, bh] = P.bild, y0 = y + P.unten;
    if (o.art === 'stele') {   // dunkler Kasten auf breitem Sockel, Bild leicht vertieft
      rahmen.kasten(0, y - 0.25, 0, P.t, P.unten + 0.17, P.b, DUNKEL); rahmen.kasten(0, y0 - 0.08, 0, P.t - 0.05, bh + 0.2, P.b - 0.04, DUNKEL); rahmen.kasten(0, y0 + bh + 0.12, 0, P.t + 0.04, 0.1, P.b + 0.05, GRAU);
      for (const s of [1, -1]) flaeche(s * (P.t / 2 - 0.015), y0, bh, bb, s > 0 ? o.m : zwei, s < 0);
    } else if (o.art === 'vitrine') {   // Alurahmen auf zwei kurzen Füßen
      for (const v of [-0.38, 0.38]) rahmen.kasten(0, y - 0.25, v, 0.1, P.unten + 0.2, 0.14, GRAU); rahmen.kasten(0, y0 - 0.07, 0, P.t - 0.02, bh + 0.14, P.b, HELL); rahmen.kasten(0, y0 - 0.12, 0, P.t + 0.04, 0.07, P.b + 0.04, GRAU); rahmen.kasten(0, y0 + bh + 0.06, 0, P.t + 0.04, 0.07, P.b + 0.04, GRAU);
      for (const s of [1, -1]) flaeche(s * (P.t / 2 + 0.002), y0, bh, bb, s > 0 ? o.m : zwei, s < 0);
    } else if (o.art === 'tafel') {   // Stahlrahmen, zwei Pfosten mit schrägen Stützen nach vorn und hinten
      for (const v of [-P.b / 2 + 0.04, P.b / 2 - 0.04]) { rahmen.kasten(0, y - 0.25, v, 0.08, P.unten + bh + 0.35, 0.08, GRAU); for (const s of [1, -1]) rahmen.balken([s * 0.62, y - 0.05, v], [0, y0 + 0.12, v], 0.05, GRAU); }
      for (const h of [-0.05, bh]) rahmen.kasten(0, y0 + h, 0, 0.07, 0.06, P.b, GRAU); rahmen.kasten(0, y0, 0, 0.03, bh, bb, HELL); for (const s of [1, -1]) flaeche(s * 0.02, y0, bh, bb, s > 0 ? o.m : zwei, s < 0);
    } else {   // Mast: dicke Säule, Kasten 6 × 3,75 m, Laufsteg darunter, drei Leuchten
      rahmen.zylinder(0, y - 0.4, 0, 0.34, P.unten + 0.4, C(0x3a4044), 14); rahmen.kasten(0, y - 0.1, 0, 1.3, 0.35, 1.3, C(0x9a978e)); rahmen.kasten(0, y0 - 0.12, 0, P.t, bh + 0.24, P.b, DUNKEL); rahmen.kasten(0, y0 - 0.32, 0, 0.5, 0.2, P.b - 1.2, GRAU);
      for (const s of [1, -1]) { rahmen.kasten(s * 0.72, y0 - 0.3, 0, 0.55, 0.05, P.b, GRAU); for (const v of [-2.2, 0, 2.2]) { rahmen.balken([s * 0.25, y0 + bh + 0.1, v], [s * 1.0, y0 + bh + 0.35, v], 0.05, GRAU); rahmen.kasten(s * 1.05, y0 + bh + 0.3, v, 0.22, 0.09, 0.4, DUNKEL); } flaeche(s * (P.t / 2 + 0.01), y0, bh, bb, s > 0 ? o.m : zwei, s < 0); }
    }
  }
  const t = new THREE.TextureLoader().load('welt/texturen/plakate_ru.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { rahmen, bild: bild.netz(new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }), 'plakate') };
}
