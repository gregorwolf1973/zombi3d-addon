// Tankstellen (Paket L2, 11.12.2026): vor der Hauptfassade jeder Tankstelle (gemeinsam/orte.mjs: art 'tankstelle', 3 Stück) ein Vordach auf zwei Stützen (feste Hindernisse, gemeinsam/tankstellen.mjs) mit Blende und Schriftband
// „TANKSTELLE“, darunter 2–4 Zapfsäulen auf Inseln, an der Wand eine Schaufensterfront mit Glas, Rahmen und Doppeltür. Kein Markenlogo (neutrale Farben: weiß, Dunkelgrau, Rot wie auf der Karte).
// Stützen und Zapfsäulen sind Hindernisse (gemeinsam/tankstellen.mjs), das Vordach nicht. Die Maße der Gebäudehülle bleiben, das Schild an der Wand: ORT_ARTEN.tankstelle.schild.
// Aufbau: alles lokal (x = quer entlang der Wand, z = von der Wand nach außen, y = hoch), dann auf die Fassade gesetzt; ein Netz für alle Stationen, ein zweites mit dem Schriftband.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { tankMasse, tankAufbau, tankStationen, SAEULE } from '../gemeinsam/tankstellen.mjs';
import { teil } from './gartenbau.mjs';

const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
const Q = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const WEISS = 0xeceae4, ROT = 0xc8372a, GRAU = 0x3d4044, BETON = 0x9b9a95, GLAS = 0x37505e, RAHMEN = 0x2b2e31;

export { tankMasse };   // Maße und Lage der Stützen/Zapfsäulen: gemeinsam/tankstellen.mjs (dort auch die festen Hindernisse)
// Teile einer Station in lokalen Koordinaten (Liste Geometrien, mit Farben); schrift: [{ x, y, z, b, h }] Lage des Schriftbands
export function tankTeile({ l, sicht }) {
  const { W, D, n, zi, saeulen, zapf } = tankAufbau({ l, sicht }), { Wg } = tankMasse(l, sicht), t = [], schrift = [], YD = 4.55;
  // Vordach: Blende weiß mit rotem Band, Dachhaut dunkel, Unterseite hell; zwei Stützen vorn
  t.push(teil(Q(W, 0.56, D), WEISS, 0, YD, D / 2 + 0.06), teil(Q(W + 0.04, 0.6, 0.14), WEISS, 0, YD, D + 0.1), teil(Q(W + 0.07, 0.13, 0.15), ROT, 0, YD - 0.2, D + 0.1),
    teil(Q(0.14, 0.6, D), WEISS, -W / 2 - 0.02, YD, D / 2 + 0.06), teil(Q(0.14, 0.6, D), WEISS, W / 2 + 0.02, YD, D / 2 + 0.06), teil(Q(W + 0.2, 0.05, D + 0.25), GRAU, 0, YD + 0.32, D / 2 + 0.12),
    teil(Q(W - 0.3, 0.02, D - 0.3), 0xd6d6d0, 0, YD - 0.29, D / 2 + 0.06));
  for (const c of saeulen) t.push(teil(Q(SAEULE.b, SAEULE.h, SAEULE.b), WEISS, c.x, SAEULE.h / 2, c.z), teil(Q(0.46, 0.35, 0.46), 0x6e7075, c.x, 0.17, c.z), teil(Q(0.44, 0.1, 0.44), ROT, c.x, 1.1, c.z));
  schrift.push({ x: 0, y: YD - 0.02, z: D + 0.18, b: Math.min(5.2, W - 1.6), h: 0.42 });
  // Zapfsäulen auf Inseln (Insel längs zur Fahrtrichtung = in z), Anzeige und Zapfhahnhalter zu beiden Seiten, roter Kopf
  for (const { x } of zapf) {
    t.push(teil(Q(1.0, 0.16, 2.5), BETON, x, 0.0, zi), teil(Q(0.44, 1.38, 0.78), 0xdad9d3, x, 0.85, zi), teil(Q(0.46, 0.26, 0.8), ROT, x, 1.64, zi), teil(Q(0.5, 0.05, 0.84), GRAU, x, 1.78, zi), teil(Q(0.46, 0.1, 0.8), GRAU, x, 0.2, zi));
    for (const s of [-1, 1]) t.push(teil(Q(0.02, 0.3, 0.5), 0x15191c, x + s * 0.225, 1.25, zi), teil(Q(0.06, 0.4, 0.12), GRAU, x + s * 0.24, 0.8, zi - 0.22), teil(Q(0.05, 0.05, 0.9), 0x23262a, x + s * 0.25, 0.7, zi + 0.0, 0, 0, 0), teil(Q(0.07, 0.16, 0.07), ROT, x + s * 0.26, 0.82, zi + 0.2));
  }
  // Schaufensterfront an der Wand: Fensterbrett, Glasflächen, Rahmen alle 1,4 m, Doppeltür in der Mitte
  const hh = 2.15, gm = 0.07;
  t.push(teil(Q(Wg + 0.3, 0.32, 0.18), 0x5e6166, 0, 0.16, gm + 0.04), teil(Q(Wg + 0.3, 0.14, 0.14), RAHMEN, 0, 0.32 + hh + 0.05, gm + 0.03), teil(Q(Wg, hh, 0.04), GLAS, 0, 0.32 + hh / 2, gm));
  const felder = Math.max(3, Math.round(Wg / 1.4));
  for (let i = 0; i <= felder; i++) t.push(teil(Q(0.07, hh + 0.06, 0.09), RAHMEN, -Wg / 2 + i * Wg / felder, 0.32 + hh / 2, gm + 0.04));
  t.push(teil(Q(0.07, 0.07, 0.09), RAHMEN, 0, 0.32 + hh * 0.5, gm + 0.04).scale(Wg, 1, 1));
  t.push(teil(Q(1.7, 2.0, 0.06), 0x1d2a31, 0, 1.32, gm + 0.06), teil(Q(0.05, 2.0, 0.08), RAHMEN, 0, 1.32, gm + 0.08), teil(Q(0.05, 0.5, 0.04), 0xb8bcc0, -0.14, 1.1, gm + 0.14), teil(Q(0.05, 0.5, 0.04), 0xb8bcc0, 0.14, 1.1, gm + 0.14));
  // roter Streifen unter dem Wandschild, Sockel; Preismast am linken Ende der Insel
  t.push(teil(Q(Wg + 0.3, 0.1, 0.05), ROT, 0, 0.32 + hh + 0.2, gm + 0.04));
  return { teile: t, schrift, W, D, n };
}
const lokalZuWelt = (g, x, y, z, ry) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1))); return g; };

