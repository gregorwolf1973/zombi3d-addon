// Kulisse hinter den Rändern (0.39.0): rund 500 m tief um die Spielkarte, nicht begehbar und billig – Gelände aus dem Höhenmodell (12,5 m), Bodenbild (1 m/Bildpunkt),
// einfache Hausblöcke (aus LoD2: Wände + Sattel-/Flachdach, ein zusammengefasstes Netz je Kachel), Wald als gekreuzte Bildflächen, die Isar als Wasserfläche und am Horizont die
// Alpen (Silhouetten aus Copernicus DEM GLO-30, ein Zylinder mit einem Bild). Je Kachel (250 m) geladen vom eigenen KachelPlan, nur in Sichtweite des Spielers, ohne die
// 6 × 6 Kacheln der Spielkarte. Daten: welt/kulisse/ (tools/kulisse_bauen.py, tools/alpen_bauen.py). Quellen: siehe CREDITS.md.
import * as THREE from 'three';
import { KachelPlan, kachelListe } from '../gemeinsam/kacheln.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

const ALPEN_RADIUS = 0.86, BAUM_BIS = 330;   // m: Waldflächen nur in dieser Nähe   // Anteil der Fernebene der Kamera
const farbeLin = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

// Bäume als zwei gekreuzte Flächen: Bildatlas mit Nadel- und Laubbaum
function baumAtlas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); let s = 5; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const nadel = (x0) => { g.fillStyle = '#2d4a2a'; for (let k = 0; k < 6; k++) { const y = 240 - k * 36, w = 52 - k * 7; g.beginPath(); g.moveTo(x0 + 64, y - 70); g.lineTo(x0 + 64 + w, y); g.lineTo(x0 + 64 - w, y); g.closePath(); g.fill(); } g.fillStyle = '#3d6236'; for (let k = 0; k < 90; k++) { g.fillRect(x0 + 64 + (r() - 0.5) * 70 * (1 - k / 130), 40 + r() * 200, 4, 4); } g.fillStyle = '#3a2a1c'; g.fillRect(x0 + 60, 236, 8, 20); };
  const laub = (x0) => { g.fillStyle = '#3a6130'; g.beginPath(); g.ellipse(x0 + 64, 110, 56, 80, 0, 0, 7); g.fill(); for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(${60 + r() * 50},${100 + r() * 70},${40 + r() * 30},.85)`; g.beginPath(); g.arc(x0 + 64 + (r() - 0.5) * 100, 110 + (r() - 0.5) * 140, 3 + r() * 6, 0, 7); g.fill(); } g.fillStyle = '#4a3624'; g.fillRect(x0 + 60, 180, 9, 76); };
  nadel(0); laub(128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}

export class Kulisse {
  // daten: kulisse.json; basis: Ordner der Weltdaten; scene: Staffel; gelaende: Gelaende der Spielkarte; meta: Karte
  constructor({ daten, basis, scene, gelaende, meta, alpen }) {
    this.d = daten; this.basis = basis; this.scene = scene; this.gelaende = gelaende; this.R = rahmen(meta); this.alpenDaten = alpen;
    const liste = kachelListe({ groesse: daten.groesse, kachel: daten.kachel, xw: daten.xw, zn: daten.zn }), da = new Set(daten.kacheln.map(([i, j]) => i * Math.round(daten.groesse / daten.kachel) + j));
    this.kacheln = liste.filter(t => da.has(t.k)).map((t, k) => ({ ...t, nr: t.k, k }));   // dichte Nummern für den Plan
    this.plan = new KachelPlan(this.kacheln);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.baumMat = new THREE.MeshLambertMaterial({ map: baumAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
    this.zaehler = { kacheln: 0, haeuser: 0, baeume: 0 };
    this.radius = 600;
    this.plan.ebene({ name: 'kulisse', radius: () => this.radius, luft: 80, weich: true,
      holen: t => this.holen(t), bauen: (t, daten) => this.bauen(t, daten), entladen: i => this.entladen(i),
      beiAbstand: (i, d) => { if (i.baeumeNetz) i.baeumeNetz.visible = d < BAUM_BIS; } });   // ferne Kacheln ohne Waldflächen (ein Zeichenaufruf und bis zu 3 600 Dreiecke weniger; das Bodenbild zeigt den Wald von oben)
    this.wasserBauen();
    if (alpen) this.alpenBauen(alpen);
  }
  setzeRadius(r) { this.radius = r; }
  async holen(t) {
    const n = `k_${t.i}_${t.j}`, [daten, bild] = await Promise.all([fetch(`${this.basis}kulisse/${n}.json`).then(r => r.json()), new Promise((ok, fehl) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fehl; i.src = `${this.basis}kulisse/${n}.jpg`; })]);
    return { daten, bild };
  }
  // jedes Bild: Betrachter und Voraus-Punkte (kachelWelt.punkte); budget in ms
  aktualisieren(punkte, budget = 3) { this.plan.planen(punkte); this.plan.arbeiten(budget); }
  *bauen(t, { daten, bild }) {   // Generator: Gelände, Häuser und Bäume in getrennten Schritten (der KachelPlan gibt dazwischen das Bild frei: kein Ruckler beim Nachladen)
    const d = this.d, Z = d.zelle, NZ = Math.round(d.kachel / Z), x0 = t.x0, objekte = [];
    // Kachel (i, j von Süden): ihre Nordkante ist t.z0 (z kleiner = Norden) – kachelListe: z0 = Nordkante der Kachel
    const zN = t.z0, h = daten.h, V = NZ + 1;
    const pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), col = new Float32Array(V * V * 3).fill(1);
    const R = this.R;
    for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
      const x = x0 + a * Z, z = zN + b * Z, k = b * V + a;
      let y = h[b][a]; if (Math.abs(x - R.xw) < 0.01 && z >= R.zn - 0.01 && z <= R.zs + 0.01 || Math.abs(x - R.xe) < 0.01 && z >= R.zn - 0.01 && z <= R.zs + 0.01 || Math.abs(z - R.zn) < 0.01 && x >= R.xw - 0.01 && x <= R.xe + 0.01 || Math.abs(z - R.zs) < 0.01 && x >= R.xw - 0.01 && x <= R.xe + 0.01) y -= 0.7;   // unter dem Rand der Spielkarte: keine Fugen
      pos.set([x, y, z], k * 3); uv.set([a / NZ, 1 - b / NZ], k * 2);
      const hl = h[b][Math.max(0, a - 1)], hr = h[b][Math.min(NZ, a + 1)], hu = h[Math.max(0, b - 1)][a], hd = h[Math.min(NZ, b + 1)][a];
      const nx = (hl - hr) / (2 * Z), nz = (hu - hd) / (2 * Z), l = Math.hypot(nx, 1, nz); nor.set([nx / l, 1 / l, nz / l], k * 3);
    }
    const idx = []; for (let b = 0; b < NZ; b++) for (let a = 0; a < NZ; a++) { const k = b * V + a; idx.push(k, k + V, k + 1, k + 1, k + V, k + V + 1); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeBoundingSphere();
    const tex = new THREE.Texture(bild); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2; tex.needsUpdate = true;
    const boden = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ map: tex })); boden.receiveShadow = false; objekte.push(boden);
    const hoeheAn = (x, z) => { const fa = (x - x0) / Z, fb = (z - zN) / Z, a = Math.max(0, Math.min(NZ - 1, Math.floor(fa))), b = Math.max(0, Math.min(NZ - 1, Math.floor(fb))), ta = Math.max(0, Math.min(1, fa - a)), tb = Math.max(0, Math.min(1, fb - b)); return (h[b][a] * (1 - ta) + h[b][a + 1] * ta) * (1 - tb) + (h[b + 1][a] * (1 - ta) + h[b + 1][a + 1] * ta) * tb; };
    yield;
    // Häuser: Wände und Dach in einem Netz mit Eckfarben (je Schritt 30 Häuser)
    if (daten.haeuser.length) { const hb = this.haeuserBau(); for (let i = 0; i < daten.haeuser.length; i += 30) { hb.add(daten.haeuser.slice(i, i + 30)); yield; } const m = hb.netz(); if (m) objekte.push(m); this.zaehler.haeuser += daten.haeuser.length; }
    let baeume = null; if (daten.baeume.length) { const bb = this.baumBau(hoeheAn, t.k); for (let i = 0; i < daten.baeume.length; i += 200) { bb.add(daten.baeume.slice(i, i + 200)); yield; } baeume = bb.netz(); objekte.push(baeume); this.zaehler.baeume += daten.baeume.length; }
    for (const o of objekte) this.scene.add(o);
    this.zaehler.kacheln++;
    return { objekte, baeumeNetz: baeume, haeuser: daten.haeuser.length, baeume: daten.baeume.length, tex };
  }
  haeuserBau() {
    const p = [], n = [], c = [], ix = [];
    const tri = (a, b, d, f, farbe) => { const k = p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; for (const q of [a, b, d]) { p.push(...q); n.push(nx / l, ny / l, nz / l); c.push(farbe.r, farbe.g, farbe.b); } ix.push(k, k + 1, k + 2); void f; };
    const add = liste => { for (const hs of liste) {
      const r = hs.r, wand = farbeLin(...hs.w), dach = farbeLin(...hs.d), g = hs.g - 0.5, t = hs.t, f = hs.f; if (r.length < 3) continue;
      for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; tri([a[0], g, a[1]], [b[0], g, b[1]], [b[0], t, b[1]], 0, wand); tri([a[0], g, a[1]], [b[0], t, b[1]], [a[0], t, a[1]], 0, wand); }
      if (hs.k === 1) {   // Satteldach auf dem umschließenden Rechteck (Längsrichtung u)
        const [ux, uz] = hs.u, vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (const [x, z] of r) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        const P = (u, v, y) => [u * ux + v * vx, y, u * uz + v * vz], vm = (v0 + v1) / 2, ue = 0.35;
        const A = P(u0 - ue, v0 - ue, t), B = P(u1 + ue, v0 - ue, t), C = P(u1 + ue, v1 + ue, t), D = P(u0 - ue, v1 + ue, t), E = P(u0 - ue, vm, f), F = P(u1 + ue, vm, f);
        tri(A, B, F, 0, dach); tri(A, F, E, 0, dach); tri(D, E, F, 0, dach); tri(D, F, C, 0, dach); tri(A, E, D, 0, wand); tri(B, C, F, 0, wand);
      } else {   // Flachdach: Polygon
        const ctr = r.map(([x, z]) => new THREE.Vector2(x, z)), tris = THREE.ShapeUtils.triangulateShape(ctr, []);
        for (const [a, b, d] of tris) tri([r[a][0], t, r[a][1]], [r[b][0], t, r[b][1]], [r[d][0], t, r[d][1]], 0, dach);
      }
    }
    };
    const netz = () => {
    if (!ix.length) return null;
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); gg.setIndex(ix.length > 65000 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1)); gg.computeBoundingSphere();
    const m = new THREE.Mesh(gg, this.mat); return m;
    };
    return { add, netz };
  }
  baumBau(hoeheAn, seed) {
    const p = [], n = [], uv = [], c = [], ix = []; let s = seed * 977 + 13; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const add = liste => { for (const [x, z, hh] of liste) {
      const h = Math.max(6, Math.min(34, hh)) * (0.9 + r() * 0.2), nadel = r() < 0.55, w = h * (nadel ? 0.38 : 0.5), y0 = hoeheAn(x, z) - 0.4, tint = 0.72 + r() * 0.28, ang = r() * Math.PI, u0 = nadel ? 0 : 0.5;
      for (let q = 0; q < 2; q++) {
        const a = ang + q * Math.PI / 2, dx = Math.cos(a) * w, dz = Math.sin(a) * w, k = p.length / 3;
        p.push(x - dx, y0, z - dz, x + dx, y0, z + dz, x + dx, y0 + h, z + dz, x - dx, y0 + h, z - dz);
        for (let i = 0; i < 4; i++) { n.push(0, 1, 0); c.push(tint, tint, tint); }
        uv.push(u0, 0, u0 + 0.5, 0, u0 + 0.5, 1, u0, 1); ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    } };
    const netz = () => {
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); gg.setIndex(ix.length > 65000 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1)); gg.computeBoundingSphere();
    return new THREE.Mesh(gg, this.baumMat);
    };
    return { add, netz };
  }
  entladen(i) {
    for (const o of i.objekte) { this.scene.remove(o); o.geometry.dispose(); if (o.material !== this.baumMat && o.material !== this.mat) { o.material.map?.dispose(); o.material.dispose(); } }
    i.tex?.dispose(); this.zaehler.kacheln--; this.zaehler.haeuser -= i.haeuser; this.zaehler.baeume -= i.baeume;
  }
  // Wasserflächen (Isar, Bäche): ALKIS-Gewässerflächen, in Dreiecke zerlegt, auf höchstens 14 m Kantenlänge unterteilt, auf das Gelände gelegt (Spielkarte: genau, sonst grobes Raster)
  wasserBauen() {
    const d = this.d, G = d.hoehe, hg = (x, z) => { const R = this.R; if (x >= R.xw && x <= R.xe && z >= R.zn && z <= R.zs) return this.gelaende.hoeheAn(x, z); const fa = (x - d.xw) / G.zelle, fb = (z - d.zn) / G.zelle, a = Math.max(0, Math.min(G.n - 2, Math.floor(fa))), b = Math.max(0, Math.min(G.n - 2, Math.floor(fb))), ta = Math.max(0, Math.min(1, fa - a)), tb = Math.max(0, Math.min(1, fb - b)); return (G.h[b * G.n + a] * (1 - ta) + G.h[b * G.n + a + 1] * ta) * (1 - tb) + (G.h[(b + 1) * G.n + a] * (1 - ta) + G.h[(b + 1) * G.n + a + 1] * ta) * tb; };
    const p = [], ix = [];
    const teile = (a, b, c, tiefe, aus) => { const l = [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1])], m = Math.max(...l); if (m <= 14 || tiefe > 6) { aus.push([a, b, c]); return; } const i = l.indexOf(m), mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (i === 0) { const q = mid(a, b); teile(a, q, c, tiefe + 1, aus); teile(q, b, c, tiefe + 1, aus); } else if (i === 1) { const q = mid(b, c); teile(a, b, q, tiefe + 1, aus); teile(a, q, c, tiefe + 1, aus); } else { const q = mid(c, a); teile(a, b, q, tiefe + 1, aus); teile(q, b, c, tiefe + 1, aus); } };
    for (const ring of d.wasser) {
      if (ring.length < 4) continue; const r = ring.slice(0, ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? -1 : undefined);
      const tris = THREE.ShapeUtils.triangulateShape(r.map(([x, z]) => new THREE.Vector2(x, z)), []), aus = [];
      for (const [a, b, c] of tris) teile(r[a], r[b], r[c], 0, aus);
      for (const t of aus) { const k = p.length / 3; for (const q of t) p.push(q[0], hg(q[0], q[1]) + 0.18, q[1]); ix.push(k, k + 1, k + 2); }
    }
    if (!ix.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix.length > 65000 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    // computeVertexNormals dreht je nach Umlaufsinn: alle Normalen nach oben
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
    this.wasser = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8fc0c6, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.wasser.renderOrder = 1; this.scene.add(this.wasser); this.zaehler.wasserDreiecke = ix.length / 3;
  }
  // Alpen: Zylinder um die Kamera, Spalte = Himmelsrichtung (Uhrzeigersinn ab Norden)
  alpenBauen({ bild, daten }) {
    const N = 192, hoch = a => Math.tan(a * Math.PI / 180), unten = hoch(daten.winkelUnten), oben = hoch(daten.winkelOben), p = [], uv = [], ix = [];
    for (let i = 0; i <= N; i++) { const a = i / N * 2 * Math.PI, x = Math.sin(a), z = -Math.cos(a); p.push(x, unten, z, x, oben, z); uv.push(i / N, 0, i / N, 1); if (i < N) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const tex = new THREE.Texture(bild); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
    this.alpen = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, color: 0xffffff }));
    this.alpen.renderOrder = -10; this.alpen.frustumCulled = false; this.scene.add(this.alpen);
  }
  // jedes Bild: Alpen mit der Kamera, Farbe nach dem Dunst des Himmels (Tag hell, Abend warm, Nacht dunkel)
  vorBild(kamera, nebelFarbe, szene) {
    if (!this.alpen) return;
    const r = kamera.far * ALPEN_RADIUS; this.alpen.position.copy(kamera.position); this.alpen.scale.setScalar(r);
    // Paket J: Nebel und Regen verkürzen die Sicht (Nebel- und Regenstärke der Szene, ohne Tageszeit) – die Berge verschwinden im Dunst, statt (fog: false) davor stehen zu bleiben
    const sicht = szene ? (1 - 0.82 * szene.nebel) * (1 - 0.35 * szene.regen) : 1, t0 = Math.max(0, Math.min(1, (sicht - 0.45) / 0.45)), v = t0 * t0 * (3 - 2 * t0);
    this.alpen.visible = v > 0.01; this.alpen.material.opacity = v; if (!this.alpen.visible) return;
    const t = this.alpen.material.color; t.setRGB(Math.min(1.15, nebelFarbe.r / 0.4), Math.min(1.15, nebelFarbe.g / 0.57), Math.min(1.15, nebelFarbe.b / 0.79));   // 0xa9c7e6 (Tageshimmel) in Linearfarben ≈ (0.40, 0.57, 0.79) = 1
  }
}

// Kulisse laden (leise, wenn die Daten fehlen); alpen.png wird als Bild geholt, im Sparmodus alpen_klein.png (2048 × 128 statt 8192 × 256)
export async function kulisseBauen({ scene, basis, daten, sparsam = false }) {
  let d; try { const r = await fetch(basis + 'kulisse/kulisse.json'); if (!r.ok) return null; d = await r.json(); } catch { return null; }
  let alpen = null; try { const [json, bild] = await Promise.all([fetch(basis + 'kulisse/alpen.json').then(r => r.json()), new Promise((ok, fehl) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fehl; i.src = basis + (sparsam ? 'kulisse/alpen_klein.png' : 'kulisse/alpen.png'); })]); alpen = { daten: json, bild }; } catch { /* ohne Alpen */ }
  return new Kulisse({ daten: d, basis, scene, gelaende: daten.gelaende, meta: daten.meta, alpen });
}
