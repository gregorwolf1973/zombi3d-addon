// 24.12. Kennzeichen an den zivilen Autos (Daten: gemeinsam/kennzeichen.mjs). Eine Tafel mit 32 Schildern; geparkte Autos (Instanzen) wählen ihr Feld über den Rotwert der Instanzfarbe,
// gefahrene bekommen eine Geometrie mit verschobenen Bildkoordinaten. Nur am vollen Modell, nicht an der Fernstufe und nicht im Sparmodus.
import * as THREE from 'three';
import { KZ_LAGE, KZ_B, KZ_H, KZ_SPALTEN, KZ_ZEILEN, KZ_ZAHL, kennzeichenText, kennzeichenNr } from '../gemeinsam/kennzeichen.mjs';
import { weltSprache } from '../gemeinsam/weltschrift.mjs';

const FB = 256, FH = 58, SCHRIFT = '"Arial Narrow", "Liberation Sans Narrow", Arial, "DejaVu Sans Condensed", sans-serif';
let werk = null; const geos = new Map();
function tafel() {
  const c = document.createElement('canvas'); c.width = FB * KZ_SPALTEN; c.height = FH * KZ_ZEILEN; const g = c.getContext('2d'); g.textBaseline = 'middle';
  for (let i = 0; i < KZ_ZAHL; i++) {
    const x = i % KZ_SPALTEN * FB, y = c.height - (Math.floor(i / KZ_SPALTEN) + 1) * FH, k = kennzeichenText(i, weltSprache());
    g.fillStyle = '#16171a'; g.fillRect(x, y, FB, FH); g.fillStyle = '#e9e9e4'; g.fillRect(x + 4, y + 4, FB - 8, FH - 8); g.fillStyle = '#121315'; g.textAlign = 'center';
    if (k.ru) {   // Buchstabe, drei Ziffern, zwei Buchstaben; rechts abgeteilt das Gebiet
      g.font = `700 46px ${SCHRIFT}`; g.fillText(k.text, x + 97, y + FH / 2 + 3, 172); g.fillRect(x + 190, y + 4, 3, FH - 8);
      g.font = `700 30px ${SCHRIFT}`; g.fillText(k.gebiet, x + 221, y + 21, 52); g.font = `700 14px ${SCHRIFT}`; g.fillText('RUS', x + 212, y + 45, 30);
      for (const [j, f] of ['#f4f4f2', '#2b4fa0', '#b3262a'].entries()) { g.fillStyle = f; g.fillRect(x + 230, y + 39 + j * 4, 18, 4); }
    } else {   // blaues Feld mit D, Kreis, Plaketten, Rest
      g.fillStyle = '#1d3f94'; g.fillRect(x + 4, y + 4, 23, FH - 8); g.fillStyle = '#f2f2ee'; g.font = `700 19px ${SCHRIFT}`; g.fillText('D', x + 15.5, y + 43); g.fillStyle = '#e8c33a'; g.beginPath(); g.arc(x + 15.5, y + 19, 6.5, 0, 7); g.arc(x + 15.5, y + 19, 4.5, 0, 7, true); g.fill();
      g.fillStyle = '#121315'; g.font = `700 46px ${SCHRIFT}`; g.textAlign = 'left'; const b = Math.min(78, g.measureText(k.kreis).width); g.fillText(k.kreis, x + 32, y + FH / 2 + 3, 78);
      const px = x + 32 + b + 11; g.fillStyle = '#c96a2c'; g.beginPath(); g.arc(px, y + 18, 7, 0, 7); g.fill(); g.fillStyle = '#9fa6ab'; g.beginPath(); g.arc(px, y + 40, 8, 0, 7); g.fill();
      g.fillStyle = '#121315'; g.fillText(k.text, px + 12, y + FH / 2 + 3, x + FB - 9 - px - 12);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function werkstoffe() {
  if (werk) return werk; const wie = { name: 'kennzeichen', map: tafel(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const fest = new THREE.MeshLambertMaterial(wie), viele = new THREE.MeshLambertMaterial(wie);
  viele.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader
    .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_INSTANCING_COLOR\n float kz = floor(instanceColor.r + 0.5); vMapUv += vec2(mod(kz, ${KZ_SPALTEN}.0) / ${KZ_SPALTEN}.0, floor(kz / ${KZ_SPALTEN}.0) / ${KZ_ZEILEN}.0);\n#endif`)
    .replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\n vColor.rgb = vec3(1.0);\n#endif'); };
  viele.customProgramCacheKey = () => 'kennzeichen'; return werk = { fest, viele };
}
export const istKennzeichen = m => m?.name === 'kennzeichen';
export const kennzeichenViele = () => werkstoffe().viele;
// beide Schilder eines Autos in m, Bildkoordinaten auf Feld nr
function geometrie(art, nr = 0) {
  const s = art + nr; let g = geos.get(s); if (g) return g;
  const L = KZ_LAGE[art], pos = [], uv = [], n = [], b = KZ_B / 2, h = KZ_H / 2, u0 = nr % KZ_SPALTEN / KZ_SPALTEN, v0 = Math.floor(nr / KZ_SPALTEN) / KZ_ZEILEN;
  for (const [[y, z], r] of [[L.v, 1], [L.h, -1]]) for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(a * r * b, y + c * h, r * z); n.push(0, 0, r); uv.push(u0 + (a + 1) / 2 / KZ_SPALTEN, v0 + (c + 1) / 2 / KZ_ZEILEN); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 0.5, 0));   // das Schild zählt beim Maßnehmen des Modells nicht mit (sonst würde das Auto kleiner)
  g.computeBoundingSphere(); geos.set(s, g); return g;
}
// lage: modellLage(szene, Länge) = Maßstab und Verschiebung Modell → m
export function kennzeichenAn(szene, art, lage) {
  if (!KZ_LAGE[art] || szene.getObjectByName('kennzeichen')) return;
  const n = new THREE.Mesh(geometrie(art), werkstoffe().fest); n.name = 'kennzeichen'; n.scale.setScalar(1 / lage.f); n.position.set(-lage.x / lage.f, -lage.y / lage.f, -lage.z / lage.f); szene.add(n);
}
export function kennzeichenFest(klon, art, k) { const n = KZ_LAGE[art] && klon.getObjectByName('kennzeichen'); if (n) { n.geometry = geometrie(art, kennzeichenNr(k)); n.castShadow = false; } }
