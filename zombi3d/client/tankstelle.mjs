// Tankstellen (Paket L2, 11.12.2026): vor der Hauptfassade jeder Tankstelle (gemeinsam/orte.mjs: art 'tankstelle', 3 Stück) ein Vordach auf zwei Stützen (feste Hindernisse, gemeinsam/tankstellen.mjs) mit Blende und Schriftband
// „TANKSTELLE“, darunter 2–4 Zapfsäulen auf Inseln, an der Wand eine Schaufensterfront mit Glas, Rahmen und Doppeltür. Kein Markenlogo (neutrale Farben: weiß, Dunkelgrau, Rot wie auf der Karte).
// Stützen und Zapfsäulen sind Hindernisse (gemeinsam/tankstellen.mjs), das Vordach nicht. Die Maße der Gebäudehülle bleiben, das Schild an der Wand: ORT_ARTEN.tankstelle.schild.
// Aufbau: alles lokal (x = quer entlang der Wand, z = von der Wand nach außen, y = hoch), dann auf die Fassade gesetzt; ein Netz für alle Stationen, ein zweites mit dem Schriftband.
import { ws, weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { tankMasse, tankAufbau, tankStationen, SAEULE, DACH } from '../gemeinsam/tankstellen.mjs';
import { teil } from './gartenbau.mjs';
import { zapfsaeule, putzstation } from './zapfsaeule.mjs';
import { SPAREN } from './sparen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
const Q = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const WEISS = 0xeceae4, ROT = 0xc8372a, GRAU = 0x3d4044, BETON = 0x9b9a95, GLAS = 0x37505e, RAHMEN = 0x2b2e31;
// 25.12. LVL3 Kertsch: jede Station in eigenen Farben (blau-weiß, gelb-schwarz, grün-violett), ohne Marken
const FARBSATZ = [[0x1d5fc4, 0x3f8be8], [0xe0a818, 0x2c2c2e], [0x2f8f4e, 0x6b4a9c]];
let BLAU = FARBSATZ[0][0], HELLBLAU = FARBSATZ[0][1];
const ASPHALT = 0x4d5054, LICHT = 0xf2f2ea;   // 13.12. Tankdach blau-weiß (ohne Marke)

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
    t.push(teil(Q(1.0, 0.16, 2.5), BETON, x, 0.0, zi), zapfsaeule(ROT, Math.round(x * 3 + 60), !SPAREN).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, 0.08, zi)));
    for (const s of [-1, 1]) t.push(teil(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 12), 0xe0b521, x, 0.48, zi + s * 1.12), teil(new THREE.CylinderGeometry(0.062, 0.062, 0.1, 12), 0x202020, x, 0.62, zi + s * 1.12));   // Rammschutz
    if (x === zapf[0].x) t.push(putzstation().applyMatrix4(new THREE.Matrix4().makeTranslation(x, 0.08, zi + 0.75)));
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
// 13.12. Tankdach (gemeinsam/tankstellen.mjs dachStation): Teile in Weltlage; hoehe(x, z) = Gelände. marken: Schriftbänder wie oben
function dachTeile(st, hoehe, marken) {
  const t = [], { L, B, u, v, x: cx, z: cz } = st, ry = st.ry, W = (a, b) => [cx + a * u[0] + b * v[0], cz + a * u[1] + b * v[1]];
  const ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => hoehe(...W(a * L / 2, b * B / 2))), yU = Math.max(...ecken) + DACH.h - DACH.blende, yO = yU + DACH.blende;
  const box = (w, h, d, farbe, a, y, b) => { const [x, z] = W(a, b); return lokalZuWelt(teil(Q(w, h, d), farbe, 0, 0, 0), x, y, z, ry); };
  // Dach: Untersicht hell, Dachhaut grau, Blende ringsum weiß mit blauem Band unten und hellblauer Lichtkante
  t.push(box(L, 0.08, B, LICHT, 0, yU + 0.04, 0), box(L + 0.3, 0.06, B + 0.3, GRAU, 0, yO - 0.03, 0));
  for (const s of [-1, 1]) {
    t.push(box(L + 0.3, DACH.blende - 0.28, 0.15, WEISS, 0, yU + 0.28 + (DACH.blende - 0.28) / 2, s * (B / 2 + 0.08)), box(L + 0.32, 0.22, 0.17, BLAU, 0, yU + 0.11, s * (B / 2 + 0.08)), box(L + 0.33, 0.05, 0.18, HELLBLAU, 0, yU + 0.24, s * (B / 2 + 0.08)));
    t.push(box(0.15, DACH.blende - 0.28, B + 0.3, WEISS, s * (L / 2 + 0.08), yU + 0.28 + (DACH.blende - 0.28) / 2, 0), box(0.17, 0.22, B + 0.32, BLAU, s * (L / 2 + 0.08), yU + 0.11, 0), box(0.18, 0.05, B + 0.33, HELLBLAU, s * (L / 2 + 0.08), yU + 0.24, 0));
    // Schrift auf beiden Längsseiten (und Stirnseiten), außen
    for (const [a, b, nx, nz, , , bb] of [[0, s * (B / 2 + 0.17), s * v[0], s * v[1], s * u[0], s * u[1], Math.min(9, L - 4)], [s * (L / 2 + 0.17), 0, s * u[0], s * u[1], -s * v[0], -s * v[1], Math.min(7, B - 3)]]) {
      const [px, pz] = W(a, b); marken.push({ px, py: yU + 0.28 + (DACH.blende - 0.28) / 2, pz, nx, nz, tx: nz, tz: -nx, b: bb, h: 0.5, blau: BLAU });   // Leserichtung wie am Wandschild: t = (nz, −nx)
    }
  }
  // Inseln: Betonsockel längs u, zwei Zapfsäulen (blau-weiß), Stütze in der Mitte bis unters Dach, Rammschutz an den Enden
  for (const i of st.inseln) {
    const y = hoehe(i.x, i.z) - 0.05, il = DACH.insel.l, ib = DACH.insel.b;
    t.push(box(il, 0.2, ib, BETON, i.a, y + 0.1, i.b), box(DACH.stuetze, yU - y, DACH.stuetze, WEISS, i.a, y + (yU - y) / 2, i.b), box(DACH.stuetze + 0.04, 0.6, DACH.stuetze + 0.04, BLAU, i.a, y + 0.5, i.b));
    for (const s of [-1, 1]) {
      const a = i.a + s * il * 0.27;
      { const [x, z] = W(a, i.b); t.push(lokalZuWelt(zapfsaeule(BLAU, Math.round(i.a + i.b * 2 + s + 80), !SPAREN), x, y + 0.2, z, ry)); }
      { const [x, z] = W(i.a + s * (il / 2 - 0.12), i.b); t.push(lokalZuWelt(teil(new THREE.CylinderGeometry(0.065, 0.065, 0.95, 12), 0xe0b521, 0, 0.6, 0), x, y, z, ry), lokalZuWelt(teil(new THREE.CylinderGeometry(0.067, 0.067, 0.1, 12), 0x202020, 0, 0.8, 0), x, y, z, ry)); if (s > 0) { const [px, pz] = W(i.a + il * 0.12, i.b); t.push(lokalZuWelt(putzstation(), px, y + 0.2, pz, ry)); } }   // Rammschutz, Papier und Wischwasser
    }
  }
  // Boden: Asphalt unter dem Dach (Raster 1,5 m, folgt dem Gelände), damit kein Luftbild vom Dach darunter liegt
  const na = Math.ceil(L / 1.5), nb = Math.ceil(B / 1.5), pos = [], col = [], c = new THREE.Color(ASPHALT);
  const P = (i, k) => { const a = -L / 2 + i * L / na, b = -B / 2 + k * B / nb, [x, z] = W(a, b); return [x, hoehe(x, z) + 0.05, z]; };
  for (let i = 0; i < na; i++) for (let k = 0; k < nb; k++) { const p00 = P(i, k), p10 = P(i + 1, k), p11 = P(i + 1, k + 1), p01 = P(i, k + 1); for (const p of [p00, p01, p11, p00, p11, p10]) { pos.push(...p); col.push(c.r, c.g, c.b); } }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bg.computeVertexNormals();
  t.push(bg);
  // Shop: Glasfront mit Tür und blauem Schriftband an der Wand zum Dach; daneben ein blaues Waschanlagen-Feld mit Rolltor, wenn die Wand lang genug ist
  if (st.shop) {
    const S = st.shop, y0 = hoehe(S.x + S.nx * 1.5, S.z + S.nz * 1.5) - 0.05, Wg = Math.min(12, S.l - 1), wasch = S.l - Wg >= 5.5 ? Math.min(5, S.l - Wg - 1) : 0, off = wasch ? -(wasch + 0.5) / 2 : 0;
    const sb = (w, h, d, farbe, x, y, z) => lokalZuWelt(teil(Q(w, h, d), farbe, x, y, z), S.x, y0, S.z, S.ry), hh = 2.3, gm = 0.07;
    t.push(sb(Wg + 0.3, 0.32, 0.18, 0x5e6166, off, 0.16, gm + 0.04), sb(Wg + 0.3, 0.14, 0.14, RAHMEN, off, 0.32 + hh + 0.05, gm + 0.03), sb(Wg, hh, 0.04, GLAS, off, 0.32 + hh / 2, gm));
    const felder = Math.max(3, Math.round(Wg / 1.5)); for (let i = 0; i <= felder; i++) t.push(sb(0.07, hh + 0.06, 0.09, RAHMEN, off - Wg / 2 + i * Wg / felder, 0.32 + hh / 2, gm + 0.04));
    t.push(sb(1.8, 2.1, 0.06, 0x1d2a31, off, 1.37, gm + 0.06), sb(0.05, 2.1, 0.08, RAHMEN, off, 1.37, gm + 0.08), sb(Wg + 0.3, 0.7, 0.12, BLAU, off, 0.32 + hh + 0.5, gm + 0.06));
    { const c2 = Math.cos(S.ry), s2 = Math.sin(S.ry); marken.push({ px: S.x + off * c2 + 0.14 * s2, py: y0 + 0.32 + hh + 0.5, pz: S.z - off * s2 + 0.14 * c2, nx: S.nx, nz: S.nz, tx: S.nz, tz: -S.nx, b: Math.min(5.5, Wg - 1), h: 0.46, blau: BLAU }); }
    if (wasch) { const wx = Wg / 2 + 0.5 + off + wasch / 2; t.push(sb(wasch, 3.4, 0.1, BLAU, wx, 1.7, gm + 0.04), sb(wasch - 0.8, 2.9, 0.12, 0x9aa4ad, wx, 1.45, gm + 0.06)); for (let k = 0; k < 12; k++) t.push(sb(wasch - 0.8, 0.03, 0.14, 0x7d868e, wx, 0.15 + k * 0.24, gm + 0.07)); }
  }
  // Preismast: weißer Schaft, blaues Kopfteil, Preisfelder (ohne Zahlen)
  if (st.mast) {
    const M = st.mast, y = hoehe(M.x, M.z) - 0.05, mb = DACH.mast.b, mt = DACH.mast.t, mh = DACH.mast.h, mk = (w, h, d, farbe, yy, dz = 0) => lokalZuWelt(teil(Q(w, h, d), farbe, 0, yy, dz), M.x, y, M.z, ry + Math.PI / 2);
    t.push(mk(mb, mh - 1.8, mt, WEISS, (mh - 1.8) / 2), mk(mb + 0.1, 1.8, mt + 0.06, BLAU, mh - 0.9), mk(mb + 0.04, 0.3, mt + 0.04, BETON, 0.15));
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) t.push(mk(mb - 0.3, 0.42, 0.02, 0x16191c, 2.6 + k * 0.62, s * (mt / 2 + 0.01)));
    for (const s of [-1, 1]) t.push(mk(mb - 0.2, 0.9, 0.02, LICHT, mh - 0.9, s * (mt / 2 + 0.04)));
  }
  return t;
}
const lokalZuWelt = (g, x, y, z, ry) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1))); return g; };

