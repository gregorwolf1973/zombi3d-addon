// Fenster und Türrahmen des Safehouse (Kirche; plan.zugaenge): Rahmen und Brüstung außen und innen, Scheibe (zu), zwei nach innen geschwungene Flügel (offen),
// Scherben (zerbrochen). Nachts leuchtet die geschlossene Scheibe von außen warm (wie die Fenster in nachtlicht.mjs). Die Türblätter der Seitentüren zeichnet
// client/innenhaus.mjs, die Bretter client/barrikadeklient.mjs. Damit man hineinsieht, wird die Außenhaut an den Zugängen ausgespart (innenschnitt.mjs oeffU),
// solange die Innenräume des Hauses gezeichnet werden.
import * as THREE from 'three';
import { oeffU, MAX_OEFF } from './innenschnitt.mjs';
import { TUER_H } from '../gemeinsam/innenplan.mjs';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const WARM = new THREE.Color(1, 0.62, 0.26), FLUEGEL_AUF = 1.9, TEMPO = 4;   // rad, rad/s
const L = 0.09;   // m: Breite der Rahmenleisten

// 23.12. Leisten und Scheiben eines Rahmens zu je einem Netz je Material verschmelzen (vorher rund 180 einzelne Zeichenaufrufe an der Kirche). Die Struktur liegt in Weltkoordinaten
// (client/sperrbild.mjs), am Aussehen ändert sich nichts. nach: Gruppe, in die die Netze kommen (Lage der alten Gruppe eingerechnet), sonst dieselbe
export function verschmelzen(gruppen, nach = null) {
  const je = new Map();
  for (const g of gruppen) { g.updateMatrix(); for (const m of [...g.children]) { if (!m.isMesh) continue; m.updateMatrix(); const k = m.material.uuid + m.castShadow + (nach ? '' : g.uuid), e = je.get(k) ?? je.set(k, { mat: m.material, schatten: m.castShadow, empfang: m.receiveShadow, ziel: nach ?? g, geos: [] }).get(k); const geo = m.geometry.clone().applyMatrix4(m.matrix); if (nach) geo.applyMatrix4(g.matrix); e.geos.push(geo); g.remove(m); } }
  for (const e of je.values()) { const m = new THREE.Mesh(mergeGeometries(e.geos), e.mat); m.castShadow = e.schatten; m.receiveShadow = e.empfang; e.ziel.add(m); }
}