function schriftTextur() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#c8372a'; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 7); g.fillRect(0, 89, 1024, 7);
  g.font = '800 66px ' + SCHRIFT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('TANKSTELLE', 512, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// daten: Weltdaten (grund, strassen, gelaende, innen …). Gibt { gruppe, stationen: [{ x, z, nx, nz, W, D, n }], dreiecke } zurück.
export function tankstellenBauen({ scene, daten }) {
  const aus = { stationen: [], dreiecke: 0, meshes: [] }, g = daten.gelaende;
  if (!g || !daten.grund) return aus;
  const orte = tankStationen({ ringe: daten.grund, sj: daten.strassen });   // gemeinsam/tankstellen.mjs: wie auf dem Server (Hindernisse)
  const teile = [], marken = [];
  for (const f of orte) {
    const { teile: t, schrift, W, D, n } = tankTeile(f), ry = Math.atan2(f.nx, f.nz), y0 = g.terrainAn(f.x + f.nx * 1.5, f.z + f.nz * 1.5) - 0.05;
    for (const p of t) teile.push(lokalZuWelt(p, f.x, y0, f.z, ry));
    for (const s of schrift) {
      const c = Math.cos(ry), sn = Math.sin(ry), px = f.x + s.x * c + s.z * sn, pz = f.z - s.x * sn + s.z * c;
      marken.push({ px, py: y0 + s.y, pz, nx: f.nx, nz: f.nz, tx: f.nz, tz: -f.nx, b: s.b, h: s.h });
    }
    aus.stationen.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, W, D, n });
  }
  if (!teile.length) return aus;
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true; scene.add(m); aus.meshes.push(m); aus.dreiecke += teile.reduce((s, p) => s + p.attributes.position.count / 3, 0);
  const pos = [], uv = [], idx = [];
  for (const k of marken) {
    const e = (s, h) => [k.px + k.tx * s * k.b / 2, k.py + h * k.h / 2, k.pz + k.tz * s * k.b / 2], b = pos.length / 3;
    for (const [s, h, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { pos.push(...e(s, h)); uv.push(u, v); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
  const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ map: schriftTextur(), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, side: THREE.DoubleSide })); scene.add(sm); aus.meshes.push(sm);
  return aus;
}
