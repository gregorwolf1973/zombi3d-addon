// Station „Schießlehrer“ am Schießstand (Ausbildung 3d, gemeinsam/schiesslehrer.mjs, server/schiesslehrer.mjs): Tafel, Sandsackstellung, Busch mit Nahscheibe
// 25 m dahinter, dazu die Klappscheiben auf der Bahn (100–400 m, je mit Entfernungsschild). Getroffene Scheiben klappen nach hinten um und stehen nach
// SL.umklapp s wieder auf (Nachricht 'scheiben' des Servers). Erst geladen, wenn der Schießstand eine Station meldet – das normale Spiel lädt davon nichts.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { SCHEIBE, SCHILD } from '../gemeinsam/schiesslehrer.mjs';
import { HUEGEL } from '../gemeinsam/standbuehne.mjs';
import { sandNetz } from './raender.mjs';

const M = {
  holz: new THREE.MeshLambertMaterial({ color: 0x7a5a3a }),
  scheibe: new THREE.MeshLambertMaterial({ color: 0x55633a, side: THREE.DoubleSide }),
  ring: new THREE.MeshLambertMaterial({ color: 0x6f7f4c, side: THREE.DoubleSide }),
  erde: new THREE.MeshLambertMaterial({ color: 0x6b5a43 }),
  kugelfang: new THREE.MeshLambertMaterial({ color: 0xcdb98e }),   // 12.12. heller Sandwall hinter der Scheibe: die olivgrüne Figur hebt sich ab
  pfahl: new THREE.MeshLambertMaterial({ color: 0x3d3d3d }),
};
function textTafel(zeilen, b = 512, h = 352, farbe = '#1d3b2a') {
  const c = document.createElement('canvas'); c.width = b; c.height = h; const g = c.getContext('2d');
  g.fillStyle = farbe; g.fillRect(0, 0, b, h); g.strokeStyle = '#d9c27a'; g.lineWidth = 10; g.strokeRect(5, 5, b - 10, h - 10);
  g.fillStyle = '#f3efe2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  zeilen.forEach(([t, px], i) => { g.font = `bold ${px}px sans-serif`; g.fillText(t, b / 2, h * (i + 1) / (zeilen.length + 1)); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}
// 12.12. Gregor: „Ich finde die 100-m-Bahn nicht, stelle jeweils Schilder auf“ – weiße Tafel, schwarze Schrift, roter Rand: auf 100–400 m gut zu lesen
function schildTex(zeilen, b = 512, h = 256) {
  const c = document.createElement('canvas'); c.width = b; c.height = h; const g = c.getContext('2d');
  g.fillStyle = '#f7f5ee'; g.fillRect(0, 0, b, h); g.strokeStyle = '#c0281e'; g.lineWidth = 22; g.strokeRect(11, 11, b - 22, h - 22);
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  zeilen.forEach(([t, px], i) => { g.font = `bold ${px}px sans-serif`; g.fillText(t, b / 2, h * (i + 1) / (zeilen.length + 1)); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}
// Tafel b × h m auf zwei Pfosten, Unterkante `unten` m, Vorderseite lokales +z
function schild(tex, b, h, unten) {
  const g = new THREE.Group(), bild = new THREE.MeshLambertMaterial({ map: tex });
  const brett = new THREE.Mesh(new THREE.BoxGeometry(b, h, 0.06), [M.holz, M.holz, M.holz, M.holz, bild, M.holz]); brett.position.y = unten + h / 2; g.add(brett);
  for (const x of [-b * 0.38, b * 0.38]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, unten + h, 0.1), M.holz); p.position.set(x, (unten + h) / 2, -0.08); g.add(p); }
  return g;
}
// Figurscheibe (Kopf und Rumpf) 0,5 × 0,75 m, Fuß im Ursprung, Vorderseite +z
function figurGeo() {
  const b = SCHEIBE.b / 2, h = SCHEIBE.h, s = new THREE.Shape();
  s.moveTo(-b, 0); s.lineTo(b, 0); s.lineTo(b, h * 0.62); s.quadraticCurveTo(b, h * 0.7, b * 0.5, h * 0.72); s.lineTo(b * 0.34, h * 0.74);
  s.absarc(0, h * 0.86, b * 0.42, -0.6, Math.PI + 0.6, false); s.lineTo(-b * 0.5, h * 0.72); s.quadraticCurveTo(-b, h * 0.7, -b, h * 0.62); s.lineTo(-b, 0);
  return new THREE.ShapeGeometry(s, 8);
}
export class SchiessStation {
  // k: { scene, gelaende }
  constructor(k) { Object.assign(this, k); this.gruppe = null; this.platz = null; this.scheiben = []; this.unten = new Set(); }
  naheTafel(x, z, r) { const t = this.platz?.tafel; return !!t && Math.hypot(x - t.x, z - t.z) <= r; }
  // sl = { tafel, sand, liegen, busch, nah, lehrer }, liste = Klappscheiben [{ id, ab, x, z, w, nah? }], bahn = { x, z, ux, uz } (Mitte der Startreihe, Richtung) oder null
  setzen(sl, liste, bahn = null) {
    if (!sl || this.platz) return;
    this.platz = sl; const g = this.gruppe = new THREE.Group(); g.name = 'schiesslehrer'; this.scene.add(g);
    const h = (x, z) => this.gelaende.hoeheAn(x, z, 0);
    // Tafel
    const t = sl.tafel, tafel = new THREE.Group(); tafel.position.set(t.x, h(t.x, t.z), t.z); tafel.rotation.y = t.w; g.add(tafel);
    const bild = new THREE.MeshLambertMaterial({ map: textTafel([['SCHIESSLEHRER', 52], ['Hauptfeldwebel Brandl', 34], ['7 Lektionen · Übung · Fragen', 28]]) });
    const brett = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.05), [M.holz, M.holz, M.holz, M.holz, bild, M.holz]); brett.position.y = 1.75; tafel.add(brett);
    for (const x of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.08), M.holz); p.position.set(x, 1.15, -0.06); tafel.add(p); }
    // Sandsackstellung quer zur Bahn
    const s = sl.sand, wall = sandNetz([[s.x, s.z, s.w + Math.PI / 2, 1.5, 0.6]], (x, z) => h(x, z), 0.5); if (wall) g.add(wall);
    // Busch (Quaternius, CC0) zwischen Lehrer und Nahscheibe
    (() => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l; })().loadAsync('modelle/pflanzen/Bush_Common.glb').then(d => {
      const b = d.scene, box = new THREE.Box3().setFromObject(b), gr = box.max.y - box.min.y || 1, f = 2.0 / gr;
      b.scale.setScalar(f); b.position.set(sl.busch.x, h(sl.busch.x, sl.busch.z) - box.min.y * f, sl.busch.z);
      b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.add(b);
    }).catch(() => {});
    // Klappscheiben
    const geo = figurGeo(), mitte = new THREE.CircleGeometry(0.09, 20);
    for (const q of liste ?? []) {
      const so = q.sockel ?? 0, y = h(q.x, q.z) + so, wurzel = new THREE.Group(); wurzel.position.set(q.x, y, q.z); wurzel.rotation.y = q.w; g.add(wurzel);   // q.w: Vorderseite zum Schützen (−Bahn) = lokales +z
      if (so > 0) { const sockel = new THREE.Mesh(new THREE.BoxGeometry(0.9, so + 0.3, 1.6), M.erde); sockel.position.set(0, -(so + 0.3) / 2 + 0.01, 0.1); wurzel.add(sockel); }   // 12.12. Erdwall unter der Scheibe (gemeinsam/schiesslehrer.mjs scheibeSockel)
      if (!q.nah) {   // Kugelfang (0,75 m, gemeinsam/schiesslehrer.mjs AUFBAU_BREIT) mit der Bahnnummer
        const fang = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5 + so, 0.5), M.kugelfang); fang.position.set(0, (1.5 - so) / 2 - 0.05, -0.7); wurzel.add(fang);
      }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 0.6), M.erde); wall.position.set(0, 0.16, 0.45); wurzel.add(wall);   // kleiner Erdwall davor
      const klappe = new THREE.Group(); klappe.position.y = SCHEIBE.mitte - SCHEIBE.h / 2; wurzel.add(klappe);
      const blatt = new THREE.Mesh(geo, M.scheibe); klappe.add(blatt);
      const ring = new THREE.Mesh(mitte, M.ring); ring.position.set(0, SCHEIBE.h * 0.45, 0.005); klappe.add(ring);
      const pfahl = new THREE.Mesh(new THREE.BoxGeometry(0.05, SCHEIBE.mitte - SCHEIBE.h / 2 + 0.05, 0.05), M.pfahl); pfahl.position.set(0, (SCHEIBE.mitte - SCHEIBE.h / 2) / 2, -0.03); wurzel.add(pfahl);
      if (!q.nah && (q.schild ?? true)) {   // Entfernungstafel (2,4 × 1,2 m, Unterkante 1,2 m – auch im Liegen über dem Gras)
        const t = schild(schildTex([[`${q.ab} m`, 150]]), SCHILD.b, SCHILD.h, SCHILD.unten); t.position.set(SCHILD.x, 0, 0.3); wurzel.add(t);
        // 14.12. Gregor: Schild direkt rechts neben seiner Scheibe (lokal +x = rechts), alle gleich groß; die Scheiben stehen als Fächer (gemeinsam/schiesslehrer.mjs WINKEL)
      }
      wurzel.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scheiben[q.id] = { klappe, winkel: 0 };
    }
    // 13.12. Gregor „Schilder Bahn 1, 2, 3 weg“: keine Bahnnummern mehr (nur noch eine Bahn)
    if (bahn) {   // 12.12. Wegweiser rechts der Startreihe: Blick die Bahn hinauf
      const qx = bahn.uz, qz = -bahn.ux, x = bahn.x + bahn.ux * 2 + qx * 10, z = bahn.z + bahn.uz * 2 + qz * 10;
      const w = schild(schildTex([['SCHIESSBAHN', 74], ['Scheiben 50 · 100 · 150 · 200 · 300 · 400 m  ↑', 32], ['Liegend: oben auf dem Schützenhügel', 30]], 768, 288), 2.6, 1.0, 1.1);
      w.position.set(x, h(x, z), z); w.rotation.y = Math.atan2(-bahn.ux, -bahn.uz); g.add(w);
      w.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    }
    tafel.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  scheibenSetzen(ids) { this.unten = new Set(ids ?? []); }
  aktualisieren(dt) { for (const [i, s] of this.scheiben.entries()) { if (!s) continue; const soll = this.unten.has(i) ? -Math.PI / 2 * 0.95 : 0; if (s.winkel !== soll) { s.winkel += Math.sign(soll - s.winkel) * Math.min(Math.abs(soll - s.winkel), dt * (soll ? 9 : 2.5)); s.klappe.rotation.x = s.winkel; } } }
}