function schriftTextur(farbe = '#c8372a') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = farbe; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 7); g.fillRect(0, 89, 1024, 7);
  g.font = '800 66px ' + SCHRIFT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(ws('TANKSTELLE'), 512, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// daten: Weltdaten (grund, strassen, gelaende, innen …). Gibt { gruppe, stationen: [{ x, z, nx, nz, W, D, n }], dreiecke } zurück.
export function tankstellenBauen({ scene, daten }) {
  const aus = { stationen: [], dreiecke: 0, meshes: [] }, g = daten.gelaende;
  if (!g || !daten.grund) return aus;
  const info = Array.isArray(daten.hausInfo) ? daten.hausInfo : daten.hausInfo?.haeuser ?? null;
  const orte = tankStationen({ ringe: daten.grund, sj: daten.strassen, info });   // gemeinsam/tankstellen.mjs: wie auf dem Server (Hindernisse)
  const teile = [], marken = [];
  for (const [nr, f] of orte.entries()) {
    [BLAU, HELLBLAU] = FARBSATZ[weltSprache() === 'ru' ? nr % 3 : 0];
    if (f.dach) { teile.push(...dachTeile(f, (x, z) => g.terrainAn(x, z), marken)); aus.stationen.push({ x: f.x, z: f.z, dach: true, L: f.L, B: f.B, n: f.inseln.length }); continue; }
    const { teile: t, schrift, W, D, n } = tankTeile(f), ry = Math.atan2(f.nx, f.nz), y0 = g.terrainAn(f.x + f.nx * 1.5, f.z + f.nz * 1.5) - 0.05;
    for (const p of t) teile.push(lokalZuWelt(p, f.x, y0, f.z, ry));
    for (const s of schrift) {
      const c = Math.cos(ry), sn = Math.sin(ry), px = f.x + s.x * c + s.z * sn, pz = f.z - s.x * sn + s.z * c;
      marken.push({ px, py: y0 + s.y, pz, nx: f.nx, nz: f.nz, tx: f.nz, tz: -f.nx, b: s.b, h: s.h });
    }
    aus.stationen.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, W, D, n });
  }
  if (!teile.length) return aus;
  const m = new THREE.Mesh(mergeGeometries(teile), texturieren(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), SP.auto, 0.8, 0.55));
  m.castShadow = true; m.receiveShadow = true; verschneit(m.material); scene.add(m); aus.meshes.push(m); aus.dreiecke += teile.reduce((s, p) => s + p.attributes.position.count / 3, 0);
  for (const blau of [...new Set(marken.map(m => m.blau ?? 0))]) {
  const pos = [], uv = [], idx = [];
  for (const k of marken.filter(m => (m.blau ?? 0) === blau)) {
    const e = (s, h) => [k.px + k.tx * s * k.b / 2, k.py + h * k.h / 2, k.pz + k.tz * s * k.b / 2], b = pos.length / 3;
    for (const [s, h, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { pos.push(...e(s, h)); uv.push(u, v); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
  if (!idx.length) continue;
  const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ map: schriftTextur(blau ? '#' + blau.toString(16).padStart(6, '0') : '#c8372a'), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, side: THREE.DoubleSide })); scene.add(sm); aus.meshes.push(sm);
  }
  return aus;
}
