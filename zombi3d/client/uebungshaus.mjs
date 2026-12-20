// Übungshaus für den Häuserkampf (Paket 4, gemeinsam/uebungshaus.mjs, server/stationen.mjs): Betonwände im Stil des Übungsdorfs Schnöggersburg –
// grauer Sichtbeton mit Schalungsfugen und Wasserflecken, leere Fenster- und Türöffnungen, Flachdach mit Attika, Hausnummer an der Front,
// Tafel „Häuserkampf“. Das Dach verschwindet, solange die Kamera im Haus ist (Schulterblick von oben, Licht im Raum).
import * as THREE from 'three';
import { canvasTex, zeilen, tafel } from './stationen.mjs';
import { englisch } from './uebersetzung.mjs';
import { imHaus } from '../gemeinsam/uebungshaus.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

let betonTex = null;
function beton() {
  betonTex ??= canvasTex(256, 256, (x, b) => {
    x.fillStyle = '#a9a7a0'; x.fillRect(0, 0, b, b);
    for (let i = 0; i < 2400; i++) { const v = 150 + Math.random() * 40 | 0; x.fillStyle = `rgba(${v},${v - 2},${v - 8},0.35)`; x.fillRect(Math.random() * b, Math.random() * b, 2, 2); }
    x.strokeStyle = 'rgba(70,70,66,0.35)'; x.lineWidth = 2; for (let y = 0; y <= b; y += 64) { x.beginPath(); x.moveTo(0, y); x.lineTo(b, y); x.stroke(); }   // Schalungsfugen
    for (let i = 0; i < 5; i++) { const gx = Math.random() * b, gr = x.createLinearGradient(0, 0, 0, b); gr.addColorStop(0, 'rgba(60,58,50,0.28)'); gr.addColorStop(1, 'rgba(60,58,50,0)'); x.fillStyle = gr; x.fillRect(gx, 0, 10 + Math.random() * 18, b * (0.4 + Math.random() * 0.5)); }   // Wasserflecken
  });
  betonTex.wrapS = betonTex.wrapT = THREE.RepeatWrapping;
  return betonTex;
}