// Ausbildung 3a: Lehrsaal im Freien – Tafel und vier Bänke (gemeinsam/lehrsaal.mjs lsAufstellung). Prüfung am Fenster (client/lehrsaalui.mjs).
export class LehrsaalStation {
  constructor(k) { Object.assign(this, k); this.gruppe = null; this.platz = null; }
  naheTafel(x, z, r) { const t = this.platz?.tafel; return !!t && Math.hypot(x - t.x, z - t.z) <= r; }
  setzen(ls) {
    if (!ls || this.platz) return;
    this.platz = ls; const g = this.gruppe = new THREE.Group(); g.name = 'lehrsaal'; this.scene.add(g);
    const h = (x, z) => this.gelaende.hoeheAn(x, z, 0), t = ls.tafel, tafel = new THREE.Group(); tafel.position.set(t.x, h(t.x, t.z), t.z); tafel.rotation.y = t.w; g.add(tafel);
    const bild = new THREE.MeshLambertMaterial({ map: textTafel([['LEHRSAAL', 56], ['Prüfungen zu Vorsorge, Schutz,', 28], ['Erster Hilfe, Brand, Führen, Draußen', 28], ['10 Fragen · 8 richtig = bestanden', 28]]) });
    const brett = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 0.05), [M.holz, M.holz, M.holz, M.holz, bild, M.holz]); brett.position.y = 1.8; tafel.add(brett);
    for (const x of [-0.9, 0.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.08), M.holz); p.position.set(x, 1.25, -0.06); tafel.add(p); }
    const sitz = new THREE.BoxGeometry(1.8, 0.06, 0.32), bein = new THREE.BoxGeometry(0.07, 0.42, 0.28);
    for (const b of ls.baenke) {
      const bank = new THREE.Group(); bank.position.set(b.x, h(b.x, b.z), b.z); bank.rotation.y = b.w; g.add(bank);
      const s = new THREE.Mesh(sitz, M.holz); s.position.y = 0.45; bank.add(s);
      for (const x of [-0.75, 0.75]) { const l = new THREE.Mesh(bein, M.holz); l.position.set(x, 0.21, 0); bank.add(l); }
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
}
