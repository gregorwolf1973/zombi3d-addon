// Spreng- und Wurfplatz am Schießstand (gemeinsam/stationen.mjs spAufstellung, server/stationen.mjs): Wurfwand aus Beton, drei markierte Wurfplätze,
// Zielkreise 15/25/35 m mit Entfernungsschild, um die Mitte rot-weiße Ringe (tödlicher Bereich und Splitterbereich der Handgranate), Absperrung aus
// rot-weißen Pfosten mit Kette, Warnschilder, Tafel „Sprengplatz“ und rote Flagge. Dummys, Schilder und Wrack zeichnet client/dummy.mjs.
// Alles fest, aus wenigen Netzen (InstancedMesh je Material); Höhe über gelaende.terrainAn.
import * as THREE from 'three';
import { SP } from '../gemeinsam/stationen.mjs';
import { englisch } from './uebersetzung.mjs';
import { texturieren, FELD as TX } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

export function canvasTex(b, h, malen) {
  const c = document.createElement('canvas'); c.width = b; c.height = h; malen(c.getContext('2d'), b, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const zeilen = (x, b, liste) => { let y = 0; for (const [text, groesse, farbe = '#1b1b1b'] of liste) { y += groesse * 1.25; x.fillStyle = farbe; x.font = `bold ${groesse}px sans-serif`; x.textAlign = 'center'; x.fillText(text, b / 2, y); } };
// Schild (Tafel) auf zwei Pfosten: Vorderseite +z
export function tafel(tex, b, h, unten, holz = true) {
  const g = new THREE.Group(), seite = texturieren(new THREE.MeshStandardMaterial({ color: holz ? 0x7a5530 : 0x9a9da0, roughness: 0.85, metalness: holz ? 0 : 0.5 }), holz ? TX.brett : TX.lack, 1.2, holz ? 0.9 : 0.6);
  const brett = new THREE.Mesh(new THREE.BoxGeometry(b, h, 0.05), [seite, seite, seite, seite, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), seite]); brett.position.y = unten + h / 2; g.add(brett);
  for (const q of [-b / 2 + 0.12, b / 2 - 0.12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, unten + h, 0.09), seite); p.position.set(q, (unten + h) / 2, -0.07); g.add(p); }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

export class SpPlatz {
  constructor({ scene, gelaende }) { this.scene = scene; this.gelaende = gelaende; this.gruppe = null; this.flagge = null; this.t = 0; }
  y(x, z) { return this.gelaende.terrainAn ? this.gelaende.terrainAn(x, z) : this.gelaende.hoeheAn(x, z, 0); }
  setzen(sp) {
    this.entfernen(); if (!sp?.wand) return;
    const g = this.gruppe = new THREE.Group(); g.name = 'sprengplatz'; this.scene.add(g);
    const W = sp.wand, ex = Math.sin(W.w), ez = Math.cos(W.w);
    // Wurfwand: Betonfertigteil, oben eine Reihe Sandsäcke
    const beton = texturieren(new THREE.MeshStandardMaterial({ color: 0x9d9a92, roughness: 0.95 }), TX.beton, 1.4, 0.85), sack = texturieren(new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 1 }), TX.sack, 0.6, 0.9);
    const wand = new THREE.Mesh(new THREE.BoxGeometry(W.lang, W.hoch, W.dick), beton); wand.position.set(W.x, this.y(W.x, W.z) + W.hoch / 2 - 0.05, W.z); wand.rotation.y = W.w; g.add(wand);   // Länge (x) liegt nach der Drehung auf (cos w, −sin w): quer zur Wurfrichtung
    const n = Math.floor(W.lang / 0.6), saecke = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16, 0.3, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.6, 1), sack, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), W.w);
    for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 0.6, x = W.x + ez * q, z = W.z - ex * q; M.compose(new THREE.Vector3(x, this.y(W.x, W.z) + W.hoch + 0.05, z), Q, new THREE.Vector3(1, 1, 1)); saecke.setMatrixAt(i, M); }
    g.add(saecke);
    // Wurfplätze: weiße Quadrate auf dem Boden
    const weiss = texturieren(new THREE.MeshStandardMaterial({ color: 0xf0f0ea, roughness: 0.9 }), TX.lack, 1.2, 0.5);
    for (const p of sp.plaetze) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 1), weiss); m.position.set(p.x, this.y(p.x, p.z) + 0.015, p.z); m.rotation.y = W.w; g.add(m); }
    // Zielkreise mit Entfernungsschild
    for (const Z of sp.ziele) {
      this.ring(g, Z.x, Z.z, Z.r, 0.06, [0xf2f2f2], 40);
      const t = tafel(canvasTex(128, 64, (x, b, h) => { x.fillStyle = '#f2f2ea'; x.fillRect(0, 0, b, h); zeilen(x, b, [[`${Z.ab} m`, 40]]); }), 0.6, 0.3, 0.5, false);
      const sx = Z.x + ez * (Z.r + 0.8), sz = Z.z - ex * (Z.r + 0.8); t.position.set(sx, this.y(sx, sz), sz); t.rotation.y = W.w + Math.PI; g.add(t);
    }
    // Ringe um die Mitte: rot-weiß gestrichelt (tödlich, Splitterbereich)
    for (const r of sp.ringe) this.ring(g, sp.mitte.x, sp.mitte.z, r, 0.09, [0xc8231b, 0xf2f2f2], Math.round(r * 2 * Math.PI / 0.9));
    // 14.12. Gregor: Brandl nennt echte Werte – die Ringe zeigen die Spielwerte, je ein Schild auf der Seite zur Wurfwand
    { const dx = sp.wand.x - sp.mitte.x, dz = sp.wand.z - sp.mitte.z, dl = Math.hypot(dx, dz) || 1;
      sp.ringe.forEach((r, i) => {
        const was = englisch ? ['lethal', 'fragments'][i] : ['tödlich', 'Splitter'][i], k = `${String(r).replace('.', englisch ? '.' : ',')} m`;
        const t = tafel(canvasTex(192, 64, (x, b) => { x.fillStyle = '#f2f2ea'; x.fillRect(0, 0, b, 64); zeilen(x, b, [[`${was} ${k}`, 26, '#c8231b'], [englisch ? 'game value' : 'Spielwert', 20]]); }), 0.9, 0.3, 0.45, false);
        const sx = sp.mitte.x + dx / dl * (r + 0.5), sz = sp.mitte.z + dz / dl * (r + 0.5); t.position.set(sx, this.y(sx, sz), sz); t.rotation.y = W.w + Math.PI; g.add(t);
      }); }
    // Absperrung: rot-weiße Pfosten, Kette dazwischen
    const pfTex = canvasTex(8, 64, (x) => { for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#f2f2f2' : '#c8231b'; x.fillRect(0, i * 16, 8, 16); } });
    const pf = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.05, 1.1, 8), new THREE.MeshStandardMaterial({ map: pfTex, roughness: 0.7 }), sp.pfosten.length);
    sp.pfosten.forEach((p, i) => { M.makeTranslation(p.x, this.y(p.x, p.z) + 0.55, p.z); pf.setMatrixAt(i, M); }); pf.castShadow = true; g.add(pf);
    const kette = [], rund = sp.pfosten.concat([sp.pfosten[0]]);
    for (let i = 0; i + 1 < rund.length; i++) { const a = rund[i], b = rund[i + 1]; if (Math.hypot(a.x - b.x, a.z - b.z) > 2 * Math.PI * SP.absperrung / SP.pfosten * 1.6) continue; for (let k = 0; k < 4; k++) kette.push([a, b, k]); }   // die Lücke an der Wand bleibt offen
    const km = [0xc8231b, 0xf2f2f2].map(f => new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: f, roughness: 0.6 }), kette.length));
    const zaehler = [0, 0], V = new THREE.Vector3(), Qk = new THREE.Quaternion(), S = new THREE.Vector3();
    for (const [a, b, k] of kette) {
      const t0 = k / 4, t1 = (k + 1) / 4, x0 = a.x + (b.x - a.x) * t0, z0 = a.z + (b.z - a.z) * t0, x1 = a.x + (b.x - a.x) * t1, z1 = a.z + (b.z - a.z) * t1;
      const durch = s => 0.85 - 0.18 * Math.sin(Math.PI * s), y0 = this.y(x0, z0) + durch(t0), y1 = this.y(x1, z1) + durch(t1), l = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      V.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); Qk.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize());
      const f = k % 2; km[f].setMatrixAt(zaehler[f]++, M.compose(V, Qk, S.set(1, 1, l)));
    }
    km.forEach((m, f) => { m.count = zaehler[f]; g.add(m); });
    // Warnschilder an der Absperrung (nach außen, zur Tafel hin und auf der anderen Seite)
    const warn = canvasTex(256, 180, (x, b, h) => { x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, b, h); x.strokeStyle = '#c8231b'; x.lineWidth = 14; x.strokeRect(7, 7, b - 14, h - 14);
      zeilen(x, b, englisch ? [['DEMOLITION', 30, '#c8231b'], ['AREA', 30, '#c8231b'], ['No entry', 24], ['Danger to life', 22]] : [['SPRENGPLATZ', 30, '#c8231b'], ['Betreten verboten', 24], ['Lebensgefahr!', 24]]); });
    for (const grad of [70, 250, 160]) {
      const a = grad * Math.PI / 180, R = SP.absperrung + 0.6, ox = Math.cos(a) * R, oq = Math.sin(a) * R;   // in Wand-Richtungen (e entlang −Wurf, q quer)
      const x = sp.mitte.x - ex * ox + ez * oq, z = sp.mitte.z - ez * ox - ex * oq, t = tafel(warn, 0.9, 0.63, 0.6, false);
      t.position.set(x, this.y(x, z), z); t.rotation.y = Math.atan2(x - sp.mitte.x, z - sp.mitte.z); g.add(t);
    }
    // Tafel der Station und rote Flagge (Sprengbetrieb)
    const T = sp.tafel, tt = tafel(canvasTex(512, 320, (x, b, h) => { x.fillStyle = '#20402a'; x.fillRect(0, 0, b, h);
      zeilen(x, b, englisch ? [['DEMOLITION AREA', 52, '#f2f2ea'], ['Hand grenade range', 34, '#f2f2ea'], ['Instructor: MSG Brandl', 26, '#cfe3c8'], ['E – lessons', 30, '#ffd66b']] : [['SPRENGPLATZ', 56, '#f2f2ea'], ['Handgranaten-Wurfstand', 34, '#f2f2ea'], ['Ausbilder: HptFw Brandl', 26, '#cfe3c8'], ['E – Lektionen', 30, '#ffd66b']]); }), 1.6, 1.0, 0.9);
    tt.position.set(T.x, this.y(T.x, T.z), T.z); tt.rotation.y = T.w; g.add(tt);
    const fx = T.x - Math.cos(T.w) * 2.2, fz = T.z + Math.sin(T.w) * 2.2, mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 5, 8), texturieren(new THREE.MeshStandardMaterial({ color: 0xb9bcbf, metalness: 0.6, roughness: 0.4 }), TX.lack, 0.8, 0.6));
    mast.position.set(fx, this.y(fx, fz) + 2.5, fz); g.add(mast);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8, 8, 1).translate(0.6, 0, 0), new THREE.MeshStandardMaterial({ color: 0xd0231b, roughness: 0.8, side: THREE.DoubleSide }));
    fl.position.set(fx, this.y(fx, fz) + 4.55, fz); g.add(fl); this.flagge = fl; this.flaggeBasis = fl.geometry.attributes.position.array.slice();
  }
  // Ring aus kurzen Stücken auf dem Boden (farben wechseln je Stück)
  ring(g, cx, cz, r, b, farben, n) {
    const ms = farben.map(f => new THREE.InstancedMesh(new THREE.BoxGeometry(b, 0.03, 1), new THREE.MeshStandardMaterial({ color: f, roughness: 0.9 }), Math.ceil(n / farben.length)));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), z = farben.map(() => 0), l = 2 * Math.PI * r / n * 0.92;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2, x = cx + Math.sin(a) * r, zz = cz + Math.cos(a) * r, f = i % farben.length;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + Math.PI / 2); ms[f].setMatrixAt(z[f]++, M.compose(V.set(x, this.y(x, zz) + 0.02, zz), Q, S.set(1, 1, l)));
    }
    ms.forEach((m, f) => { m.count = z[f]; m.receiveShadow = true; g.add(m); });
  }
  aktualisieren(dt) {   // Flagge weht
    if (!this.flagge) return; this.t += dt;
    const p = this.flagge.geometry.attributes.position, a = p.array, b = this.flaggeBasis;
    for (let i = 0; i < p.count; i++) { const x = b[i * 3]; a[i * 3 + 2] = Math.sin(this.t * 4 - x * 4) * 0.12 * x; }
    p.needsUpdate = true;
  }
  entfernen() { if (this.gruppe) { this.scene.remove(this.gruppe); this.gruppe = null; this.flagge = null; } }
}
