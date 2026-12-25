// 24.12. Vorposten der A400M-Trupps im Bild (Regeln und Maße: gemeinsam/vorposten.mjs, Server: server/vorposten.mjs, Nachricht 'vp'): Stützpunkt mit Zelt, Feldküche und
// Paletten, Verbandsplatz mit weißen Zelten, Feldbetten und Rotkreuz-Fahne, Startrampe für Panzerabwehrdrohnen mit zwei Schienen, Kisten und Antennenmast. Beim Aufbau
// wächst der Platz in Stufen (Kisten → Zelte → alles). Das freigekämpfte Haus ist nur eine Marke auf der Karte. Fliegende Drohnen zeichnet client/drohneklient.mjs.
import * as THREE from 'three';
import { VP, PLAN, BETT, SCHIENE, vpWelt, vpHindernisse } from '../gemeinsam/vorposten.mjs';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { Feldlager } from './feldlager.mjs';
import { feldbettGeometrie, feldbettStoff } from './feldbett.mjs';
import { sackVarianten, juteMaterial, SACK, zufall } from './sandsack.mjs';
import { Teile, lageM } from './panzerteile.mjs';
import { drohneBauen } from './drohnenmodell.mjs';
import { SPAREN } from './sparen.mjs';

const SYM = ['🏠', '📦', '⛑', '🛩'], cm = v => Math.round(v * 100), mrad = v => Math.round(v * 1000), OLIV = 0x4b5236, DUNKEL = 0x2b2f28, STAHL = 0x6e736f;
const farbe = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, WEISS = { wand: farbe(0xd8d5c7), dach: farbe(0xe2dfd2), dachHell: farbe(0xf0eee5), schmutz: farbe(0x8a8068) };
let metall = null, kreuz = null, saecke = null, rampe = null, mast = null;
const stoffMetall = () => metall ??= new THREE.MeshStandardMaterial({ name: 'rampe', vertexColors: true, roughness: 0.66, metalness: 0.25 });
function kreuzStoff() {
  if (kreuz) return kreuz; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f2f1ea'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c4271e'; g.fillRect(50, 18, 28, 92); g.fillRect(18, 50, 92, 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return kreuz = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
}
// Startschiene: Gitterträger auf vier Beinen, Schlitten, Gummizug; Mitte = Ursprung am Boden, Abschuss nach +z
function rampeGeo() {
  if (rampe) return rampe; const t = new Teile(), L = SCHIENE.l, w = SCHIENE.winkel, M = 1.08, an = (x, y, z, m) => lageM(0, M, 0, -w).multiply(lageM(x, y, z)).multiply(m ?? new THREE.Matrix4());
  for (const x of [-0.16, 0.16]) { t.kasten(0.05, 0.07, L, OLIV, an(x, 0.02, 0)); t.kasten(0.035, 0.035, L, DUNKEL, an(x * 0.6, -0.2, 0)); }
  for (let i = 0; i <= 8; i++) { const z = -L / 2 + 0.06 + i * (L - 0.12) / 8; t.kasten(0.34, 0.03, 0.04, OLIV, an(0, 0, z)); if (i < 8) for (const x of [-0.13, 0.13]) t.kasten(0.02, 0.02, 0.46, STAHL, an(x, -0.09, z + 0.2, lageM(0, 0, 0, i % 2 ? 0.48 : -0.48))); }
  t.kasten(0.12, 0.012, L * 0.96, STAHL, an(0, 0.045, 0)); t.kasten(0.24, 0.05, 0.3, DUNKEL, an(0, 0.075, -0.95)); t.walze(0.05, 0.4, DUNKEL, an(0, 0.02, L / 2 - 0.06, lageM(0, 0, 0, 0, 0, Math.PI / 2)), 12); t.walze(0.05, 0.4, DUNKEL, an(0, 0.02, -L / 2 + 0.06, lageM(0, 0, 0, 0, 0, Math.PI / 2)), 12);
  const bein = (x, z, y0) => { const h = y0, dx = x > 0 ? 0.28 : -0.28, l = Math.hypot(dx, h); t.walze(0.022, l, STAHL, lageM(x + dx / 2, h / 2, z, 0, 0, Math.atan2(dx, h)).multiply(lageM(0, 0, 0)), 8); t.kasten(0.16, 0.02, 0.16, STAHL, lageM(x + dx, 0.012, z)); };
  const hoehe = z => M + Math.sin(w) * z - 0.14; for (const x of [-0.16, 0.16]) { bein(x, 1.15, hoehe(1.15 / Math.cos(w))); bein(x, -1.2, hoehe(-1.2 / Math.cos(w))); }
  t.kasten(0.34, 0.26, 0.24, OLIV, lageM(0.62, 0.15, -1.1)); t.kasten(0.24, 0.012, 0.14, 0x15181a, lageM(0.62, 0.287, -1.1)); t.rohr([new THREE.Vector3(0.5, 0.2, -1.1), new THREE.Vector3(0.36, 0.04, -1.0), new THREE.Vector3(0.12, 0.3, -1.2)], 0.012, 0x111111, 12);   // Steuerkasten mit Kabel
  return rampe = t.geometrie();
}
function mastGeo() {
  if (mast) return mast; const t = new Teile(); t.walze(0.035, 3, OLIV, lageM(0, 1.5, 0), 10); t.walze(0.022, 2.6, OLIV, lageM(0, 4.2, 0), 8); t.walze(0.008, 1.4, DUNKEL, lageM(0, 6.1, 0), 6); t.kasten(0.3, 0.42, 0.05, 0x9aa09a, lageM(0, 5.1, 0.06)); t.kasten(0.12, 0.22, 0.1, DUNKEL, lageM(0, 4.6, 0.06));
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.4, x = Math.sin(a) * 2, z = Math.cos(a) * 2; t.rohr([new THREE.Vector3(0, 3, 0), new THREE.Vector3(x / 2, 1.48, z / 2), new THREE.Vector3(x, 0.02, z)], 0.006, 0x2a2a26, 4); t.kasten(0.04, 0.2, 0.04, STAHL, lageM(x, 0.08, z)); }
  return mast = t.geometrie();
}
export class VorpostenKlient {
  constructor({ netz, scene, gelaende, kollision = null, rauch = () => null }) { Object.assign(this, { netz, scene, gelaende, kollision, rauch }); this.liste = new Map(); netz.ereignis.vp = l => this.setzen(l); if (netz.vp) this.setzen(netz.vp); }
  y(x, z) { return this.gelaende.terrainAn(x, z); }
  setzen(l) {
    if (!Array.isArray(l)) return; const da = new Set();
    for (const [nr, art, phase, x, z, w, bau, vorrat] of l) {
      da.add(nr); const alt = this.liste.get(nr), v = alt ?? { nr, art: VP.arten[art], sym: SYM[art], x: x / 100, z: z / 100, w: w / 1000, stufe: -1, gruppe: null }; if (!alt) this.liste.set(nr, v);
      Object.assign(v, { phase, bau, vorrat }); const stufe = v.art === 'haus' ? -1 : phase === 2 ? 2 : phase === 1 ? (bau >= 50 ? 1 : 0) : -1;
      if (stufe !== v.stufe) { v.stufe = stufe; this.bauen(v); } this.drohnen(v);
    }
    for (const [nr, v] of this.liste) if (!da.has(nr)) { this.weg(v); this.liste.delete(nr); }
    this.kollision?.setzeVp?.([...this.liste.values()].filter(v => v.phase === 2).flatMap(vpHindernisse));
  }
  weg(v) { v.lager?.abbauen(); v.lager = null; if (v.gruppe) { this.scene.remove(v.gruppe); v.gruppe.traverse(o => { if (o.userData.eigen) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); v.gruppe = null; } v.auf = null; }
  bauen(v) {
    this.weg(v); if (v.stufe < 0) return; const P = PLAN[v.art], g = v.gruppe = new THREE.Group(), y = (x, z) => this.y(x, z); g.name = 'vorposten_' + v.art; this.scene.add(g);
    const o = ([a, b, w, ...e]) => { const p = vpWelt(v, a, b); return [cm(p.x), cm(p.z), mrad(v.w + w), ...e]; }, weiss = v.art === 'verband', fertig = v.stufe === 2;
    v.lager = new Feldlager({ zelte: v.stufe > 0 ? P.zelte.map(o) : [], kueche: fertig && P.kueche ? o(P.kueche) : null, tische: fertig ? P.tische.map(o) : [], kisten: P.kisten.map(o), zeltOpt: P.zelte.map(() => ({ ohneNetz: weiss, pal: weiss ? WEISS : null })) }, y, g);
    const setze = (m, a, b, w = 0, h = 0) => { const p = vpWelt(v, a, b); m.position.set(p.x, y(p.x, p.z) + h, p.z); m.rotation.y = v.w + w; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    if (v.stufe > 0) for (const [a, b, w] of P.schienen) setze(new THREE.Mesh(rampeGeo(), stoffMetall()), a, b, w);
    if (fertig && P.mast) setze(new THREE.Mesh(mastGeo(), stoffMetall()), ...P.mast);
    if (fertig && P.betten.length) {
      const m = P.betten.map(([a, b, w], i) => { const p = vpWelt(v, a, b); return feldbettGeometrie({ l: BETT.l, b: BETT.b, h: BETT.h, art: [3, 0, 2, 3][i % 4], saat: i + v.nr, tropf: i % 2 === 0, fein: !SPAREN }).applyMatrix4(new THREE.Matrix4().makeRotationY(v.w + w).setPosition(p.x - v.x, y(p.x, p.z), p.z - v.z)); });
      const n = new THREE.Mesh(mergeGeometries(m), feldbettStoff()); n.position.set(v.x, 0, v.z); n.castShadow = n.receiveShadow = true; n.userData.eigen = true; g.add(n);
    }
    if (weiss && v.stufe > 0) {   // Rotkreuz an den Zelten (Giebel zum Feind hin) und als Fahne
      const F = new THREE.PlaneGeometry(1.2, 1.2), zeichen = (a, b, h, w) => { const m = setze(new THREE.Mesh(F, kreuzStoff()), a, b, w, h); m.castShadow = false; return m; }; for (const [a, b] of P.zelte) zeichen(a, b - 4.32, 1.5, Math.PI);
      if (fertig) { const T = new Teile(); T.walze(0.03, 4.6, 0xb9b7ad, lageM(0, 2.3, 0), 8); setze(new THREE.Mesh(T.geometrie(), stoffMetall()), 0, 4.4).userData.eigen = true; const f = zeichen(0.72, 4.4, 3.9, 0); f.scale.set(1.15, 1.05, 1); }
    }
    if (fertig && P.saecke.length) this.saecke(v, P, g);
  }
  // Sandsackwall, zwei bis drei Lagen im Läuferverband
  saecke(v, P, g) {
    saecke ??= { formen: sackVarianten(3, SPAREN ? [4, 1, 3] : [6, 2, 4], 3), mat: juteMaterial() }; const rnd = zufall(v.nr * 77 + 5), l = [];
    for (const [a, b, lang] of P.saecke) for (let k = 0; k < 4; k++) { const n = Math.floor(lang / (SACK.L * 0.94)) - (k % 2); for (let i = 0; i < n; i++) for (const q of k < 3 ? [-0.14, 0.14] : [0]) l.push([a + (i + 0.5 + (k % 2) / 2) * SACK.L * 0.94, b + q + (rnd() - 0.5) * 0.04, k * (SACK.T - 0.012) + 0.055, (rnd() - 0.5) * 0.16, rnd()]); }
    const O = new THREE.Object3D(), C = new THREE.Color(), TON = [[0.86, 0.83, 0.77], [0.76, 0.72, 0.65], [0.62, 0.57, 0.49]];
    for (let f = 0; f < 3; f++) { const m = l.filter((_, i) => i % 3 === f), im = new THREE.InstancedMesh(saecke.formen[f], saecke.mat, m.length); m.forEach(([a, b, h, dreh, ton], i) => { const p = vpWelt(v, a, b); O.position.set(p.x, this.y(p.x, p.z) + h, p.z); O.rotation.set(0, v.w + dreh, 0); O.updateMatrix(); im.setMatrixAt(i, O.matrix); im.setColorAt(i, C.setRGB(...TON[Math.floor(ton * 3) % 3])); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
  }
  // wartende Drohnen auf den Schienen (Schiene i zeigt eine, solange der Vorrat reicht; gestartet wird von der Schiene vorrat % 2)
  drohnen(v) {
    if (v.art !== 'rampe' || v.stufe !== 2 || !v.gruppe) return;
    v.auf ??= PLAN.rampe.schienen.map(([a, b, w]) => { const m = drohneBauen('hx2', false), p = vpWelt(v, a, b); m.rotation.order = 'YXZ'; m.rotation.set(-SCHIENE.winkel, v.w + w, 0); m.position.set(p.x - Math.sin(v.w + w) * 0.5, this.y(p.x, p.z) + 1.08 + 0.27 - 0.22, p.z - Math.cos(v.w + w) * 0.5); m.scale.setScalar(1.25); v.gruppe.add(m); return m; });
    v.auf.forEach((m, i) => { m.visible = v.vorrat >= 2 || (v.vorrat === 1 && i === 1); });
  }
  aktualisieren(dt, kam) { for (const v of this.liste.values()) v.lager?.aktualisieren(dt, kam, this.rauch()); }
  hat(art) { for (const v of this.liste.values()) if (v.art === art) return true; return false; }
  marken() { return [...this.liste.values()].map(v => ({ x: v.x, z: v.z, sym: v.sym, such: true })); }
}
