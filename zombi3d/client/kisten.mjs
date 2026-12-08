// 0.65.0 Versorgungskisten: Holzkiste mit Deckel (selbst gebaut, Maserung gerechnet), Palettenstapel daneben. Beim Durchsuchen wackelt die Kiste,
// dann klappt der Deckel auf; geplünderte bleiben offen, beim Nachfüllen geht der Deckel wieder zu. Maße und Lage: gemeinsam/kisten.mjs.
import * as THREE from 'three';
import { KISTE } from '../gemeinsam/kisten.mjs';

const KORPUS_H = 0.64, DECKEL_H = KISTE.h - KORPUS_H, HINTEN = KISTE.b / 2;
export const DECKEL_OFFEN = -1.85;   // rad um die Längsachse (Scharnier hinten oben): knapp über senkrecht nach hinten
const HOLZ = [0x9c7447, 0x8d683e, 0xa87f4f, 0x95704a], LEISTE = 0x5e4429, EISEN = 0x2f3133, INNEN = 0x2a1f14, STROH = 0xb59a55;

function maserung(G = 128) {
  const px = new Uint8Array(G * G * 4); let s = 7; const zufall = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const zeile = Array.from({ length: G }, () => zufall());
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const welle = Math.round(2.5 * Math.sin(x / G * Math.PI * 4 + zeile[(y >> 4) * 16] * 6));
    const v = 200 + (zeile[(y + welle + G) % G] - 0.5) * 80 + (zufall() - 0.5) * 30;
    px.set([v, v, v, 255].map(c => Math.max(0, Math.min(255, Math.round(c)))), (y * G + x) * 4);
  }
  const t = new THREE.DataTexture(px, G, G); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
