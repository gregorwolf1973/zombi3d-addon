// Bergepanzer Büffel (22.12.): bewegliche Teile (Räumschild, Kran, Schleppstange), die starre Stange zum Geschleppten und das Bild „liegengeblieben“
// (Motorluken offen, Ruß auf dem Deck, leichte Rauchfahne – kein Wrack). Aufgerufen von client/fahrzeugdarstellung.mjs; Netz: teile/zug (server/fahrschema.mjs).
import * as THREE from 'three';
import { TEIL, heckVor, bugVor, kupplungHoehe } from '../gemeinsam/schleppen.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

export const BUEFFEL_WINKEL = { schild: 0.5, heben: 0.45, drehen: 1.2 };
const weich = p => p * p * (3 - 2 * p), zu = (w, soll, schritt) => w + Math.max(-schritt, Math.min(schritt, soll - w));
// Stellung weich nachführen; der Kran hebt erst und dreht dann (zurück: erst drehen, dann senken) – so streift er nie das Dach
export function teileBewegen(o, teile, dt) {
  const soll = [teile & TEIL.SCHILD ? 1 : 0, teile & TEIL.KRAN ? 1 : 0], s = o.stellung ??= { schild: soll[0], kran: soll[1] };
  s.schild = zu(s.schild, soll[0], dt / 2); s.kran = zu(s.kran, soll[1], dt / 6);
  const heben = weich(Math.min(1, s.kran * 2)) * BUEFFEL_WINKEL.heben, dreh = weich(Math.max(0, s.kran * 2 - 1)) * BUEFFEL_WINKEL.drehen;
  for (const m of [o.klon, o.fern]) {
    if (!m) continue;
    let k = m.userData.teile; if (!k) k = m.userData.teile = ['schild', 'kran_drehsockel', 'kran_ausleger', 'kran_haken', 'schleppstange'].map(n => m.getObjectByName(n));
    const [schild, sockel, arm, haken, stange] = k;
    if (schild) schild.rotation.x = weich(s.schild) * BUEFFEL_WINKEL.schild;
    if (sockel) sockel.rotation.y = dreh;
    if (arm) arm.rotation.x = heben;
    if (haken) haken.rotation.x = -heben;
    if (stange) stange.visible = !(teile & TEIL.STANGE);
  }
}

// ---- Schleppstange: zwei Holme von der Kupplung am Heck zu den Ösen am Bug der Last ----
let STAHL = null, ROHR = null, OESE = null;
const Y = new THREE.Vector3(0, 1, 0), RICHTUNG = new THREE.Vector3();
function holm(m, a, b) { RICHTUNG.subVectors(b, a); const l = RICHTUNG.length(); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, RICHTUNG.divideScalar(l || 1)); m.scale.set(1, l, 1); }
export function stangeBauen() {
  STAHL ??= new THREE.MeshStandardMaterial({ name: 'schleppstahl', color: 0x3c4430, roughness: 0.7, metalness: 0.35 });
  ROHR ??= new THREE.CylinderGeometry(0.07, 0.07, 1, 8); OESE ??= new THREE.TorusGeometry(0.1, 0.035, 6, 10);
  const g = new THREE.Group(); g.name = 'zugstange';
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(ROHR, STAHL); m.castShadow = true; g.add(m); }   // zwei Holme, Querstrebe, Kupplungsbolzen
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(OESE, STAHL); m.rotation.x = Math.PI / 2; g.add(m); }
  return g;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3();
// zug, last: Darstellungsobjekte { g, art } – die Punkte folgen Lage und Neigung beider Wannen
export function stangeSetzen(st, zug, last) {
  zug.g.updateMatrixWorld(true); last.g.updateMatrixWorld(true);
  const h = heckVor(zug.art), y = kupplungHoehe(zug.art), b = bugVor(last.art), yb = kupplungHoehe(last.art);
  zug.g.localToWorld(A.set(0, y, h)); zug.g.localToWorld(E.set(0, y, h + 0.45));
  last.g.localToWorld(B.set(0.75, yb, b - 0.08)); last.g.localToWorld(C.set(-0.75, yb, b - 0.08));
  const [h1, h2, quer, bolzen, o0, o1, o2] = st.children;
  holm(h1, A, B); holm(h2, A, C); holm(quer, D.lerpVectors(A, B, 0.7), E.clone().lerpVectors(A, C, 0.7)); holm(bolzen, A, E.set(0, y, h + 0.45).applyMatrix4(zug.g.matrixWorld));
  o0.position.copy(A); o1.position.copy(B); o2.position.copy(C);
}

// ---- liegengeblieben ----
let LUKE = null, RUSS = null, RAUCH = null;
function fleck(innen, aussen) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), v = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  v.addColorStop(0, innen); v.addColorStop(1, aussen); g.fillStyle = v; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Motordeck (am Modell gemessen): Lage hinter dem Turmkorb und Höhe, damit nichts schwebt oder versinkt
const DECK = { leopard: { z: -3.95, y: 1.64 } };
export function schadenBauen(o) {
  LUKE ??= new THREE.MeshStandardMaterial({ name: 'luke_offen', color: 0x2e3822, roughness: 0.8, metalness: 0.2 });
  RUSS ??= new THREE.MeshBasicMaterial({ map: fleck('rgba(8,7,6,0.9)', 'rgba(8,7,6,0)'), color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  RAUCH ??= fleck('rgba(62,60,56,0.95)', 'rgba(62,60,56,0)');
  const g = new THREE.Group(); g.name = 'liegt';
  const { z, y } = DECK[o.art] ?? { z: heckVor(o.art) + 1, y: FAHRZEUGE[o.art].h * 0.62 };
  for (const s of [1, -1]) {   // zwei Motorluken seitlich hochgestellt (die Mitte bleibt frei: dort liegt beim Schleppen das Rohr)
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.95), LUKE); l.castShadow = true;
    l.rotation.z = -s * 1.15; l.position.set(s * (1.0 + Math.cos(1.15) * 0.37), y + Math.sin(1.15) * 0.37, z); g.add(l);
    const r = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7).rotateX(-Math.PI / 2), RUSS); r.position.set(s * 0.6, y + 0.02, z); g.add(r);
  }
  g.userData.quelle = new THREE.Vector3(0.45, y, z);
  if (RAUCH) for (let i = 0; i < 16; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: RAUCH, transparent: true, depthWrite: false })); p.userData.alter = i / 16; g.add(p); }
  o.g.add(g); return g;
}
export function schadenRauch(g, dt) {
  const q = g.userData.quelle;
  for (const p of g.children) {
    if (!p.isSprite) continue;
    const a = p.userData.alter = (p.userData.alter + dt / 6) % 1;
    p.position.set(q.x + a * a * 1.1 + Math.sin(a * 9) * 0.12, q.y + 0.2 + a * 4.5, q.z - a * 0.5);
    p.scale.setScalar(0.6 + a * 1.9); p.material.opacity = Math.min(1, a * 10) * (1 - a) * 0.8;
  }
}
