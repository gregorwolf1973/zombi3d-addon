// Lichtsäule als Wegweiser in der Welt (Aufgaben, Evakuierung): von fern gut zu sehen, aus der Nähe ausgeblendet. Ohne das läge ihre Wand als Farbschleier über
// dem ganzen Bild, sobald die Kamera in oder dicht an der Säule steht (Waffenkiste mit „Bringt …“-Aufgabe: die ganze Kirche erschien flach gelb).
import * as THREE from 'three';

export const SAEULE_NAH = 3, SAEULE_FERN = 14;   // m Abstand Kamera → Säulenwand (waagerecht): darunter unsichtbar, ab hier volle Deckung
export function saeulenDeckung(abstand) { const t = Math.max(0, Math.min(1, (abstand - SAEULE_NAH) / (SAEULE_FERN - SAEULE_NAH))); return t * t * (3 - 2 * t); }

// Säule mit eigenem Material (die Deckung hängt je Säule an ihrem Abstand); die Position setzt der Aufrufer (Mitte der Säule)
export function lichtsaeule({ radius, hoehe, farbe, deckung, ecken = 12 }) {
  const mat = new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: deckung, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, hoehe, ecken, 1, true), mat); m.visible = false; m.renderOrder = 5;
  m.onBeforeRender = (renderer, szene, kamera) => { const e = kamera.matrixWorld.elements; mat.opacity = deckung * saeulenDeckung(Math.hypot(e[12] - m.position.x, e[14] - m.position.z) - radius); };
  return m;
}
