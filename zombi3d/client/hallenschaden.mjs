// 0.99.152 Gregor 11.12. (Paket F): zerschossene Hallen im Client – Stand vom Server ('wz' d, server/hallenschaden.mjs; client/zerstoerung.mjs reicht ihn weiter).
// Dachlöcher: Dach und Hallendecke werden per Shader ausgespart (client/innenschnitt.mjs dachLochU, die MAX_DACH nächsten), darunter liegen Schutthaufen, Brocken und
// verkohlte Balken (drei InstancedMesh für alle Hallen; neu gebaut, wenn sich etwas ändert), bei Tag fällt ein schwacher Lichtschacht herein (nur nahe Löcher).
// Rauch und Feuer: client/grossfeuer.mjs haus() – aus dem Dachloch bzw. dem herausgerissenen Wandstück steigt Qualm (HALLE.rauch s), schwere Treffer brennen erst
// (HALLE.feuer s); gezeigt werden nur die nächsten (RAUCH_NAH). Wandlöcher selbst (Öffnung, Mauerwerk, Kollision) macht client/zerstoerung.mjs wie bei Häusern.
import * as THREE from 'three';
import { verkohlen } from './kohle.mjs';
import { dachLochU, MAX_DACH } from './innenschnitt.mjs';
import { haufenGeometrie, brockenGeometrie } from './kriegsschaden.mjs';
import { schuttMaterial, teileMaterial } from './truemmerformen.mjs';
import { SPAREN } from './sparen.mjs';

export const HALLE_K = { feuer: 240, rauchNah: SPAREN ? 3 : 5, rauchWeit: 500, schacht: SPAREN ? 2 : 5, schachtNah: 70, takt: 0.5 };   // s Feuer (wie server HALLE.feuer); so viele Brände zugleich; m
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

