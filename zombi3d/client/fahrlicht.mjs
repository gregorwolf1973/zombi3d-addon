// Licht fahrender Fahrzeuge (0.30.1): leuchtende Scheinwerfer und Rücklichter, Lichtkegel auf dem Boden. Alles zusammen drei Zeichenaufrufe für alle Fahrzeuge
// (Punkte vorn, Punkte hinten, ein Netz für die Kegel), vorab angelegt. Echte Lichter bekommt nur, was `naechste()` nennt – dafür dienen die freien Taschenlampen-Slots
// (client/lampe.mjs), also keine zusätzliche Lichtquelle und kein Shader-Neubau. Allgemein: jeder Eintrag { art, x, y, z, w, neigung, schraeg } mit brennendem Licht
// (heute die benutzten Fahrzeuge, später auch ziviler Verkehr). Wann das Licht brennt: gemeinsam/fahrlicht.mjs.
import * as THREE from 'three';
import { modellLage } from './weltobjekte.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { LAMPEN_LAGE, LAMPEN_VORGABE, LAMPEN_FEST, LAMPEN_TIEFE } from '../gemeinsam/fahrlicht.mjs';

export const LICHT_MAX = 24;   // so viele (die nächsten) werden gezeichnet
const SPALTEN = 5, REIHEN = 8, KEGEL_LANG = 14, KEGEL_BREIT = 3.6, SICHT = 350;
const VORN = [1, 0.93, 0.75], HINTEN = [1, 0.07, 0.04], BODEN = [1, 0.88, 0.62];
const klemme = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

