// 20.12. Gregor: „Texturen für Haustüren, Schränke, alles in Häusern“ – Holzmaserungen (Atlas 2 × 2, Graustufen, Mittel 0,5; tools/haus_atlas_bauen.mjs) für Türblätter (innenhaus.mjs) und Möbel (moebelmaterial.mjs).
// Felder: 0 Kiefer/Buche, 1 Eiche/grau gebeizt, 2 Nussbaum/Mahagoni, 3 lackiertes Holz. Tablet (SPAREN) lädt die kleine Fassung (512 px). Bis das Bild da ist, bleibt uHtAn auf 0 (Aussehen wie vorher).
import * as THREE from 'three';
import { SPAREN } from './sparen.mjs';

const leer = (() => { const t = new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; })();
export const haustexturU = { uHtAn: { value: 0 }, uHtAt: { value: leer } };
export const HT_DEKL = `uniform float uHtAn; uniform sampler2D uHtAt;
// Maserung (Mittel 1): uv in Wiederholungen, f = Feld 0…3; Ableitungen vor der Kachelung, damit an den Feldrändern keine Nähte entstehen
float htGrau(vec2 uv, float f) {
  vec2 o = vec2(mod(f, 2.0), floor(f / 2.0)), dx = dFdx(uv) * 0.5, dy = dFdy(uv) * 0.5, u = fract(uv) * 0.5 * 0.97 + 0.0075 + o * 0.5;
  return textureGrad(uHtAt, u, dx * 0.97, dy * 0.97).r * 2.0;
}`;
let gestartet = false;
export function haustexturLaden() {
  if (gestartet || typeof document === 'undefined' || /[?&]ohnehaustextur/.test(location.search)) return; gestartet = true;   // ?ohnehaustextur: Vergleich/Notausgang
  const t = new THREE.TextureLoader().load(`welt/texturen/haus_holz${SPAREN ? '_k' : ''}.webp`, () => { haustexturU.uHtAn.value = 1; });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = SPAREN ? 2 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; haustexturU.uHtAt.value = t;
}
