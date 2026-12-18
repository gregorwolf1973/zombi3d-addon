// Hauseingänge (Gregor 13.12.): Außenlampe neben der Tür (Bild, nachts leuchtend), Fußmatte (Bild am Boden, im Sparmodus weg), Blumenkübel (zwei Bild-Vierecke über Kreuz).
// Auswahl gemeinsam/eingang.mjs (fest per Hash). Je Hauskachel EIN zusammengefasstes Netz (ein Zeichenaufruf), wird wie Fensterrahmen nur in der Nähe gezeigt (klein).
import * as THREE from 'three';
import { eingaenge, LAMPE_ABSTAND, LAMPE_HOEHE } from '../gemeinsam/eingang.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';
import { fensterU } from './nachtlicht.mjs';
import { SPAREN } from './sparen.mjs';

const ZELLE = 128, ZELLEN = 4;   // Atlas: 0 Lampe, 1 Fußmatte, 2 Kübel mit Geranien, 3 Kübel mit Strauch
export function eingangAtlas(farbe = document.createElement('canvas'), leucht = document.createElement('canvas')) {
  for (const c of [farbe, leucht]) { c.width = ZELLE * ZELLEN; c.height = ZELLE; }
  const g = farbe.getContext('2d'), e = leucht.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, farbe.width, ZELLE);
  // 0 Wandlampe: Halterung, Gehäuse, Glasschirm
  g.save(); g.translate(0, 0);
  g.fillStyle = '#2d2f33'; g.fillRect(54, 16, 20, 10); g.fillRect(58, 26, 12, 8); g.fillRect(48, 30, 32, 6);     // Wandplatte, Hals, Deckel
  g.fillStyle = '#e8d9a8'; g.beginPath(); g.moveTo(52, 36); g.lineTo(76, 36); g.lineTo(80, 92); g.lineTo(48, 92); g.closePath(); g.fill();   // Glas
  g.fillStyle = '#2d2f33'; g.fillRect(46, 92, 36, 7); g.restore();
  e.fillStyle = '#ffd890'; e.beginPath(); e.moveTo(52, 36); e.lineTo(76, 36); e.lineTo(80, 92); e.lineTo(48, 92); e.closePath(); e.fill();
  // 1 Fußmatte: Kokos mit dunklem Rand
  g.fillStyle = '#4a3b2a'; g.fillRect(ZELLE + 4, 24, ZELLE - 8, 80); g.fillStyle = '#7b6446'; g.fillRect(ZELLE + 10, 30, ZELLE - 20, 68);
  for (let y = 34; y < 96; y += 5) { g.fillStyle = 'rgba(40,30,20,0.35)'; g.fillRect(ZELLE + 12, y, ZELLE - 24, 1.5); }
  // 2 Kübel mit Geranien (Terrakotta), 3 Kübel mit Strauch (grauer Topf)
  const kuebel = (x0, topf, laub, bluete, s) => {
    g.fillStyle = topf; g.beginPath(); g.moveTo(x0 + 34, 74); g.lineTo(x0 + 94, 74); g.lineTo(x0 + 86, 124); g.lineTo(x0 + 42, 124); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0 + 34, 74, 60, 5);
    let q = s; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 38; const x = x0 + 64 + Math.cos(a) * d, y = 50 + Math.sin(a) * d * 0.8 + (r() - 0.5) * 6; if (y > 78) continue;
      g.fillStyle = `rgb(${30 + r() * 30},${90 + r() * 50},${35 + r() * 25})`; g.beginPath(); g.ellipse(x, y, 9, 6, r() * 3, 0, 7); g.fill(); }
    if (bluete) for (let i = 0; i < 16; i++) { const x = x0 + 64 + (r() - 0.5) * 66, y = 28 + r() * 36; g.fillStyle = bluete; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); }
  };
  kuebel(2 * ZELLE, '#b5643c', 0, '#cf2f35', 7); kuebel(3 * ZELLE, '#7c8085', 0, '#f2f0e6', 13);
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  return { farbe: mk(farbe), leucht: mk(leucht) };
}

