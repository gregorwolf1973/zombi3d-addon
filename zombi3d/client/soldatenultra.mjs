// Bundeswehr-Soldaten auf Grafikstufe Ultra (Gregor 18.12.: „Grafik der Soldaten verbessern, an Dreiecken sparen, nur Ultra merklich anspruchsvoller“):
// echte Normal-Maps (Falten, Nähte, Taschen, Helmbezug) und Rauheit aus den Glanz-Maps der Rocketbox-Originale (MIT, tools/soldaten_abnutzung.mjs →
// modelle/figuren/ultra/<textur>_n.webp / _r.webp). Kein Dreieck mehr; die anderen Stufen laden die Dateien nicht. Köpfe bleiben ohne (die Gesichtsvarianten
// teilen die UV, aber nicht die Gesichtszüge).
import * as THREE from 'three';
import { ULTRA } from './ultra.mjs';

export const ULTRA_TEXTUREN = new Set(['sm021_body', 'sm022_body', 'sf003_body', 'sf004_body', 'sf003_helmet', 'sf004_helmet', 'sf003_equipment', 'sf004_equipment']);
const lader = new THREE.TextureLoader(), karten = new Map();
function karte(datei, farbraum) {
  if (!karten.has(datei)) karten.set(datei, lader.loadAsync(`modelle/figuren/ultra/${datei}.webp`).then(t => { t.flipY = false; t.colorSpace = farbraum; t.anisotropy = 4; return t; }).catch(() => null));
  return karten.get(datei);
}
// szene: geladene Figur (vor dem ersten Klonen, damit alle Klone und Gesichts-Kopien das Material mit den Karten bekommen); an = Ultra (Tests können es erzwingen)
export async function soldatUltra(szene, an = ULTRA) {
  if (!an) return 0;
  const warten = [];
  szene.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, name = m?.map?.name;
    if (!m || !ULTRA_TEXTUREN.has(name) || m.userData.ultraKarten) return;
    m.userData.ultraKarten = true;
    warten.push(Promise.all([karte(name + '_n', THREE.NoColorSpace), karte(name + '_r', THREE.NoColorSpace)]).then(([n, r]) => {
      if (n) { m.normalMap = n; m.normalScale = new THREE.Vector2(1, 1); }
      if (r) { m.roughnessMap = r; m.roughness = 1; }
      m.needsUpdate = true;
    }));
  });
  await Promise.all(warten);
  return warten.length;
}
