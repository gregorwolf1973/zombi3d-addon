// 21.12./22.12. Nachschub im Bild (server/nachschub.mjs): vom Trupp abgelegte Munitionskästen, E-Angebot, Knopf „Nachschub (6)“, Marken für die Karte (nur eigene Seite).
// Eine Kiste = olivgrüne Munitionskästen (einer offen, Gurt darin) in einem Netz mit Eckenfarben; alle Kisten teilen Geometrie und Material.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { NACHSCHUB as N } from '../gemeinsam/nachschub.mjs';

const OLIV = 0x4a5230, OLIV_D = 0x3a4126, STAHL = 0x2f3133, GELB = 0xd8b23a, MESSING = 0xb8893a;
function teil(g, farbe, x, y, z, ry = 0, rx = 0) {
  g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z));
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); g.deleteAttribute('uv'); return g;
}
const Q = (b, h, t) => new THREE.BoxGeometry(b, h, t);
// Kasten l × b × h mit Sicken, Verschluss, gelbem Streifen; offen: Deckel nach hinten geklappt, Gurt sichtbar
function kasten(aus, x, y, z, ry, offen = false) {
  const l = 0.62, b = 0.3, h = 0.32, c = Math.cos(ry), s = Math.sin(ry), T = (g, f, px, py, pz, rx = 0) => { const q = teil(g, f, px, py, pz, 0, rx); q.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); aus.push(q); };
  if (offen) { T(Q(l, 0.02, b), OLIV_D, 0, 0.01, 0); for (const v of [-1, 1]) { T(Q(l, h, 0.018), OLIV, 0, h / 2, v * (b / 2 - 0.009)); T(Q(0.018, h, b - 0.036), OLIV, v * (l / 2 - 0.009), h / 2, 0); } T(Q(l + 0.02, 0.035, b + 0.02), OLIV_D, 0, h + 0.13, -b / 2 - 0.05, -1.95);
    for (let i = 0; i < 15; i++) for (const v of [-0.07, 0.07]) T(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), MESSING, -l / 2 + 0.05 + i * 0.037, h - 0.07, v, Math.PI / 2); T(Q(l - 0.04, 0.01, b - 0.04), 0x15170f, 0, h - 0.1, 0); }
  else { T(Q(l, h, b), OLIV, 0, h / 2, 0); T(Q(l + 0.02, 0.035, b + 0.02), OLIV_D, 0, h + 0.012, 0); T(Q(0.16, 0.014, 0.03), STAHL, 0, h + 0.045, 0); for (const v of [-1, 1]) T(Q(0.02, 0.03, 0.03), STAHL, v * 0.07, h + 0.033, 0); }
  for (const v of [-0.2, 0.2]) T(Q(0.03, h - 0.04, b + 0.012), OLIV_D, v, h / 2, 0);   // Sicken
  T(Q(0.24, 0.035, b + 0.006), GELB, 0, h * 0.62, 0); T(Q(0.02, 0.09, 0.07), STAHL, l / 2 + 0.008, h - 0.05, 0);
}
// 22.12. vom Trupp abgelegt (keine Palette mehr): je Füllung ein geschlossener Kasten, dazu einer offen mit Gurt; zwei Formen (1 oder 2 Füllungen)
function punktGeo(ladung) {
  const aus = []; kasten(aus, -0.05, 0, 0.2, 0.12, true); kasten(aus, 0.05, 0, -0.18, -0.08);
  if (ladung > 1) { kasten(aus, 0.62, 0, 0.02, 1.45); kasten(aus, 0.02, 0.32, -0.17, 0.2); }
  return mergeGeometries(aus);
}
export class NachschubKlient {
  constructor({ netz, scene, gelaende, rufen = () => this.rufen() }) {
    this.netz = netz; this.scene = scene; this.gelaende = gelaende; this.punkte = new Map(); this.bereit = 0; this.geo = null;
    netz.ereignis.nsp = l => this.setzen(l); netz.ereignis.nss = s => { this.bereit = performance.now() / 1000 + Number(s || 0); };
    this.knopf = document.getElementById('t-nachschub'); this.knopf?.addEventListener('click', e => { e.preventDefault(); this.knopf.blur(); rufen(); });
  }
  rufen() { this.netz.senden2('nsruf'); }
  setzen(liste) {
    const da = new Set(); if (!Array.isArray(liste)) return;
    this.mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 }); this.geo ??= {};
    for (const [id, x, z, w, , ladung = 1, karte = 1] of liste) {
      da.add(id); const n = ladung > 1 ? 2 : 1, alt = this.punkte.get(id);
      if (alt && alt.n === n) { alt.karte = !!karte; continue; } if (alt) this.scene.remove(alt.o);
      const o = new THREE.Mesh(this.geo[n] ??= punktGeo(n), this.mat); o.castShadow = o.receiveShadow = true;
      const p = { id, x: x / 100, z: z / 100, o, w: w / 1000, n, karte: !!karte }; this.lage(p); this.scene.add(o); this.punkte.set(id, p);
    }
    for (const [id, p] of this.punkte) if (!da.has(id)) { this.scene.remove(p.o); this.punkte.delete(id); }
  }
  // flach auf den Boden legen (Neigung des Geländes)
  lage(p) {
    const T = (x, z) => this.gelaende.terrainAn(x, z), y = T(p.x, p.z), o = p.o;
    const n = new THREE.Vector3(T(p.x - 0.5, p.z) - T(p.x + 0.5, p.z), 1, T(p.x, p.z - 0.5) - T(p.x, p.z + 0.5)).normalize();
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.w)); o.position.set(p.x, y - 0.01, p.z);
  }
  aktualisieren() {
    const t = performance.now() / 1000;
    if (this.knopf && (this.kt ?? 0) < t) { this.kt = t + 0.5; const r = Math.ceil(this.bereit - t), s = r > 0 ? `Nachschub in ${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}` : 'Nachschub rufen'; if (this.knopf.textContent !== s) { this.knopf.textContent = s; this.knopf.dataset.n = r > 0 ? r : ''; } }
  }
  // E-Angebot: nächster stehender Punkt in Reichweite, wenn kein Gegenstand am Boden näher liegt
  angebot(v, bodenAbstand = Infinity) {
    if (!v || v.ebene) return null; let best = null, bd = N.reich; for (const p of this.punkte.values()) { const d = Math.hypot(p.x - v.x, p.z - v.z); if (d < bd) { bd = d; best = p; } }
    return best && bd <= bodenAbstand + 0.35 ? { hinweis: 'E: Munition auffüllen', tun: () => this.netz.senden2('nsfuellen', best.id) } : null;
  }
  marken() { return [...this.punkte.values()].filter(p => p.karte).map(p => ({ x: p.x, z: p.z, sym: 'M', such: true })); }
}