class Netz {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, nor, zelle) {   // Ecken a b c d gegen den Uhrzeigersinn von vorn: a unten links, b unten rechts, c oben rechts, d oben links
    const o = this.p.length / 3, u0 = (zelle + 0.03) / ZELLEN, u1 = (zelle + 0.97) / ZELLEN;
    this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) this.n.push(...nor);
    this.uv.push(u0, 0.02, u1, 0.02, u1, 0.98, u0, 0.98); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i); return g; }
}

export function baueEingang({ info }) {
  if (!info) return null;
  const liste = eingaenge(info);
  let mat = null;
  const material = () => {
    if (mat) return mat; const A = eingangAtlas();
    mat = new THREE.MeshLambertMaterial({ map: A.farbe, emissive: 0xffffff, emissiveMap: A.leucht, alphaTest: 0.5, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => { sh.uniforms.nlFe = fensterU; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 nlFe;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= nlFe.x * 2.2;'); };
    mat.customProgramCacheKey = () => 'eingang'; schnittAnwenden(mat); return mat;
  };
  return {
    anzahl: liste.length,
    // Netz für Kachel t (x0, z0, x1, z1) oder null
    fuerKachel(t) {
      const N = new Netz();
      for (const e of liste) {
        if (e.x < t.x0 || e.x >= t.x1 || e.z < t.z0 || e.z >= t.z1) continue;
        const tx = -e.nz, tz = e.nx, y = e.y;   // Tangente nach „rechts“ von außen gesehen
        if (e.lampe) {
          // 17.12. Laterne mit Tiefe statt eines flachen Bildes: dasselbe Bild vorn und an beiden Seiten (im Bild ist sie ein Viertel so breit wie die Zelle → 11 × 11 cm, 25 cm hoch)
          const cx = e.x + tx * e.lampe * LAMPE_ABSTAND, cz = e.z + tz * e.lampe * LAMPE_ABSTAND, w = 0.21, y0 = y + LAMPE_HOEHE - 0.17, y1 = y + LAMPE_HOEHE + 0.25;
          const F = (a, d, s) => [cx + tx * a + e.nx * d, s, cz + tz * a + e.nz * d];
          N.quad(F(-w, 0.15, y0), F(w, 0.15, y0), F(w, 0.15, y1), F(-w, 0.15, y1), [e.nx, 0, e.nz], 0);
          for (const q of [-1, 1]) N.quad(F(q * 0.05, 0.1 - q * w, y0), F(q * 0.05, 0.1 + q * w, y0), F(q * 0.05, 0.1 + q * w, y1), F(q * 0.05, 0.1 - q * w, y1), [tx * q, 0, tz * q], 0);
        }
        if (e.matte && !SPAREN) {
          const cx = e.x + e.nx * 0.5, cz = e.z + e.nz * 0.5, w = 0.4, d = 0.28, h = y + 0.03;
          N.quad([cx - tx * w - e.nx * d, h, cz - tz * w - e.nz * d], [cx + tx * w - e.nx * d, h, cz + tz * w - e.nz * d], [cx + tx * w + e.nx * d, h, cz + tz * w + e.nz * d], [cx - tx * w + e.nx * d, h, cz - tz * w + e.nz * d], [0, 1, 0], 1);
        }
        if (e.kuebel) {   // zwei Vierecke über Kreuz (Diagonalen), 0,5 m breit, 0,6 m hoch
          const cx = e.x + tx * e.kuebel * 1.15 + e.nx * 0.4, cz = e.z + tz * e.kuebel * 1.15 + e.nz * 0.4, w = 0.26, z0 = e.kuebelArt === 0 ? 2 : 3, y0 = y, y1 = y + 0.62;
          for (const [ax, az] of [[tx, tz], [e.nx, e.nz]]) N.quad([cx - ax * w, y0, cz - az * w], [cx + ax * w, y0, cz + az * w], [cx + ax * w, y1, cz + az * w], [cx - ax * w, y1, cz - az * w], [-az, 0, ax], z0);
        }
      }
      if (!N.i.length) return null;
      const m = new THREE.Mesh(N.geo(), material()); m.name = 'eingang'; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = true; m.geometry.computeBoundingSphere(); return m;
    },
  };
}