export class UhHaus {
  constructor({ scene, gelaende }) { this.scene = scene; this.gelaende = gelaende; this.gruppe = null; this.dach = null; this.H = null; }
  y(x, z) { return this.gelaende.terrainAn ? this.gelaende.terrainAn(x, z) : this.gelaende.hoeheAn(x, z, 0); }
  setzen(H) {
    this.entfernen(); if (!H?.waende) return; this.H = H;
    const g = this.gruppe = new THREE.Group(); g.name = 'uebungshaus'; this.scene.add(g);
    const tex = beton(), wandM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }), innenM = new THREE.MeshStandardMaterial({ color: 0xbdbab2, roughness: 0.95 });
    const y0 = H.boden, d = H.dick, hoch = H.hoch, rand = H.ecken;
    const aussen = new Set(H.waende.slice(0, 4));   // die ersten vier Wände sind Außenwände (gemeinsam/uebungshaus.mjs WAENDE)
    // Quader von a bis b entlang einer Wand (Weltmaß), Höhe y1–y2
    const quader = (w, a, b, y1, y2, mat, dicke = d) => {
      const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), ex = (w.x1 - w.x0) / L, ez = (w.z1 - w.z0) / L, l = b - a; if (l <= 0.01 || y2 - y1 <= 0.01) return;
      const geo = new THREE.BoxGeometry(l, y2 - y1, dicke), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * l / 3, uv.getY(i) * (y2 - y1) / 3);   // Textur in Weltmaß
      const m = new THREE.Mesh(geo, mat), s = (a + b) / 2;
      m.position.set(w.x0 + ex * s, y0 + (y1 + y2) / 2, w.z0 + ez * s); m.rotation.y = Math.atan2(-ez, ex); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    for (const w of H.waende) {
      const mat = aussen.has(w) ? wandM : innenM, top = aussen.has(w) ? hoch + H.attika : hoch;
      for (const t of w.teile) {
        if (!t.loch) { quader(w, t.a, t.b, 0, top, mat); continue; }
        if (t.loch[0] > 0) quader(w, t.a, t.b, 0, t.loch[0], mat);   // Brüstung
        quader(w, t.a, t.b, t.loch[1], top, mat);                     // Sturz
      }
    }
    // Ecken der Außenwände schließen
    for (const e of rand) { const m = new THREE.Mesh(new THREE.BoxGeometry(d, hoch + H.attika, d), wandM); m.position.set(e.x, y0 + (hoch + H.attika) / 2, e.z); m.castShadow = true; g.add(m); }
    // Boden (Estrich) und Sockel; Flachdach
    const form = new THREE.Shape(rand.map(p => new THREE.Vector2(p.x, -p.z)));
    // Estrich: folgt dem Gelände (das steigt unter dem Haus etwas an; die Figuren laufen auf dem Gelände)
    const NU = 24, NV = 18, pos = [], idx = [], [A, B, C, D] = rand;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const s = i / NU, t = j / NV, x = A.x * (1 - s) * (1 - t) + B.x * s * (1 - t) + C.x * s * t + D.x * (1 - s) * t, z = A.z * (1 - s) * (1 - t) + B.z * s * (1 - t) + C.z * s * t + D.z * (1 - s) * t;
      pos.push(x, Math.max(y0, this.y(x, z)) + 0.03, z);
      if (i < NU && j < NV) { const a = j * (NU + 1) + i; idx.push(a, a + NU + 1, a + 1, a + 1, a + NU + 1, a + NU + 2); }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals();
    if (bg.attributes.normal.getY(0) < 0) { idx.reverse(); bg.setIndex(idx); bg.computeVertexNormals(); }
    const boden = new THREE.Mesh(bg, texturieren(new THREE.MeshStandardMaterial({ color: 0x8f8c85, roughness: 0.95 }), SP.beton, 1.5, 0.8)); boden.receiveShadow = true; g.add(boden);
    const sockelMin = Math.min(...rand.map(p => this.y(p.x, p.z)));
    if (sockelMin < y0 - 0.05) for (const w of H.waende.slice(0, 4)) quader(w, 0, w.L, sockelMin - y0 - 0.2, 0.02, wandM, d + 0.02);
    const dach = this.dach = new THREE.Mesh(new THREE.ExtrudeGeometry(form, { depth: 0.25, bevelEnabled: false }).rotateX(-Math.PI / 2), texturieren(new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.95 }), SP.lack, 1.5, 0.6));
    dach.position.y = y0 + hoch; dach.castShadow = dach.receiveShadow = true; g.add(dach);
    // Hausnummer neben dem Eingang (Schablonenschrift wie im Übungsdorf)
    const front = H.waende[0], L = front.L, ex = (front.x1 - front.x0) / L, ez = (front.z1 - front.z0) / L, nx = -ez, nz = ex;   // nach außen (zur Startreihe)
    const nr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, map: canvasTex(256, 128, (x, b, h) => { x.clearRect(0, 0, b, h); x.fillStyle = 'rgba(30,30,30,0.85)'; x.font = 'bold 64px monospace'; x.textAlign = 'center'; x.fillText(englisch ? 'HOUSE 7' : 'HAUS 7', b / 2, 86); }) }));
    const s = 4.1; nr.position.set(front.x0 + ex * s + nx * (d / 2 + 0.01), y0 + 2.5, front.z0 + ez * s + nz * (d / 2 + 0.01)); nr.rotation.y = Math.atan2(nx, nz); g.add(nr);
    // Tafel der Station
    const T = H.tafel, tt = tafel(canvasTex(512, 320, (x, b, h) => { x.fillStyle = '#3a3a36'; x.fillRect(0, 0, b, h);
      zeilen(x, b, englisch ? [['URBAN COMBAT', 54, '#f2f2ea'], ['Training house 7', 34, '#f2f2ea'], ['Instructor: MSG Brandl', 26, '#dcd8c8'], ['E – lessons', 30, '#ffd66b']] : [['HÄUSERKAMPF', 56, '#f2f2ea'], ['Übungshaus 7', 34, '#f2f2ea'], ['Ausbilder: HptFw Brandl', 26, '#dcd8c8'], ['E – Lektionen', 30, '#ffd66b']]); }), 1.6, 1.0, 0.9);
    tt.position.set(T.x, this.y(T.x, T.z), T.z); tt.rotation.y = T.w; g.add(tt);
  }
  drin(x, z) { return !!this.H && imHaus(this.H, x, z); }
  // Dach aus, solange der Spieler oder die Kamera im Haus ist (dann sieht der Schulterblick von oben hinein)
  aktualisieren(kam, spieler = null) {
    if (!this.dach || !this.H || !kam) return;
    const kamDrin = imHaus(this.H, kam.position.x, kam.position.z) && kam.position.y < this.H.boden + this.H.hoch + 0.3;
    this.dach.visible = !kamDrin && !(spieler && imHaus(this.H, spieler.x, spieler.z));
  }
  entfernen() { if (this.gruppe) { this.scene.remove(this.gruppe); this.gruppe = null; this.dach = null; } }
}