// Quader [Breite x, Höhe y, Länge z] an (x, y, z) in einer Farbe; die Maserung läuft entlang der längsten Seite
function quader(liste, [bx, hy, lz], [x, y, z], farbe) {
  const g = new THREE.BoxGeometry(bx, hy, lz).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = new THREE.Color(farbe), col = new Float32Array(p.count * 3);
  const lang = lz >= bx && lz >= hy ? 2 : bx >= hy ? 0 : 1, masse = [bx, hy, lz];
  for (let i = 0; i < p.count; i++) {
    const achsen = [0, 1, 2].filter(a => Math.abs([n.getX(i), n.getY(i), n.getZ(i)][a]) < 0.5), u = achsen.includes(lang) ? lang : achsen[0], v = achsen.find(a => a !== u), o = [p.getX(i), p.getY(i), p.getZ(i)];
    uv.setXY(i, (o[u] + masse[u] / 2) * 0.9 + x + z, (o[v] + masse[v] / 2) * 2.2 + y * 3 + x * 5);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); liste.push(g.translate(x, y, z));
}
function eins(liste) {
  const n = liste.reduce((a, g) => a + g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
  for (const [name, breit] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const f = new Float32Array(n * breit); let v = 0; for (const g of liste) { f.set(g.attributes[name].array, v); v += g.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(f, breit)); }
  return geo;
}
// Korpus: Fußpunkt in der Mitte. Deckel: Nullpunkt am Scharnier, er reicht von x = 0 nach −x (vorn).
export function kisteBauen() {
  const { l, b } = KISTE, korpus = [], deckel = [], d = 0.055, brett = (KORPUS_H - 0.06) / 3;
  quader(korpus, [b - 0.04, 0.06, l - 0.04], [0, 0.03, 0], INNEN);
  for (let i = 0; i < 3; i++) {
    const y = 0.06 + brett * (i + 0.5), h = brett - 0.012;
    for (const s of [-1, 1]) { quader(korpus, [d, h, l - 0.02], [s * (b / 2 - d / 2 - 0.01), y, 0], HOLZ[(i + (s > 0 ? 1 : 0)) % 4]); quader(korpus, [b - 2 * d - 0.02, h, d], [0, y, s * (l / 2 - d / 2 - 0.01)], HOLZ[(i + 2) % 4]); }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) quader(korpus, [0.085, KORPUS_H, 0.085], [x * (b / 2 - 0.0425), KORPUS_H / 2, z * (l / 2 - 0.0425)], LEISTE);
  for (const x of [-1, 1]) for (const z of [-0.28, 0.28]) quader(korpus, [0.02, KORPUS_H - 0.02, 0.07], [x * (b / 2), KORPUS_H / 2, z], LEISTE);
  quader(korpus, [0.025, 0.12, 0.13], [-b / 2 - 0.012, KORPUS_H - 0.09, 0], EISEN);                       // Schloss vorn
  quader(korpus, [b - 0.13, 0.05, l - 0.13], [0, 0.26, 0], STROH);                                         // Boden mit Holzwolle (sichtbar, wenn offen; bewusst ohne Dinge: eine leere Kiste soll leer aussehen)
  const streif = b / 4;
  for (let i = 0; i < 4; i++) quader(deckel, [streif - 0.012, 0.07, l], [-streif * (i + 0.5), DECKEL_H - 0.075, 0], HOLZ[i]);
  for (const z of [-1, 1]) quader(deckel, [b, DECKEL_H - 0.04, 0.05], [-b / 2, (DECKEL_H - 0.04) / 2, z * (l / 2 - 0.025)], LEISTE);
  for (const x of [-0.025, -b + 0.025]) quader(deckel, [0.05, DECKEL_H - 0.04, l - 0.1], [x, (DECKEL_H - 0.04) / 2, 0], LEISTE);
  for (const z of [-0.42, 0.42]) quader(deckel, [b + 0.012, 0.04, 0.1], [-b / 2, DECKEL_H - 0.02, z], LEISTE);
  quader(deckel, [0.03, 0.11, 0.08], [-b - 0.012, 0.045, 0], EISEN);                                       // Überfalle
  const mat = new THREE.MeshStandardMaterial({ map: maserung(), vertexColors: true, roughness: 0.85, metalness: 0.02 });
  const am = new THREE.Matrix4().makeTranslation(HINTEN, KORPUS_H, 0);
  return { korpus: [{ geo: eins(korpus), mat, m: new THREE.Matrix4() }], deckel: [{ geo: eins(deckel), mat, m: am }] };
}

const auf = t => 1 - Math.pow(1 - t, 3) + Math.sin(t * Math.PI) * 0.14;   // schwungvoll mit kleinem Überschwingen
// Bewegung der gezeichneten Kisten: stellen/räumen melden die Instanzen je Weltkachel an und ab, takt(dt, zustand) führt Deckel und Wackeln nach
export class KistenOptik {
  constructor() { this.kisten = new Map(); this.wackler = new Map(); }
  da(id, teil, netz, nr, lage) {
    let k = this.kisten.get(id); if (!k) this.kisten.set(id, k = { offen: null, korpus: null, deckel: null, lage: new THREE.Matrix4() });
    k.lage.copy(lage); k[teil] = { netz, nr }; k.offen = null;
  }
  weg(netze) { for (const [id, k] of this.kisten) { if (netze.has(k.korpus?.netz)) k.korpus = null; if (netze.has(k.deckel?.netz)) k.deckel = null; if (!k.korpus && !k.deckel) this.kisten.delete(id); } }
  wackeln(id, ms) { this.wackler.set(id, { t: 0, dauer: ms / 1000 }); }
  // Deckelwinkel einer Kiste (rad, 0 = zu); null, wenn sie gerade nicht gezeichnet wird
  winkel(id) { const k = this.kisten.get(id); return k ? k.winkel ?? 0 : null; }
  takt(dt, zustand) {
    for (const [id, w] of this.wackler) { w.t += dt; if (w.t >= w.dauer || zustand?.get(id) > 0) this.wackler.delete(id); }
    for (const [id, k] of this.kisten) {
      const soll = zustand?.get(id) > 0 ? 1 : 0, w = this.wackler.get(id);
      if (k.offen === null) { k.offen = soll; k.ruht = false; }   // frisch gebaut: gleich richtig
      else if (k.offen === soll && !w && k.ruht) continue;
      else k.offen = soll > k.offen ? Math.min(soll, k.offen + dt / 0.55) : Math.max(soll, k.offen - dt / 1.2);
      let winkel = DECKEL_OFFEN * (soll ? auf(k.offen) : k.offen), neig = 0, huepf = 0;
      if (w) {   // wird durchsucht: rütteln, der Deckel klappert, gegen Ende stärker
        const s = Math.min(1, w.t / 0.15) * (0.45 + 0.55 * w.t / w.dauer), puls = Math.max(0, Math.sin(w.t * 7.5));
        neig = Math.sin(w.t * 34) * 0.045 * s * puls; huepf = Math.abs(Math.sin(w.t * 17)) * 0.025 * s * puls; winkel -= Math.max(0, Math.sin(w.t * 23)) * 0.2 * s * puls;
      }
      k.winkel = winkel; k.ruht = !w;
      BASIS.copy(k.lage).multiply(M.makeTranslation(0, huepf, 0)).multiply(M.makeRotationZ(neig * 0.6)).multiply(M.makeRotationX(neig));
      if (k.korpus) setze(k.korpus, BASIS);
      if (k.deckel) setze(k.deckel, BASIS.multiply(M.makeTranslation(HINTEN, KORPUS_H, 0)).multiply(M.makeRotationZ(winkel)));
    }
  }
}
const BASIS = new THREE.Matrix4(), M = new THREE.Matrix4();
function setze({ netz, nr }, m) { netz.setMatrixAt(nr, m); netz.instanceMatrix.needsUpdate = true; }
