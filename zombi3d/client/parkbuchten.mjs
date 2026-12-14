// 13.12. Paket C1: Längsparkbuchten zeichnen (Lage: gemeinsam/parkbuchten.mjs). Ein Netz für alle Buchten (Betonpflaster-Bild aus dem Canvas, dem Gelände
// folgend, knapp über dem Boden wie die Gullys), eins für die Einfassungen (helle Trennsteine, Rinnstein, Bordsteine der Baumscheiben) mit Farben.
// Rein sichtbar: keine Kollision, Fahrzeuge fahren darüber. Die Bäume der Baumscheiben zeichnet die normale Baumdarstellung (Baumliste).
import * as THREE from 'three';
import { Bau } from './strassenausstattung.mjs';
import { BUCHT } from '../gemeinsam/parkbuchten.mjs';

// Betonrechteckpflaster (Läuferverband, Steine 20×10 cm, Bild = 1,6 m) und Mulch der Baumscheibe, je 256×256, wiederholt
function bild(mulch) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  if (mulch) {
    g.fillStyle = '#3b2c20'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = 40 + Math.random() * 45; g.fillStyle = `rgb(${v + 14},${v},${v - 10})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 2 + Math.random() * 2); }
  } else {
    g.fillStyle = '#6d6b66'; g.fillRect(0, 0, 256, 256); const sb = 32, sh = 16;
    for (let r = 0; r < 256 / sh; r++) for (let k = -1; k < 256 / sb + 1; k++) {
      const x = k * sb + (r % 2) * sb / 2, v = 112 + ((k * 37 + r * 91 + 999) % 23) - 11;
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(x + 1.5, r * sh + 1.5, sb - 3, sh - 3);
    }
    for (let i = 0; i < 900; i++) { const v = 90 + Math.random() * 50; g.fillStyle = `rgba(${v},${v},${v - 4},0.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export class ParkbuchtenDarstellung {
  constructor({ scene, daten, pb }) {
    this.netze = []; if (!pb?.buchten.length) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0), boden = new Bau(), mulch = new Bau(), rand = new Bau(true), auf = 0.03, M = 1.6;   // M: m je Bild
    const HELL = [0.78, 0.78, 0.75], GRANIT = [0.42, 0.42, 0.41], BORD = [0.62, 0.62, 0.6];
    // flaches Band längs (tx, tz) um (x, z): Länge l, Tiefe b; UV in Metern längs/quer zur Bucht (das Pflaster läuft über die Buchten einer Gruppe weiter)
    const band = (x, z, tx, tz, l, b, bau) => {
      const qx = -tz, qz = tx, n = Math.max(1, Math.ceil(l / 1.4)), reihe = [];
      for (let i = 0; i <= n; i++) {
        const u = -l / 2 + l * i / n;
        reihe.push([-1, 1].map(s => { const px = x + tx * u + qx * s * b / 2, pz = z + tz * u + qz * s * b / 2; return bau.ecke(px, hoehe(px, pz) + auf, pz, 0, 1, 0, (px * tx + pz * tz) / M, (px * qx + pz * qz) / M); }));
      }
      for (let i = 0; i < n; i++) bau.viereck(reihe[i][0], reihe[i][1], reihe[i + 1][1], reihe[i + 1][0]);
    };
    // flacher Streifen in Farbe (Trennstein, Rinnstein)
    const streifen = (x, z, tx, tz, l, b, f) => {
      const qx = -tz, qz = tx, ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, s]) => { const px = x + tx * u * l / 2 + qx * s * b / 2, pz = z + tz * u * l / 2 + qz * s * b / 2; return rand.ecke(px, hoehe(px, pz) + auf + 0.006, pz, 0, 1, 0, 0, 0, f); });
      rand.viereck(ecken[0], ecken[3], ecken[2], ecken[1]);
    };
    const R = BUCHT.rinne, B = BUCHT.b;
    for (const b of pb.buchten) {
      band(b.x, b.z, b.tx, b.tz, BUCHT.l, B, boden);
      const qx = -b.tz * b.s, qz = b.tx * b.s;   // von der Fahrbahn weg
      for (const e of [-1, 1]) streifen(b.x + b.tx * e * (BUCHT.l / 2 - 0.06), b.z + b.tz * e * (BUCHT.l / 2 - 0.06), b.tx, b.tz, 0.12, B, HELL);   // Trennsteine an beiden Enden
      streifen(b.x - qx * (B / 2 + R / 2), b.z - qz * (B / 2 + R / 2), b.tx, b.tz, BUCHT.l, R, GRANIT);   // Rinnstein zur Fahrbahn
    }
    for (const i of pb.inseln) {
      band(i.x, i.z, i.tx, i.tz, BUCHT.insel - 0.24, B - 0.24, mulch);
      const qx = -i.tz, qz = i.tx, w = Math.atan2(i.tx, i.tz);
      for (const e of [-1, 1]) {   // Bordsteine rundum, 10 cm hoch
        rand.quader(i.x + i.tx * e * (BUCHT.insel / 2 - 0.06), hoehe(i.x, i.z) + 0.04, i.z + i.tz * e * (BUCHT.insel / 2 - 0.06), w + Math.PI / 2, 0.12, 0.16, B, BORD);
        rand.quader(i.x + qx * e * (B / 2 - 0.06), hoehe(i.x, i.z) + 0.04, i.z + qz * e * (B / 2 - 0.06), w, 0.12, 0.16, BUCHT.insel, BORD);
      }
    }
    const matBoden = new THREE.MeshStandardMaterial({ map: bild(false), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const matMulch = new THREE.MeshStandardMaterial({ map: bild(true), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const matRand = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const [bau, mat, name] of [[boden, matBoden, 'parkbuchten'], [mulch, matMulch, 'baumscheiben'], [rand, matRand, 'parkbuchtenRand']]) {
      if (!bau.i.length) continue; const n = new THREE.Mesh(bau.geometrie(), mat); n.name = name; n.receiveShadow = true; n.renderOrder = 1; scene.add(n); this.netze.push(n);
    }
  }
}