export class Zugaenge {
  constructor({ scene, innen }) {
    this.innen = innen; this.liste = []; this.haeuser = innen.haeuser.filter(h => h.zugaenge);
    const farbe = c => new THREE.MeshLambertMaterial({ color: c }), holz = texturieren(farbe(0x5b3d26), SP.brett, 1.2, 0.9), stein = texturieren(farbe(0x9a948a), SP.beton, 1.4, 0.85);
    const glas = new THREE.MeshLambertMaterial({ color: 0x6f8fa6, transparent: true, opacity: 0.42, depthWrite: false });
    this.aussen = new THREE.MeshLambertMaterial({ color: 0x31465a, emissive: WARM, emissiveIntensity: 0, transparent: true, opacity: 0.55, depthWrite: false });
    const scherbe = new THREE.MeshLambertMaterial({ color: 0xbcd6e4, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const kasten = new THREE.BoxGeometry(1, 1, 1), ebene = new THREE.PlaneGeometry(1, 1);
    const teil = (g, mat, x0, x1, y0, y1, z0, z1, schatten = false) => { const m = new THREE.Mesh(kasten, mat); m.scale.set(x1 - x0, y1 - y0, z1 - z0); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = schatten; m.receiveShadow = true; g.add(m); return m; };
    for (const h of this.haeuser) for (const t of [h.haustuer, ...h.zugaenge]) {
      // Gruppe an der Wandebene: x entlang der Wand, y ab Hausboden, +z nach draußen (Außenhaut bei z ≈ 0,17)
      const g = new THREE.Group(), hb = t.b / 2, y0 = t.fenster ? t.y0 : 0, y1 = t.fenster ? t.y1 : TUER_H;
      g.position.set(t.x, h.plan.yf, t.z); g.rotation.y = Math.atan2(t.nx, t.nz);
      for (const [z0, z1] of [[0.14, 0.23], [-0.19, -0.145]]) {   // Rahmen außen und innen
        teil(g, holz, -hb - L, -hb, y0, y1 + L, z0, z1); teil(g, holz, hb, hb + L, y0, y1 + L, z0, z1); teil(g, holz, -hb, hb, y1, y1 + L, z0, z1);
      }
      for (const s of [-1, 1]) teil(g, stein, s * hb - 0.02, s * hb + 0.02, y0, y1, -0.15, 0.17);   // Laibung zwischen Innenwand und Außenhaut
      teil(g, stein, -hb, hb, y1 - 0.02, y1 + 0.02, -0.15, 0.17);
      const e = { t, g, zu: null, offen: null, kaputt: null, winkel: 0 };
      if (t.fenster) {
        teil(g, stein, -hb - 0.14, hb + 0.14, y0 - 0.09, y0, 0.02, 0.31, true);   // Fensterbank außen
        teil(g, holz, -hb - 0.12, hb + 0.12, y0 - 0.06, y0, -0.24, 0.02);         // und innen
        const H = y1 - y0, scheibe = (gr, x0, x1) => {   // Scheibe mit Rahmen und Sprossen (außen und innen je eine Fläche)
          for (const [mat, z, dreh] of [[this.aussen, 0.012, 0], [glas, -0.012, Math.PI]]) { const m = new THREE.Mesh(ebene, mat); m.scale.set(x1 - x0, H, 1); m.position.set((x0 + x1) / 2, y0 + H / 2, z); m.rotation.y = dreh; gr.add(m); }
          for (const x of [x0, x1 - 0.05]) teil(gr, holz, x, x + 0.05, y0, y1, -0.025, 0.025);
          for (const y of [y0, y0 + H * 0.5 - 0.02, y1 - 0.05]) teil(gr, holz, x0, x1, y, y + 0.045, -0.025, 0.025);
        };
        e.zu = new THREE.Group(); scheibe(e.zu, -hb, 0); scheibe(e.zu, 0, hb); g.add(e.zu);
        e.offen = new THREE.Group(); e.fluegel = [-1, 1].map(s => { const a = new THREE.Group(), innenTeil = new THREE.Group(); a.position.set(s * hb, 0, -0.17); innenTeil.position.x = -s * hb; scheibe(innenTeil, s < 0 ? -hb : 0, s < 0 ? 0 : hb); a.add(innenTeil); a.userData.s = s; e.offen.add(a); return a; }); g.add(e.offen);
        e.kaputt = new THREE.Group(); const P = [];   // Scherben am Rand
        const zacke = (ax, ay, bx, by, cx, cy) => P.push(ax, ay, 0, bx, by, 0, cx, cy, 0);
        zacke(-hb, y0, -hb + 0.42, y0, -hb, y0 + 0.34); zacke(-hb + 0.3, y0, -hb + 0.55, y0, -hb + 0.4, y0 + 0.2); zacke(hb, y0, hb - 0.3, y0, hb, y0 + 0.5); zacke(-hb, y1, -hb, y1 - 0.45, -hb + 0.22, y1);
        zacke(hb, y1, hb - 0.5, y1, hb, y1 - 0.26); zacke(hb - 0.35, y1, hb - 0.6, y1, hb - 0.5, y1 - 0.22); zacke(-hb, y0 + H * 0.55, -hb, y0 + H * 0.3, -hb + 0.16, y0 + H * 0.4);
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.computeVertexNormals(); e.kaputt.add(new THREE.Mesh(sg, scherbe)); g.add(e.kaputt);
      }
      g.visible = false; scene.add(g); this.liste.push(e);
      if (e.zu) { verschmelzen([e.zu]); for (const a of e.fluegel) verschmelzen([a.children[0]]); }
    }
    this.rahmen = new Map();   // Haus → alle festen Rahmen, Laibungen und Bänke
    for (const e of this.liste) if (!this.rahmen.has(e.t.hk)) { const R = new THREE.Group(); R.name = 'zugangsrahmen'; R.visible = false; verschmelzen(this.liste.filter(q => q.t.hk === e.t.hk).map(q => q.g), R); scene.add(R); this.rahmen.set(e.t.hk, R); }
    this.aktualisieren(10, 0);
  }
  // nahe = Häuser (Index), deren Innenräume gezeichnet werden: nur dann Rahmen zeigen und die Außenhaut aussparen
  nah(nahe) {
    let n = 0; for (const [k, R] of this.rahmen) R.visible = nahe.has(k);
    for (const e of this.liste) {
      const an = nahe.has(e.t.hk); e.g.visible = an; if (!an || n >= MAX_OEFF) continue;
      const t = e.t, yf = this.innen.haeuser[t.hk].plan.yf;
      oeffU.uOeffA.value[n].set(t.x, t.z, -t.nz, t.nx); oeffU.uOeffB.value[n].set(t.b / 2, yf + (t.fenster ? t.y0 : -0.03), yf + (t.fenster ? t.y1 : TUER_H), 0); n++;
    }
    oeffU.uOeffN.value = n;
  }
  // Zustand der Scheiben (Netz 'td' über Innen) und Nachtlicht; nacht = 0 Tag … 1 Nacht
  aktualisieren(dt, nacht) {
    this.aussen.emissiveIntensity = 0.9 * nacht;
    for (const e of this.liste) {
      if (!e.zu) continue;
      const z = this.innen.tuerZustand(e.t.id);   // 0 zu, 1 offen, 2 zerbrochen
      const ziel = z === 1 ? FLUEGEL_AUF : 0; e.winkel += Math.sign(ziel - e.winkel) * Math.min(Math.abs(ziel - e.winkel), TEMPO * dt);
      e.zu.visible = z === 0 && e.winkel < 0.01; e.offen.visible = z !== 2 && !e.zu.visible; e.kaputt.visible = z === 2;
      for (const a of e.fluegel) a.rotation.y = -a.userData.s * e.winkel;   // nach innen
    }
  }
}
