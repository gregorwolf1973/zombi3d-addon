// 0.65.1 Sparmodus für Tablet und Handy: Dort füllten die Modelltexturen den Speicher, bis das Gerät stand. Jedes geladene Modell (GLB) bekommt kleinere
// Farbtexturen; Normalen-, Glanz- und Verdeckungstexturen fallen weg (auf der niedrigen Grafikstufe kaum zu sehen). PC und Laptop bleiben unverändert.
// ?sparen=1 schaltet ihn zum Messen auch am PC ein, ?sparen=0 am Tablet aus.
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';

const geraet = () => {
  if (typeof location === 'undefined') return false;
  const wunsch = new URLSearchParams(location.search).get('sparen'); if (wunsch !== null) return wunsch !== '0';
  return /Android|iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
};
export const SPAREN = geraet();
export const PIXEL_SPAR = 0.75;   // 12.12. Tablet (Gregor): Bildauflösung im Sparmodus höchstens 75 % (Probelauf: 15–25 % mehr Bilder/s)
export const KLEINKRAM_SPAR = 60;
export const FENSTER_SPAR = 60;   // 12.12. Tablet: Fensterrahmen, Simse, Regenspuren, Läden nur bis hierher (m) – vorher je 250-m-Kachel (bis zu vier Kacheln)   // 12.12. Tablet (Gregor): im Sparmodus Kleinkram (Kanaldeckel, Mülltonnen, Bänke, Ampeln, Haltestellen, Straßendinge) nur bis hierher (m)
export const TEXTUR_MAX = 512, TEXTUR_MAX_MASSE = 256;   // Heldinnen (immer nah vor der Kamera) / alles andere: Zombies, Menschen, Fahrzeuge, Pflanzen, Dinge
export const ZOMBIES_SPARSAM = 40;                       // so viele Zombies werden höchstens gezeichnet (sonst 60)
const WEG = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];

export async function modellSparen(wurzel, max) {
  const texturen = new Set(), materialien = new Set();
  wurzel.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) materialien.add(m); });
  for (const m of materialien) {
    if (m.metalnessMap) m.metalness = Math.min(m.metalness, 0.1);   // ohne Karte würde der Grundwert (meist 1) alles zu dunklem Metall machen
    if (m.roughnessMap) m.roughness = 0.85;
    for (const k of WEG) if (m[k]) { m[k] = null; m.needsUpdate = true; }
    for (const k of ['map', 'emissiveMap', 'alphaMap']) if (m[k]) texturen.add(m[k]);
  }
  const quellen = new Map();   // mehrere Texturen können sich ein Bild teilen
  for (const t of texturen) { let l = quellen.get(t.source); if (!l) quellen.set(t.source, l = []); l.push(t); }
  await Promise.all([...quellen].map(async ([quelle, liste]) => {
    const bild = quelle.data, f = bild?.width ? max / Math.max(bild.width, bild.height) : 1;
    if (!(f < 1) || bild.data) return;
    try {
      quelle.data = await createImageBitmap(bild, { resizeWidth: Math.max(1, Math.round(bild.width * f)), resizeHeight: Math.max(1, Math.round(bild.height * f)), resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      bild.close?.(); for (const t of liste) t.needsUpdate = true;
    } catch (e) { console.warn('Textur nicht verkleinert:', e.message); }
  }));
}

if (SPAREN) {
  const parse = GLTFLoader.prototype.parse;
  GLTFLoader.prototype.parse = function (daten, pfad, fertig, fehler) {
    const max = /figuren\/$/.test(pfad) ? TEXTUR_MAX : TEXTUR_MAX_MASSE;   // Zombies aus figuren/ verkleinert zombiefiguren.mjs weiter
    return parse.call(this, daten, pfad, g => { modellSparen(g.scene, max).then(() => fertig(g), fehler); }, fehler);
  };
}
