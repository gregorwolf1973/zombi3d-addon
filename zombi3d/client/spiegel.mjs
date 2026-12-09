// 0.93.0 Gregor: „Bring im Safehouse einen Spiegel an, in dem ich mich sehen kann“ + Testmenü „Spiegel an/aus“.
// Standspiegel (1 × 2 m, Holzrahmen) in der Kirche neben den Startplätzen, gegenüber der Safehouse-Kiste, Blick zur Mitte der Startreihen.
// Spiegelbild: three.js Reflector (client/lib/jsm/objects/Reflector.js, MIT). Er zeichnet die Szene ein zweites Mal – darum nur, wenn man im Safehouse
// und näher als NAH m ist. In der Ego-Sicht ist die eigene Figur sonst nur Schatten (figur.nurSchatten): für das Spiegelbild kurz sichtbar.
import * as THREE from 'three';
import { Reflector } from './lib/jsm/objects/Reflector.js';

export const SPIEGEL = Object.freeze({ breite: 1.0, hoehe: 1.9, boden: 0.12, d: 6.4, a: -4.4, nah: 14, aufloesung: 512, max: 2048, weit: 30 });
const SCHLUESSEL = 'z3d_spiegel';

export class Spiegel {
  constructor({ scene, innen, gelaende, figur }) {
    this.figur = figur; this.innen = innen; this.an = localStorage.getItem(SCHLUESSEL) !== 'aus';
    const safe = innen?.haeuser.findIndex(h => h.plan.lager), lager = safe >= 0 ? innen.haeuser[safe].plan.lager : null;
    this.safe = safe ?? -1; this.gruppe = null; if (!lager?.start?.length) return;
    // Rahmen der Halle aus den Startplätzen (gemeinsam/innenmoebel.mjs): Reihe 0 bei d = 5,8 m, Mitte = start[2], Blick = Richtung in die Halle
    const m = lager.start[2], w = m.blick, ix = Math.sin(w), iz = Math.cos(w), tx = -iz, tz = ix;
    const x = m.x + ix * (SPIEGEL.d - 5.8) + tx * SPIEGEL.a, z = m.z + iz * (SPIEGEL.d - 5.8) + tz * SPIEGEL.a, y = gelaende.hoeheAn(x, z, 0);
    const g = this.gruppe = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(tx, tz);   // Spiegelfläche (+z) zeigt zur Mitte der Startreihen
    const px = Math.min(1024, SPIEGEL.aufloesung * (devicePixelRatio || 1));
    this.flaeche = new Reflector(new THREE.PlaneGeometry(SPIEGEL.breite, SPIEGEL.hoehe), { textureWidth: px * SPIEGEL.breite / SPIEGEL.hoehe | 0, textureHeight: px | 0, color: new THREE.Color().setRGB(0.5, 0.5, 0.5), clipBias: 0.003 });
    this.flaeche.position.set(0, SPIEGEL.boden + SPIEGEL.hoehe / 2, 0.035); g.add(this.flaeche);
    this.glas = new THREE.Mesh(this.flaeche.geometry, new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.9, roughness: 0.15 })); this.glas.position.copy(this.flaeche.position); g.add(this.glas);   // fern/aus: nur Glanz
    const vor = this.flaeche.onBeforeRender, puffer = new THREE.Vector2();
    this.aus = []; this.mitte = new THREE.Vector3(); this.ort = new THREE.Vector3();
    this.flaeche.onBeforeRender = (r, s, c) => {   // eigene Figur fürs Spiegelbild sichtbar machen (Ego), danach zurück
      // 0.99.6 Gregor: „Am Tablet ist das Spiegelbild sehr gut, am PC mit hoher Grafik sehr schlecht“ – die Größe hing am Pixelverhältnis des Geräts (PC 1 → 512 px,
      // Tablet 2–3 → 1024 px) und hatte das Format des Spiegels. Der Reflector bildet aber das ganze Kamerabild auf seine Textur ab (Projektion): Größe und Seitenverhältnis
      // wie das Bild selbst (Bildschirm × Grafikstufe), höchstens SPIEGEL.max px hoch
      const b = r.getDrawingBufferSize(puffer), k = Math.min(1, SPIEGEL.max / b.y), w = Math.round(b.x * k), h = Math.round(b.y * k), rt = this.flaeche.getRenderTarget();
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      const f = this.figur?.(), war = !!f?.nurS; if (war) f.nurSchatten(false);
      // 0.99.27 Grafiklast: im Spiegeldurchgang nur, was näher als SPIEGEL.weit m ist (vorher die ganze Stadt: +2 Mio. Dreiecke, ~500 Zeichenaufrufe; die schräge
      // Schnittebene des Reflectors ersetzt die ferne Grenze der Kamera, darum hier von Hand) – ganze Objekte der obersten Ebene, deren Hülle ganz weiter weg liegt
      const aus = this.aus; aus.length = 0; this.gruppe.getWorldPosition(this.mitte);
      for (const o of s.children) { if (!o.visible || o === this.gruppe || o.isLight) continue; const r0 = o.geometry ? (o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere))?.radius ?? 0 : 0;   // 0.99.54 Lichter nie ausblenden: eine andere Lichtzahl baut alle Shader neu (Hänger von Sekunden)
        if (o.isInstancedMesh || (o.geometry && r0 > 500)) continue; o.getWorldPosition(this.ort); if (this.ort.distanceTo(this.mitte) - r0 * o.scale.x > SPIEGEL.weit) { o.visible = false; aus.push(o); } }
      vor.call(this.flaeche, r, s, c); if (war) f.nurSchatten(true);
      for (const o of aus) o.visible = true;
    };
    const holz = new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.6 }), r = 0.06, B = SPIEGEL.breite, H = SPIEGEL.hoehe, b0 = SPIEGEL.boden;
    const leiste = (bx, by, bz, px2, py, pz) => { const k = new THREE.Mesh(new THREE.BoxGeometry(bx, by, bz), holz); k.position.set(px2, py, pz); k.castShadow = true; g.add(k); };
    leiste(B + 2 * r, r, 0.06, 0, b0 - r / 2, 0); leiste(B + 2 * r, r, 0.06, 0, b0 + H + r / 2, 0);
    leiste(r, H, 0.06, -(B + r) / 2, b0 + H / 2, 0); leiste(r, H, 0.06, (B + r) / 2, b0 + H / 2, 0);
    leiste(B * 0.98, H * 0.98, 0.02, 0, b0 + H / 2, -0.01);                     // Rückwand
    leiste(0.08, 0.04, 0.7, -(B + r) / 2, 0.02, -0.1); leiste(0.08, 0.04, 0.7, (B + r) / 2, 0.02, -0.1);   // Füße
    scene.add(g); this.aktualisieren(null);
  }
  schalten(an = !this.an) { this.an = an; localStorage.setItem(SCHLUESSEL, an ? 'an' : 'aus'); if (this.gruppe) this.gruppe.visible = an; return an; }
  // v: eigene Lage { x, z, ebene }; Spiegelbild nur im Safehouse in der Nähe (sonst kein zweiter Zeichendurchgang)
  aktualisieren(v) {
    if (!this.gruppe) return; this.gruppe.visible = this.an;
    const p = this.gruppe.position, nah = !!v && !v.ebene && Math.hypot(v.x - p.x, v.z - p.z) < SPIEGEL.nah && this.innen.hausAn(v.x, v.z) === this.safe;
    this.flaeche.visible = this.an && nah; this.glas.visible = !this.flaeche.visible;
  }
}