function textur(b, h, alpha) {
  const c = document.createElement('canvas'); c.width = b; c.height = h; const g = c.getContext('2d'), d = g.createImageData(b, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const i = (y * b + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.round(255 * klemme(alpha((x + 0.5) / b, (y + 0.5) / h))); }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const weich = (a, b, x) => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export class FahrLicht {
  // modelle = weltobjekte.fahrzeuge.modelle (art → Szene)
  constructor(scene, gelaende, modelle) {
    this.gelaende = gelaende; this.modelle = modelle; this.lagen = new Map(); this.liste = [];
    const schein = textur(64, 64, (u, v) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; return (1 - weich(0.12, 0.34, r)) * 0.75 + Math.max(0, 1 - r) ** 2 * 0.6; });
    const punkte = groesse => {
      const g = new THREE.BufferGeometry();
      for (const n of ['position', 'color']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(LICHT_MAX * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: groesse, map: schein, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      p.frustumCulled = false; p.visible = false; scene.add(p); return p;
    };
    this.vorn = punkte(1.15); this.hinten = punkte(0.65);
    // Kegel: je Fahrzeug ein Raster, das dem Gelände folgt; v = 0 am Fahrzeug, 1 am Ende
    const n = LICHT_MAX * SPALTEN * REIHEN, g = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), ix = [];
    for (let k = 0; k < LICHT_MAX; k++) for (let r = 0; r < REIHEN; r++) for (let s = 0; s < SPALTEN; s++) {
      const i = k * SPALTEN * REIHEN + r * SPALTEN + s; uv[2 * i] = s / (SPALTEN - 1); uv[2 * i + 1] = 1 - r / (REIHEN - 1);   // Textur-Zeile 0 oben = v 1
      if (r + 1 < REIHEN && s + 1 < SPALTEN) ix.push(i, i + SPALTEN, i + 1, i + 1, i + SPALTEN, i + SPALTEN + 1);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); this.jeKegel = ix.length / LICHT_MAX;
    const kegel = textur(64, 128, (u, v) => weich(0, 0.1, v) * (1 - weich(0.25, 1, v)) * (1 - weich(0.35, 1, Math.abs(u - 0.5) * 2)));
    this.kegel = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: kegel, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    this.kegel.frustumCulled = false; this.kegel.visible = false; this.kegel.renderOrder = 1; scene.add(this.kegel);
  }
  // Lampenlage der Art im Fahrzeugrahmen (m): { vx, vy, vz, hx, hy, hz }; die Tiefe (z) kommt aus einem Strahl auf das Modell
  lage(art) {
    let l = this.lagen.get(art); if (l) return l;
    const t = FAHRZEUGE[art], mod = this.modelle.get(art), [xv, yv, xh, yh] = LAMPEN_LAGE[art] ?? LAMPEN_VORGABE;
    if (!mod) l = { vx: t.b * xv, vy: t.h * yv, vz: t.l / 2, hx: t.b * xh, hy: t.h * yh, hz: -t.l / 2 };
    else {
      const m = modellLage(mod, t.l), halter = new THREE.Group(); halter.add(mod.clone(true)); halter.scale.setScalar(m.f); halter.position.set(m.x, m.y, m.z); halter.updateMatrixWorld(true);
      const kiste = new THREE.Box3().setFromObject(halter), mass = kiste.getSize(new THREE.Vector3()), strahl = new THREE.Raycaster();
      const tiefe = (x, y, s) => {
        strahl.set(new THREE.Vector3(x, y, s * 40), new THREE.Vector3(0, 0, -s)); const h = strahl.intersectObject(halter, true)[0];
        return h && s * h.point.z > s * (s > 0 ? kiste.max.z : kiste.min.z) - mass.z * 0.3 ? h.point.z : s > 0 ? kiste.max.z : kiste.min.z;
      };
      const fest = LAMPEN_FEST[art], vx = fest ? fest[0] : mass.x * xv, vy = fest ? fest[1] : mass.y * yv, hx = fest ? fest[2] : mass.x * xh, hy = fest ? fest[3] : mass.y * yh;
      l = { vx, vy, vz: Math.max(tiefe(vx, vy, 1), tiefe(-vx, vy, 1)) + 0.05, hx, hy, hz: Math.min(tiefe(hx, hy, -1), tiefe(-hx, hy, -1)) - 0.05 };
      if (fest && t.kl) { l.vz = (t.kv ?? 0) + t.kl / 2 + 0.03; l.hz = (t.kv ?? 0) - t.kl / 2 - 0.03; }   // Wannenfront und -heck, nicht Rohrspitze
      if (LAMPEN_TIEFE[art]) [l.vz, l.hz] = LAMPEN_TIEFE[art];
    }
    if (mod) this.lagen.set(art, l); return l;   // 0.99.72 ohne Modell (wird erst nachgeladen) nicht merken
  }
  // fahrzeuge = alle mit brennendem Licht; kamera = Weltkamera; dunkel 0..1 (am Tag nur schwach sichtbar)
  aktualisieren(fahrzeuge, kamera, dunkel) {
    const c = kamera.position;
    this.liste = fahrzeuge.map(f => ({ f, d: Math.hypot(f.x - c.x, f.z - c.z) })).filter(e => e.d < SICHT).sort((a, b) => a.d - b.d).slice(0, LICHT_MAX).map(e => e.f);
    const n = this.liste.length;
    this.vorn.visible = this.hinten.visible = this.kegel.visible = n > 0; if (!n) return;
    const stark = 0.5 + 0.5 * dunkel, boden = 0.03 + 0.4 * dunkel, kp = this.kegel.geometry.attributes.position, kf = this.kegel.geometry.attributes.color;
    this.liste.forEach((f, k) => {
      const l = this.lage(f.art), sx = Math.sin(f.w), sz = Math.cos(f.w);
      _m.makeRotationFromEuler(_e.set(-(f.neigung ?? 0), f.w, f.schraeg ?? 0, 'YXZ')).setPosition(f.x, f.y, f.z);
      for (const [netz, x, y, z, richtung, farbe] of [[this.vorn, l.vx, l.vy, l.vz, 1, VORN], [this.hinten, l.hx, l.hy, l.hz, -1, HINTEN]]) {
        const p = netz.geometry.attributes.position, q = netz.geometry.attributes.color;
        for (let s = 0; s < 2; s++) {
          _v.set(s ? -x : x, y, z).applyMatrix4(_m); p.setXYZ(k * 2 + s, _v.x, _v.y, _v.z);
          const dx = c.x - _v.x, dz = c.z - _v.z, blick = klemme(((dx * sx + dz * sz) * richtung / (Math.hypot(dx, c.y - _v.y, dz) || 1) + 0.2) * 1.4) * stark;   // von der anderen Seite unsichtbar
          q.setXYZ(k * 2 + s, farbe[0] * blick, farbe[1] * blick, farbe[2] * blick);
        }
      }
      for (let r = 0; r < REIHEN; r++) {
        const t = r / (REIHEN - 1), weit = l.vz - 0.2 + t * KEGEL_LANG, halb = l.vx + 0.35 + (KEGEL_BREIT - l.vx - 0.35) * t;
        for (let s = 0; s < SPALTEN; s++) {
          const quer = (s / (SPALTEN - 1) * 2 - 1) * halb, x = f.x + sx * weit + sz * quer, z = f.z + sz * weit - sx * quer, i = k * SPALTEN * REIHEN + r * SPALTEN + s;
          kp.setXYZ(i, x, this.gelaende.terrainAn(x, z) + 0.09, z); kf.setXYZ(i, BODEN[0] * boden, BODEN[1] * boden, BODEN[2] * boden);
        }
      }
    });
    for (const netz of [this.vorn, this.hinten]) { netz.geometry.setDrawRange(0, n * 2); netz.geometry.attributes.position.needsUpdate = true; netz.geometry.attributes.color.needsUpdate = true; }
    this.kegel.geometry.setDrawRange(0, n * this.jeKegel); kp.needsUpdate = true; kf.needsUpdate = true;
  }
  // Orte für die echten Lichter: die `zahl` nächsten zum Punkt (x, z) → [{ x, y, z, w }] (Mitte zwischen den Scheinwerfern)
  naechste(zahl, ort) {
    return this.liste.map(f => ({ f, d: Math.hypot(f.x - ort.x, f.z - ort.z) })).sort((a, b) => a.d - b.d).slice(0, zahl).map(({ f }) => {
      const l = this.lage(f.art);
      return { x: f.x + Math.sin(f.w) * l.vz, y: f.y + Math.min(1.4, l.vy + 0.15), z: f.z + Math.cos(f.w) * l.vz, w: f.w };
    });
  }
}