export class HallenSchadenKlient {
  // k: { scene, gelaende, effekte, feuer: () => Grossfeuer, dachY: (x, z) => Dachhöhe oder NaN, hell: () => 0..1 Tageslicht, imHaus: nr => steht man in diesem Haus }
  constructor(k) {
    Object.assign(this, k); this.liste = []; this.netze = []; this.t = 0; this.keys = new Map(); this.brennt = new Map(); this.nr = 0;
    this.schaechte = Array.from({ length: HALLE_K.schacht }, () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1d2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
      m.visible = false; m.renderOrder = 2; this.scene.add(m); return m;
    });
  }
  // Server-Zeilen [nr, x, z (cm), r (dm), schwer, alter (s), Unterkante (cm), Boden (cm), nx, nz (1/100)]; neu = 0: ganzer Stand (Beitritt)
  anwenden(zeilen, neu) {
    if (!neu) { this.liste = []; for (const k of this.brennt.keys()) this.feuer?.()?.hausStopp(k); this.brennt.clear(); }
    const jetzt = performance.now() / 1000;
    for (const z of zeilen ?? []) {
      const [nr, x, zz, r, s, alter, y, b, nx, nz] = z, key = `${nr}:${x}:${zz}`;
      const e = { key, nr, x: x / 100, z: zz / 100, r: r / 10, s, t0: jetzt - alter, y: y / 100, b: b / 100, nx: nx / 100, nz: nz / 100 };
      const i = this.liste.findIndex(q => q.key === key);
      if (i >= 0) { const alt = this.liste[i]; if (alt.t0 !== e.t0 && this.brennt.has(alt.k)) { this.feuer?.()?.hausStopp(alt.k); this.brennt.delete(alt.k); } e.k = alt.k; this.liste[i] = e; }   // gewachsen: brennt neu
      else { e.k = -80000 - (this.nr++ % 100000); this.liste.push(e); }
      if (neu) this.staub(e);
    }
    this.bauen(); this.t = 0;
  }
  // frischer Treffer: Staub und Splitter
  staub(e) {
    const fx = this.effekte; if (!fx) return;
    if (e.r > 0) { const y = this.dach(e); fx.staub.ausstossen(e.x, y, e.z, 60, { v: [0, 1.5, 0], streu: e.r * 1.4, auf: 2.4, leben: 2.2 }); fx.staub.ausstossen(e.x, e.b + 1, e.z, 40, { streu: e.r, auf: 0.8, leben: 2 }); }
    else fx.funken?.ausstossen(e.x, e.b + 1.5, e.z, 12, { v: [e.nx * 4, 1, e.nz * 4], streu: 4, auf: 3, leben: 0.5 });
  }
  dach(e) { const y = this.dachY?.(e.x, e.z); return Number.isFinite(y) && y > e.y ? y : e.y + 6; }

  // Schutt unter den Dachlöchern: niedrige Haufen, Brocken, verkohlte Balken (fest je Loch)
  bauen() {
    for (const n of this.netze) { this.scene.remove(n); n.geometry.dispose(); } this.netze = [];
    const haufen = [], brocken = [], balken = [];
    for (const e of this.liste) {
      if (!(e.r > 0)) continue;
      const n = Math.round(2 + e.r * 1.2), h = j => hash(e.x * 7 + j, e.z * 3 - j);
      for (let j = 0; j < n; j++) { const a = h(j) * 6.283, d = Math.sqrt(h(j + 50)) * e.r * 0.7; haufen.push({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, y: e.b, ru: 0.6 + 0.7 * h(j + 9), rv: 0.5 + 0.6 * h(j + 19), hh: 0.18 + 0.32 * h(j + 29), w: a }); }
      for (let j = 0; j < n * 6; j++) { const a = h(j + 100) * 6.283, d = Math.sqrt(h(j + 200)) * e.r * 1.05; brocken.push({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, y: e.b, s: 0.15 + 0.4 * h(j + 300), w: a, kipp: h(j + 400) - 0.5, dunkel: h(j + 500) < 0.3 }); }
      for (let j = 0; j < Math.round(1 + e.r * 0.7); j++) { const a = h(j + 600) * 6.283, d = h(j + 700) * e.r * 0.6; balken.push({ x: e.x + Math.cos(a) * d, z: e.z + Math.sin(a) * d, y: e.b + 0.12 + 0.25 * h(j + 800), l: 2 + 2.5 * h(j + 900), w: h(j + 1000) * 6.283, kipp: (h(j + 1100) - 0.5) * 0.7 }); }
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    const dazu = m => { m.receiveShadow = true; m.castShadow = !SPAREN; m.frustumCulled = false; m.matrixAutoUpdate = false; this.scene.add(m); this.netze.push(m); };
    if (haufen.length) {
      this.haufenMat ??= schuttMaterial(!SPAREN);
      const m = new THREE.InstancedMesh(haufenGeometrie(), this.haufenMat, haufen.length);
      haufen.forEach((p, k) => { Q.setFromAxisAngle(V.set(0, 1, 0), -p.w); M.compose(V.set(p.x, p.y - 0.04, p.z), Q, S.set(p.ru, p.hh, p.rv)); m.setMatrixAt(k, M); }); dazu(m);
    }
    if (brocken.length) {
      this.brockenMat ??= teileMaterial(!SPAREN);
      const m = new THREE.InstancedMesh(brockenGeometrie(), this.brockenMat, brocken.length);
      brocken.forEach((p, k) => { Q.setFromEuler(E.set(p.kipp, p.w, p.kipp * 0.6)); M.compose(V.set(p.x, p.y + p.s * 0.15, p.z), Q, S.set(p.s, p.s, p.s)); m.setMatrixAt(k, M); m.setColorAt(k, p.dunkel ? C.setRGB(0.35, 0.33, 0.31) : C.setRGB(0.95, 0.93, 0.9)); }); dazu(m);
    }
    if (balken.length) {   // Dachträger/Pfetten aus Stahl und Holz, verrußt
      this.balkenMat ??= verkohlen(new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.9, metalness: 0.2 }));   // 20.12. Kohle (Schiefer, client/kohle.mjs)
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.22, 1), this.balkenMat, balken.length);
      balken.forEach((b, k) => { Q.setFromEuler(E.set(b.kipp, b.w, 0)); M.compose(V.set(b.x, b.y, b.z), Q, S.set(1, 1, b.l)); m.setMatrixAt(k, M); }); dazu(m);
    }
    this.zahl = { loecher: this.liste.filter(e => e.r > 0).length, wand: this.liste.filter(e => !e.r).length, haufen: haufen.length, brocken: brocken.length, balken: balken.length };
  }

  // jedes Bild (gedrosselt): Uniforms der nächsten Dachlöcher, Lichtschächte, Rauch und Feuer der nächsten Treffer
  aktualisieren(dt, v) {
    if ((this.t -= dt) > 0 || !this.liste.length) { if (!this.liste.length && dachLochU.uDachN.value) dachLochU.uDachN.value = 0; return; }
    this.t = HALLE_K.takt;
    const d = e => Math.hypot(e.x - v.x, e.z - v.z), nach = this.liste.map(e => ({ e, d: d(e) })).sort((a, b) => a.d - b.d);
    const dach = nach.filter(q => q.e.r > 0).slice(0, MAX_DACH);
    dach.forEach(({ e }, i) => dachLochU.uDachL.value[i].set(e.x, e.z, e.r, e.y));
    dachLochU.uDachN.value = dach.length;
    // Lichtschacht: von der Dachunterkante bis zum Boden, nur bei Tag und nah
    const hell = Math.max(0, Math.min(1, this.hell?.() ?? 1));
    this.schaechte.forEach((m, i) => {
      const q = dach[i], an = q && q.d < HALLE_K.schachtNah && hell > 0.15 && (this.imHaus?.(q.e.nr) ?? true);   // nur von drinnen (von außen sähe man einen Glaszylinder)
      m.visible = !!an; if (!an) return;
      const e = q.e, oben = this.dach(e) - 0.4, H = Math.max(1, oben - e.b);
      m.position.set(e.x, e.b + H / 2, e.z); m.scale.set(e.r * 0.8, H, e.r * 0.8); m.updateMatrix(); m.material.opacity = 0.05 * hell;
    });
    // Rauch/Feuer
    const feuer = this.feuer?.(); if (!feuer) return;
    const jetzt = performance.now() / 1000, NACH = 600;
    const soll = nach.filter(q => q.d < HALLE_K.rauchWeit && jetzt - q.e.t0 < (q.e.s ? HALLE_K.feuer : 0) + NACH).slice(0, HALLE_K.rauchNah).map(q => q.e);
    const ks = new Set(soll.map(e => e.k));
    for (const k of [...this.brennt.keys()]) if (!ks.has(k)) { feuer.hausStopp(k); this.brennt.delete(k); }
    for (const e of soll) {
      if (this.brennt.has(e.k)) continue;
      const oben = this.dach(e), fenster = e.r > 0
        ? [{ x: e.x, y: oben - 0.6, z: e.z, nx: 0, nz: 0, sx: Math.min(4, e.r * 0.9), sy: 1.2 }]   // Flammen schlagen aus dem Dachloch
        : [{ x: e.x + e.nx * 0.2, y: e.b + 2.6, z: e.z + e.nz * 0.2, nx: e.nx, nz: e.nz, sx: 2.4, sy: 2.4 }];   // … bzw. aus dem Wandloch
      const q = feuer.haus(e.k, e.x, e.b, e.z, e.r > 0 ? oben : e.b + 4, fenster, e.s ? HALLE_K.feuer : 0);
      if (q) { q.alter = jetzt - e.t0; q.menge = e.r > 0 ? (e.s ? 0.8 : 0.5) : 0.3; q.dick = e.r > 0 ? 0.5 : 0.3; }   // kein Hausbrand: schmalere, dünnere Säule (sonst verdeckt sie die ganze Front)
      this.brennt.set(e.k, true);
    }
  }
}
